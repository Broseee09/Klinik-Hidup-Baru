import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthCtx = createContext(null);
const ClinicCtx = createContext({ name: 'Klinik Hidup Baru' });
export const useAuth = () => useContext(AuthCtx);
export const useClinic = () => useContext(ClinicCtx);

export function Providers({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [clinic, setClinic] = useState({ name: 'Klinik Hidup Baru', address: '', phone: '' });

  const refreshClinic = () => api('/clinic').then((c) => c && setClinic((old) => ({ ...old, ...c }))).catch(() => {});

  useEffect(() => {
    api('/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
    refreshClinic();
  }, []);

  const login = async (email, password) => {
    const u = await api('/auth/login', { method: 'POST', body: { email, password } });
    setUser(u);
    return u;
  };
  const register = (body) => api('/auth/register', { method: 'POST', body });
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  return (
    <AuthCtx.Provider value={{ user, setUser, ready, login, register, logout, refreshClinic }}>
      <ClinicCtx.Provider value={clinic}>{children}</ClinicCtx.Provider>
    </AuthCtx.Provider>
  );
}
