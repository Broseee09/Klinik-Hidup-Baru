import { useAuth } from '../context.jsx';
import PatientDash from './PatientDash.jsx';
import DoctorDash from './DoctorDash.jsx';
import PharmacistDash from './PharmacistDash.jsx';
import AdminDash from './AdminDash.jsx';

const ROLE = { PATIENT: 'Pasien', DOCTOR: 'Dokter', PHARMACIST: 'Apoteker', ADMIN: 'Admin' };
const VIEW = { PATIENT: PatientDash, DOCTOR: DoctorDash, PHARMACIST: PharmacistDash, ADMIN: AdminDash };

export default function Dashboard() {
  const { user } = useAuth();
  const View = VIEW[user.role];
  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h2>Halo, {user.name}</h2>
          <span className="badge info">Dashboard {ROLE[user.role]}</span>
        </div>
      </div>
      <View />
    </div>
  );
}
