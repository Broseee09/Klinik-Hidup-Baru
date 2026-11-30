import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { MAX_DAYS_AHEAD, addDays, getSlots, isValidDateStr, nowInClinic } from '../lib/slots.js';

const router = Router();

// Jam yang bisa dipesan untuk satu dokter pada satu tanggal: /api/doctors/1/slots?date=2026-12-02
router.get('/doctors/:id/slots', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const date = req.query.date;
    if (!id) return res.status(400).json({ message: 'ID dokter tidak valid.' });
    if (!isValidDateStr(date)) return res.status(400).json({ message: 'Tanggal harus berformat YYYY-MM-DD.' });

    const doctor = await prisma.doctor.findFirst({ where: { id, isActive: true, poli: { isActive: true } } });
    if (!doctor) return res.status(404).json({ message: 'Dokter tidak ditemukan.' });

    const today = nowInClinic().date;
    if (date > addDays(today, MAX_DAYS_AHEAD)) {
      return res.status(400).json({ message: `Booking maksimal ${MAX_DAYS_AHEAD} hari ke depan.` });
    }
    const slots = await getSlots(prisma, id, date);
    res.json({ data: { date, slots } });
  } catch (e) {
    next(e);
  }
});

export default router;
