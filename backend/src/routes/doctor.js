import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { dateOnly, dateStr, isValidDateStr, nowInClinic } from '../lib/slots.js';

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

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'IN_EXAMINATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];
const anyDateAllowed = () => process.env.DEV_ALLOW_ANY_DATE === 'true';

function shape(a) {
  return {
    id: a.id,
    date: dateStr(a.date),
    time: a.time,
    complaint: a.complaint,
    status: a.status,
    rejectReason: a.rejectReason,
    patient: { name: a.patient.user.name, phone: a.patient.user.phone },
  };
}
const include = { patient: { include: { user: { select: { name: true, phone: true } } } } };

// Angka untuk dashboard dokter
router.get('/summary', async (req, res, next) => {
  try {
    const today = dateOnly(nowInClinic().date);
    const [todayCount, pending] = await Promise.all([
      prisma.appointment.count({ where: { doctorId: req.doctor.id, date: today, status: { in: ['APPROVED', 'IN_EXAMINATION'] } } }),
      prisma.appointment.count({ where: { doctorId: req.doctor.id, status: 'PENDING', date: { gte: today } } }),
    ]);
    res.json({ data: { todayCount, pending } });
  } catch (e) {
    next(e);
  }
});

// Antrean: /api/doctor/appointments?date=2026-12-02&status=PENDING (keduanya opsional)
router.get('/appointments', async (req, res, next) => {
  try {
    const { date, status } = req.query;
    if (date !== undefined && !isValidDateStr(date)) return res.status(400).json({ message: 'Tanggal tidak valid.' });
    if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ message: 'Status tidak valid.' });

    const where = {
      doctorId: req.doctor.id,
      ...(status ? { status } : {}),
      date: date ? dateOnly(date) : { gte: dateOnly(nowInClinic().date) },
    };
    const rows = await prisma.appointment.findMany({ where, orderBy: [{ date: 'asc' }, { time: 'asc' }], include });
    res.json({ data: rows.map(shape) });
  } catch (e) {
    next(e);
  }
});

// Ambil janji milik dokter ini yang berstatus tertentu; kalau tidak cocok, balas error dan kembalikan null
async function findOwn(req, res, expected) {
  const id = Number(req.params.id);
  const a = id ? await prisma.appointment.findFirst({ where: { id, doctorId: req.doctor.id } }) : null;
  if (!a) {
    res.status(404).json({ message: 'Janji tidak ditemukan.' });
    return null;
  }
  if (a.status !== expected) {
    res.status(409).json({ message: `Langkah ini hanya untuk janji berstatus ${expected}. Status saat ini: ${a.status}.` });
    return null;
  }
  return a;
}

