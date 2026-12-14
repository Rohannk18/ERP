import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, UserRole, NotificationItem, SystemSettings } from '../types';
import { api, authToken, DEMO_MODE, http } from '../services/api';

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface AppContextType {
  /** True once we know whether a saved session is valid. */
  authReady: boolean;
  isAuthenticated: boolean;
  permissions: string[];
  can: (permission: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Self sign-up. Resolves to true when the account still needs an administrator's approval. */
  register: (data: { name: string; email: string; password: string; company?: string }) => Promise<boolean>;
  logout: () => void;
  isDemoMode: boolean;

  currentUser: User;
  users: User[];
  setCurrentUser: (user: User) => void;
  /** Demo mode only: switch persona. Real sessions sign in as a user instead. */
  switchRole: (role: UserRole) => void;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  settings: SystemSettings | null;
  refreshSettings: () => Promise<void>;
  toasts: Toast[];
  showToast: (type: Toast['type'], title: string, message: string) => void;
  removeToast: (id: string) => void;
  isCommandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  globalRefreshTrigger: number;
  triggerGlobalRefresh: () => void;
  /** Optional modules the admin has switched on or off (Settings → Modules). */
  modules: ModuleInfo[];
  moduleOn: (key?: string) => boolean;
  refreshModules: () => Promise<void>;
}

export interface ModuleInfo {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
}

const anonymous: User = { id: '', name: '', email: '', role: 'SALES_EXEC', department: '' };

export const AppContext = createContext<AppContextType>(null as unknown as AppContextType);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User>(anonymous);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isCommandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [globalRefreshTrigger, setGlobalRefreshTrigger] = useState<number>(0);
  const [modules, setModules] = useState<ModuleInfo[]>([]);
  const refreshModules = useCallback(async () => {
    if (DEMO_MODE) return;
    try {
      setModules(await http.get<ModuleInfo[]>('/settings/modules'));
    } catch {
      /* older API without module switches: everything stays on */
    }
  }, []);
  const moduleOn = (key?: string) => !key || modules.find(m => m.key === key)?.enabled !== false;

  const isAuthenticated = !!currentUser.id;

  const removeToast = useCallback((id: string) => setToasts(prev => prev.filter(t => t.id !== id)), []);
  const showToast = useCallback((type: Toast['type'], title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts(prev => [...prev, { id, type, title, message }]);
    setTimeout(() => removeToast(id), 4500);
  }, [removeToast]);

  const triggerGlobalRefresh = () => setGlobalRefreshTrigger(prev => prev + 1);

  const refreshNotifications = async () => {
    try {
      setNotifications(await api.getNotifications());
    } catch (e) {
      console.error('Failed to load notifications', e);
    }
  };

  const refreshSettings = async () => {
    try {
      setSettings(await api.getSettings());
    } catch (e) {
      console.error('Failed to load settings', e);
    }
  };

  const loadSessionData = async () => {
    await Promise.all([
      api.getUsers().then(setUsers).catch(console.error),
      refreshSettings(),
      refreshNotifications(),
      refreshModules(),
    ]);
  };

  const logout = useCallback(() => {
    authToken.clear();
    setCurrentUser(anonymous);
    setPermissions([]);
    setNotifications([]);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    authToken.set(res.token);
    setCurrentUser(res.user);
    setPermissions(res.permissions);
    await loadSessionData();
  };

  const register = async (data: { name: string; email: string; password: string; company?: string }) => {
    const res = await api.register(data);
    if (res.pending || !res.token) return true;
    authToken.set(res.token);
    setCurrentUser(res.user!);
    setPermissions(res.permissions ?? []);
    await loadSessionData();
    return false;
  };

  // Restore a saved session on startup.
  useEffect(() => {
    (async () => {
      if (DEMO_MODE) {
        const list = await api.getUsers();
        setUsers(list);
        setCurrentUser(list[0]);
        setPermissions(['*']);
        await loadSessionData();
      } else if (authToken.get()) {
        try {
          const me = await api.me();
          setCurrentUser(me.user);
          setPermissions(me.permissions);
          await loadSessionData();
        } catch {
          authToken.clear();
        }
      }
      setAuthReady(true);
    })();

    const onUnauthorized = () => {
      logout();
      showToast('warning', 'Signed out', 'Your session expired. Please sign in again.');
    };
    window.addEventListener('erp:unauthorized', onUnauthorized);

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('erp:unauthorized', onUnauthorized);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll notifications while signed in.
  useEffect(() => {
    if (!isAuthenticated) return;
    const t = setInterval(refreshNotifications, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const markNotificationRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
    } catch (e) {
      console.error(e);
    }
  };

  const switchRole = (role: UserRole) => {
    if (!DEMO_MODE) return;
    const match = users.find(u => u.role === role);
    if (match) {
      setCurrentUser(match);
      showToast('info', 'Persona Switched', `Active user changed to ${match.name} (${role})`);
    }
  };

  const can = (permission: string) => permissions.includes('*') || permissions.includes(permission);

  return (
    <AppContext.Provider
      value={{
        authReady,
        isAuthenticated,
        permissions,
        can,
        login,
        register,
        logout,
        isDemoMode: DEMO_MODE,
        currentUser,
        users,
        setCurrentUser,
        switchRole,
        notifications,
        unreadNotificationCount: notifications.filter(n => !n.isRead).length,
        markNotificationRead,
        refreshNotifications,
        settings,
        refreshSettings,
        toasts,
        showToast,
        removeToast,
        modules,
        moduleOn,
        refreshModules,
        isCommandPaletteOpen,
        setCommandPaletteOpen,
        globalRefreshTrigger,
        triggerGlobalRefresh,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
