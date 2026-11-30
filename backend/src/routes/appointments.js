import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { MAX_DAYS_AHEAD, addDays, dateOnly, dateStr, getSlots, isValidDateStr, nowInClinic } from '../lib/slots.js';

const router = Router();
router.use(requireAuth, requireRole('PATIENT'));

const bookingSchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string(),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam harus HH:MM'),
  complaint: z.string().trim().max(500).optional(),
});

function shape(a) {
  return {
    id: a.id,
    date: dateStr(a.date),
    time: a.time,
    complaint: a.complaint,
    status: a.status,
    rejectReason: a.rejectReason,
    doctor: { id: a.doctor.id, name: a.doctor.user.name, poli: a.doctor.poli.name, fee: a.doctor.fee },
    invoice: a.invoice ?? null,
  };
}

const include = {
  doctor: { include: { user: { select: { name: true } }, poli: { select: { name: true } } } },
  invoice: { select: { id: true, status: true, total: true, consultationFee: true, medicineTotal: true, method: true } },
};

// Buat booking -> status PENDING, menunggu acc dokter
router.post('/', async (req, res, next) => {
  try {
    const parsed = bookingSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const { doctorId, date, time, complaint } = parsed.data;

    if (!isValidDateStr(date)) return res.status(400).json({ message: 'Tanggal tidak valid.' });
    const today = nowInClinic().date;
    if (date < today) return res.status(400).json({ message: 'Tanggal sudah lewat.' });
    if (date > addDays(today, MAX_DAYS_AHEAD)) {
      return res.status(400).json({ message: `Booking maksimal ${MAX_DAYS_AHEAD} hari ke depan.` });
    }

    const patient = await prisma.patient.findUnique({ where: { userId: req.user.id } });
    if (!patient) return res.status(403).json({ message: 'Data pasien tidak ditemukan.' });

    const doctor = await prisma.doctor.findFirst({ where: { id: doctorId, isActive: true, poli: { isActive: true } } });
    if (!doctor) return res.status(404).json({ message: 'Dokter tidak ditemukan atau tidak aktif.' });

    // Jam harus benar-benar ada di jadwal praktik dokter pada hari itu
    const slots = await getSlots(prisma, doctorId, date);
    const slot = slots.find((s) => s.time === time);
    if (!slot) return res.status(400).json({ message: 'Jam tersebut di luar jadwal praktik dokter.' });
    if (!slot.available) return res.status(409).json({ message: 'Jam tersebut sudah dipesan atau sudah lewat.' });

    // Satu pasien tidak boleh punya dua janji aktif di tanggal dan jam yang sama
    const clash = await prisma.appointment.findFirst({
      where: { patientId: patient.id, date: dateOnly(date), time, status: { in: ['PENDING', 'APPROVED', 'IN_EXAMINATION'] } },
    });
    if (clash) return res.status(409).json({ message: 'Anda sudah punya janji lain di tanggal dan jam yang sama.' });

    let created;
    try {
      created = await prisma.appointment.create({
        data: { patientId: patient.id, doctorId, date: dateOnly(date), time, complaint: complaint || null },
        include,
      });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Jam tersebut baru saja dipesan orang lain.' });
      throw e;
    }
    await audit(req.user.id, 'BOOKING_CREATED', 'Appointment', `#${created.id} dokter ${doctorId} ${date} ${time}`);
    res.status(201).json({ data: shape(created) });
  } catch (e) {
    next(e);
  }
});

// Daftar janji milik pasien yang login
router.get('/mine', async (req, res, next) => {
  try {
    const patient = await prisma.patient.findUnique({ where: { userId: req.user.id } });
    if (!patient) return res.json({ data: [] });
    const rows = await prisma.appointment.findMany({
      where: { patientId: patient.id },
      orderBy: [{ date: 'desc' }, { time: 'desc' }],
      include,
    });
    res.json({ data: rows.map(shape) });
  } catch (e) {
    next(e);
  }
});

// Detail satu janji: hasil pemeriksaan, resep, dan tagihan
router.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const patient = await prisma.patient.findUnique({ where: { userId: req.user.id } });
    const a =
      id && patient
        ? await prisma.appointment.findFirst({
            where: { id, patientId: patient.id },
            include: {
              ...include,
              record: { select: { diagnosis: true, notes: true } },
              prescription: { include: { items: { include: { medicine: { select: { name: true, unit: true } } } } } },
            },
          })
        : null;
    if (!a) return res.status(404).json({ message: 'Janji tidak ditemukan.' });
    res.json({
      data: {
        ...shape(a),
        record: a.record,
        prescription: a.prescription && {
          status: a.prescription.status,
          items: a.prescription.items.map((i) => ({
            name: i.medicine.name,
            unit: i.medicine.unit,
            quantity: i.quantity,
            instructions: i.instructions,
            price: i.priceAtTime,
          })),
        },
      },
    });
  } catch (e) {
    next(e);
  }
});

// Pasien membatalkan janji (hanya yang masih menunggu / sudah di-acc)
router.patch('/:id/cancel', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const patient = await prisma.patient.findUnique({ where: { userId: req.user.id } });
    const a = id && patient ? await prisma.appointment.findFirst({ where: { id, patientId: patient.id } }) : null;
    if (!a) return res.status(404).json({ message: 'Janji tidak ditemukan.' });
    if (!['PENDING', 'APPROVED'].includes(a.status)) {
      return res.status(409).json({ message: 'Janji ini tidak bisa dibatalkan lagi.' });
    }
    const updated = await prisma.appointment.update({ where: { id }, data: { status: 'CANCELLED' }, include });
    await audit(req.user.id, 'BOOKING_CANCELLED', 'Appointment', `#${id}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

export default router;
