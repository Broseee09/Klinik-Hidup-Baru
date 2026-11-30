export const rupiah = (n) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n ?? 0);

export const fmtDate = (s) =>
  s ? new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '-';

export const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']; // 0 = Minggu

const STATUS = {
  PENDING: ['Menunggu acc', 'warn'],
  APPROVED: ['Disetujui', 'info'],
  REJECTED: ['Ditolak', 'bad'],
  IN_EXAMINATION: ['Sedang diperiksa', 'info'],
  COMPLETED: ['Selesai', 'ok'],
  CANCELLED: ['Dibatalkan', 'muted'],
  NO_SHOW: ['Tidak datang', 'bad'],
  UNPAID: ['Belum dibayar', 'warn'],
  WAITING_CONFIRMATION: ['Menunggu konfirmasi', 'warn'],
  PAID: ['Lunas', 'ok'],
  WAITING_PAYMENT: ['Menunggu bayar', 'warn'],
  READY: ['Siap diserahkan', 'info'],
  DISPENSED: ['Sudah diserahkan', 'ok'],
};

export function Badge({ s }) {
  const [text, kind] = STATUS[s] || [s, 'muted'];
  return <span className={`badge ${kind}`}>{text}</span>;
}

export function Stat({ label, value }) {
  return (
    <div className="stat">
      <div className="stat-value">{value ?? '-'}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function Alert({ kind = 'bad', children }) {
  return children ? <div className={`alert ${kind}`}>{children}</div> : null;
}

export function Modal({ title, onClose, children, size }) {
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={size === 'lg' ? 'modal lg' : 'modal'}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="x" onClick={onClose} aria-label="Tutup">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const fmtTime = (iso) =>
  iso ? new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) : '-';

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map(([k, label]) => (
        <button key={k} className={k === value ? 'tab active' : 'tab'} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  );
}
