import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { dateOnly, nowInClinic } from '../lib/slots.js';

const router = Router();

// Daftar obat aktif beserta total stok yang belum kedaluwarsa (dipakai dokter saat menulis resep)
router.get('/', requireAuth, requireRole('DOCTOR', 'PHARMACIST', 'ADMIN'), async (_req, res, next) => {
  try {
    const today = dateOnly(nowInClinic().date);
    const rows = await prisma.medicine.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { batches: { where: { expiryDate: { gt: today }, quantity: { gt: 0 } }, select: { quantity: true } } },
    });
    res.json({
      data: rows.map((m) => ({
        id: m.id,
        name: m.name,
        unit: m.unit,
        price: m.price,
        stock: m.batches.reduce((sum, b) => sum + b.quantity, 0),
      })),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
