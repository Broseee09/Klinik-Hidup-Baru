import { useState } from 'react';
import { api } from '../../api.js';
import { Alert, Modal } from '../../components/ui.jsx';

export function ResetModal({ user, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api(`/admin/users/${user.id}/reset-password`, { method: 'POST', body: { password } });
      setOk('Password diganti. Pengguna diminta menggantinya lagi saat login berikutnya.');
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Modal title={`Reset password ${user.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Password sementara (minimal 8 karakter)<input value={password} onChange={(e) => setPassword(e.target.value)} required minLength="8" /></label>
        <Alert>{error}</Alert>
        <Alert kind="ok">{ok}</Alert>
        <button className="btn" disabled={!!ok}>Reset password</button>
      </form>
    </Modal>
  );
}
