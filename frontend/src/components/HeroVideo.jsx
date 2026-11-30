// Hero beranda dengan video latar. Taruh di paling atas halaman beranda publik.
// Children = teks hero lama (judul, tombol cari dokter, dll).
export default function HeroVideo({ children }) {
  return (
    <section className="hero-video">
      <video className="hero-video__media" autoPlay muted loop playsInline preload="metadata" poster="/media/hero-poster.jpg">
        <source src="/media/hero.mp4" type="video/mp4" />
      </video>
      <div className="hero-video__overlay" />
      <div className="hero-video__content container">{children}</div>
    </section>
  );
}
