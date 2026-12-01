import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Logo from './Logo.jsx';
import { useAuth, useClinic } from '../context.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const clinic = useClinic();
  const navigate = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  // Tutup menu hamburger saat pindah halaman atau tekan Esc.
  useEffect(() => { setOpen(false); }, [loc.pathname, loc.hash]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const keluar = async () => {
    navigate('/');
    await logout();
  };
  return (
    <div className="app">
      <header className="nav">
        <div className="container">
          <Link to="/" className="brand" aria-label={clinic.name}>
            <Logo />
          </Link>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="nav-menu"
            aria-label={open ? 'Tutup menu' : 'Buka menu'}
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
          <nav id="nav-menu" className={open ? 'nav-links is-open' : 'nav-links'} onClick={() => setOpen(false)}>
            <Link to="/">Beranda</Link>
            <Link to="/#poli">Poli</Link>
            <Link to="/#dokter">Dokter</Link>
            {user ? (
              <>
                <Link to="/akun">Akun</Link>
                <Link to="/dashboard" className="btn small">Dashboard</Link>
                <button className="btn ghost small" onClick={keluar}>Keluar</button>
              </>
            ) : (
              <>
                <Link to="/masuk">Masuk</Link>
                <Link to="/daftar" className="btn small">Daftar</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <div className="brand light">
              <Logo />
            </div>
            <p>Booking dokter online, pemeriksaan, resep, dan pembayaran dalam satu sistem.</p>
          </div>
          <div>
            <h4>Kontak</h4>
            {clinic.address && <p>{clinic.address}</p>}
            {clinic.phone && <p>Telp. {clinic.phone}</p>}
          </div>
          <div>
            <h4>Menu</h4>
            <p><Link to="/#poli">Poli</Link></p>
            <p><Link to="/#dokter">Cari dokter</Link></p>
            <p><Link to={user ? '/dashboard' : '/masuk'}>{user ? 'Dashboard' : 'Masuk'}</Link></p>
          </div>
        </div>
        <div className="copy">© {new Date().getFullYear()} {clinic.name}. Semua hak dilindungi.</div>
      </footer>
    </div>
  );
}