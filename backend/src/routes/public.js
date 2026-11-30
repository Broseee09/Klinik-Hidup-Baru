import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

const doctorSelect = {
  id: true,
  bio: true,
  photoUrl: true,
  fee: true,
  user: { select: { name: true } },
  poli: { select: { id: true, name: true } },
  schedules: {
    where: { isActive: true },
    orderBy: { dayOfWeek: 'asc' },
    select: { dayOfWeek: true, startTime: true, endTime: true, slotMinutes: true },
  },
};

function shapeDoctor(d) {
  const { user, ...rest } = d;
  return { ...rest, name: user.name };
}

router.get('/clinic', async (_req, res, next) => {
  try {
    const data = await prisma.clinicSetting.findUnique({ where: { id: 1 } });
    res.json({ data });
  } catch (e) {
    next(e);
  }
});

router.get('/poli', async (_req, res, next) => {
  try {
    const rows = await prisma.poli.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { _count: { select: { doctors: { where: { isActive: true } } } } },
    });
    res.json({
      data: rows.map((p) => ({ id: p.id, name: p.name, description: p.description, doctorCount: p._count.doctors })),
    });
  } catch (e) {
    next(e);
  }
});

// Cari dokter: /api/doctors?q=sari&poliId=2
router.get('/doctors', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const poliId = Number(req.query.poliId) || undefined;
    const rows = await prisma.doctor.findMany({
      where: {
        isActive: true,
        poli: { isActive: true },
        ...(poliId ? { poliId } : {}),
        ...(q
          ? {
              OR: [
                { user: { name: { contains: q, mode: 'insensitive' } } },
                { poli: { name: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      orderBy: { user: { name: 'asc' } },
      select: doctorSelect,
    });
    res.json({ data: rows.map(shapeDoctor) });
  } catch (e) {
    next(e);
  }
});

router.get('/doctors/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'ID dokter tidak valid.' });
    const d = await prisma.doctor.findFirst({ where: { id, isActive: true }, select: doctorSelect });
    if (!d) return res.status(404).json({ message: 'Dokter tidak ditemukan.' });
    res.json({ data: shapeDoctor(d) });
  } catch (e) {
    next(e);
  }
});

export default router;
