import { Link } from 'react-router-dom';

// Logo klinik (file: public/logo-klinik.png). Ganti isi logo lama di navbar dan footer dengan komponen ini.
export default function Brand({ light = false }) {
  return (
    <Link to="/" className="brand-logo" aria-label="Klinik Hidup Baru">
      <img src="/logo-klinik.png" alt="Klinik Hidup Baru" className={light ? 'brand-logo-img on-dark' : 'brand-logo-img'} />
    </Link>
  );
}
