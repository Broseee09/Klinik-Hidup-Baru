import { useEffect, useState } from 'react';
import { api, useFetch } from '../api.js';
import { useClinic } from '../context.jsx';
import { Alert, Badge, Modal, Stat, fmtDate, rupiah } from '../components/ui.jsx';
import BookingModal from '../components/BookingModal.jsx';

function DetailModal({ id, onClose }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api(`/appointments/${id}`).then(setD).catch((e) => setError(e.message)); }, [id]);
  return (
    <Modal title="Detail janji" onClose={onClose}>
      <Alert>{error}</Alert>
      {d && (
        <div className="detail">
          <p><strong>{d.doctor.name}</strong> · {d.doctor.poli}<br />{fmtDate(d.date)}, {d.time} <Badge s={d.status} /></p>
          {d.complaint && <p><span className="muted">Keluhan:</span> {d.complaint}</p>}
          {d.rejectReason && <p><span className="muted">Alasan ditolak:</span> {d.rejectReason}</p>}
          {d.record && (
            <>
              <h4>Hasil pemeriksaan</h4>
              <p><span className="muted">Diagnosis:</span> {d.record.diagnosis}</p>
              {d.record.notes && <p><span className="muted">Catatan:</span> {d.record.notes}</p>}
            </>
          )}
          {d.prescription && (
            <>
              <h4>Resep <Badge s={d.prescription.status} /></h4>
              <ul>
                {d.prescription.items.map((i, k) => (
                  <li key={k}>{i.name}: {i.quantity} {i.unit}{i.instructions ? `, ${i.instructions}` : ''}</li>
                ))}
              </ul>
            </>
          )}
          {d.invoice && (
            <>
              <h4>Tagihan <Badge s={d.invoice.status} /></h4>
              <p>Konsultasi {rupiah(d.invoice.consultationFee)} + obat {rupiah(d.invoice.medicineTotal)} = <strong>{rupiah(d.invoice.total)}</strong></p>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

// Kecilkan gambar di browser supaya ukuran kiriman kecil (maks 1000 px, JPEG)
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('File harus berupa gambar.'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak bisa dibaca.')); };
    img.src = url;
  });
}

function PayModal({ invoice, onClose, onDone }) {
  const clinic = useClinic();
  const [method, setMethod] = useState('QRIS');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const needProof = method !== 'CASH';

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try { setProof(await shrinkImage(file)); } catch (err) { setError(err.message); setProof(''); }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (needProof && !proof) return setError('Unggah tangkapan layar bukti pembayaran.');
    setBusy(true);
    setError('');
    try {
      await api(`/invoices/${invoice.id}/pay`, {
        method: 'POST',
        body: { method, note: note.trim() || undefined, proofImage: needProof ? proof : undefined },
      });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Bayar ${rupiah(invoice.total)}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {invoice.proofNote?.startsWith('Ditolak') && <Alert>{invoice.proofNote}. Silakan kirim bukti yang benar.</Alert>}
        <label>Cara bayar
          <select value={method} onChange={(e) => { setMethod(e.target.value); setProof(''); }}>
            <option value="CASH">Tunai (bayar di kasir)</option>
            <option value="TRANSFER">Transfer bank</option>
            <option value="QRIS">QRIS (bayar dari mana saja)</option>
          </select>
        </label>

        {method === 'QRIS' && (
          <div className="qris-box">
            <img
              src="/media/qris.png"
              alt="QRIS klinik"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <p className="hint">Scan dengan aplikasi bank atau e-wallet, bayar {rupiah(invoice.total)}, lalu unggah bukti di bawah.</p>
            {clinic.qrisNote && <p className="hint">{clinic.qrisNote}</p>}
          </div>
        )}
        {method === 'TRANSFER' && (
          <div className="pay-box">
            {clinic.bankName ? (
              <><div className="muted">Transfer ke</div><strong>{clinic.bankName}</strong><div className="acc">{clinic.bankAccount}</div></>
            ) : <p className="hint">Rekening klinik belum diisi di Pengaturan.</p>}
            <p className="hint">Jumlah: {rupiah(invoice.total)}</p>
          </div>
        )}
        {method === 'CASH' && <p className="hint">Serahkan pembayaran di kasir, admin akan mengonfirmasi.</p>}

        {needProof && (
          <>
            <label>Bukti bayar (tangkapan layar)
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} />
            </label>
            {proof && <img className="proof-preview" src={proof} alt="Pratinjau bukti bayar" />}
            <label>Catatan (nama pengirim, jam)
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="a.n. Budi, 14:05" />
            </label>
          </>
        )}
        <Alert>{error}</Alert>
        <button className="btn" disabled={busy}>{busy ? 'Memproses...' : method === 'CASH' ? 'Bayar di kasir' : 'Kirim bukti bayar'}</button>
      </form>
    </Modal>
  );
}

export default function PatientDash() {
  const { data, error, reload } = useFetch('/appointments/mine');
  const [book, setBook] = useState(false);
  const [detail, setDetail] = useState(null);
  const [pay, setPay] = useState(null);
  const [msg, setMsg] = useState('');
  const rows = data || [];

  const cancel = async (id) => {
    if (!window.confirm('Batalkan janji ini?')) return;
    try {
      await api(`/appointments/${id}/cancel`, { method: 'PATCH' });
      setMsg('');
      reload();
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <>
      <div className="stats">
        <Stat label="Janji aktif" value={rows.filter((a) => ['PENDING', 'APPROVED', 'IN_EXAMINATION'].includes(a.status)).length} />
        <Stat label="Tagihan belum dibayar" value={rows.filter((a) => a.invoice?.status === 'UNPAID').length} />
        <Stat label="Janji selesai" value={rows.filter((a) => a.status === 'COMPLETED').length} />
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Janji saya</h3>
          <button className="btn small" onClick={() => setBook(true)}>+ Booking janji</button>
        </div>
        <Alert>{error || msg}</Alert>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Jadwal</th><th>Dokter</th><th>Status</th><th>Tagihan</th><th></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{fmtDate(a.date)}<br /><span className="muted">{a.time}</span></td>
                  <td>{a.doctor.name}<br /><span className="muted">{a.doctor.poli}</span></td>
                  <td><Badge s={a.status} /></td>
                  <td>{a.invoice ? <>{rupiah(a.invoice.total)}<br /><Badge s={a.invoice.status} /></> : <span className="muted">-</span>}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => setDetail(a.id)}>Detail</button>
                    {a.invoice?.status === 'UNPAID' && <button className="btn small" onClick={() => setPay(a.invoice)}>Bayar</button>}
                    {['PENDING', 'APPROVED'].includes(a.status) && <button className="btn danger small" onClick={() => cancel(a.id)}>Batalkan</button>}
                  </td>
                </tr>
              ))}
              {data && !rows.length && <tr><td colSpan="5" className="muted center">Belum ada janji. Klik "Booking janji" untuk memulai.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {book && <BookingModal onClose={() => setBook(false)} onDone={reload} />}
      {detail && <DetailModal id={detail} onClose={() => setDetail(null)} />}
      {pay && <PayModal invoice={pay} onClose={() => setPay(null)} onDone={reload} />}
    </>
  );
}
