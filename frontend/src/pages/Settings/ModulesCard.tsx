import React, { useEffect, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { http } from '../../services/api';
import { useApp, ModuleInfo } from '../../context/AppContext';
import { Button, Card } from '../../components/ui/kit';

/** Hints shown when a module that others rely on is switched off. */
const NEEDS: Record<string, string[]> = {
  sales: ['inventory', 'finance'],
  fulfilment: ['sales', 'inventory'],
  production: ['inventory'],
  payables: ['procurement', 'accounting'],
  procurement: ['inventory'],
};

export const ModulesCard: React.FC = () => {
  const { modules, refreshModules, showToast, can } = useApp();
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(Object.fromEntries(modules.map(m => [m.key, m.enabled]))), [modules]);

  const changed = modules.some(m => draft[m.key] !== m.enabled);
  const label = (k: string) => modules.find(m => m.key === k)?.label ?? k;
  const warnings = modules
    .filter(m => draft[m.key])
    .flatMap(m => (NEEDS[m.key] ?? []).filter(dep => draft[dep] === false).map(dep => `${m.label} works best with ${label(dep)} switched on.`));

  const save = async () => {
    setBusy(true);
    try {
      await http.put<ModuleInfo[]>('/settings/modules', { enabled: Object.keys(draft).filter(k => draft[k]) });
      await refreshModules();
      showToast('success', 'Modules updated', 'The menu now shows only the modules you switched on.');
    } catch (e: any) {
      showToast('error', 'Could not save modules', e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!modules.length) return null;
  const editable = can('settings:write');

  return (
    <Card
      title="Modules"
      actions={editable && <Button onClick={save} disabled={!changed || busy}>{busy ? 'Saving…' : 'Save modules'}</Button>}
    >
      <p className="text-[13px] text-slate-400 mb-4 flex items-start gap-2">
        <LayoutGrid className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
        Tick the modules your business uses. Switched-off modules disappear from everyone's menu and their screens are blocked. Your data is kept, so you can switch a module back on at any time. Dashboard, customers and vendors, approvals, reports, users and settings are always on.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {modules.map(m => (
          <label
            key={m.key}
            className={`flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors ${editable ? 'cursor-pointer' : 'cursor-default'} ${draft[m.key] ? 'border-emerald-500/50 bg-emerald-50/60' : 'border-slate-700 bg-white hover:bg-slate-850'}`}
          >
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-[#1f5fd6]"
              checked={!!draft[m.key]}
              disabled={!editable}
              onChange={e => setDraft({ ...draft, [m.key]: e.target.checked })}
            />
            <span>
              <span className="block text-[13.5px] font-medium text-slate-100">{m.label}</span>
              <span className="block text-[12.5px] text-slate-400">{m.description}</span>
            </span>
          </label>
        ))}
      </div>
      {warnings.length > 0 && (
        <ul className="mt-4 text-[12.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 space-y-0.5">
          {warnings.map(w => <li key={w}>{w}</li>)}
        </ul>
      )}
    </Card>
  );
};
