import React, { useEffect, useState } from 'react';
import { UserCog, Plus, FileText } from 'lucide-react';
import { http, downloadFile } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Stat, Tabs, inr, useLoad } from '../../components/ui/kit';

const ATT = ['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'];
const attTone: Record<string, string> = { PRESENT: 'text-emerald-600', ABSENT: 'text-red-600', HALF_DAY: 'text-amber-600', LEAVE: 'text-blue-600', HOLIDAY: 'text-slate-400', WEEKLY_OFF: 'text-slate-500' };
const nice = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
const thisMonth = () => new Date().toISOString().slice(0, 7);
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); };
const blankEmp = { name: '', email: '', phone: '', department: '', designation: '', dateOfJoining: new Date().toISOString().slice(0, 10), pan: '', uan: '', bankAccount: '', ifsc: '', basic: 0, hra: 0, allowances: 0, pfApplicable: true, esiApplicable: true, professionalTax: 200, monthlyTds: 0 };

export const HrPage: React.FC = () => {
  const { showToast, can } = useApp();
  const [tab, setTab] = useState('emp');
  const emps = useLoad(() => http.get<any[]>('/hr/employees'));
  const leaves = useLoad(() => http.get<any[]>('/hr/leaves'));
  const runs = useLoad(() => http.get<any[]>('/hr/payroll'));
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const att = useLoad(() => http.get<any[]>(`/hr/attendance?month=${attDate.slice(0, 7)}`), [attDate.slice(0, 7)]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [emp, setEmp] = useState<any>(null);
  const [lv, setLv] = useState<any>(null);
  const [month, setMonth] = useState(lastMonth());
  const [run, setRun] = useState<any>(null);
  const hrWrite = can('hr:write');

  useEffect(() => {
    const m: Record<string, string> = {};
    (emps.data ?? []).filter(e => e.status !== 'EXITED').forEach(e => { m[e.id] = att.data?.find(a => a.employeeId === e.id && a.date === attDate)?.status ?? 'PRESENT'; });
    setMarks(m);
  }, [emps.data, att.data, attDate]);

  const go = async (fn: () => Promise<any>, ok: string, after?: (r: any) => void) => {
    try { const r = await fn(); showToast('success', ok, ''); after?.(r); emps.reload(); leaves.reload(); runs.reload(); att.reload(); } catch (e: any) { showToast('error', 'Could not save', e.message); }
  };
  const empName = (id: string) => emps.data?.find(e => e.id === id)?.name ?? '';
  const active = (emps.data ?? []).filter(e => e.status !== 'EXITED');
  const ctc = active.reduce((s, e) => s + e.basic + e.hra + e.allowances, 0);

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="HR & Payroll" subtitle="Employee master, daily attendance, leave with balances, and monthly payroll with PF, ESI, PT and TDS posted to the books." icon={UserCog}
        actions={hrWrite && <><Button icon={Plus} onClick={() => setEmp({ ...blankEmp })}>Add employee</Button><Button variant="secondary" onClick={() => setLv({ employeeId: '', leaveType: 'CL', fromDate: '', toDate: '', halfDay: false, reason: '' })}>Apply leave</Button></>} />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Stat label="Employees" value={active.length} />
        <Stat label="Monthly gross salary" value={inr(ctc)} />
        <Stat label="Leave requests pending" value={(leaves.data ?? []).filter(l => l.status === 'PENDING').length} />
        <Stat label="Last payroll" value={runs.data?.[0] ? `${runs.data[0].month} · ${nice(runs.data[0].status)}` : '—'} />
      </div>
      <ErrorNote error={emps.error} />
      <Tabs tabs={[{ key: 'emp', label: 'Employees' }, { key: 'att', label: 'Attendance' }, { key: 'leave', label: 'Leave' }, { key: 'pay', label: 'Payroll' }]} active={tab} onChange={setTab} />

      {tab === 'emp' && (
        <Card>
          <DataTable<any> rows={emps.data ?? []} onRowClick={r => hrWrite && setEmp({ ...r })} columns={[
            { header: 'Code', render: r => <span className="font-mono">{r.employeeCode}</span> },
            { header: 'Name', render: r => r.name },
            { header: 'Department', render: r => r.department },
            { header: 'Designation', render: r => r.designation },
            { header: 'Joined', render: r => r.dateOfJoining },
            { header: 'Gross / month', align: 'right', render: r => inr(r.basic + r.hra + r.allowances) },
            { header: 'Status', render: r => <Badge value={r.status} tone={r.status === 'ACTIVE' ? 'green' : 'slate'} /> },
          ]} empty="No employees yet." />
        </Card>
      )}

      {tab === 'att' && (
        <Card actions={hrWrite && <Button onClick={() => go(() => http.post('/hr/attendance', { date: attDate, entries: Object.entries(marks).map(([employeeId, status]) => ({ employeeId, status })) }), `Attendance saved for ${attDate}`)}>Save attendance</Button>}>
          <div className="flex items-end gap-4 mb-4"><Field label="Date"><Input type="date" value={attDate} onChange={e => setAttDate(e.target.value)} /></Field><p className="text-xs text-slate-500 pb-2">Days you don't mark count as present in payroll. Approved leave is filled in automatically.</p></div>
          <div className="space-y-1">
            {active.map(e => (
              <div key={e.id} className="flex items-center justify-between border-b border-slate-800/60 py-1.5">
                <span className="text-sm text-slate-200">{e.name} <span className="text-slate-500 text-xs">{e.employeeCode}</span></span>
                <div className="flex gap-1">
                  {ATT.map(s => (
                    <button key={s} disabled={!hrWrite} onClick={() => setMarks({ ...marks, [e.id]: s })} className={`px-2 py-1 rounded text-[11px] border ${marks[e.id] === s ? `border-current ${attTone[s]} bg-slate-800` : 'border-slate-800 text-slate-500 hover:text-slate-300'}`}>{nice(s)}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'leave' && (
        <Card>
          <DataTable<any> rows={leaves.data ?? []} columns={[
            { header: 'Employee', render: r => r.employeeName },
            { header: 'Type', render: r => r.leaveType },
            { header: 'From', render: r => r.fromDate },
            { header: 'To', render: r => r.toDate },
            { header: 'Days', align: 'right', render: r => r.days },
            { header: 'Reason', render: r => r.reason },
            { header: 'Status', render: r => <Badge value={r.status} tone={r.status === 'APPROVED' ? 'green' : r.status === 'REJECTED' ? 'red' : 'amber'} /> },
            { header: '', render: r => r.status === 'PENDING' && hrWrite ? <div className="flex gap-1"><Button variant="ghost" onClick={() => go(() => http.post(`/hr/leaves/${r.id}/action`, { approve: true }), 'Leave approved')}>Approve</Button><Button variant="ghost" onClick={() => go(() => http.post(`/hr/leaves/${r.id}/action`, { approve: false }), 'Leave rejected')}>Reject</Button></div> : null },
          ]} empty="No leave requests." />
        </Card>
      )}

      {tab === 'pay' && (
        <>
          {hrWrite && (
            <Card>
              <div className="flex items-end gap-3">
                <Field label="Month"><Input type="month" value={month} onChange={e => setMonth(e.target.value)} max={thisMonth()} /></Field>
                <Button onClick={() => go(() => http.post('/hr/payroll', { month }), `Payroll processed for ${month}`, r => setRun(r))}>Process payroll</Button>
                <p className="text-xs text-slate-500 pb-2">Re-processing a draft recalculates it. PF 12% of basic (capped at ₹15,000), ESI 0.75%/3.25% up to ₹21,000 gross.</p>
              </div>
            </Card>
          )}
          <Card>
            <DataTable<any> rows={runs.data ?? []} onRowClick={r => setRun(r)} columns={[
              { header: 'Run', render: r => <span className="font-mono">{r.runCode}</span> },
              { header: 'Month', render: r => r.month },
              { header: 'Employees', align: 'right', render: r => r.payslips.length },
              { header: 'Gross', align: 'right', render: r => inr(r.totalGross) },
              { header: 'Deductions', align: 'right', render: r => inr(r.totalDeductions) },
              { header: 'Net pay', align: 'right', render: r => inr(r.totalNet) },
              { header: 'Cost to company', align: 'right', render: r => inr(r.employerCost) },
              { header: 'Status', render: r => <Badge value={r.status} tone={r.status === 'PAID' ? 'green' : r.status === 'APPROVED' ? 'blue' : 'amber'} /> },
            ]} empty="No payroll runs yet." />
          </Card>
        </>
      )}

      <Modal open={!!emp} title={emp?.id ? `Edit ${emp.employeeCode}` : 'Add employee'} onClose={() => setEmp(null)} wide>
        {emp && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              {([['name', 'Full name'], ['email', 'Email'], ['phone', 'Phone'], ['department', 'Department'], ['designation', 'Designation'], ['pan', 'PAN'], ['uan', 'UAN (PF)'], ['bankAccount', 'Bank account'], ['ifsc', 'IFSC']] as [string, string][]).map(([k, l]) => (
                <Field key={k} label={l}><Input value={emp[k] ?? ''} onChange={e => setEmp({ ...emp, [k]: e.target.value })} /></Field>
              ))}
              <Field label="Date of joining"><Input type="date" value={emp.dateOfJoining} onChange={e => setEmp({ ...emp, dateOfJoining: e.target.value })} /></Field>
              <Field label="Date of leaving"><Input type="date" value={emp.dateOfLeaving ?? ''} onChange={e => setEmp({ ...emp, dateOfLeaving: e.target.value || null, status: e.target.value ? 'EXITED' : 'ACTIVE' })} /></Field>
            </div>
            <div className="grid grid-cols-5 gap-4">
              {([['basic', 'Basic / month'], ['hra', 'HRA'], ['allowances', 'Other allowances'], ['professionalTax', 'Professional tax'], ['monthlyTds', 'TDS / month']] as [string, string][]).map(([k, l]) => (
                <Field key={k} label={l}><Input type="number" value={emp[k]} onChange={e => setEmp({ ...emp, [k]: e.target.value })} /></Field>
              ))}
            </div>
            <div className="flex gap-6 text-sm text-slate-300">
              <label className="flex items-center gap-2"><input type="checkbox" checked={emp.pfApplicable} onChange={e => setEmp({ ...emp, pfApplicable: e.target.checked })} /> PF applicable</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={emp.esiApplicable} onChange={e => setEmp({ ...emp, esiApplicable: e.target.checked })} /> ESI applicable</label>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => {
                const { id, employeeCode, createdAt, userId, ...body } = emp;
                const payload = { ...body, basic: Number(body.basic), hra: Number(body.hra), allowances: Number(body.allowances), professionalTax: Number(body.professionalTax), monthlyTds: Number(body.monthlyTds) };
                go(() => (id ? http.put(`/hr/employees/${id}`, payload) : http.post('/hr/employees', payload)), id ? 'Employee updated' : 'Employee added', () => setEmp(null));
              }}>Save</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!lv} title="Apply leave" onClose={() => setLv(null)}>
        {lv && (
          <div className="space-y-4">
            <Field label="Employee"><Select value={lv.employeeId} placeholder="Choose employee" options={active.map(e => ({ value: e.id, label: e.name }))} onChange={e => setLv({ ...lv, employeeId: e.target.value })} /></Field>
            <LeaveBalance employeeId={lv.employeeId} />
            <Field label="Type"><Select value={lv.leaveType} options={[['CL', 'Casual leave'], ['SL', 'Sick leave'], ['EL', 'Earned leave'], ['LOP', 'Loss of pay']].map(([v, l]) => ({ value: v, label: l }))} onChange={e => setLv({ ...lv, leaveType: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="From"><Input type="date" value={lv.fromDate} onChange={e => setLv({ ...lv, fromDate: e.target.value, toDate: lv.toDate || e.target.value })} /></Field>
              <Field label="To"><Input type="date" value={lv.toDate} onChange={e => setLv({ ...lv, toDate: e.target.value })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={lv.halfDay} onChange={e => setLv({ ...lv, halfDay: e.target.checked, toDate: lv.fromDate })} /> Half day</label>
            <Field label="Reason"><Input value={lv.reason} onChange={e => setLv({ ...lv, reason: e.target.value })} /></Field>
            <div className="flex justify-end"><Button onClick={() => go(() => http.post('/hr/leaves', lv), 'Leave applied', () => setLv(null))}>Submit</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!run} title={run ? `Payroll ${run.month} · ${nice(run.status)}` : ''} onClose={() => setRun(null)} wide>
        {run && (
          <div className="space-y-4">
            <DataTable<any> rows={run.payslips} columns={[
              { header: 'Employee', render: r => `${r.employeeName} (${r.employeeCode})` },
              { header: 'Paid days', align: 'right', render: r => `${r.paidDays}/${r.daysInMonth}` },
              { header: 'Gross', align: 'right', render: r => inr(r.gross) },
              { header: 'PF', align: 'right', render: r => inr(r.pfEmployee) },
              { header: 'ESI', align: 'right', render: r => inr(r.esiEmployee) },
              { header: 'PT', align: 'right', render: r => inr(r.professionalTax) },
              { header: 'TDS', align: 'right', render: r => inr(r.tds) },
              { header: 'Net pay', align: 'right', render: r => <b>{inr(r.netPay)}</b> },
              { header: '', render: r => <Button variant="ghost" icon={FileText} onClick={() => downloadFile(`/hr/payslips/${r.id}/pdf`, `Payslip-${r.employeeCode}-${run.month}.pdf`, true)}>Payslip</Button> },
            ]} />
            <div className="flex justify-between items-center">
              <span className="text-sm text-slate-400">Net {inr(run.totalNet)} · employer cost {inr(run.employerCost)}</span>
              <div className="flex gap-2">
                {run.status === 'DRAFT' && (hrWrite || can('finance:write')) && <Button onClick={() => go(() => http.post(`/hr/payroll/${run.id}/approve`), 'Payroll approved and posted to accounts', r => setRun(r))}>Approve & post</Button>}
                {run.status === 'APPROVED' && can('finance:write') && <Button onClick={() => go(() => http.post(`/hr/payroll/${run.id}/paid`, {}), 'Salaries marked paid', r => setRun(r))}>Mark salaries paid</Button>}
              </div>
            </div>
            {run.status === 'DRAFT' && <p className="text-xs text-slate-500">Approval must be done by a different person from the one who processed the payroll.</p>}
          </div>
        )}
      </Modal>
    </div>
  );
};

const LeaveBalance: React.FC<{ employeeId: string }> = ({ employeeId }) => {
  const [b, setB] = useState<any[] | null>(null);
  useEffect(() => { setB(null); if (employeeId) http.get<any[]>(`/hr/employees/${employeeId}/leave-balance`).then(setB).catch(() => setB(null)); }, [employeeId]);
  if (!b) return null;
  return <div className="flex gap-3 text-xs text-slate-400">{b.map(x => <span key={x.leaveType}>{x.leaveType}: <b className="text-slate-200">{x.balance}</b> left</span>)}</div>;
};
