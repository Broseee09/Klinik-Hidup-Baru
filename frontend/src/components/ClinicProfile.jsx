// Bagian "Profil Klinik" berisi video profil (dengan kontrol putar).
export default function ClinicProfile() {
  return (
    <section className="clinic-profile container">
      <h2>Profil Klinik Hidup Baru</h2>
      <p className="muted">Kenali fasilitas dan layanan kami.</p>
      <div className="clinic-profile__frame">
        <video controls preload="none" playsInline poster="/media/clinic-profile-poster.jpg">
          <source src="/media/clinic-profile.mp4" type="video/mp4" />
        </video>
      </div>
    </section>
  );
}
