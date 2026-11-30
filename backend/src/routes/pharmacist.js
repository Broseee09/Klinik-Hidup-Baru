import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { addDays, dateOnly, dateStr, isValidDateStr, nowInClinic } from '../lib/slots.js';

const router = Router();
router.use(requireAuth, requireRole('PHARMACIST'));

const EXPIRY_WARN_DAYS = 90;
const todayDate = () => dateOnly(nowInClinic().date);

/* ---------- Resep ---------- */

const rxInclude = {
  appointment: {
    include: {
      patient: { include: { user: { select: { name: true } } } },
      doctor: { include: { user: { select: { name: true } } } },
    },
  },
  items: { include: { medicine: { select: { name: true, unit: true } } } },
};

function shapeRx(r) {
  return {
    id: r.id,
    appointmentId: r.appointmentId,
    status: r.status,
    date: dateStr(r.appointment.date),
    patient: r.appointment.patient.user.name,
    doctor: r.appointment.doctor.user.name,
    dispensedAt: r.dispensedAt,
    items: r.items.map((i) => ({
      medicineId: i.medicineId,
      name: i.medicine.name,
      unit: i.medicine.unit,
      quantity: i.quantity,
      instructions: i.instructions,
    })),
  };
}

// Resep: /api/pharmacist/prescriptions?status=READY (default READY = siap diserahkan)
router.get('/prescriptions', async (req, res, next) => {
  try {
    const status = req.query.status ?? 'READY';
    if (!['WAITING_PAYMENT', 'READY', 'DISPENSED'].includes(status)) return res.status(400).json({ message: 'Status tidak valid.' });
    const rows = await prisma.prescription.findMany({
      where: { status },
      orderBy: status === 'DISPENSED' ? { dispensedAt: 'desc' } : { id: 'asc' },
      take: 200,
      include: rxInclude,
    });
    res.json({ data: rows.map(shapeRx) });
  } catch (e) {
    next(e);
  }
});

// Serahkan obat: stok dikurangi dari batch yang paling dekat kedaluwarsa lebih dulu (FEFO)
router.post('/prescriptions/:id/dispense', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rx = id ? await prisma.prescription.findUnique({ where: { id }, include: { ...rxInclude, appointment: { include: { ...rxInclude.appointment.include, invoice: true } } } }) : null;
    if (!rx) return res.status(404).json({ message: 'Resep tidak ditemukan.' });
    if (rx.status === 'DISPENSED') return res.status(409).json({ message: 'Obat untuk resep ini sudah diserahkan.' });
    if (rx.status !== 'READY' || rx.appointment.invoice?.status !== 'PAID') {
      return res.status(409).json({ message: 'Resep belum bisa diserahkan: pembayaran belum dikonfirmasi admin.' });
    }

    const today = todayDate();
    try {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.prescription.updateMany({
          where: { id, status: 'READY' },
          data: { status: 'DISPENSED', dispensedAt: new Date(), dispensedById: req.user.id },
        });
        if (moved.count !== 1) throw new Error('STATE_CHANGED');

        for (const item of rx.items) {
          let need = item.quantity;
          const batches = await tx.medicineBatch.findMany({
            where: { medicineId: item.medicineId, expiryDate: { gt: today }, quantity: { gt: 0 } },
            orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
          });
          for (const b of batches) {
            if (need <= 0) break;
            const take = Math.min(b.quantity, need);
            const upd = await tx.medicineBatch.updateMany({ where: { id: b.id, quantity: { gte: take } }, data: { quantity: { decrement: take } } });
            if (upd.count !== 1) throw new Error('STATE_CHANGED');
            need -= take;
          }
          if (need > 0) throw new Error(`STOCK:${item.medicine.name}`);
        }
      });
    } catch (e) {
      if (e.message === 'STATE_CHANGED') return res.status(409).json({ message: 'Data baru saja berubah, muat ulang lalu coba lagi.' });
      if (e.message.startsWith('STOCK:')) return res.status(409).json({ message: `Stok ${e.message.slice(6)} tidak cukup (tidak termasuk batch kedaluwarsa).` });
      throw e;
    }

    await audit(req.user.id, 'PRESCRIPTION_DISPENSED', 'Prescription', `#${id} ${rx.items.length} jenis obat`);
    const done = await prisma.prescription.findUnique({ where: { id }, include: rxInclude });
    res.json({ data: shapeRx(done) });
  } catch (e) {
    next(e);
  }
});

/* ---------- Data obat, stok, batch ---------- */

async function medicineStats(where = {}) {
  const today = todayDate();
  const rows = await prisma.medicine.findMany({
    where,
    orderBy: { name: 'asc' },
    include: { batches: { where: { quantity: { gt: 0 } }, select: { quantity: true, expiryDate: true } } },
  });
  return rows.map((m) => {
    const valid = m.batches.filter((b) => b.expiryDate > today);
    const stock = valid.reduce((s, b) => s + b.quantity, 0);
    const expiredQty = m.batches.filter((b) => b.expiryDate <= today).reduce((s, b) => s + b.quantity, 0);
    const nearest = valid.length ? valid.map((b) => b.expiryDate).sort((a, b) => a - b)[0] : null;
    return {
      id: m.id,
      name: m.name,
      unit: m.unit,
      price: m.price,
      minStock: m.minStock,
      isActive: m.isActive,
      stock,
      expiredQty,
      nearestExpiry: nearest ? dateStr(nearest) : null,
      lowStock: m.isActive && stock <= m.minStock,
    };
  });
}

