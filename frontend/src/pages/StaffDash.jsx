import { useState } from 'react';
import { api, useFetch } from '../api.js';
import { Alert, Badge, DAYS, Stat, fmtDate, rupiah } from '../components/ui.jsx';

function useAct(reload) {
  const [err, setErr] = useState('');
  const act = async (fn) => {
    setErr('');
    try {
      await fn();
      reload();
    } catch (e) {
      setErr(e.message);
    }
  };
  return [err, act];
}

/* ---------- Admin ---------- */
export function AdminDash() {
  const summary = useFetch('/admin/summary');
  const inv = useFetch('/admin/invoices?status=WAITING_CONFIRMATION');
  const [err, act] = useAct(() => { inv.reload(); summary.reload(); });
  const s = summary.data || {};
  return (
    <>
      <div className="stats">
        <Stat label="Dokter aktif" value={s.activeDoctors} />
        <Stat label="Janji hari ini" value={s.appointmentsToday} />
        <Stat label="Menunggu konfirmasi bayar" value={s.waitingConfirmation} />
        <Stat label="Pendapatan hari ini" value={s.incomeToday != null ? rupiah(s.incomeToday) : '-'} />
      </div>
      <div className="card">
        <h3>Pembayaran menunggu konfirmasi</h3>
        <Alert>{err || inv.error}</Alert>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Tanggal</th><th>Pasien</th><th>Dokter</th><th>Total</th><th>Metode</th><th>Catatan</th><th></th></tr></thead>
            <tbody>
              {(inv.data || []).map((i) => (
                <tr key={i.id}>
                  <td>{fmtDate(i.date)}</td><td>{i.patient}</td><td>{i.doctor}</td>
                  <td>{rupiah(i.total)}</td><td>{i.method}</td><td>{i.proofNote || '-'}</td>
                  <td><button className="btn small" onClick={() => act(() => api(`/admin/invoices/${i.id}/confirm`, { method: 'POST' }))}>Konfirmasi lunas</button></td>
                </tr>
              ))}
              {inv.data && !inv.data.length && <tr><td colSpan="7" className="muted center">Tidak ada pembayaran yang menunggu.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ---------- Apoteker ---------- */
export function PharmacistDash() {
  const summary = useFetch('/pharmacist/summary');
  const rx = useFetch('/pharmacist/prescriptions');
  const [err, act] = useAct(() => { rx.reload(); summary.reload(); });
  const s = summary.data || {};
  return (
    <>
      <div className="stats">
        <Stat label="Resep siap diserahkan" value={s.readyPrescriptions} />
        <Stat label="Diserahkan hari ini" value={s.dispensedToday} />
        <Stat label="Stok menipis" value={s.lowStock} />
        <Stat label="Segera kedaluwarsa (90 hari)" value={s.expiringSoon} />
      </div>
      <div className="card">
        <h3>Resep siap diserahkan</h3>
        <Alert>{err || rx.error}</Alert>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Tanggal</th><th>Pasien</th><th>Dokter</th><th>Obat</th><th></th></tr></thead>
            <tbody>
              {(rx.data || []).map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td><td>{r.patient}</td><td>{r.doctor}</td>
                  <td>{r.items.map((i) => `${i.name} x${i.quantity}`).join(', ')}</td>
                  <td><button className="btn small" onClick={() => act(() => api(`/pharmacist/prescriptions/${r.id}/dispense`, { method: 'POST' }))}>Serahkan obat</button></td>
                </tr>
              ))}
              {rx.data && !rx.data.length && <tr><td colSpan="5" className="muted center">Tidak ada resep yang menunggu.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ---------- Dokter ---------- */
export function DoctorDash() {
  const ap = useFetch('/doctor/appointments');
  const sc = useFetch('/doctor/schedules');
  const [err, act] = useAct(ap.reload);
  const rows = ap.data || [];
  return (
    <>
      <div className="stats">
        <Stat label="Menunggu acc" value={rows.filter((a) => a.status === 'PENDING').length} />
        <Stat label="Disetujui" value={rows.filter((a) => a.status === 'APPROVED').length} />
        <Stat label="Sedang diperiksa" value={rows.filter((a) => a.status === 'IN_EXAMINATION').length} />
      </div>
      <div className="card">
        <h3>Jadwal praktik saya</h3>
        <div className="chips">
          {(sc.data || []).map((s) => <span key={s.id} className={`chip ${s.isActive ? '' : 'off'}`}>{DAYS[s.dayOfWeek]} {s.startTime}-{s.endTime}</span>)}
        </div>
      </div>
      <div className="card">
        <h3>Janji pasien</h3>
        <Alert>{err || ap.error}</Alert>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Jadwal</th><th>Pasien</th><th>Keluhan</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{fmtDate(a.date)}<br /><span className="muted">{a.time}</span></td>
                  <td>{a.patient?.name}</td><td>{a.complaint || '-'}</td><td><Badge s={a.status} /></td>
                  <td className="actions">
                    {a.status === 'PENDING' && <button className="btn small" onClick={() => act(() => api(`/doctor/appointments/${a.id}/approve`, { method: 'PATCH' }))}>Setujui</button>}
                    {a.status === 'APPROVED' && <button className="btn small" onClick={() => act(() => api(`/doctor/appointments/${a.id}/start`, { method: 'PATCH' }))}>Mulai periksa</button>}
                  </td>
                </tr>
              ))}
              {ap.data && !rows.length && <tr><td colSpan="5" className="muted center">Belum ada janji.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="hint">Form selesai periksa (diagnosis dan resep) dan tolak janji menyusul di Tahap B.</p>
      </div>
    </>
  );
}
