import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { dateStr, nowInClinic } from '../lib/slots.js';

// Tolak janji dan tandai pasien tidak datang. Dipasang sebelum rute dokter lama,
// jadi kalau doctor.js sudah punya rute dengan nama yang sama, yang ini yang dipakai.
const router = Router();
router.use(requireAuth, requireRole('DOCTOR'));

async function ownAppointment(req, res, allowed) {
  const id = Number(req.params.id);
  const doc = await prisma.doctor.findUnique({ where: { userId: req.user.id } });
  const a = doc && id ? await prisma.appointment.findFirst({ where: { id, doctorId: doc.id } }) : null;
  if (!a) {
    res.status(404).json({ message: 'Janji tidak ditemukan.' });
    return null;
  }
  if (!allowed.includes(a.status)) {
    res.status(409).json({ message: `Langkah ini tidak bisa dilakukan untuk janji berstatus ${a.status}.` });
    return null;
  }
  return a;
}

router.patch('/:id/reject', async (req, res, next) => {
  try {
    const parsed = z.object({ reason: z.string().trim().min(3, 'Alasan minimal 3 huruf').max(200) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const a = await ownAppointment(req, res, ['PENDING']);
    if (!a) return;
    const moved = await prisma.appointment.updateMany({ where: { id: a.id, status: 'PENDING' }, data: { status: 'REJECTED', rejectReason: parsed.data.reason } });
    if (moved.count !== 1) return res.status(409).json({ message: 'Data baru saja berubah, muat ulang lalu coba lagi.' });
    await audit(req.user.id, 'BOOKING_REJECTED', 'Appointment', `#${a.id} ${parsed.data.reason}`);
    res.json({ data: { id: a.id, status: 'REJECTED' } });
  } catch (e) {
    next(e);
  }
});

router.patch('/:id/no-show', async (req, res, next) => {
  try {
    const a = await ownAppointment(req, res, ['APPROVED']);
    if (!a) return;
    if (dateStr(a.date) > nowInClinic().date && process.env.DEV_ALLOW_ANY_DATE !== 'true') {
      return res.status(400).json({ message: 'Pasien baru bisa ditandai tidak datang pada tanggal janji atau sesudahnya.' });
    }
    const moved = await prisma.appointment.updateMany({ where: { id: a.id, status: 'APPROVED' }, data: { status: 'NO_SHOW' } });
    if (moved.count !== 1) return res.status(409).json({ message: 'Data baru saja berubah, muat ulang lalu coba lagi.' });
    await audit(req.user.id, 'BOOKING_NO_SHOW', 'Appointment', `#${a.id}`);
    res.json({ data: { id: a.id, status: 'NO_SHOW' } });
  } catch (e) {
    next(e);
  }
});

export default router;
