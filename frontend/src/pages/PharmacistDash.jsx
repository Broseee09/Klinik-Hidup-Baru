import { useState } from 'react';
import { api, useAct, useFetch } from '../api.js';
import { Alert, Badge, Modal, Stat, Tabs, fmtDate, fmtTime, rupiah } from '../components/ui.jsx';

function MedicineForm({ med, onClose, onDone }) {
  const [f, setF] = useState({ name: med?.name || '', unit: med?.unit || '', price: med ? String(med.price) : '', minStock: med ? String(med.minStock) : '10' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try {
      const body = { name: f.name, unit: f.unit, price: Number(f.price), minStock: Number(f.minStock) };
      await api(med ? `/pharmacist/medicines/${med.id}` : '/pharmacist/medicines', { method: med ? 'PATCH' : 'POST', body });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Modal title={med ? 'Ubah obat' : 'Obat baru'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Nama obat<input value={f.name} onChange={set('name')} required /></label>
        <div className="row">
          <label>Satuan<input value={f.unit} onChange={set('unit')} placeholder="tablet, tube, botol" required /></label>
          <label>Harga per satuan<input type="number" min="0" value={f.price} onChange={set('price')} required /></label>
        </div>
        <label>Stok minimum (peringatan menipis)<input type="number" min="0" value={f.minStock} onChange={set('minStock')} required /></label>
        {med && <p className="hint">Harga baru tidak mengubah tagihan yang sudah dibuat.</p>}
        <Alert>{error}</Alert>
        <button className="btn">Simpan</button>
      </form>
    </Modal>
  );
}

function BatchModal({ med, onClose, onChanged }) {
  const { data, error, reload } = useFetch(`/pharmacist/medicines/${med.id}/batches`);
  const [err, act] = useAct(() => { reload(); onChanged(); });
  const [f, setF] = useState({ batchNumber: '', expiryDate: '', quantity: '' });
  const [adj, setAdj] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal title={`Stok ${med.name}`} onClose={onClose}>
      <Alert>{err || error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Batch</th><th>Kedaluwarsa</th><th>Jumlah</th><th></th></tr></thead>
          <tbody>
            {(data || []).map((b) => (
              <tr key={b.id}>
                <td>{b.batchNumber}</td>
                <td>{fmtDate(b.expiryDate)} {b.expired && <span className="badge bad">Kedaluwarsa</span>}</td>
                <td>{b.quantity}</td>
                <td><button className="btn ghost small" onClick={() => setAdj({ id: b.id, quantity: String(b.quantity), reason: '' })}>Koreksi</button></td>
              </tr>
            ))}
            {data && !data.length && <tr><td colSpan="4" className="muted center">Belum ada batch.</td></tr>}
          </tbody>
        </table>
      </div>

      {adj && (
        <form className="form card" onSubmit={(e) => { e.preventDefault(); act(async () => { await api(`/pharmacist/batches/${adj.id}`, { method: 'PATCH', body: { quantity: Number(adj.quantity), reason: adj.reason } }); setAdj(null); }); }}>
          <strong>Koreksi stok batch</strong>
          <div className="inline">
            <label>Jumlah sebenarnya<input type="number" min="0" value={adj.quantity} onChange={(e) => setAdj({ ...adj, quantity: e.target.value })} required /></label>
            <label>Alasan (wajib)<input value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="Hitung fisik, barang rusak" required minLength="3" /></label>
          </div>
          <div className="inline"><button className="btn small">Simpan koreksi</button><button type="button" className="btn ghost small" onClick={() => setAdj(null)}>Batal</button></div>
        </form>
      )}

      <form className="form" onSubmit={(e) => { e.preventDefault(); act(async () => { await api(`/pharmacist/medicines/${med.id}/batches`, { method: 'POST', body: { batchNumber: f.batchNumber, expiryDate: f.expiryDate, quantity: Number(f.quantity) } }); setF({ batchNumber: '', expiryDate: '', quantity: '' }); }); }}>
        <strong>Stok masuk (batch baru)</strong>
        <div className="inline">
          <label>No. batch<input value={f.batchNumber} onChange={set('batchNumber')} required /></label>
          <label>Kedaluwarsa<input type="date" value={f.expiryDate} onChange={set('expiryDate')} required /></label>
          <label>Jumlah<input type="number" min="1" value={f.quantity} onChange={set('quantity')} required /></label>
        </div>
        <button className="btn small">Tambah stok</button>
      </form>
    </Modal>
  );
}

function Prescriptions({ status, summary }) {
  const rx = useFetch(`/pharmacist/prescriptions?status=${status}`);
  const [err, act] = useAct(() => { rx.reload(); summary.reload(); });
  const done = status === 'DISPENSED';
  return (
    <div className="card">
      <h3>{done ? 'Riwayat penyerahan' : 'Resep siap diserahkan'}</h3>
      <Alert>{err || rx.error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>{done ? 'Diserahkan' : 'Tanggal'}</th><th>Pasien</th><th>Dokter</th><th>Obat</th>{!done && <th></th>}</tr></thead>
          <tbody>
            {(rx.data || []).map((r) => (
              <tr key={r.id}>
                <td>{done ? fmtTime(r.dispensedAt) : fmtDate(r.date)}</td><td>{r.patient}</td><td>{r.doctor}</td>
                <td>{r.items.map((i) => `${i.name} x${i.quantity}${i.instructions ? ` (${i.instructions})` : ''}`).join(', ')}</td>
                {!done && <td><button className="btn small" onClick={() => act(() => api(`/pharmacist/prescriptions/${r.id}/dispense`, { method: 'POST' }))}>Serahkan obat</button></td>}
              </tr>
            ))}
            {rx.data && !rx.data.length && <tr><td colSpan="5" className="muted center">Tidak ada data.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Medicines({ summary }) {
  const meds = useFetch('/pharmacist/medicines');
  const [err, act] = useAct(() => { meds.reload(); summary.reload(); });
  const [form, setForm] = useState(null);
  const [batch, setBatch] = useState(null);
  const refresh = () => { meds.reload(); summary.reload(); };
  return (
    <div className="card">
      <div className="card-head"><h3>Data obat dan stok</h3><button className="btn small" onClick={() => setForm({})}>+ Obat baru</button></div>
      <Alert>{err || meds.error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Obat</th><th>Harga</th><th>Stok</th><th>Kedaluwarsa terdekat</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {(meds.data || []).map((m) => (
              <tr key={m.id}>
                <td>{m.name}<br /><span className="muted">{m.unit}</span></td>
                <td>{rupiah(m.price)}</td>
                <td>{m.stock}<br /><span className="muted">min {m.minStock}</span>{m.expiredQty > 0 && <><br /><span className="badge bad">{m.expiredQty} kedaluwarsa</span></>}</td>
                <td>{m.nearestExpiry ? fmtDate(m.nearestExpiry) : '-'}</td>
                <td>{!m.isActive ? <span className="badge muted">Nonaktif</span> : m.lowStock ? <span className="badge warn">Menipis</span> : <span className="badge ok">Aman</span>}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => setBatch(m)}>Stok</button>
                  <button className="btn ghost small" onClick={() => setForm(m)}>Ubah</button>
                  <button className="btn ghost small" onClick={() => act(() => api(`/pharmacist/medicines/${m.id}`, { method: 'PATCH', body: { isActive: !m.isActive } }))}>{m.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && <MedicineForm med={form.id ? form : null} onClose={() => setForm(null)} onDone={refresh} />}
      {batch && <BatchModal med={batch} onClose={() => setBatch(null)} onChanged={refresh} />}
    </div>
  );
}

export default function PharmacistDash() {
  const summary = useFetch('/pharmacist/summary');
  const [tab, setTab] = useState('rx');
  const s = summary.data || {};
  return (
    <>
      <div className="stats">
        <Stat label="Resep siap diserahkan" value={s.readyPrescriptions} />
        <Stat label="Diserahkan hari ini" value={s.dispensedToday} />
        <Stat label="Stok menipis" value={s.lowStock} />
        <Stat label="Segera kedaluwarsa (90 hari)" value={s.expiringSoon} />
        <Stat label="Obat kedaluwarsa masih ada stok" value={s.expiredWithStock} />
      </div>
      <Tabs tabs={[['rx', 'Resep masuk'], ['history', 'Riwayat'], ['meds', 'Obat dan stok']]} value={tab} onChange={setTab} />
      {tab === 'rx' && <Prescriptions status="READY" summary={summary} />}
      {tab === 'history' && <Prescriptions status="DISPENSED" summary={summary} />}
      {tab === 'meds' && <Medicines summary={summary} />}
    </>
  );
}
