/** Small shared UI kit used by the newer ERP screens. */
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export const inr = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const PageHeader: React.FC<{ title: string; subtitle?: string; icon?: React.ElementType; actions?: React.ReactNode }> = ({ title, subtitle, icon: Icon, actions }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
        {Icon && <Icon className="w-6 h-6 text-emerald-400" />}
        {title}
      </h1>
      {subtitle && <p className="text-xs text-slate-400 mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const Card: React.FC<{ title?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, actions, children, className }) => (
  <div className={cx('bg-slate-900 border border-slate-800 rounded-2xl shadow-xl', className)}>
    {(title || actions) && (
      <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800">
        <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider">{title}</h2>
        <div className="flex gap-2">{actions}</div>
      </div>
    )}
    <div className="p-5">{children}</div>
  </div>
);

export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; icon?: React.ElementType }> = ({
  variant = 'primary',
  icon: Icon,
  className,
  children,
  ...rest
}) => (
  <button
    {...rest}
    className={cx(
      'px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed',
      variant === 'primary' && 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20',
      variant === 'secondary' && 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700',
      variant === 'danger' && 'bg-rose-600/90 hover:bg-rose-500 text-white',
      variant === 'ghost' && 'text-slate-300 hover:bg-slate-800',
      className,
    )}
  >
    {Icon && <Icon className="w-3.5 h-3.5" />}
    {children}
  </button>
);

export const Badge: React.FC<{ value: string; tone?: 'green' | 'amber' | 'red' | 'blue' | 'slate' }> = ({ value, tone }) => {
  const auto = tone ?? (/(PAID|RECEIVED|APPROVED|COMPLETED|ACTIVE|CLOSED|POSTED|ISSUED|PRESENT|RESOLVED|FILED)/.test(value) ? 'green' : /(REJECT|CANCEL|OVERDUE|ABSENT|LOW)/.test(value) ? 'red' : /(PENDING|TRANSIT|PARTIAL|DRAFT|OPEN|IN_PROGRESS|HALF)/.test(value) ? 'amber' : 'blue');
  const cls = { green: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30', amber: 'bg-amber-500/10 text-amber-300 border-amber-500/30', red: 'bg-rose-500/10 text-rose-300 border-rose-500/30', blue: 'bg-sky-500/10 text-sky-300 border-sky-500/30', slate: 'bg-slate-700/40 text-slate-300 border-slate-600' }[auto];
  return <span className={cx('px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap', cls)}>{value.replace(/_/g, ' ')}</span>;
};

export interface Column<T> {
  header: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right';
}

export function DataTable<T extends { id?: string }>({ rows, columns, empty = 'Nothing here yet', onRowClick }: { rows: T[]; columns: Column<T>[]; empty?: string; onRowClick?: (r: T) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-slate-400 border-b border-slate-800">
            {columns.map(c => (
              <th key={c.header} className={cx('py-2 px-2 font-semibold uppercase tracking-wider text-[10px]', c.align === 'right' ? 'text-right' : 'text-left')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-slate-500">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={r.id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('border-b border-slate-800/60 text-slate-200', onRowClick && 'cursor-pointer hover:bg-slate-800/40')}>
                {columns.map(c => (
                  <td key={c.header} className={cx('py-2 px-2 align-top', c.align === 'right' && 'text-right font-mono')}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export const Modal: React.FC<{ open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({ open, title, onClose, children, wide }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-6 overflow-y-auto" onMouseDown={onClose}>
      <div className={cx('w-full bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl mt-10', wide ? 'max-w-4xl' : 'max-w-xl')} onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800">
          <h3 className="text-sm font-bold text-white">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4">{children}</div>
      </div>
    </div>
  );
};

const inputCls = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500';

export const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <label className="block space-y-1">
    <span className="text-[11px] font-semibold text-slate-300">{label}</span>
    {children}
    {hint && <span className="block text-[10px] text-slate-500">{hint}</span>}
  </label>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = props => <input {...props} className={cx(inputCls, props.className)} />;
export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = props => <textarea {...props} className={cx(inputCls, props.className)} />;
export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }> = ({ options, placeholder, ...rest }) => (
  <select {...rest} className={cx(inputCls, rest.className)}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map(o => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

export const Tabs: React.FC<{ tabs: { key: string; label: string }[]; active: string; onChange: (k: string) => void }> = ({ tabs, active, onChange }) => (
  <div className="flex flex-wrap gap-1 border-b border-slate-800">
    {tabs.map(t => (
      <button
        key={t.key}
        onClick={() => onChange(t.key)}
        className={cx('px-4 py-2 text-xs font-semibold border-b-2 -mb-px', active === t.key ? 'border-emerald-500 text-emerald-300' : 'border-transparent text-slate-400 hover:text-slate-200')}
      >
        {t.label}
      </button>
    ))}
  </div>
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string }> = ({ label, value, hint }) => (
  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
    <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">{label}</div>
    <div className="text-xl font-bold text-white font-mono mt-1">{value}</div>
    {hint && <div className="text-[10px] text-slate-500 mt-1">{hint}</div>}
  </div>
);

/** Load data with loading/error state; `reload()` refetches. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fn()
      .then(d => alive && (setData(d), setError(null)))
      .catch(e => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, reload: () => setTick(t => t + 1) };
}

export const ErrorNote: React.FC<{ error: string | null }> = ({ error }) =>
  error ? <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">{error}</div> : null;
