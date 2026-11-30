import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { dateStr } from '../lib/slots.js';

const router = Router();
router.use(requireAuth, requireRole('PATIENT'));

function shape(i) {
  return {
    id: i.id,
    appointmentId: i.appointmentId,
    date: dateStr(i.appointment.date),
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
const include = { appointment: { include: { doctor: { include: { user: { select: { name: true } } } } } } };

// Tagihan milik pasien yang login
router.get('/', async (req, res, next) => {
  try {
    const rows = await prisma.invoice.findMany({
      where: { appointment: { patient: { userId: req.user.id } } },
      orderBy: { createdAt: 'desc' },
      include,
    });
    res.json({ data: rows.map(shape) });
  } catch (e) {
    next(e);
  }
});

const paySchema = z.object({
  method: z.enum(['CASH', 'TRANSFER', 'QRIS']),
  note: z.string().trim().max(200).optional(),
  // Tangkapan layar bukti bayar (data URL, sudah dikecilkan oleh browser)
  proofImage: z
    .string()
    .max(2_500_000)
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
    .optional(),
});

// Pasien memilih cara bayar.
// CASH: bayar langsung di kasir (admin yang mengonfirmasi).
// TRANSFER / QRIS: pasien menandai "sudah bayar" + catatan (nama pengirim, jam), lalu menunggu admin.
router.post('/:id/pay', async (req, res, next) => {
  try {
    const parsed = paySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Data pembayaran tidak valid. Pastikan bukti berupa gambar PNG, JPG, atau WEBP.' });
    const { method, note, proofImage } = parsed.data;

    const id = Number(req.params.id);
    const inv = id
      ? await prisma.invoice.findFirst({ where: { id, appointment: { patient: { userId: req.user.id } } } })
      : null;
    if (!inv) return res.status(404).json({ message: 'Tagihan tidak ditemukan.' });
    if (inv.status !== 'UNPAID') {
      return res.status(409).json({ message: inv.status === 'PAID' ? 'Tagihan sudah lunas.' : 'Pembayaran sedang menunggu konfirmasi admin.' });
    }

    let data;
    if (method === 'CASH') {
      data = { method: 'CASH', proofNote: null, proofImage: null };
    } else {
      if (!note || note.length < 3) {
        return res.status(400).json({ message: 'Isi catatan pembayaran (nama pengirim dan jam transfer).' });
      }
      if (!proofImage) {
        return res.status(400).json({ message: 'Unggah tangkapan layar bukti pembayaran.' });
      }
      data = { method, proofNote: note, proofImage, status: 'WAITING_CONFIRMATION' };
    }
    const updated = await prisma.invoice.update({ where: { id }, data, include });
    await audit(req.user.id, 'PAYMENT_SUBMITTED', 'Invoice', `#${id} ${method}`);
    res.json({
      data: shape(updated),
      message: method === 'CASH' ? 'Silakan bayar tunai di kasir klinik.' : 'Pembayaran dikirim, menunggu konfirmasi admin.',
    });
  } catch (e) {
    next(e);
  }
});

export default router;
