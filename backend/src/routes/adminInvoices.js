import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { dateStr } from '../lib/slots.js';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

const STATUSES = ['UNPAID', 'WAITING_CONFIRMATION', 'PAID'];
const include = {
  appointment: {
    include: {
      patient: { include: { user: { select: { name: true } } } },
      doctor: { include: { user: { select: { name: true } } } },
    },
  },
};

function shape(i) {
  return {
    id: i.id,
    appointmentId: i.appointmentId,
    date: dateStr(i.appointment.date),
    patient: i.appointment.patient.user.name,
    doctor: i.appointment.doctor.user.name,
    consultationFee: i.consultationFee,
    medicineTotal: i.medicineTotal,
    total: i.total,
    status: i.status,
    method: i.method,
    proofNote: i.proofNote,
    hasProof: !!i.proofImage,
    paidAt: i.paidAt,
  };
}

// Daftar tagihan: /api/admin/invoices?status=WAITING_CONFIRMATION
router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ message: 'Status tidak valid.' });
    const rows = await prisma.invoice.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      include,
    });
    res.json({ data: rows.map(shape) });
  } catch (e) {
    next(e);
  }
});

// Foto bukti bayar satu tagihan (dipisah dari daftar supaya daftar tetap ringan)
router.get('/:id/proof', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const inv = id ? await prisma.invoice.findUnique({ where: { id }, select: { proofImage: true } }) : null;
    if (!inv || !inv.proofImage) return res.status(404).json({ message: 'Bukti pembayaran tidak ada.' });
    res.json({ data: inv.proofImage });
  } catch (e) {
    next(e);
  }
});

const confirmSchema = z.object({ method: z.enum(['CASH', 'TRANSFER', 'QRIS']).optional() });

// Admin mengonfirmasi uang sudah diterima -> LUNAS, resep jadi siap diserahkan apoteker
router.post('/:id/confirm', async (req, res, next) => {
  try {
    const parsed = confirmSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ message: 'Metode pembayaran tidak valid.' });

    const id = Number(req.params.id);
    const inv = id ? await prisma.invoice.findUnique({ where: { id } }) : null;
    if (!inv) return res.status(404).json({ message: 'Tagihan tidak ditemukan.' });
    if (inv.status === 'PAID') return res.status(409).json({ message: 'Tagihan sudah lunas.' });

    const method = parsed.data.method ?? inv.method;
    if (!method) return res.status(400).json({ message: 'Pilih metode pembayaran (CASH, TRANSFER, atau QRIS).' });

    const updated = await prisma.$transaction(async (tx) => {
      const done = await tx.invoice.update({
        where: { id },
        data: { status: 'PAID', method, paidAt: new Date(), confirmedById: req.user.id },
        include,
      });
      await tx.prescription.updateMany({
        where: { appointmentId: inv.appointmentId, status: 'WAITING_PAYMENT' },
        data: { status: 'READY' },
      });
      return done;
    });
    await audit(req.user.id, 'PAYMENT_CONFIRMED', 'Invoice', `#${id} ${method} total ${inv.total}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

const rejectSchema = z.object({ reason: z.string().trim().min(3, 'Alasan minimal 3 huruf').max(200) });

// Bukti pembayaran tidak cocok -> kembali ke belum bayar
router.post('/:id/reject', async (req, res, next) => {
  try {
    const parsed = rejectSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });

    const id = Number(req.params.id);
    const inv = id ? await prisma.invoice.findUnique({ where: { id } }) : null;
    if (!inv) return res.status(404).json({ message: 'Tagihan tidak ditemukan.' });
    if (inv.status !== 'WAITING_CONFIRMATION') return res.status(409).json({ message: 'Tagihan ini tidak sedang menunggu konfirmasi.' });

    const updated = await prisma.invoice.update({
      where: { id },
      data: { status: 'UNPAID', method: null, proofNote: `Ditolak admin: ${parsed.data.reason}`, proofImage: null },
      include,
    });
    await audit(req.user.id, 'PAYMENT_REJECTED', 'Invoice', `#${id}`);
    res.json({ data: shape(updated) });
  } catch (e) {
    next(e);
  }
});

export default router;
