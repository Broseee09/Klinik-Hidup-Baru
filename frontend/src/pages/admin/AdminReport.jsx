import { useState } from 'react';
import { useFetch } from '../../api.js';
import { Alert, Stat, fmtDate, rupiah } from '../../components/ui.jsx';

const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString();

export default function AdminReport() {
  const [mode, setMode] = useState('month');
  const [month, setMonth] = useState(now.slice(0, 7));
  const [year, setYear] = useState(now.slice(0, 4));
  const path = mode === 'month' ? `/admin/reports/cash?month=${month}` : `/admin/reports/cash/monthly?year=${year}`;
  const { data, error } = useFetch(path);
  const s = data?.summary;
  const rows = data ? (mode === 'month' ? data.days.map((d) => ({ ...d, label: fmtDate(d.date) })) : data.months.map((m) => ({ ...m, label: m.month }))) : [];

  return (
    <>
      <div className="card">
        <div className="inline">
          <label>Tampilan<select value={mode} onChange={(e) => setMode(e.target.value)}><option value="month">Harian (per bulan)</option><option value="year">Bulanan (per tahun)</option></select></label>
          {mode === 'month' ? (
            <label>Bulan<input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
          ) : (
            <label>Tahun<input type="number" min="2020" max="2100" value={year} onChange={(e) => /^\d{4}$/.test(e.target.value) && setYear(e.target.value)} /></label>
          )}
        </div>
        <Alert>{error}</Alert>
      </div>

      {s && (
        <>
          <div className="stats">
            <Stat label="Total pemasukan" value={rupiah(s.total)} />
            <Stat label="Transaksi lunas" value={s.count} />
            <Stat label="Dari biaya dokter" value={rupiah(s.consultationFee)} />
            <Stat label="Dari obat" value={rupiah(s.medicineTotal)} />
          </div>
          <div className="stats">
            <Stat label={`Tunai (${s.byMethod.CASH.count}x)`} value={rupiah(s.byMethod.CASH.total)} />
            <Stat label={`Transfer (${s.byMethod.TRANSFER.count}x)`} value={rupiah(s.byMethod.TRANSFER.total)} />
            <Stat label={`QRIS (${s.byMethod.QRIS.count}x)`} value={rupiah(s.byMethod.QRIS.total)} />
          </div>
          <div className="card">
            <div className="table-wrap">
              <table>
                <thead><tr><th>{mode === 'month' ? 'Tanggal' : 'Bulan'}</th><th>Transaksi</th><th>Dokter</th><th>Obat</th><th>Tunai</th><th>Transfer</th><th>QRIS</th><th>Total</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td><td>{r.count}</td><td>{rupiah(r.consultationFee)}</td><td>{rupiah(r.medicineTotal)}</td>
                      <td>{rupiah(r.byMethod.CASH.total)}</td><td>{rupiah(r.byMethod.TRANSFER.total)}</td><td>{rupiah(r.byMethod.QRIS.total)}</td><td><strong>{rupiah(r.total)}</strong></td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan="8" className="muted center">Belum ada pemasukan di periode ini.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
