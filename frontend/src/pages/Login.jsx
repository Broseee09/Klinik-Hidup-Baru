import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context.jsx';
import { Alert } from '../components/ui.jsx';

export default function Login({ register: isRegister = false }) {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isRegister) await register({ name: f.name, email: f.email, password: f.password, phone: f.phone || undefined });
      await login(f.email, f.password);
      nav('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container page narrow">
      <div className="card">
        <h2>{isRegister ? 'Daftar pasien baru' : 'Masuk'}</h2>
        <form onSubmit={submit} className="form">
          {isRegister && <label>Nama lengkap<input value={f.name} onChange={set('name')} required minLength="3" /></label>}
          <label>Email<input type="email" value={f.email} onChange={set('email')} required /></label>
          {isRegister && <label>Telepon (opsional)<input value={f.phone} onChange={set('phone')} /></label>}
          <label>Password<input type="password" value={f.password} onChange={set('password')} required minLength={isRegister ? 8 : 1} /></label>
          <Alert>{error}</Alert>
          <button className="btn" disabled={busy}>{busy ? 'Memproses...' : isRegister ? 'Daftar' : 'Masuk'}</button>
        </form>
        <p className="muted center">
          {isRegister ? <>Sudah punya akun? <Link to="/masuk">Masuk</Link></> : <>Belum punya akun? <Link to="/daftar">Daftar</Link></>}
        </p>
      </div>
    </div>
  );
}
