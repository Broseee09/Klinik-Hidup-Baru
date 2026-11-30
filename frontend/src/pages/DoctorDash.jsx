import { useState } from 'react';
import { api, useAct, useFetch } from '../api.js';
import { Alert, Badge, DAYS, Modal, Stat, Tabs, fmtDate, rupiah } from '../components/ui.jsx';

function RejectModal({ a, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api(`/doctor/appointments/${a.id}/reject`, { method: 'PATCH', body: { reason } });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Modal title="Tolak janji" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p>{a.patient?.name}, {fmtDate(a.date)} {a.time}</p>
        <label>Alasan penolakan<textarea rows="3" value={reason} onChange={(e) => setReason(e.target.value)} required /></label>
        <Alert>{error}</Alert>
        <button className="btn danger">Tolak janji</button>
      </form>
    </Modal>
  );
}

function FinishModal({ a, onClose, onDone }) {
  const meds = useFetch('/medicines');
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const list = meds.data || [];
  const setItem = (i, k, v) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const estimate = items.reduce((s, it) => s + (list.find((m) => String(m.id) === it.medicineId)?.price ?? 0) * (Number(it.quantity) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api(`/doctor/appointments/${a.id}/finish`, {
        method: 'POST',
        body: {
          diagnosis,
          notes: notes || undefined,
          items: items.filter((i) => i.medicineId).map((i) => ({ medicineId: Number(i.medicineId), quantity: Number(i.quantity), instructions: i.instructions || undefined })),
        },
      });
      onDone(`Pemeriksaan ${a.patient?.name || ''} selesai. Tagihan dibuat: ${rupiah(r.total)}.`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Selesai periksa" size="lg" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p>{a.patient?.name}, keluhan: {a.complaint || '-'}</p>
        <label>Diagnosis<input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} required /></label>
        <label>Catatan dokter (opsional)<textarea rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <strong>Resep (opsional)</strong>
        {items.map((it, i) => (
          <div className="item-row" key={i}>
            <select value={it.medicineId} onChange={(e) => setItem(i, 'medicineId', e.target.value)} required>
              <option value="">Pilih obat</option>
              {list.map((m) => <option key={m.id} value={m.id}>{m.name} (stok {m.stock})</option>)}
            </select>
            <input type="number" min="1" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} />
            <input placeholder="Aturan pakai, mis. 3x1" value={it.instructions} onChange={(e) => setItem(i, 'instructions', e.target.value)} />
            <button type="button" className="btn danger small" onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="btn ghost small" onClick={() => setItems([...items, { medicineId: '', quantity: 1, instructions: '' }])}>+ Tambah obat</button>
        {items.length > 0 && <p className="hint">Estimasi harga obat {rupiah(estimate)}. Biaya konsultasi ditambahkan otomatis.</p>}
        <Alert>{error}</Alert>
        <button className="btn" disabled={busy}>{busy ? 'Menyimpan...' : 'Selesaikan pemeriksaan'}</button>
      </form>
    </Modal>
  );
}

const DAYS_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const emptySchedule = { dayOfWeek: '1', startTime: '08:00', endTime: '12:00', slotMinutes: '30' };

function ScheduleModal({ item, onClose, onDone }) {
  const [f, setF] = useState(item ? { dayOfWeek: String(item.dayOfWeek), startTime: item.startTime, endTime: item.endTime, slotMinutes: String(item.slotMinutes) } : emptySchedule);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v });
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { dayOfWeek: Number(f.dayOfWeek), startTime: f.startTime, endTime: f.endTime, slotMinutes: Number(f.slotMinutes) };
      if (item) await api(`/doctor/schedules/${item.id}`, { method: 'PATCH', body });
      else await api('/doctor/schedules', { method: 'POST', body });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={item ? 'Ubah jadwal praktik' : 'Tambah jadwal praktik'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Hari
          <select value={f.dayOfWeek} onChange={(e) => set('dayOfWeek', e.target.value)}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DAYS_FULL[d]}</option>)}
          </select>
        </label>
        <div className="row">
          <label>Jam mulai<input type="time" value={f.startTime} onChange={(e) => set('startTime', e.target.value)} required /></label>
          <label>Jam selesai<input type="time" value={f.endTime} onChange={(e) => set('endTime', e.target.value)} required /></label>
        </div>
        <label>Durasi per pasien
          <select value={f.slotMinutes} onChange={(e) => set('slotMinutes', e.target.value)}>
            {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} menit</option>)}
          </select>
        </label>
        <Alert>{error}</Alert>
        <button className="btn" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan jadwal'}</button>
      </form>
    </Modal>
  );
}

const FILTERS = [['active', 'Perlu tindakan'], ['done', 'Selesai'], ['other', 'Ditolak/batal'], ['all', 'Semua']];
const matches = { active: ['PENDING', 'APPROVED', 'IN_EXAMINATION'], done: ['COMPLETED'], other: ['REJECTED', 'CANCELLED', 'NO_SHOW'] };

