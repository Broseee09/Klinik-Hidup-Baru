import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context.jsx';
import { Alert } from '../components/ui.jsx';

export default function Account() {
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const forced = user.mustChangePassword;
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    if (f.newPassword !== f.confirm) return setError('Konfirmasi password tidak sama.');
    try {
      const u = await api('/auth/change-password', { method: 'POST', body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      setUser(u);
      setF({ currentPassword: '', newPassword: '', confirm: '' });
      if (forced) nav('/dashboard');
      else setOk('Password berhasil diganti.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container page narrow">
      <div className="card">
        <h2>Akun saya</h2>
        <p className="muted">{user.name} · {user.email}</p>
        {forced && <div className="alert bad">Demi keamanan, ganti password dulu sebelum melanjutkan.</div>}
        <form className="form" onSubmit={submit}>
          <label>Password lama<input type="password" value={f.currentPassword} onChange={set('currentPassword')} required /></label>
          <label>Password baru (minimal 8 karakter)<input type="password" value={f.newPassword} onChange={set('newPassword')} required minLength="8" /></label>
          <label>Ulangi password baru<input type="password" value={f.confirm} onChange={set('confirm')} required /></label>
          <Alert>{error}</Alert>
          <Alert kind="ok">{ok}</Alert>
          <button className="btn">Ganti password</button>
        </form>
      </div>
    </div>
  );
}