router.get('/summary', async (_req, res, next) => {
  try {
    const now = nowInClinic().date;
    const today = dateOnly(now);
    const warnUntil = dateOnly(addDays(now, EXPIRY_WARN_DAYS));
    const startOfDay = new Date(`${now}T00:00:00+07:00`);
    const [ready, dispensedToday, meds, expiringSoon] = await Promise.all([
      prisma.prescription.count({ where: { status: 'READY' } }),
      prisma.prescription.count({ where: { status: 'DISPENSED', dispensedAt: { gte: startOfDay } } }),
      medicineStats({ isActive: true }),
      prisma.medicineBatch.count({ where: { quantity: { gt: 0 }, expiryDate: { gt: today, lte: warnUntil } } }),
    ]);
    res.json({
      data: {
        readyPrescriptions: ready,
        dispensedToday,
        lowStock: meds.filter((m) => m.lowStock).length,
        expiringSoon,
        expiredWithStock: meds.filter((m) => m.expiredQty > 0).length,
      },
    });
  } catch (e) {
    next(e);
  }
});

router.get('/medicines', async (_req, res, next) => {
  try {
    res.json({ data: await medicineStats() });
  } catch (e) {
    next(e);
  }
});

const medicineSchema = z.object({
  name: z.string().trim().min(2, 'Nama obat minimal 2 huruf').max(100),
  unit: z.string().trim().min(1, 'Satuan wajib diisi').max(30),
  price: z.coerce.number().int().min(0, 'Harga tidak boleh negatif').max(100_000_000),
  minStock: z.coerce.number().int().min(0).max(100000).default(10),
});

router.post('/medicines', async (req, res, next) => {
  try {
    const parsed = medicineSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    try {
      const m = await prisma.medicine.create({ data: parsed.data });
      await audit(req.user.id, 'MEDICINE_CREATED', 'Medicine', `#${m.id} ${m.name}`);
      res.status(201).json({ data: m });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Nama obat sudah ada.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

const medicineUpdateSchema = medicineSchema.partial().extend({ isActive: z.boolean().optional() });

router.patch('/medicines/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = medicineUpdateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    if (!Object.keys(parsed.data).length) return res.status(400).json({ message: 'Tidak ada data yang diubah.' });
    const exists = id ? await prisma.medicine.findUnique({ where: { id } }) : null;
    if (!exists) return res.status(404).json({ message: 'Obat tidak ditemukan.' });
    try {
      const m = await prisma.medicine.update({ where: { id }, data: parsed.data });
      await audit(req.user.id, 'MEDICINE_UPDATED', 'Medicine', `#${id} ${Object.keys(parsed.data).join(', ')}`);
      res.json({ data: m });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Nama obat sudah dipakai obat lain.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

router.get('/medicines/:id/batches', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = id ? await prisma.medicineBatch.findMany({ where: { medicineId: id }, orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }] }) : [];
    const today = todayDate();
    res.json({
      data: rows.map((b) => ({
        id: b.id,
        batchNumber: b.batchNumber,
        expiryDate: dateStr(b.expiryDate),
        quantity: b.quantity,
        expired: b.expiryDate <= today,
      })),
    });
  } catch (e) {
    next(e);
  }
});

const batchSchema = z.object({
  batchNumber: z.string().trim().min(1, 'Nomor batch wajib diisi').max(50),
  expiryDate: z.string(),
  quantity: z.coerce.number().int().min(1, 'Jumlah minimal 1').max(1_000_000),
});

// Tambah stok masuk = batch baru
router.post('/medicines/:id/batches', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const { batchNumber, expiryDate, quantity } = parsed.data;
    if (!isValidDateStr(expiryDate)) return res.status(400).json({ message: 'Tanggal kedaluwarsa harus berformat YYYY-MM-DD.' });
    if (dateOnly(expiryDate) <= todayDate()) return res.status(400).json({ message: 'Tanggal kedaluwarsa harus setelah hari ini.' });
    const med = id ? await prisma.medicine.findUnique({ where: { id } }) : null;
    if (!med) return res.status(404).json({ message: 'Obat tidak ditemukan.' });
    try {
      const b = await prisma.medicineBatch.create({ data: { medicineId: id, batchNumber, expiryDate: dateOnly(expiryDate), quantity } });
      await audit(req.user.id, 'STOCK_IN', 'MedicineBatch', `${med.name} batch ${batchNumber} +${quantity}`);
      res.status(201).json({ data: { id: b.id, batchNumber, expiryDate, quantity } });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Nomor batch itu sudah ada untuk obat ini.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

const adjustSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(3, 'Alasan koreksi minimal 3 huruf').max(200),
});

// Koreksi stok batch (hasil hitung fisik, barang rusak, dll). Wajib alasan, tercatat di audit log.
router.patch('/batches/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = adjustSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const b = id ? await prisma.medicineBatch.findUnique({ where: { id }, include: { medicine: { select: { name: true } } } }) : null;
    if (!b) return res.status(404).json({ message: 'Batch tidak ditemukan.' });
    const updated = await prisma.medicineBatch.update({ where: { id }, data: { quantity: parsed.data.quantity } });
    await audit(req.user.id, 'STOCK_ADJUSTED', 'MedicineBatch', `${b.medicine.name} batch ${b.batchNumber}: ${b.quantity} -> ${parsed.data.quantity} (${parsed.data.reason})`);
    res.json({ data: { id: updated.id, quantity: updated.quantity } });
  } catch (e) {
    next(e);
  }
});

export default router;
