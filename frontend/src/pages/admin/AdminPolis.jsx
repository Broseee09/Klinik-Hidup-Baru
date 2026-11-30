import { useState } from 'react';
import { api, useAct, useFetch } from '../../api.js';
import { Alert, Modal } from '../../components/ui.jsx';

function PoliForm({ poli, onClose, onDone }) {
  const [f, setF] = useState({ name: poli?.name || '', description: poli?.description || '' });
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api(poli ? `/admin/polis/${poli.id}` : '/admin/polis', { method: poli ? 'PATCH' : 'POST', body: f });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Modal title={poli ? 'Ubah poli' : 'Poli baru'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Nama poli<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
        <label>Deskripsi<textarea rows="2" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <Alert>{error}</Alert>
        <button className="btn">Simpan</button>
      </form>
    </Modal>
  );
}

export default function AdminPolis() {
  const polis = useFetch('/admin/polis');
  const [err, act] = useAct(polis.reload);
  const [form, setForm] = useState(null);
  return (
    <div className="card">
      <div className="card-head"><h3>Kelola poli</h3><button className="btn small" onClick={() => setForm({})}>+ Poli</button></div>
      <Alert>{err || polis.error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Poli</th><th>Dokter</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {(polis.data || []).map((p) => (
              <tr key={p.id} style={p.isActive ? undefined : { opacity: 0.55 }}>
                <td>{p.name}<br /><span className="muted">{p.description}</span></td>
                <td>{p.doctors}</td>
                <td>{p.isActive ? <span className="badge ok">Aktif</span> : <span className="badge muted">Nonaktif</span>}</td>
                <td className="actions">
                  <button className="btn ghost small" onClick={() => setForm(p)}>Ubah</button>
                  <button className="btn ghost small" onClick={() => act(() => api(`/admin/polis/${p.id}`, { method: 'PATCH', body: { isActive: !p.isActive } }))}>{p.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && <PoliForm poli={form.id ? form : null} onClose={() => setForm(null)} onDone={polis.reload} />}
    </div>
  );
}
