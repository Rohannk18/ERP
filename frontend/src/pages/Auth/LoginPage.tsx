import React, { useState } from 'react';
import { Lock, Mail, LogIn, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const LoginPage: React.FC = () => {
  const { login } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
      <form onSubmit={submit} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8 space-y-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">QUANTUM ERP</h1>
          <p className="text-xs text-slate-400 mt-1">Sign in to continue</p>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-300">Email</span>
          <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-lg px-3 focus-within:border-emerald-500">
            <Mail className="w-4 h-4 text-slate-500" />
            <input
              type="email"
              autoComplete="username"
              required
              autoFocus
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full bg-transparent py-2.5 text-sm outline-none"
              placeholder="you@company.com"
            />
          </div>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-300">Password</span>
          <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-lg px-3 focus-within:border-emerald-500">
            <Lock className="w-4 h-4 text-slate-500" />
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-transparent py-2.5 text-sm outline-none"
            />
          </div>
        </label>

        <button
          type="submit"
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-sm font-bold"
        >
          <LogIn className="w-4 h-4" /> {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
};
