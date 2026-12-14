import React, { useMemo, useState } from 'react';
import { ShieldCheck, UserPlus, KeyRound } from 'lucide-react';
import { http } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, DataTable, ErrorNote, Field, Input, Modal, PageHeader, Select, Stat, Tabs, useLoad } from '../../components/ui/kit';

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin', SALES_EXEC: 'Sales Executive', SALES_MGR: 'Sales Manager', INVENTORY_MGR: 'Inventory Manager', WAREHOUSE_MGR: 'Warehouse Manager',
  PURCHASE_MGR: 'Purchase Manager', FINANCE: 'Finance', APPROVER: 'Approver', PRODUCTION_MGR: 'Production Manager', SERVICE_MGR: 'Service Manager', HR_MGR: 'HR Manager',
};
const roleName = (r: string) => ROLE_LABEL[r] ?? r;
const genPassword = () => {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), n => c[n % c.length]).join('') + '@1';
};

export const UsersPage: React.FC = () => {
  const { showToast, currentUser } = useApp();
  const [tab, setTab] = useState('users');
  const users = useLoad(() => http.get<any[]>('/users?all=1'));
  const roles = useLoad(() => http.get<{ role: string; permissions: string[] }[]>('/roles'));
  const [form, setForm] = useState<any>(null);
  const [reset, setReset] = useState<any>(null);
  const [approve, setApprove] = useState<any>(null);
  const [q, setQ] = useState('');

  const rows = useMemo(() => (users.data ?? [])
    .filter(u => !q || `${u.name} ${u.email} ${u.role} ${u.department}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(!!b.pendingApproval) - Number(!!a.pendingApproval)), [users.data, q]);
  const pendingCount = (users.data ?? []).filter(u => u.pendingApproval).length;
  const roleOpts = (roles.data ?? []).map(r => ({ value: r.role, label: roleName(r.role) }));

  const save = async () => {
    try {
      if (form.id) {
        await http.put(`/users/${form.id}`, { name: form.name, email: form.email, role: form.role, department: form.department });
        showToast('success', 'User updated', form.email);
      } else {
        await http.post('/users', form);
        showToast('success', 'User created', `${form.email} can now sign in with the password you set`);
      }
      setForm(null);
      users.reload();
    } catch (e: any) {
      showToast('error', 'Could not save user', e.message);
    }
  };
  const toggle = async (u: any) => {
    try {
      await http.put(`/users/${u.id}`, { isActive: !u.isActive });
      showToast('success', u.isActive ? 'User deactivated' : 'User reactivated', u.email);
      users.reload();
    } catch (e: any) {
      showToast('error', 'Could not change status', e.message);
    }
  };
  const doApprove = async (ok: boolean) => {
    try {
      await http.put(`/users/${approve.id}`, ok ? { isActive: true, role: approve.role } : { isActive: false });
      showToast('success', ok ? 'Account approved' : 'Sign-up rejected', ok ? `${approve.email} can now sign in as ${roleName(approve.role)}` : approve.email);
      setApprove(null);
      users.reload();
    } catch (e: any) {
      showToast('error', 'Could not update the account', e.message);
    }
  };
  const doReset = async () => {
    try {
      await http.put(`/users/${reset.id}`, { password: reset.password });
      showToast('success', 'Password reset', `Share the new password with ${reset.name} securely`);
      setReset(null);
    } catch (e: any) {
      showToast('error', 'Could not reset password', e.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Users & Roles"
        subtitle="Create sign-in accounts for your team, choose what each person can do with a role, reset passwords and deactivate people who leave."
        icon={ShieldCheck}
        actions={<Button icon={UserPlus} onClick={() => setForm({ name: '', email: '', role: 'SALES_EXEC', department: '', password: genPassword() })}>Add user</Button>}
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Stat label="Active users" value={(users.data ?? []).filter(u => u.isActive).length} />
        <Stat label="Waiting for approval" value={pendingCount} />
        <Stat label="Deactivated" value={(users.data ?? []).filter(u => !u.isActive && !u.pendingApproval).length} />
      </div>
      {pendingCount > 0 && (
        <div className="flex items-center gap-2 text-[13px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
          {pendingCount} new sign-up{pendingCount === 1 ? ' is' : 's are'} waiting for you to approve. Choose a role for each person, then approve.
        </div>
      )}
      <ErrorNote error={users.error || roles.error} />
      <Tabs tabs={[{ key: 'users', label: 'Users' }, { key: 'roles', label: 'Roles & permissions' }]} active={tab} onChange={setTab} />
      {tab === 'users' && (
        <Card actions={<Input placeholder="Search name, email or role" value={q} onChange={e => setQ(e.target.value)} className="w-64" />} title={`${rows.length} user${rows.length === 1 ? '' : 's'}`}>
          <DataTable<any>
            rows={rows}
            columns={[
              {
                header: 'User',
                render: u => (
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 text-[12px] font-semibold flex items-center justify-center shrink-0">{u.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}</span>
                    <div>
                      <div className="font-medium text-slate-100">{u.name}{u.id === currentUser.id && <span className="ml-1.5 text-[11px] text-slate-400">(you)</span>}</div>
                      <div className="text-[12px] text-slate-400">{u.email}</div>
                    </div>
                  </div>
                ),
              },
              { header: 'Role', render: u => roleName(u.role) },
              { header: 'Department', render: u => u.department || '—' },
              { header: 'Status', render: u => u.pendingApproval ? <Badge value="PENDING APPROVAL" tone="amber" /> : <Badge value={u.isActive ? 'ACTIVE' : 'DEACTIVATED'} tone={u.isActive ? 'green' : 'slate'} /> },
              {
                header: '',
                align: 'right',
                render: u => (
                  u.pendingApproval ? (
                  <div className="flex justify-end gap-1">
                    <Button onClick={() => setApprove({ ...u })}>Review sign-up</Button>
                  </div>
                  ) : (
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" onClick={() => setForm({ ...u })}>Edit</Button>
                    <Button variant="ghost" icon={KeyRound} onClick={() => setReset({ ...u, password: genPassword() })}>Reset password</Button>
                    {u.id !== currentUser.id && <Button variant="ghost" className={u.isActive ? '!text-red-600 hover:!bg-red-50' : ''} onClick={() => toggle(u)}>{u.isActive ? 'Deactivate' : 'Reactivate'}</Button>}
                  </div>
                  )
                ),
              },
            ]}
          />
        </Card>
      )}
      {tab === 'roles' && (
        <Card>
          <DataTable<any>
            rows={(roles.data ?? []).map(r => ({ ...r, id: r.role }))}
            columns={[
              { header: 'Role', render: r => <span className="font-medium text-slate-100">{roleName(r.role)}</span> },
              { header: 'Users', align: 'right', render: r => (users.data ?? []).filter(u => u.role === r.role && u.isActive).length },
              { header: 'Can do', render: r => <div className="flex flex-wrap gap-1">{r.permissions.map((p: string) => <Badge key={p} value={p.replace(':', ' ')} tone={p.endsWith(':read') ? 'slate' : 'blue'} />)}</div> },
            ]}
          />
        </Card>
      )}

      <Modal open={!!approve} title={approve ? `Approve ${approve.name}` : ''} onClose={() => setApprove(null)}>
        {approve && (
          <div className="space-y-4">
            <p className="text-[13.5px] text-slate-300">
              <span className="font-medium text-slate-100">{approve.email}</span> signed up{approve.department ? <> from <span className="font-medium text-slate-100">{approve.department}</span></> : null}. Choose what they can do, then approve.
            </p>
            <Field label="Role">
              <Select value={approve.role} onChange={e => setApprove({ ...approve, role: e.target.value })} options={roleOpts} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" className="!text-red-600 hover:!bg-red-50" onClick={() => doApprove(false)}>Reject</Button>
              <Button onClick={() => doApprove(true)}>Approve</Button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!form} title={form?.id ? `Edit ${form.name}` : 'Add user'} onClose={() => setForm(null)}>
        {form && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Full name"><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Work email" hint="Used to sign in"><Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label="Role"><Select value={form.role} options={roleOpts} onChange={e => setForm({ ...form, role: e.target.value })} disabled={form.id === currentUser.id} /></Field>
              <Field label="Department"><Input value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} /></Field>
            </div>
            {!form.id && <Field label="Temporary password" hint="At least 8 characters. Share it securely; they can change it after signing in."><Input value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></Field>}
            {form.role && roles.data && <p className="text-[12px] text-slate-400">This role can: {roles.data.find(r => r.role === form.role)?.permissions.filter(p => !p.endsWith(':read')).map(p => p.replace(':', ' ')).join(', ') || 'view only'}.</p>}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save} disabled={!form.name || !form.email || (!form.id && (form.password ?? '').length < 8)}>{form.id ? 'Save changes' : 'Create user'}</Button></div>
          </div>
        )}
      </Modal>
      <Modal open={!!reset} title={`Reset password for ${reset?.name ?? ''}`} onClose={() => setReset(null)}>
        {reset && (
          <div className="space-y-4">
            <Field label="New password" hint="At least 8 characters"><Input value={reset.password} onChange={e => setReset({ ...reset, password: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setReset(null)}>Cancel</Button><Button onClick={doReset} disabled={reset.password.length < 8}>Reset password</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
};
