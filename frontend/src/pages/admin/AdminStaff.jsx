import { useState } from 'react';
import { api, useAct, useFetch } from '../../api.js';
import { Alert, Modal } from '../../components/ui.jsx';
import { useAuth } from '../../context.jsx';
import { ResetModal } from './shared.jsx';

const ROLE = { ADMIN: 'Admin', PHARMACIST: 'Apoteker' };

function StaffForm({ onClose, onDone }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', role: 'PHARMACIST' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/admin/staff', { method: 'POST', body: f });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Modal title="Akun staf baru" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Peran<select value={f.role} onChange={set('role')}><option value="PHARMACIST">Apoteker</option><option value="ADMIN">Admin</option></select></label>
        <label>Nama<input value={f.name} onChange={set('name')} required /></label>
        <label>Email login<input type="email" value={f.email} onChange={set('email')} required /></label>
        <label>Telepon<input value={f.phone} onChange={set('phone')} /></label>
        <label>Password sementara<input value={f.password} onChange={set('password')} required minLength="8" /></label>
        <Alert>{error}</Alert>
        <button className="btn">Buat akun</button>
      </form>
    </Modal>
  );
}

export default function AdminStaff() {
  const { user } = useAuth();
  const staff = useFetch('/admin/staff');
  const [err, act] = useAct(staff.reload);
  const [form, setForm] = useState(false);
  const [reset, setReset] = useState(null);
  return (
    <div className="card">
      <div className="card-head"><h3>Akun staf (admin dan apoteker)</h3><button className="btn small" onClick={() => setForm(true)}>+ Akun</button></div>
      <Alert>{err || staff.error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nama</th><th>Peran</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {(staff.data || []).map((u) => (
              <tr key={u.id} style={u.isActive ? undefined : { opacity: 0.55 }}>
                <td>{u.name}<br /><span className="muted">{u.email}</span></td>
                <td>{ROLE[u.role]}</td>
                <td>{u.isActive ? <span className="badge ok">Aktif</span> : <span className="badge muted">Nonaktif</span>}</td>
                <td className="actions">
                  <button className="btn ghost small" onClick={() => setReset(u)}>Reset password</button>
                  {u.id !== user.id && <button className="btn ghost small" onClick={() => act(() => api(`/admin/staff/${u.id}`, { method: 'PATCH', body: { isActive: !u.isActive } }))}>{u.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && <StaffForm onClose={() => setForm(false)} onDone={staff.reload} />}
      {reset && <ResetModal user={reset} onClose={() => setReset(null)} />}
    </div>
  );
}
