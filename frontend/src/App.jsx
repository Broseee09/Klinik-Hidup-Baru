import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Account from './pages/Account.jsx';
import { useAuth } from './context.jsx';

function Protected({ children }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="container page">Memuat...</div>;
  if (!user) return <Navigate to="/masuk" replace />;
  if (user.mustChangePassword && loc.pathname !== '/akun') return <Navigate to="/akun" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="masuk" element={<Login />} />
        <Route path="daftar" element={<Login register />} />
        <Route path="dashboard" element={<Protected><Dashboard /></Protected>} />
        <Route path="akun" element={<Protected><Account /></Protected>} />
        <Route path="*" element={<div className="container page"><h2>Halaman tidak ditemukan</h2></div>} />
      </Route>
    </Routes>
  );
}
