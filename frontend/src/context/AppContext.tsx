import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole, NotificationItem, SystemSettings } from '../types';
import { api } from '../services/api';

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface AppContextType {
  currentUser: User;
  users: User[];
  setCurrentUser: (user: User) => void;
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
}

const defaultUser: User = {
  id: 'usr-1',
  name: 'Alex Harrison',
  email: 'alex.admin@erp.local',
  role: 'SUPER_ADMIN',
  department: 'Executive',
};

const defaultContextValue: AppContextType = {
  currentUser: defaultUser,
  users: [defaultUser],
  setCurrentUser: () => {},
  switchRole: () => {},
  notifications: [],
  unreadNotificationCount: 0,
  markNotificationRead: async () => {},
  refreshNotifications: async () => {},
  settings: null,
  refreshSettings: async () => {},
  toasts: [],
  showToast: () => {},
  removeToast: () => {},
  isCommandPaletteOpen: false,
  setCommandPaletteOpen: () => {},
  globalRefreshTrigger: 0,
  triggerGlobalRefresh: () => {},
};

export const AppContext = createContext<AppContextType>(defaultContextValue);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User>(defaultUser);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isCommandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [globalRefreshTrigger, setGlobalRefreshTrigger] = useState<number>(0);

  const triggerGlobalRefresh = () => {
    setGlobalRefreshTrigger(prev => prev + 1);
  };

  useEffect(() => {
    // Load initial users & settings
    api.getUsers().then(data => {
      setUsers(data);
      if (data.length > 0) setCurrentUser(data[0]);
    }).catch(console.error);

    api.getSettings().then(setSettings).catch(console.error);
    refreshNotifications();

    // Keyboard shortcut for Command Palette Ctrl+K / Cmd+K
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const refreshNotifications = async () => {
    try {
      const data = await api.getNotifications();
      setNotifications(data);
    } catch (e) {
      console.error('Failed to load notifications', e);
    }
  };

  const refreshSettings = async () => {
    try {
      const data = await api.getSettings();
      setSettings(data);
    } catch (e) {
      console.error('Failed to load settings', e);
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
    } catch (e) {
      console.error(e);
    }
  };

  const switchRole = (role: UserRole) => {
    const matchingUser = users.find(u => u.role === role);
    if (matchingUser) {
      setCurrentUser(matchingUser);
      showToast('info', 'Persona Switched', `Active user changed to ${matchingUser.name} (${role})`);
    }
  };

  const showToast = (type: Toast['type'], title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    setToasts(prev => [...prev, { id, type, title, message }]);

    setTimeout(() => {
      removeToast(id);
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const unreadNotificationCount = notifications.filter(n => !n.isRead).length;

  return (
    <AppContext.Provider
      value={{
        currentUser,
        users,
        setCurrentUser,
        switchRole,
        notifications,
        unreadNotificationCount,
        markNotificationRead,
        refreshNotifications,
        settings,
        refreshSettings,
        toasts,
        showToast,
        removeToast,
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

export const useApp = () => {
  return useContext(AppContext);
};
