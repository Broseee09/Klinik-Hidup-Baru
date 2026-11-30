import { useEffect, useState } from 'react';
import { api, useFetch } from '../../api.js';
import { Alert } from '../../components/ui.jsx';
import { useAuth } from '../../context.jsx';

const EMPTY = { name: '', address: '', phone: '', logoUrl: '', bankName: '', bankAccount: '', qrisNote: '' };

export default function AdminSettings() {
  const { refreshClinic } = useAuth();
  const { data, error } = useFetch('/admin/settings');
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (data) setF(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, data[k] ?? ''])));
  }, [data]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api('/admin/settings', { method: 'PUT', body: f });
      await refreshClinic();
      setMsg('Pengaturan disimpan.');
    } catch (ex) {
      setErr(ex.message);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h3>Pengaturan klinik</h3>
      <form className="form" onSubmit={submit}>
        <label>Nama klinik<input value={f.name} onChange={set('name')} required /></label>
        <label>Alamat<input value={f.address} onChange={set('address')} required /></label>
        <label>Telepon<input value={f.phone} onChange={set('phone')} required /></label>
        <label>URL logo (opsional)<input value={f.logoUrl} onChange={set('logoUrl')} placeholder="https://..." /></label>
        <div className="row">
          <label>Nama bank<input value={f.bankName} onChange={set('bankName')} /></label>
          <label>Nomor rekening<input value={f.bankAccount} onChange={set('bankAccount')} /></label>
        </div>
        <label>Keterangan QRIS<input value={f.qrisNote} onChange={set('qrisNote')} /></label>
        <Alert>{err || error}</Alert>
        <Alert kind="ok">{msg}</Alert>
        <button className="btn">Simpan</button>
      </form>
    </div>
  );
}
