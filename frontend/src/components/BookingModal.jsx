import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert, Modal, rupiah } from './ui.jsx';

const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// Booking dalam satu popup: poli -> dokter -> tanggal -> jam (semua dropdown)
export default function BookingModal({ doctor, onClose, onDone }) {
  const [polis, setPolis] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [poliId, setPoliId] = useState(doctor ? String(doctor.poli.id) : '');
  const [doctorId, setDoctorId] = useState(doctor ? String(doctor.id) : '');
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState(null);
  const [time, setTime] = useState('');
  const [complaint, setComplaint] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/poli').then(setPolis).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!poliId) {
      setDoctors([]);
      return;
    }
    api(`/doctors?poliId=${poliId}`).then(setDoctors).catch((e) => setError(e.message));
  }, [poliId]);

  useEffect(() => {
    setSlots(null);
    setTime('');
    if (!doctorId || !date) return;
    setError('');
    api(`/doctors/${doctorId}/slots?date=${date}`).then((r) => setSlots(r.slots)).catch((e) => setError(e.message));
  }, [doctorId, date]);

  const picked = doctors.find((d) => String(d.id) === doctorId);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/appointments', {
        method: 'POST',
        body: { doctorId: Number(doctorId), date, time, complaint: complaint.trim() || undefined },
      });
      onDone?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Booking janji" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>Poli
          <select value={poliId} onChange={(e) => { setPoliId(e.target.value); setDoctorId(''); }} required>
            <option value="">Pilih poli</option>
            {polis.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Dokter
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required disabled={!poliId}>
            <option value="">Pilih dokter</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} ({rupiah(d.fee)})</option>)}
          </select>
        </label>
        <div className="row">
          <label>Tanggal
            <input type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label>Jam
            <select value={time} onChange={(e) => setTime(e.target.value)} required disabled={!slots || !slots.length}>
              <option value="">{slots && !slots.length ? 'Tidak ada jadwal' : 'Pilih jam'}</option>
              {(slots || []).map((s) => (
                <option key={s.time} value={s.time} disabled={!s.available}>
                  {s.time}{s.available ? '' : ' (tidak tersedia)'}
                </option>
              ))}
            </select>
          </label>
        </div>
        {slots && !slots.length && <p className="hint">Dokter tidak praktik di tanggal ini. Coba tanggal lain.</p>}
        <label>Keluhan (opsional)
          <textarea rows="3" maxLength="500" value={complaint} onChange={(e) => setComplaint(e.target.value)} />
        </label>
        {picked && <p className="hint">Biaya konsultasi {rupiah(picked.fee)}. Obat dihitung terpisah bila ada resep.</p>}
        <Alert>{error}</Alert>
        <button className="btn" disabled={busy || !time}>{busy ? 'Memproses...' : 'Buat janji'}</button>
      </form>
    </Modal>
  );
}
