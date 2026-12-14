import React, { useState } from 'react';
import { Lock, Mail, LogIn, AlertCircle, Layers, CheckCircle2, User as UserIcon, Building2, UserPlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';

const inputBox = 'flex items-center gap-2 bg-white border border-slate-600 rounded-lg px-3 shadow-sm focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15';

export const LoginPage: React.FC = () => {
  const { login, register } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (m: 'signin' | 'signup') => {
    setMode(m);
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirm('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (mode === 'signup') {
      if (password.length < 8) return setError('Use at least 8 characters for the password.');
      if (password !== confirm) return setError('The two passwords do not match.');
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        await login(email.trim(), password);
      } else {
        const pending = await register({ name: name.trim(), email: email.trim(), password, company: company.trim() });
        if (pending) {
          switchMode('signin');
          setNotice('Account created. An administrator will approve it under Users & Roles, then you can sign in.');
        }
      }
    } catch (err: any) {
      setError(err.message || (mode === 'signin' ? 'Sign in failed' : 'Could not create the account'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      <div className="hidden lg:flex flex-col justify-between bg-navy-900 p-12 text-white">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center"><Layers className="w-5 h-5 text-white" /></div>
          <span className="text-[17px] font-semibold tracking-tight">Quantum ERP</span>
        </div>
        <div className="max-w-md">
          <h2 className="text-[30px] leading-tight font-semibold tracking-tight !text-white">Run sales, stock, production, accounts and payroll in one place.</h2>
          <ul className="mt-8 space-y-3 text-[14px] text-[#b4bfd0]">
            {['Quotation to cash with approvals and credit control', 'Multi-warehouse inventory, purchasing and 3-way match', 'GST-ready invoicing, books, GSTR-1 and GSTR-3B', 'Production, service desk, HR and payroll'].map(t => (
              <li key={t} className="flex items-start gap-2.5"><CheckCircle2 className="w-4 h-4 mt-0.5 text-[#6ea8ff] shrink-0" />{t}</li>
            ))}
          </ul>
        </div>
        <p className="text-[12px] text-[#6f7d94]">© {new Date().getFullYear()} Quantum ERP</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-[380px] space-y-5">
          <div className="lg:hidden flex items-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center"><Layers className="w-5 h-5 text-white" /></div>
            <span className="text-[17px] font-semibold">Quantum ERP</span>
          </div>
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">{mode === 'signin' ? 'Sign in' : 'Create your account'}</h1>
            <p className="text-[13.5px] text-slate-400 mt-1">
              {mode === 'signin' ? 'Sign in with your work email and password.' : 'New accounts are approved by your administrator before first sign-in.'}
            </p>
          </div>

          {notice && (
            <div role="status" className="flex items-start gap-2 text-[13px] text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-px" /> {notice}
            </div>
          )}
          {error && (
            <div role="alert" className="flex items-start gap-2 text-[13px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-px" /> {error}
            </div>
          )}

          {mode === 'signup' && (
            <>
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-200">Full name</span>
                <div className={inputBox}>
                  <UserIcon className="w-4 h-4 text-slate-500" />
                  <input autoComplete="name" required autoFocus value={name} onChange={e => setName(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] outline-none" placeholder="Your name" />
                </div>
              </label>
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-200">Company or department <span className="text-slate-500 font-normal">(optional)</span></span>
                <div className={inputBox}>
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <input autoComplete="organization" value={company} onChange={e => setCompany(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] outline-none" />
                </div>
              </label>
            </>
          )}

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-slate-200">Email</span>
            <div className={inputBox}>
              <Mail className="w-4 h-4 text-slate-500" />
              <input type="email" autoComplete={mode === 'signin' ? 'username' : 'email'} required autoFocus={mode === 'signin'} value={email} onChange={e => setEmail(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] outline-none" placeholder="you@company.com" />
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-slate-200">Password</span>
            <div className={inputBox}>
              <Lock className="w-4 h-4 text-slate-500" />
              <input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required value={password} onChange={e => setPassword(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] outline-none" placeholder={mode === 'signup' ? 'At least 8 characters' : ''} />
            </div>
          </label>

          {mode === 'signup' && (
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-slate-200">Confirm password</span>
              <div className={inputBox}>
                <Lock className="w-4 h-4 text-slate-500" />
                <input type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] outline-none" />
              </div>
            </label>
          )}

          <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-[14px] font-medium text-white shadow-sm">
            {mode === 'signin'
              ? <><LogIn className="w-4 h-4" /> {busy ? 'Signing in…' : 'Sign in'}</>
              : <><UserPlus className="w-4 h-4" /> {busy ? 'Creating account…' : 'Create account'}</>}
          </button>

          <p className="text-[13px] text-slate-400 text-center pt-2">
            {mode === 'signin' ? (
              <>Don't have an account?{' '}<button type="button" onClick={() => switchMode('signup')} className="font-medium text-emerald-600 hover:underline">Create account</button></>
            ) : (
              <>Already have an account?{' '}<button type="button" onClick={() => switchMode('signin')} className="font-medium text-emerald-600 hover:underline">Sign in</button></>
            )}
          </p>
        </form>
      </div>
    </div>
  );
};
