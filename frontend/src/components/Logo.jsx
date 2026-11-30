import { useClinic } from '../context.jsx';

// Ikon: dari "URL logo" di Pengaturan kalau diisi, kalau kosong pakai /logo-icon.png.
// Nama klinik selalu teks dari Pengaturan.
export default function Logo() {
  const clinic = useClinic();
  const name = (clinic.name || 'Klinik Hidup Baru').trim();
  const [first, ...rest] = name.split(/\s+/);

  return (
    <span className="brand-lockup">
      <img
        src={clinic.logoUrl || '/logo-icon.png'}
        alt=""
        className="brand-icon"
        onError={(e) => { e.currentTarget.src = '/logo-icon.png'; }}
      />
      <span className="brand-text">
        {rest.length > 0 ? (
          <>
            <span className="brand-first">{first}</span>
            <span className="brand-rest">{rest.join(' ')}</span>
          </>
        ) : (
          <span className="brand-rest">{first}</span>
        )}
      </span>
    </span>
  );
}
