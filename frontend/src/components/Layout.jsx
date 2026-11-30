import { Link, Outlet, useNavigate } from 'react-router-dom';
import Logo from './Logo.jsx';
import { useAuth, useClinic } from '../context.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const clinic = useClinic();
    const navigate = useNavigate();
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
          <nav className="nav-links">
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