export default function DoctorDash() {
  const ap = useFetch('/doctor/appointments');
  const sc = useFetch('/doctor/schedules');
  const [err, act] = useAct(ap.reload);
  const [scErr, actSc] = useAct(sc.reload);
  const [filter, setFilter] = useState('active');
  const [reject, setReject] = useState(null);
  const [finish, setFinish] = useState(null);
  const [schedModal, setSchedModal] = useState(null); // null = tutup, {} = tambah, jadwal = ubah
  const [msg, setMsg] = useState('');
  const all = ap.data || [];
  const rows = all
    .filter((a) => filter === 'all' || matches[filter].includes(a.status))
    .sort((x, y) => `${x.date}${x.time}`.localeCompare(`${y.date}${y.time}`) * (filter === 'active' ? 1 : -1));
  const patch = (id, step) => act(() => api(`/doctor/appointments/${id}/${step}`, { method: 'PATCH' }));

  return (
    <>
      <div className="stats">
        <Stat label="Menunggu acc" value={all.filter((a) => a.status === 'PENDING').length} />
        <Stat label="Disetujui" value={all.filter((a) => a.status === 'APPROVED').length} />
        <Stat label="Sedang diperiksa" value={all.filter((a) => a.status === 'IN_EXAMINATION').length} />
        <Stat label="Selesai" value={all.filter((a) => a.status === 'COMPLETED').length} />
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Jadwal praktik saya</h3>
          <button className="btn small" onClick={() => setSchedModal({})}>+ Tambah jadwal</button>
        </div>
        <p className="hint">Atur hari dan jam praktikmu sendiri. Nonaktifkan bila cuti; janji yang sudah ada tidak ikut dibatalkan. Jadwal yang masih punya janji aktif tidak bisa diubah jamnya atau dihapus.</p>
        <Alert>{scErr || sc.error}</Alert>
        <div className="chips">
          {(sc.data || []).map((s) => (
            <span key={s.id} className={`chip ${s.isActive ? '' : 'off'}`}>
              {DAYS[s.dayOfWeek]} {s.startTime}-{s.endTime} ({s.slotMinutes} mnt){' '}
              <button className="btn ghost small" onClick={() => setSchedModal(s)}>Ubah</button>{' '}
              <button className="btn ghost small" onClick={() => actSc(() => api(`/doctor/schedules/${s.id}`, { method: 'PATCH', body: { isActive: !s.isActive } }))}>
                {s.isActive ? 'Nonaktifkan' : 'Aktifkan'}
              </button>{' '}
              <button
                className="btn danger small"
                onClick={() => {
                  if (window.confirm(`Hapus jadwal ${DAYS_FULL[s.dayOfWeek]} ${s.startTime}-${s.endTime}?`)) {
                    actSc(() => api(`/doctor/schedules/${s.id}`, { method: 'DELETE' }));
                  }
                }}
              >
                Hapus
              </button>
            </span>
          ))}
          {sc.data && !sc.data.length && <span className="muted">Belum ada jadwal. Klik "Tambah jadwal".</span>}
        </div>
      </div>

      <div className="card">
        <h3>Janji pasien</h3>
        <Tabs tabs={FILTERS} value={filter} onChange={setFilter} />
        <Alert>{err || ap.error}</Alert>
        <Alert kind="ok">{msg}</Alert>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Jadwal</th><th>Pasien</th><th>Keluhan</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{fmtDate(a.date)}<br /><span className="muted">{a.time}</span></td>
                  <td>{a.patient?.name}<br /><span className="muted">{a.patient?.phone}</span></td>
                  <td>{a.complaint || '-'}</td>
                  <td><Badge s={a.status} /></td>
                  <td className="actions">
                    {a.status === 'PENDING' && (
                      <>
                        <button className="btn small" onClick={() => patch(a.id, 'approve')}>Setujui</button>
                        <button className="btn danger small" onClick={() => setReject(a)}>Tolak</button>
                      </>
                    )}
                    {a.status === 'APPROVED' && (
                      <>
                        <button className="btn small" onClick={() => patch(a.id, 'start')}>Mulai periksa</button>
                        <button className="btn danger small" onClick={() => patch(a.id, 'no-show')}>Tidak datang</button>
                      </>
                    )}
                    {a.status === 'IN_EXAMINATION' && <button className="btn small" onClick={() => setFinish(a)}>Selesai periksa</button>}
                  </td>
                </tr>
              ))}
              {ap.data && !rows.length && <tr><td colSpan="5" className="muted center">Tidak ada janji di tab ini.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {schedModal && <ScheduleModal item={schedModal.id ? schedModal : null} onClose={() => setSchedModal(null)} onDone={sc.reload} />}
      {reject && <RejectModal a={reject} onClose={() => setReject(null)} onDone={ap.reload} />}
      {finish && <FinishModal a={finish} onClose={() => setFinish(null)} onDone={(m) => { setMsg(m); ap.reload(); }} />}
    </>
  );
}