router.patch('/appointments/:id/approve', async (req, res, next) => {
  try {
    const a = await findOwn(req, res, 'PENDING');
    if (!a) return;
    const updated = await prisma.appointment.update({ where: { id: a.id }, data: { status: 'APPROVED' }, include });
    await audit(req.user.id, 'BOOKING_APPROVED', 'Appointment', `#${a.id}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

const rejectSchema = z.object({ reason: z.string().trim().min(3, 'Alasan penolakan minimal 3 huruf').max(300) });

router.patch('/appointments/:id/reject', async (req, res, next) => {
  try {
    const parsed = rejectSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const a = await findOwn(req, res, 'PENDING');
    if (!a) return;
    const updated = await prisma.appointment.update({
      where: { id: a.id },
      data: { status: 'REJECTED', rejectReason: parsed.data.reason },
      include,
    });
    await audit(req.user.id, 'BOOKING_REJECTED', 'Appointment', `#${a.id}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

// Hari H: dokter mulai memeriksa -> status "sedang diperiksa"
router.patch('/appointments/:id/start', async (req, res, next) => {
  try {
    const a = await findOwn(req, res, 'APPROVED');
    if (!a) return;
    if (!anyDateAllowed() && dateStr(a.date) !== nowInClinic().date) {
      return res.status(409).json({ message: 'Pemeriksaan hanya bisa dimulai pada tanggal janji.' });
    }
    const updated = await prisma.appointment.update({ where: { id: a.id }, data: { status: 'IN_EXAMINATION' }, include });
    await audit(req.user.id, 'EXAM_STARTED', 'Appointment', `#${a.id}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

// Pasien tidak datang -> slot dibebaskan
router.patch('/appointments/:id/no-show', async (req, res, next) => {
  try {
    const a = await findOwn(req, res, 'APPROVED');
    if (!a) return;
    if (!anyDateAllowed() && dateStr(a.date) > nowInClinic().date) {
      return res.status(409).json({ message: 'Janji ini belum waktunya, tidak bisa ditandai tidak datang.' });
    }
    const updated = await prisma.appointment.update({ where: { id: a.id }, data: { status: 'NO_SHOW' }, include });
    await audit(req.user.id, 'NO_SHOW', 'Appointment', `#${a.id}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

const finishSchema = z.object({
  diagnosis: z.string().trim().min(3, 'Diagnosis minimal 3 huruf').max(1000),
  notes: z.string().trim().max(2000).optional(),
  items: z
    .array(
      z.object({
        medicineId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1, 'Jumlah obat minimal 1').max(1000),
        instructions: z.string().trim().max(200).optional(),
      }),
    )
    .max(20)
    .default([]),
});

// Selesai periksa: simpan rekam medis + resep (opsional), lalu otomatis buat tagihan
router.post('/appointments/:id/finish', async (req, res, next) => {
  try {
    const parsed = finishSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const { diagnosis, notes, items } = parsed.data;

    const a = await findOwn(req, res, 'IN_EXAMINATION');
    if (!a) return;

    // Gabungkan obat yang sama yang tertulis dua kali
    const merged = new Map();
    for (const it of items) {
      const prev = merged.get(it.medicineId);
      merged.set(it.medicineId, prev ? { ...prev, quantity: prev.quantity + it.quantity } : { ...it });
    }
    const lines = [...merged.values()];
    const ids = lines.map((l) => l.medicineId);

    const medicines = ids.length ? await prisma.medicine.findMany({ where: { id: { in: ids }, isActive: true } }) : [];
    const medById = new Map(medicines.map((m) => [m.id, m]));
    if (medicines.length !== ids.length) return res.status(400).json({ message: 'Ada obat yang tidak ditemukan atau tidak aktif.' });

    // Cek stok (belum dikurangi; stok baru berkurang saat apoteker menyerahkan obat)
    if (ids.length) {
      const today = dateOnly(nowInClinic().date);
      const stock = await prisma.medicineBatch.groupBy({
        by: ['medicineId'],
        where: { medicineId: { in: ids }, expiryDate: { gt: today }, quantity: { gt: 0 } },
        _sum: { quantity: true },
      });
      const stockById = new Map(stock.map((s) => [s.medicineId, s._sum.quantity ?? 0]));
      for (const l of lines) {
        if ((stockById.get(l.medicineId) ?? 0) < l.quantity) {
          return res.status(409).json({ message: `Stok ${medById.get(l.medicineId).name} tidak cukup untuk ${l.quantity}.` });
        }
      }
    }

    const medicineTotal = lines.reduce((sum, l) => sum + medById.get(l.medicineId).price * l.quantity, 0);
    const consultationFee = req.doctor.fee;

    try {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.appointment.updateMany({ where: { id: a.id, status: 'IN_EXAMINATION' }, data: { status: 'COMPLETED' } });
        if (moved.count !== 1) throw new Error('STATE_CHANGED');
        await tx.medicalRecord.create({ data: { appointmentId: a.id, diagnosis, notes: notes || null } });
        if (lines.length) {
          await tx.prescription.create({
            data: {
              appointmentId: a.id,
              items: {
                create: lines.map((l) => ({
                  medicineId: l.medicineId,
                  quantity: l.quantity,
                  instructions: l.instructions || null,
                  priceAtTime: medById.get(l.medicineId).price,
                })),
              },
            },
          });
        }
        await tx.invoice.create({
          data: { appointmentId: a.id, consultationFee, medicineTotal, total: consultationFee + medicineTotal },
        });
      });
    } catch (e) {
      if (e.message === 'STATE_CHANGED') return res.status(409).json({ message: 'Status janji baru saja berubah, muat ulang.' });
      throw e;
    }

    await audit(req.user.id, 'EXAM_FINISHED', 'Appointment', `#${a.id} obat ${lines.length} jenis, total ${consultationFee + medicineTotal}`);
    res.json({
      data: { appointmentId: a.id, status: 'COMPLETED', consultationFee, medicineTotal, total: consultationFee + medicineTotal, prescriptionItems: lines.length },
    });
  } catch (e) {
    next(e);
  }
});

export default router;
