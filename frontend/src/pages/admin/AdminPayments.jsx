import { useEffect, useState } from 'react';
import { api, useAct, useFetch } from '../../api.js';
import { Alert, Modal, Stat, fmtDate, rupiah } from '../../components/ui.jsx';

function ProofModal({ inv, onClose, onDone }) {
  const [img, setImg] = useState('');
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (inv.hasProof) api(`/admin/invoices/${inv.id}/proof`).then(setImg).catch((e) => setError(e.message));
  }, [inv.id, inv.hasProof]);

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try { await fn(); onDone(); onClose(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Bukti bayar ${rupiah(inv.total)}`} onClose={onClose}>
      <p><strong>{inv.patient}</strong> · {inv.method}<br /><span className="muted">Catatan: {inv.proofNote || '-'}</span></p>
      {img ? <img className="proof-full" src={img} alt="Bukti pembayaran" /> : !error && <p className="muted">{inv.hasProof ? 'Memuat gambar...' : 'Tidak ada gambar bukti.'}</p>}
      <Alert>{error}</Alert>
      {rejecting ? (
        <div className="form">
          <label>Alasan penolakan
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nominal tidak sesuai" />
          </label>
          <div className="inline">
            <button className="btn danger small" disabled={busy} onClick={() => run(() => api(`/admin/invoices/${inv.id}/reject`, { method: 'POST', body: { reason } }))}>Tolak pembayaran</button>
            <button className="btn ghost small" onClick={() => setRejecting(false)}>Batal</button>
          </div>
        </div>
      ) : (
        <div className="inline">
          <button className="btn" disabled={busy} onClick={() => run(() => api(`/admin/invoices/${inv.id}/confirm`, { method: 'POST' }))}>Konfirmasi lunas</button>
          <button className="btn danger" disabled={busy} onClick={() => setRejecting(true)}>Tolak</button>
        </div>
      )}
    </Modal>
  );
}

export default function AdminPayments() {
  const summary = useFetch('/admin/summary');
  const inv = useFetch('/admin/invoices?status=WAITING_CONFIRMATION');
  const [err, act] = useAct(() => { inv.reload(); summary.reload(); });
  const [view, setView] = useState(null);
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
                  <td>{fmtDate(i.date)}</td><td>{i.patient}</td><td>{i.doctor}</td><td>{rupiah(i.total)}</td><td>{i.method}</td><td>{i.proofNote || '-'}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => setView(i)}>{i.hasProof ? 'Lihat bukti' : 'Periksa'}</button>
                    <button className="btn small" onClick={() => act(() => api(`/admin/invoices/${i.id}/confirm`, { method: 'POST' }))}>Konfirmasi lunas</button>
                  </td>
                </tr>
              ))}
              {inv.data && !inv.data.length && <tr><td colSpan="7" className="muted center">Tidak ada pembayaran yang menunggu.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {view && <ProofModal inv={view} onClose={() => setView(null)} onDone={() => { inv.reload(); summary.reload(); }} />}
    </>
  );
}
