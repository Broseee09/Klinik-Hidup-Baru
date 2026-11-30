import { useState } from 'react';
import { Tabs } from '../components/ui.jsx';
import AdminPayments from './admin/AdminPayments.jsx';
import AdminDoctors from './admin/AdminDoctors.jsx';
import AdminPolis from './admin/AdminPolis.jsx';
import AdminStaff from './admin/AdminStaff.jsx';
import AdminReport from './admin/AdminReport.jsx';
import AdminSettings from './admin/AdminSettings.jsx';
import AdminAudit from './admin/AdminAudit.jsx';

const TABS = [['pay', 'Pembayaran'], ['doctors', 'Dokter'], ['polis', 'Poli'], ['staff', 'Staf'], ['report', 'Laporan kas'], ['settings', 'Pengaturan'], ['audit', 'Audit log']];
const VIEW = { pay: AdminPayments, doctors: AdminDoctors, polis: AdminPolis, staff: AdminStaff, report: AdminReport, settings: AdminSettings, audit: AdminAudit };

export default function AdminDash() {
  const [tab, setTab] = useState('pay');
  const View = VIEW[tab];
  return (
    <>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      <View />
    </>
  );
}
