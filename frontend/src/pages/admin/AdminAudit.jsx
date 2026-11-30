import { useState } from 'react';
import { useFetch } from '../../api.js';
import { Alert, fmtTime } from '../../components/ui.jsx';

export default function AdminAudit() {
  const [page, setPage] = useState(1);
  const [input, setInput] = useState('');
  const [action, setAction] = useState('');
  const path = `/admin/audit?page=${page}&limit=25${action ? `&action=${encodeURIComponent(action)}` : ''}`;
  const { data, error } = useFetch(path);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <div className="card">
      <h3>Audit log</h3>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); setPage(1); setAction(input.trim().toUpperCase()); }}>
        <label>Filter aksi<input value={input} onChange={(e) => setInput(e.target.value)} placeholder="mis. STOCK_ADJUSTED" /></label>
        <button className="btn small">Cari</button>
        {action && <button type="button" className="btn ghost small" onClick={() => { setInput(''); setAction(''); setPage(1); }}>Reset</button>}
      </form>
      <Alert>{error}</Alert>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Waktu (WIB)</th><th>Pengguna</th><th>Aksi</th><th>Detail</th></tr></thead>
          <tbody>
            {(data?.rows || []).map((a) => (
              <tr key={a.id}><td>{fmtTime(a.createdAt)}</td><td>{a.user || '-'}<br /><span className="muted">{a.role}</span></td><td>{a.action}</td><td>{a.detail}</td></tr>
            ))}
            {data && !data.rows.length && <tr><td colSpan="4" className="muted center">Tidak ada catatan.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="inline" style={{ marginTop: 12 }}>
        <button className="btn ghost small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
        <span className="muted">Halaman {page} dari {pages}</span>
        <button className="btn ghost small" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</button>
      </div>
    </div>
  );
}
