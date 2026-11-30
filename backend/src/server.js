import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import slotRoutes from './routes/slots.js';
import appointmentRoutes from './routes/appointments.js';
import doctorRoutes from './routes/doctor.js';
import medicineRoutes from './routes/medicines.js';
import invoiceRoutes from './routes/invoices.js';
import adminInvoiceRoutes from './routes/adminInvoices.js';
import pharmacistRoutes from './routes/pharmacist.js';
import adminRoutes from './routes/admin.js';
import doctorScheduleRoutes from './routes/doctorSchedules.js';
import doctorActionRoutes from './routes/doctorActions.js';
import accountRoutes from './routes/account.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('GANTI')) {
  console.error('JWT_SECRET belum diisi di file .env');
  process.exit(1);
}

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/auth', accountRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/doctor/schedules', doctorScheduleRoutes);
app.use('/api/doctor/appointments', doctorActionRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/pharmacist', pharmacistRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/admin/invoices', adminInvoiceRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', slotRoutes);
app.use('/api', publicRoutes);

app.use((_req, res) => res.status(404).json({ message: 'Endpoint tidak ditemukan.' }));
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'Terjadi kesalahan pada server.' });
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`[server] berjalan di http://localhost:${PORT}`));
