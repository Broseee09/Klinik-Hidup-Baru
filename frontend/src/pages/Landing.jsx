import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, useClinic } from '../context.jsx';
import { DAYS, rupiah } from '../components/ui.jsx';
import BookingModal from '../components/BookingModal.jsx';
import HeroVideo from '../components/HeroVideo.jsx';

export default function Landing() {
  const clinic = useClinic();
  const { user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [polis, setPolis] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [poliId, setPoliId] = useState('');
  const [q, setQ] = useState('');
  const [book, setBook] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api('/poli').then(setPolis).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams({ q });
      if (poliId) params.set('poliId', poliId);
      api(`/doctors?${params}`).then(setDoctors).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q, poliId]);

  useEffect(() => {
    if (loc.hash) document.querySelector(loc.hash)?.scrollIntoView({ behavior: 'smooth' });
  }, [loc.hash, polis.length]);

  const onBook = (d) => {
    if (!user) return nav('/masuk');
    if (user.role !== 'PATIENT') return setNotice('Booking hanya bisa dilakukan dengan akun pasien.');
    setNotice('');
    setBook(d);
  };

  return (
    <>
      <HeroVideo>
        <div className="hero-inner">
          <h1>Selamat datang di {clinic.name}</h1>
          <p>Pilih dokter, pesan jam periksa, dan pantau hasil serta tagihanmu tanpa antre di loket.</p>
          <div className="hero-actions">
            <Link to="/#dokter" className="btn">Booking sekarang</Link>
            {!user && <Link to="/daftar" className="btn ghost">Daftar pasien baru</Link>}
          </div>
        </div>
      </HeroVideo>

      <section className="band alt">
        <div className="container steps-layout">
          <div className="steps-intro">
            <h2>Booking dalam tiga langkah</h2>
            <p className="muted">Semua dari satu akun pasien, tanpa antre di loket.</p>
          </div>
          <ol className="steps">
            {[
              ['1', 'Pilih dokter', 'Cari berdasarkan poli atau nama dokter.'],
              ['2', 'Pesan jam', 'Pilih tanggal dan jam yang masih tersedia.'],
              ['3', 'Periksa dan bayar', 'Dokter memeriksa, tagihan muncul otomatis, bayar tunai, transfer, atau QRIS.'],
            ].map(([n, t, d]) => (
              <li key={n} className="step">
                <span className="step-no">{n}</span>
                <div>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="poli" className="band">
        <div className="container">
          <div className="section-head">
            <h2>Poli</h2>
            <p className="muted">Pilih satu poli untuk menyaring daftar dokter.</p>
          </div>
          <div className="grid">
            {polis.map((p) => (
              <button key={p.id} className={`card poli ${String(p.id) === poliId ? 'active' : ''}`} onClick={() => { setPoliId(String(p.id) === poliId ? '' : String(p.id)); document.querySelector('#dokter')?.scrollIntoView({ behavior: 'smooth' }); }}>
                <strong>{p.name}</strong>
                <span>{p.doctorCount} dokter</span>
                {p.description && <small>{p.description}</small>}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="dokter" className="band alt">
        <div className="container">
          <div className="section-head">
            <h2>Cari dokter</h2>
          </div>
          <div className="filters">
            <input placeholder="Cari nama dokter atau poli" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={poliId} onChange={(e) => setPoliId(e.target.value)}>
              <option value="">Semua poli</option>
              {polis.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          {notice && <div className="alert bad">{notice}</div>}
          <div className="grid">
            {doctors.map((d) => (
              <div key={d.id} className="card doctor">
                <div className="avatar">{d.photoUrl ? <img src={d.photoUrl} alt="" /> : d.name.replace(/^(dr\.|drg\.)\s*/i, '').charAt(0)}</div>
                <div className="doctor-body">
                  <strong>{d.name}</strong>
                  <span className="badge info">{d.poli.name}</span>
                  <p className="muted">{rupiah(d.fee)} / konsultasi</p>
                  <div className="chips">
                    {d.schedules.map((s, i) => <span key={i} className="chip">{DAYS[s.dayOfWeek]} {s.startTime}-{s.endTime}</span>)}
                  </div>
                </div>
                <button className="btn small" onClick={() => onBook(d)}>Booking</button>
              </div>
            ))}
            {!doctors.length && <p className="muted">Dokter tidak ditemukan.</p>}
          </div>
        </div>
      </section>

      {book && <BookingModal doctor={book} onClose={() => setBook(null)} onDone={() => nav('/dashboard')} />}
    </>
  );
}
