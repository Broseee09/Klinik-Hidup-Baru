import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { dateOnly, dateStr, nowInClinic } from '../lib/slots.js';

const router = Router();
router.use(requireAuth, requireRole('DOCTOR'));

// Ambil data dokter dari akun yang login
router.use(async (req, res, next) => {
  try {
    const doctor = await prisma.doctor.findUnique({ where: { userId: req.user.id } });
    if (!doctor) return res.status(403).json({ message: 'Data dokter tidak ditemukan.' });
    req.doctor = doctor;
    next();
  } catch (e) {
    next(e);
  }
});

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
const firstError = (p) => p.error.issues[0].message;
const shape = (s) => ({ id: s.id, doctorId: s.doctorId, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, slotMinutes: s.slotMinutes, isActive: s.isActive });
const OPEN = ['PENDING', 'APPROVED', 'IN_EXAMINATION'];
const weekdayOf = (d) => new Date(`${dateStr(d)}T00:00:00Z`).getUTCDay();

const scheduleSchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0, 'Hari tidak valid').max(6, 'Hari tidak valid'),
  startTime: z.string().regex(HHMM, 'Jam mulai harus berformat HH:MM'),
  endTime: z.string().regex(HHMM, 'Jam selesai harus berformat HH:MM'),
  slotMinutes: z.coerce.number().int().min(10, 'Durasi slot minimal 10 menit').max(120, 'Durasi slot maksimal 120 menit').default(30),
});

async function overlaps(doctorId, dayOfWeek, startTime, endTime, exceptId = 0) {
  const others = await prisma.doctorSchedule.findMany({ where: { doctorId, dayOfWeek, isActive: true, id: { not: exceptId } } });
  return others.some((o) => startTime < o.endTime && endTime > o.startTime);
}

// Janji aktif (hari ini dan seterusnya) yang jatuh pada hari dan jam jadwal ini
async function openAppointmentsIn(schedule) {
  const rows = await prisma.appointment.findMany({
    where: { doctorId: schedule.doctorId, status: { in: OPEN }, date: { gte: dateOnly(nowInClinic().date) } },
    select: { date: true, time: true },
  });
  return rows.filter((a) => weekdayOf(a.date) === schedule.dayOfWeek && a.time >= schedule.startTime && a.time < schedule.endTime);
}

router.get('/', async (req, res, next) => {
  try {
    const rows = await prisma.doctorSchedule.findMany({ where: { doctorId: req.doctor.id }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] });
    res.json({ data: rows.map(shape) });
  } catch (e) {
    next(e);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const s = parsed.data;
    if (s.startTime >= s.endTime) return res.status(400).json({ message: 'Jam selesai harus setelah jam mulai.' });
    if (await overlaps(req.doctor.id, s.dayOfWeek, s.startTime, s.endTime)) {
      return res.status(409).json({ message: 'Jadwal bentrok dengan jadwal lain di hari yang sama.' });
    }
    const row = await prisma.doctorSchedule.create({ data: { doctorId: req.doctor.id, ...s } });
    await audit(req.user.id, 'SCHEDULE_CREATED', 'DoctorSchedule', `dokter #${req.doctor.id} hari ${s.dayOfWeek} ${s.startTime}-${s.endTime}`);
    res.status(201).json({ data: shape(row) });
  } catch (e) {
    next(e);
  }
});

const updateSchema = scheduleSchema.partial().extend({ isActive: z.boolean().optional() });

router.patch('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const d = clean(parsed.data);
    if (!Object.keys(d).length) return res.status(400).json({ message: 'Tidak ada data yang diubah.' });
    const cur = id ? await prisma.doctorSchedule.findFirst({ where: { id, doctorId: req.doctor.id } }) : null;
    if (!cur) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });

    const next_ = { ...cur, ...d };
    if (next_.startTime >= next_.endTime) return res.status(400).json({ message: 'Jam selesai harus setelah jam mulai.' });
    if (next_.isActive && (await overlaps(req.doctor.id, next_.dayOfWeek, next_.startTime, next_.endTime, id))) {
      return res.status(409).json({ message: 'Jadwal bentrok dengan jadwal lain di hari yang sama.' });
    }

    // Ubah hari atau jam: janji aktif yang sudah ada harus tetap masuk jadwal baru
    const moved = d.dayOfWeek !== undefined || d.startTime !== undefined || d.endTime !== undefined;
    if (moved) {
      const affected = await openAppointmentsIn(cur);
      const stranded = affected.filter((a) => !(weekdayOf(a.date) === next_.dayOfWeek && a.time >= next_.startTime && a.time < next_.endTime));
      if (stranded.length > 0) {
        return res.status(409).json({
          message: `Ada ${stranded.length} janji aktif di jadwal lama yang tidak masuk jadwal baru. Selesaikan atau batalkan dulu, atau gunakan Nonaktifkan.`,
        });
      }
    }

    const row = await prisma.doctorSchedule.update({ where: { id }, data: d });
    await audit(req.user.id, 'SCHEDULE_UPDATED', 'DoctorSchedule', `#${id} ${Object.keys(d).join(', ')}`);
    res.json({ data: shape(row) });
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const cur = id ? await prisma.doctorSchedule.findFirst({ where: { id, doctorId: req.doctor.id } }) : null;
    if (!cur) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
    const open = await openAppointmentsIn(cur);
    if (open.length > 0) {
      return res.status(409).json({ message: `Masih ada ${open.length} janji aktif di jadwal ini. Selesaikan atau batalkan dulu, atau gunakan Nonaktifkan.` });
    }
    await prisma.doctorSchedule.delete({ where: { id } });
    await audit(req.user.id, 'SCHEDULE_DELETED', 'DoctorSchedule', `#${id} dokter #${cur.doctorId} hari ${cur.dayOfWeek} ${cur.startTime}-${cur.endTime}`);
    res.json({ data: { id } });
  } catch (e) {
    next(e);
  }
});

export default router;
