/** Small shared UI kit used by the newer ERP screens. */
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export const inr = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const PageHeader: React.FC<{ title: string; subtitle?: string; icon?: React.ElementType; actions?: React.ReactNode }> = ({ title, subtitle, icon: Icon, actions }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="flex items-start gap-3">
      {Icon && (
        <span className="mt-0.5 w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/10 flex items-center justify-center shrink-0">
          <Icon className="w-[18px] h-[18px]" />
        </span>
      )}
      <div>
        <h1 className="text-[22px] leading-8 font-semibold text-slate-50 tracking-tight">{title}</h1>
        {subtitle && <p className="text-[13px] text-slate-400 max-w-3xl">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Card: React.FC<{ title?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, actions, children, className }) => (
  <div className={cx('bg-white border border-slate-700 rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.05)]', className)}>
    {(title || actions) && (
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-700">
        <h2 className="text-[14px] font-semibold text-slate-100">{title}</h2>
        <div className="flex flex-wrap items-end gap-2">{actions}</div>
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
      'inline-flex items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:opacity-50 disabled:cursor-not-allowed',
      variant === 'ghost' ? 'h-8 px-2.5' : 'h-9 px-3.5',
      variant === 'primary' && 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm',
      variant === 'secondary' && 'bg-white hover:bg-slate-800 text-slate-200 border border-slate-600 shadow-sm',
      variant === 'danger' && 'bg-red-600 hover:bg-red-700 text-white shadow-sm',
      variant === 'ghost' && 'text-emerald-700 hover:bg-emerald-50',
      className,
    )}
  >
    {Icon && <Icon className="w-4 h-4" />}
    {children}
  </button>
);

export const Badge: React.FC<{ value: string; tone?: 'green' | 'amber' | 'red' | 'blue' | 'slate' }> = ({ value, tone }) => {
  const auto = tone ?? (/(PAID|RECEIVED|APPROVED|COMPLETED|ACTIVE|CLOSED|POSTED|ISSUED|PRESENT|RESOLVED|FILED|MATCHED)/.test(value) ? 'green' : /(REJECT|CANCEL|OVERDUE|ABSENT|LOW|BREACH|VARIANCE|HOLD|STOCKOUT)/.test(value) ? 'red' : /(PENDING|TRANSIT|PARTIAL|DRAFT|OPEN|IN_PROGRESS|HALF|REORDER)/.test(value) ? 'amber' : 'blue');
  const cls = { green: 'bg-green-50 text-green-700 ring-green-600/20', amber: 'bg-amber-50 text-amber-800 ring-amber-600/25', red: 'bg-red-50 text-red-700 ring-red-600/20', blue: 'bg-blue-50 text-blue-700 ring-blue-600/20', slate: 'bg-slate-800 text-slate-300 ring-slate-500/25' }[auto];
  const text = value.replace(/_/g, ' ').toLowerCase();
  return <span className={cx('inline-flex items-center px-2 py-0.5 rounded-md ring-1 ring-inset text-[11.5px] font-medium whitespace-nowrap', cls)}>{text.charAt(0).toUpperCase() + text.slice(1)}</span>;
};

export interface Column<T> {
  header: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right';
}

export function DataTable<T extends { id?: string }>({ rows, columns, empty = 'Nothing here yet', onRowClick }: { rows: T[]; columns: Column<T>[]; empty?: string; onRowClick?: (r: T) => void }) {
  return (
    <div className="overflow-x-auto -mx-5 -my-5">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-slate-400 bg-slate-850 border-b border-slate-700">
            {columns.map((c, i) => (
              <th key={c.header + i} className={cx('py-2.5 px-4 font-medium uppercase tracking-[0.04em] text-[11px] whitespace-nowrap', c.align === 'right' ? 'text-right' : 'text-left')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-12 text-center text-slate-500">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={r.id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('border-b border-slate-700/80 last:border-0 text-slate-200', onRowClick && 'cursor-pointer hover:bg-slate-850')}>
                {columns.map((c, j) => (
                  <td key={c.header + j} className={cx('py-3 px-4 align-middle', c.align === 'right' && 'text-right tabular-nums whitespace-nowrap')}>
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
    <div className="fixed inset-0 z-50 bg-[#0f172a]/40 backdrop-blur-[2px] flex items-start justify-center p-6 overflow-y-auto" onMouseDown={onClose}>
      <div className={cx('w-full bg-white rounded-xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] ring-1 ring-black/5 mt-12', wide ? 'max-w-4xl' : 'max-w-xl')} onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h3 className="text-[15px] font-semibold text-slate-50">{title}</h3>
          <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">{children}</div>
      </div>
    </div>
  );
};

const inputCls = 'w-full h-9 bg-white border border-slate-600 rounded-lg px-3 text-[13px] text-slate-100 placeholder:text-slate-500 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 disabled:bg-slate-800';

export const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <label className="block space-y-1.5">
    <span className="text-[12.5px] font-medium text-slate-200">{label}</span>
    {children}
    {hint && <span className="block text-[11.5px] text-slate-400">{hint}</span>}
  </label>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = props => <input {...props} className={cx(inputCls, props.className)} />;
export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = props => <textarea {...props} className={cx(inputCls, 'h-auto py-2', props.className)} />;
export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }> = ({ options, placeholder, ...rest }) => (
  <select {...rest} className={cx(inputCls, 'pr-8', rest.className)}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map(o => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

export const Tabs: React.FC<{ tabs: { key: string; label: string }[]; active: string; onChange: (k: string) => void }> = ({ tabs, active, onChange }) => (
  <div className="flex flex-wrap gap-6 border-b border-slate-700">
    {tabs.map(t => (
      <button
        key={t.key}
        onClick={() => onChange(t.key)}
        className={cx('pb-2.5 pt-1 text-[13px] font-medium border-b-2 -mb-px transition-colors', active === t.key ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-400 hover:text-slate-100 hover:border-slate-600')}
      >
        {t.label}
      </button>
    ))}
  </div>
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string }> = ({ label, value, hint }) => (
  <div className="bg-white border border-slate-700 rounded-xl px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
    <div className="text-[12.5px] font-medium text-slate-400">{label}</div>
    <div className="text-[22px] font-semibold text-slate-50 tabular-nums mt-1 tracking-tight">{value}</div>
    {hint && <div className="text-[12px] text-slate-400 mt-0.5">{hint}</div>}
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
  error ? <div className="text-[13px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div> : null;
