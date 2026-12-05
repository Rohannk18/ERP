import React, { useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { http } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Stat, Tabs, inr, useLoad } from '../../components/ui/kit';
import { ExportButton } from '../Returns/ReturnsPage';

const fyStart = () => {
  const d = new Date();
  return `${d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1}-04-01`;
};
const todayStr = () => new Date().toISOString().slice(0, 10);

const Section: React.FC<{ title: string; rows: { code: string; name: string; amount: number }[]; total: number }> = ({ title, rows, total }) => (
  <Card title={title}>
    <table className="w-full text-sm">
      <tbody>
        {rows.map(r => (
          <tr key={r.code + r.name} className="border-b border-slate-800/60">
            <td className="py-2 text-slate-500 font-mono w-16">{r.code}</td>
            <td className="py-2 text-slate-200">{r.name}</td>
            <td className="py-2 text-right text-slate-200">{inr(r.amount)}</td>
          </tr>
        ))}
        <tr><td /><td className="py-2 font-semibold text-slate-50">Total</td><td className="py-2 text-right font-semibold text-slate-50">{inr(total)}</td></tr>
      </tbody>
    </table>
  </Card>
);

export const AccountingPage: React.FC = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState('pl');
  const [from, setFrom] = useState(fyStart());
  const [to, setTo] = useState(todayStr());
  const q = `?from=${from}&to=${to}`;
  const pl = useLoad(() => http.get<any>(`/accounting/profit-loss${q}`), [q]);
  const bs = useLoad(() => http.get<any>(`/accounting/balance-sheet?to=${to}`), [to]);
  const tb = useLoad(() => http.get<any>(`/accounting/trial-balance${q}`), [q]);
  const journals = useLoad(() => http.get<any[]>(`/accounting/journals${q}`), [q]);
  const accounts = useLoad(() => http.get<any[]>('/accounting/accounts'));
  const ccs = useLoad(() => http.get<any[]>('/accounting/cost-centres'));

  const blankJv = { date: todayStr(), narration: '', gstAdjustment: '', lines: [{ accountId: '', debit: 0, credit: 0, costCentreId: '' }, { accountId: '', debit: 0, credit: 0, costCentreId: '' }] };
  const [jv, setJv] = useState<any>(null);
  const [acct, setAcct] = useState<any>(null);
  const [cc, setCc] = useState<any>(null);

  const dr = jv ? jv.lines.reduce((s: number, l: any) => s + Number(l.debit || 0), 0) : 0;
  const cr = jv ? jv.lines.reduce((s: number, l: any) => s + Number(l.credit || 0), 0) : 0;
  const setLine = (i: number, patch: any) => setJv({ ...jv, lines: jv.lines.map((l: any, j: number) => (j === i ? { ...l, ...patch } : l)) });

  const reload = () => { pl.reload(); bs.reload(); tb.reload(); journals.reload(); accounts.reload(); };
  const save = async (fn: () => Promise<any>, ok: string, close: () => void) => {
    try { await fn(); showToast('success', ok, ''); close(); reload(); ccs.reload(); } catch (e: any) { showToast('error', 'Could not save', e.message); }
  };
  const acctOpts = (accounts.data ?? []).map(a => ({ value: a.id, label: `${a.code} · ${a.name}` }));

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Accounting"
        subtitle="Double-entry books posted automatically from invoices, receipts, vendor bills, payments, returns and payroll."
        icon={BookOpen}
        actions={<><Button icon={Plus} onClick={() => setJv(blankJv)}>Journal voucher</Button><ExportButton entity="journals" label="Day book (Excel)" /></>}
      />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From"><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
      </div>
      <ErrorNote error={pl.error || tb.error || bs.error} />
      <Tabs
        tabs={[{ key: 'pl', label: 'Profit & Loss' }, { key: 'bs', label: 'Balance Sheet' }, { key: 'tb', label: 'Trial Balance' }, { key: 'jv', label: 'Day Book' }, { key: 'coa', label: 'Chart of Accounts' }, { key: 'cc', label: 'Cost Centres' }]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'pl' && pl.data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Stat label="Income" value={inr(pl.data.totalIncome)} />
            <Stat label="Expenses" value={inr(pl.data.totalExpenses)} />
            <Stat label={pl.data.netProfit >= 0 ? 'Net profit' : 'Net loss'} value={inr(Math.abs(pl.data.netProfit))} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Section title="Income" rows={pl.data.income} total={pl.data.totalIncome} />
            <Section title="Expenses" rows={pl.data.expenses} total={pl.data.totalExpenses} />
          </div>
        </>
      )}

      {tab === 'bs' && bs.data && (
        <>
          {Math.abs(bs.data.totalAssets - bs.data.totalLiabilitiesAndEquity) > 0.5 && <ErrorNote error="Balance sheet does not tally. Check opening balances." />}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Section title={`Assets as on ${to}`} rows={bs.data.assets} total={bs.data.totalAssets} />
            <div className="space-y-4">
              <Section title="Liabilities" rows={bs.data.liabilities} total={bs.data.liabilities.reduce((s: number, r: any) => s + r.amount, 0)} />
              <Section title="Capital & reserves" rows={bs.data.equity} total={bs.data.equity.reduce((s: number, r: any) => s + r.amount, 0)} />
            </div>
          </div>
        </>
      )}

      {tab === 'tb' && tb.data && (
        <Card>
          <DataTable<any>
            rows={[...tb.data.rows.map((r: any) => ({ ...r, id: r.code })), { id: 'total', code: '', name: 'Total', debit: tb.data.totalDebit, credit: tb.data.totalCredit }]}
            columns={[
              { header: 'Code', render: r => <span className="font-mono">{r.code}</span> },
              { header: 'Account', render: r => (r.id === 'total' ? <b>{r.name}</b> : r.name) },
              { header: 'Type', render: r => r.type ?? '' },
              { header: 'Debit', align: 'right', render: r => (r.debit ? inr(r.debit) : '') },
              { header: 'Credit', align: 'right', render: r => (r.credit ? inr(r.credit) : '') },
            ]}
          />
        </Card>
      )}

      {tab === 'jv' && (
        <Card>
          <DataTable<any>
            rows={journals.data ?? []}
            columns={[
              { header: 'Voucher', render: r => <span className="font-mono">{r.voucherCode}</span> },
              { header: 'Date', render: r => r.date },
              { header: 'Type', render: r => <Badge value={r.voucherType} tone={r.voucherType === 'MANUAL' ? 'amber' : 'blue'} /> },
              { header: 'Narration', render: r => r.narration },
              {
                header: 'Entries',
                render: r => (
                  <div className="text-xs space-y-0.5">
                    {r.lines.map((l: any) => (
                      <div key={l.id} className={l.credit ? 'pl-4 text-slate-400' : 'text-slate-200'}>
                        {l.credit ? 'To ' : ''}{l.accountName} {inr(l.debit || l.credit)}
                      </div>
                    ))}
                  </div>
                ),
              },
            ]}
            empty="No vouchers in this period."
          />
        </Card>
      )}

      {tab === 'coa' && (
        <Card actions={<Button variant="secondary" icon={Plus} onClick={() => setAcct({ code: '', name: '', type: 'EXPENSE', group: '' })}>Add account</Button>}>
          <DataTable<any>
            rows={accounts.data ?? []}
            columns={[
              { header: 'Code', render: r => <span className="font-mono">{r.code}</span> },
              { header: 'Account', render: r => <>{r.name} {r.isSystem && <span className="text-[10px] text-slate-500 ml-1">system</span>}</> },
              { header: 'Type', render: r => r.type },
              { header: 'Group', render: r => r.group },
              { header: 'Balance', align: 'right', render: r => (r.balance ? `${inr(Math.abs(r.balance))} ${r.balance > 0 ? 'Dr' : 'Cr'}` : '') },
            ]}
          />
        </Card>
      )}

      {tab === 'cc' && (
        <Card actions={<Button variant="secondary" icon={Plus} onClick={() => setCc({ code: '', name: '' })}>Add cost centre</Button>}>
          <DataTable<any> rows={ccs.data ?? []} columns={[{ header: 'Code', render: r => <span className="font-mono">{r.code}</span> }, { header: 'Name', render: r => r.name }]} />
        </Card>
      )}

      <Modal open={!!jv} title="Journal voucher" onClose={() => setJv(null)} wide>
        {jv && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <Field label="Date"><Input type="date" value={jv.date} onChange={e => setJv({ ...jv, date: e.target.value })} /></Field>
              <Field label="Narration"><Input value={jv.narration} onChange={e => setJv({ ...jv, narration: e.target.value })} /></Field>
              <Field label="GST adjustment"><Select value={jv.gstAdjustment} placeholder="Not a GST adjustment" options={['ITC_REVERSAL', 'ITC_RECLAIM', 'RCM_LIABILITY', 'TDS_TCS', 'OTHERS'].map(v => ({ value: v, label: v.replace(/_/g, ' ') }))} onChange={e => setJv({ ...jv, gstAdjustment: e.target.value })} /></Field>
            </div>
            {jv.lines.map((l: any, i: number) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-5"><Select value={l.accountId} placeholder="Account" options={acctOpts} onChange={e => setLine(i, { accountId: e.target.value })} /></div>
                <Input className="col-span-2" type="number" placeholder="Debit" value={l.debit || ''} onChange={e => setLine(i, { debit: e.target.value, credit: 0 })} />
                <Input className="col-span-2" type="number" placeholder="Credit" value={l.credit || ''} onChange={e => setLine(i, { credit: e.target.value, debit: 0 })} />
                <div className="col-span-2"><Select value={l.costCentreId} placeholder="Cost centre" options={(ccs.data ?? []).map(c => ({ value: c.id, label: c.code }))} onChange={e => setLine(i, { costCentreId: e.target.value })} /></div>
                <button className="col-span-1 text-slate-500 hover:text-red-600" onClick={() => setJv({ ...jv, lines: jv.lines.filter((_: any, j: number) => j !== i) })} disabled={jv.lines.length <= 2}><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <div className="flex justify-between items-center">
              <Button variant="ghost" icon={Plus} onClick={() => setJv({ ...jv, lines: [...jv.lines, { accountId: '', debit: 0, credit: 0, costCentreId: '' }] })}>Add line</Button>
              <span className={`text-sm ${Math.abs(dr - cr) < 0.005 && dr > 0 ? 'text-emerald-600' : 'text-amber-600'}`}>Debit {inr(dr)} · Credit {inr(cr)}{Math.abs(dr - cr) >= 0.005 ? ` · difference ${inr(Math.abs(dr - cr))}` : ''}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setJv(null)}>Cancel</Button>
              <Button
                disabled={Math.abs(dr - cr) >= 0.005 || dr === 0 || !jv.narration}
                onClick={() =>
                  save(
                    () => http.post('/accounting/journals', { date: jv.date, narration: jv.narration, gstAdjustment: jv.gstAdjustment || undefined, lines: jv.lines.filter((l: any) => l.accountId).map((l: any) => ({ accountId: l.accountId, debit: Number(l.debit || 0), credit: Number(l.credit || 0), costCentreId: l.costCentreId || undefined })) }),
                    'Voucher posted',
                    () => setJv(null),
                  )
                }
              >
                Post voucher
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!acct} title="New ledger account" onClose={() => setAcct(null)}>
        {acct && (
          <div className="space-y-4">
            <Field label="Code" hint="1xxx assets, 2xxx liabilities, 3xxx capital, 4xxx income, 5xxx-6xxx expenses"><Input value={acct.code} onChange={e => setAcct({ ...acct, code: e.target.value })} /></Field>
            <Field label="Name"><Input value={acct.name} onChange={e => setAcct({ ...acct, name: e.target.value })} /></Field>
            <Field label="Type"><Select value={acct.type} options={['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'].map(v => ({ value: v, label: v }))} onChange={e => setAcct({ ...acct, type: e.target.value })} /></Field>
            <Field label="Group"><Input value={acct.group} onChange={e => setAcct({ ...acct, group: e.target.value })} placeholder="e.g. Indirect Expenses" /></Field>
            <div className="flex justify-end"><Button onClick={() => save(() => http.post('/accounting/accounts', acct), 'Account created', () => setAcct(null))}>Create</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!cc} title="New cost centre" onClose={() => setCc(null)}>
        {cc && (
          <div className="space-y-4">
            <Field label="Code"><Input value={cc.code} onChange={e => setCc({ ...cc, code: e.target.value })} /></Field>
            <Field label="Name"><Input value={cc.name} onChange={e => setCc({ ...cc, name: e.target.value })} /></Field>
            <div className="flex justify-end"><Button onClick={() => save(() => http.post('/accounting/cost-centres', cc), 'Cost centre created', () => setCc(null))}>Create</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
};
