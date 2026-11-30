import { useState } from 'react';
import { api, useAct, useFetch } from '../../api.js';
import { Alert, DAYS, Modal, rupiah } from '../../components/ui.jsx';
import { ResetModal } from './shared.jsx';

function DoctorForm({ doctor, polis, onClose, onDone }) {
  const [f, setF] = useState({
    name: doctor?.name || '', email: '', phone: doctor?.phone || '', password: '',
    poliId: doctor ? String(doctor.poliId) : '', fee: doctor ? String(doctor.fee) : '', bio: doctor?.bio || '',
  });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try {
      const body = { name: f.name, phone: f.phone, poliId: Number(f.poliId), fee: Number(f.fee), bio: f.bio };
      if (doctor) await api(`/admin/doctors/${doctor.id}`, { method: 'PATCH', body });
      else await api('/admin/doctors', { method: 'POST', body: { ...body, email: f.email, password: f.password } });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Modal title={doctor ? 'Ubah dokter' : 'Dokter baru'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Nama (termasuk gelar)<input value={f.name} onChange={set('name')} required /></label>
        {!doctor && <label>Email login<input type="email" value={f.email} onChange={set('email')} required /></label>}
        {!doctor && <label>Password sementara<input value={f.password} onChange={set('password')} required minLength="8" /></label>}
        <label>Telepon<input value={f.phone} onChange={set('phone')} /></label>
        <div className="row">
          <label>Poli
            <select value={f.poliId} onChange={set('poliId')} required>
              <option value="">Pilih poli</option>
              {polis.filter((p) => p.isActive || String(p.id) === f.poliId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>Biaya konsultasi<input type="number" min="0" value={f.fee} onChange={set('fee')} required /></label>
        </div>
        <label>Profil singkat<textarea rows="2" value={f.bio} onChange={set('bio')} /></label>
        <Alert>{error}</Alert>
        <button className="btn">Simpan</button>
      </form>
    </Modal>
  );
}

function ScheduleModal({ doctor, onClose }) {
  const { data, error, reload } = useFetch(`/admin/doctors/${doctor.id}/schedules`);
  const [err, act] = useAct(reload);
  const [f, setF] = useState({ dayOfWeek: '1', startTime: '08:00', endTime: '12:00', slotMinutes: '30' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title={`Jadwal ${doctor.name}`} onClose={onClose}>
      <Alert>{err || error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Hari</th><th>Jam</th><th>Slot</th><th></th></tr></thead>
          <tbody>
            {(data || []).map((s) => (
              <tr key={s.id} style={s.isActive ? undefined : { opacity: 0.5 }}>
                <td>{DAYS[s.dayOfWeek]}</td><td>{s.startTime}-{s.endTime}</td><td>{s.slotMinutes} mnt</td>
                <td className="actions">
                  <button className="btn ghost small" onClick={() => act(() => api(`/admin/schedules/${s.id}`, { method: 'PATCH', body: { isActive: !s.isActive } }))}>{s.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button>
                  <button className="btn danger small" onClick={() => window.confirm('Hapus jadwal ini?') && act(() => api(`/admin/schedules/${s.id}`, { method: 'DELETE' }))}>Hapus</button>
                </td>
              </tr>
            ))}
            {data && !data.length && <tr><td colSpan="4" className="muted center">Belum ada jadwal.</td></tr>}
          </tbody>
        </table>
      </div>
      <form className="form" onSubmit={(e) => { e.preventDefault(); act(() => api(`/admin/doctors/${doctor.id}/schedules`, { method: 'POST', body: { dayOfWeek: Number(f.dayOfWeek), startTime: f.startTime, endTime: f.endTime, slotMinutes: Number(f.slotMinutes) } })); }}>
        <strong>Tambah jadwal</strong>
        <div className="inline">
          <label>Hari<select value={f.dayOfWeek} onChange={set('dayOfWeek')}>{DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}</select></label>
          <label>Mulai<input type="time" value={f.startTime} onChange={set('startTime')} required /></label>
          <label>Selesai<input type="time" value={f.endTime} onChange={set('endTime')} required /></label>
          <label>Slot (menit)<input type="number" min="10" max="120" value={f.slotMinutes} onChange={set('slotMinutes')} required /></label>
        </div>
        <button className="btn small">Tambah</button>
      </form>
    </Modal>
  );
}

export default function AdminDoctors() {
  const docs = useFetch('/admin/doctors');
  const polis = useFetch('/admin/polis');
  const [err, act] = useAct(docs.reload);
  const [form, setForm] = useState(null);
  const [sched, setSched] = useState(null);
  const [reset, setReset] = useState(null);
  return (
    <div className="card">
      <div className="card-head"><h3>Kelola dokter</h3><button className="btn small" onClick={() => setForm({})}>+ Dokter</button></div>
      <Alert>{err || docs.error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Dokter</th><th>Poli</th><th>Biaya</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {(docs.data || []).map((d) => (
              <tr key={d.id} style={d.isActive ? undefined : { opacity: 0.55 }}>
                <td>{d.name}<br /><span className="muted">{d.email}</span></td>
                <td>{d.poli}</td><td>{rupiah(d.fee)}</td>
                <td>{d.isActive ? <span className="badge ok">Aktif</span> : <span className="badge muted">Nonaktif</span>}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => setSched(d)}>Jadwal</button>
                  <button className="btn ghost small" onClick={() => setForm(d)}>Ubah</button>
                  <button className="btn ghost small" onClick={() => setReset({ id: d.userId, name: d.name })}>Reset password</button>
                  <button className="btn ghost small" onClick={() => act(() => api(`/admin/doctors/${d.id}`, { method: 'PATCH', body: { isActive: !d.isActive } }))}>{d.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && <DoctorForm doctor={form.id ? form : null} polis={polis.data || []} onClose={() => setForm(null)} onDone={docs.reload} />}
      {sched && <ScheduleModal doctor={sched} onClose={() => setSched(null)} />}
      {reset && <ResetModal user={reset} onClose={() => setReset(null)} />}
    </div>
  );
}
