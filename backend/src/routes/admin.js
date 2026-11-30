import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { dateOnly, nowInClinic } from '../lib/slots.js';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

/* ---------- Util ---------- */

// bcryptjs atau bcrypt, mana yang terpasang di projectmu
let _bcrypt;
async function hashPassword(pw) {
  if (!_bcrypt) {
    const m = await import('bcryptjs').catch(() => import('bcrypt'));
    _bcrypt = m.default ?? m;
  }
  return _bcrypt.hash(pw, 10);
}

const optText = (max) =>
  z.string().trim().max(max).nullable().optional().transform((v) => (v === undefined ? undefined : v || null));
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const passwordSchema = z.string().min(8, 'Password minimal 8 karakter').max(100);
const todayDate = () => dateOnly(nowInClinic().date);
const firstError = (p) => p.error.issues[0].message;
const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

/* ---------- Ringkasan dashboard ---------- */

router.get('/summary', async (_req, res, next) => {
  try {
    const now = nowInClinic().date;
    const start = new Date(`${now}T00:00:00+07:00`);
    const end = new Date(start.getTime() + 24 * 3600 * 1000);
    const [activeDoctors, waitingConfirmation, appointmentsToday, income] = await Promise.all([
      prisma.doctor.count({ where: { isActive: true } }),
      prisma.invoice.count({ where: { status: 'WAITING_CONFIRMATION' } }),
      prisma.appointment.count({ where: { date: dateOnly(now), status: { in: ['PENDING', 'APPROVED', 'IN_EXAMINATION', 'COMPLETED'] } } }),
      prisma.invoice.aggregate({ where: { status: 'PAID', paidAt: { gte: start, lt: end } }, _sum: { total: true } }),
    ]);
    res.json({ data: { activeDoctors, waitingConfirmation, appointmentsToday, incomeToday: income._sum.total ?? 0 } });
  } catch (e) {
    next(e);
  }
});

/* ---------- Poli ---------- */

router.get('/polis', async (_req, res, next) => {
  try {
    const rows = await prisma.poli.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { doctors: true } } } });
    res.json({ data: rows.map((p) => ({ id: p.id, name: p.name, description: p.description, isActive: p.isActive, doctors: p._count.doctors })) });
  } catch (e) {
    next(e);
  }
});

const poliSchema = z.object({
  name: z.string().trim().min(2, 'Nama poli minimal 2 huruf').max(80),
  description: optText(300),
});

router.post('/polis', async (req, res, next) => {
  try {
    const parsed = poliSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    try {
      const p = await prisma.poli.create({ data: parsed.data });
      await audit(req.user.id, 'POLI_CREATED', 'Poli', `#${p.id} ${p.name}`);
      res.status(201).json({ data: p });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Nama poli sudah ada.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

router.patch('/polis/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = poliSchema.partial().extend({ isActive: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const data = clean(parsed.data);
    if (!Object.keys(data).length) return res.status(400).json({ message: 'Tidak ada data yang diubah.' });
    if (!id || !(await prisma.poli.findUnique({ where: { id } }))) return res.status(404).json({ message: 'Poli tidak ditemukan.' });
    try {
      const p = await prisma.poli.update({ where: { id }, data });
      await audit(req.user.id, 'POLI_UPDATED', 'Poli', `#${id} ${Object.keys(data).join(', ')}`);
      res.json({ data: p });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Nama poli sudah dipakai poli lain.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

/* ---------- Dokter ---------- */

const doctorInclude = {
  user: { select: { name: true, email: true, phone: true, isActive: true } },
  poli: { select: { name: true } },
};

const shapeDoctor = (d) => ({
  id: d.id,
  userId: d.userId,
  name: d.user.name,
  email: d.user.email,
  phone: d.user.phone,
  poliId: d.poliId,
  poli: d.poli.name,
  fee: d.fee,
  bio: d.bio,
  isActive: d.isActive,
});

router.get('/doctors', async (_req, res, next) => {
  try {
    const rows = await prisma.doctor.findMany({ orderBy: { id: 'asc' }, include: doctorInclude });
    res.json({ data: rows.map(shapeDoctor) });
  } catch (e) {
    next(e);
  }
});

const doctorSchema = z.object({
  name: z.string().trim().min(3, 'Nama dokter minimal 3 huruf').max(100),
  email: z.string().trim().toLowerCase().email('Email tidak valid'),
  phone: optText(20),
  password: passwordSchema,
  poliId: z.coerce.number().int().positive('Poli wajib dipilih'),
  fee: z.coerce.number().int().min(0, 'Biaya tidak boleh negatif').max(100_000_000),
  bio: optText(500),
});

router.post('/doctors', async (req, res, next) => {
  try {
    const parsed = doctorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const { password, poliId, fee, bio, ...u } = parsed.data;
    const poli = await prisma.poli.findUnique({ where: { id: poliId } });
    if (!poli || !poli.isActive) return res.status(400).json({ message: 'Poli tidak ditemukan atau tidak aktif.' });
    const passwordHash = await hashPassword(password);
    try {
      const user = await prisma.user.create({
        data: { ...u, passwordHash, role: 'DOCTOR', mustChangePassword: true, doctor: { create: { poliId, fee, bio } } },
        include: { doctor: { include: doctorInclude } },
      });
      await audit(req.user.id, 'DOCTOR_CREATED', 'Doctor', `#${user.doctor.id} ${user.name}`);
      res.status(201).json({ data: shapeDoctor(user.doctor) });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Email sudah terdaftar.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

const doctorUpdateSchema = z.object({
  name: doctorSchema.shape.name.optional(),
  phone: optText(20),
  poliId: z.coerce.number().int().positive().optional(),
  fee: doctorSchema.shape.fee.optional(),
  bio: optText(500),
  isActive: z.boolean().optional(),
});

router.patch('/doctors/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = doctorUpdateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const d = clean(parsed.data);
    if (!Object.keys(d).length) return res.status(400).json({ message: 'Tidak ada data yang diubah.' });
    const doc = id ? await prisma.doctor.findUnique({ where: { id } }) : null;
    if (!doc) return res.status(404).json({ message: 'Dokter tidak ditemukan.' });
    if (d.poliId && !(await prisma.poli.findUnique({ where: { id: d.poliId } }))) return res.status(400).json({ message: 'Poli tidak ditemukan.' });
    if (d.isActive === false) {
      const open = await prisma.appointment.count({
        where: { doctorId: id, date: { gte: todayDate() }, status: { in: ['PENDING', 'APPROVED', 'IN_EXAMINATION'] } },
      });
      if (open > 0) return res.status(409).json({ message: `Dokter masih punya ${open} janji yang belum selesai. Selesaikan atau batalkan dulu.` });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const userData = clean({ name: d.name, phone: d.phone, isActive: d.isActive });
      if (Object.keys(userData).length) await tx.user.update({ where: { id: doc.userId }, data: userData });
      return tx.doctor.update({
        where: { id },
        data: clean({ poliId: d.poliId, fee: d.fee, bio: d.bio, isActive: d.isActive }),
        include: doctorInclude,
      });
    });
    await audit(req.user.id, 'DOCTOR_UPDATED', 'Doctor', `#${id} ${Object.keys(d).join(', ')}`);
    res.json({ data: shapeDoctor(updated) });
  } catch (e) {
    next(e);
  }
});

/* ---------- Jadwal praktik dokter ---------- */

const shapeSchedule = (s) => ({ id: s.id, doctorId: s.doctorId, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, slotMinutes: s.slotMinutes, isActive: s.isActive });

async function overlaps(doctorId, dayOfWeek, startTime, endTime, exceptId = 0) {
  const others = await prisma.doctorSchedule.findMany({ where: { doctorId, dayOfWeek, isActive: true, id: { not: exceptId } } });
  return others.some((o) => startTime < o.endTime && endTime > o.startTime);
}

router.get('/doctors/:id/schedules', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = id ? await prisma.doctorSchedule.findMany({ where: { doctorId: id }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] }) : [];
    res.json({ data: rows.map(shapeSchedule) });
  } catch (e) {
    next(e);
  }
});

const scheduleSchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(HHMM, 'Jam mulai harus berformat HH:MM'),
  endTime: z.string().regex(HHMM, 'Jam selesai harus berformat HH:MM'),
  slotMinutes: z.coerce.number().int().min(10, 'Durasi slot minimal 10 menit').max(120).default(30),
});

router.post('/doctors/:id/schedules', async (req, res, next) => {
  try {
    const doctorId = Number(req.params.id);
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const s = parsed.data;
    if (s.startTime >= s.endTime) return res.status(400).json({ message: 'Jam selesai harus setelah jam mulai.' });
    if (!doctorId || !(await prisma.doctor.findUnique({ where: { id: doctorId } }))) return res.status(404).json({ message: 'Dokter tidak ditemukan.' });
    if (await overlaps(doctorId, s.dayOfWeek, s.startTime, s.endTime)) return res.status(409).json({ message: 'Jadwal bentrok dengan jadwal lain di hari yang sama.' });
    const row = await prisma.doctorSchedule.create({ data: { doctorId, ...s } });
    await audit(req.user.id, 'SCHEDULE_CREATED', 'DoctorSchedule', `dokter #${doctorId} hari ${s.dayOfWeek} ${s.startTime}-${s.endTime}`);
    res.status(201).json({ data: shapeSchedule(row) });
  } catch (e) {
    next(e);
  }
});

router.patch('/schedules/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = scheduleSchema.omit({ dayOfWeek: true }).partial().extend({ isActive: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const d = clean(parsed.data);
    if (!Object.keys(d).length) return res.status(400).json({ message: 'Tidak ada data yang diubah.' });
    const cur = id ? await prisma.doctorSchedule.findUnique({ where: { id } }) : null;
    if (!cur) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
    const next_ = { ...cur, ...d };
    if (next_.startTime >= next_.endTime) return res.status(400).json({ message: 'Jam selesai harus setelah jam mulai.' });
    if (next_.isActive && (await overlaps(cur.doctorId, cur.dayOfWeek, next_.startTime, next_.endTime, id))) {
      return res.status(409).json({ message: 'Jadwal bentrok dengan jadwal lain di hari yang sama.' });
    }
    const row = await prisma.doctorSchedule.update({ where: { id }, data: d });
    await audit(req.user.id, 'SCHEDULE_UPDATED', 'DoctorSchedule', `#${id} ${Object.keys(d).join(', ')}`);
    res.json({ data: shapeSchedule(row) });
  } catch (e) {
    next(e);
  }
});

router.delete('/schedules/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const cur = id ? await prisma.doctorSchedule.findUnique({ where: { id } }) : null;
    if (!cur) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
    await prisma.doctorSchedule.delete({ where: { id } });
    await audit(req.user.id, 'SCHEDULE_DELETED', 'DoctorSchedule', `#${id} dokter #${cur.doctorId} hari ${cur.dayOfWeek} ${cur.startTime}-${cur.endTime}`);
    res.json({ data: { id } });
  } catch (e) {
    next(e);
  }
});

/* ---------- Akun staf (admin dan apoteker) ---------- */

const STAFF_ROLES = ['ADMIN', 'PHARMACIST'];
const shapeUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, isActive: u.isActive, createdAt: u.createdAt });

router.get('/staff', async (_req, res, next) => {
  try {
    const rows = await prisma.user.findMany({ where: { role: { in: STAFF_ROLES } }, orderBy: { id: 'asc' } });
    res.json({ data: rows.map(shapeUser) });
  } catch (e) {
    next(e);
  }
});

const staffSchema = z.object({
  name: z.string().trim().min(3, 'Nama minimal 3 huruf').max(100),
  email: z.string().trim().toLowerCase().email('Email tidak valid'),
  phone: optText(20),
  password: passwordSchema,
  role: z.enum(STAFF_ROLES, { message: 'Peran harus ADMIN atau PHARMACIST' }),
});

router.post('/staff', async (req, res, next) => {
  try {
    const parsed = staffSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const { password, ...rest } = parsed.data;
    const passwordHash = await hashPassword(password);
    try {
      const u = await prisma.user.create({ data: { ...rest, passwordHash, mustChangePassword: true } });
      await audit(req.user.id, 'STAFF_CREATED', 'User', `#${u.id} ${u.name} (${u.role})`);
      res.status(201).json({ data: shapeUser(u) });
    } catch (e) {
      if (e.code === 'P2002') return res.status(409).json({ message: 'Email sudah terdaftar.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

router.patch('/staff/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = z.object({ name: staffSchema.shape.name.optional(), phone: optText(20), isActive: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const d = clean(parsed.data);
    if (!Object.keys(d).length) return res.status(400).json({ message: 'Tidak ada data yang diubah.' });
    if (id === req.user.id && d.isActive === false) return res.status(400).json({ message: 'Kamu tidak bisa menonaktifkan akunmu sendiri.' });
    const cur = id ? await prisma.user.findFirst({ where: { id, role: { in: STAFF_ROLES } } }) : null;
    if (!cur) return res.status(404).json({ message: 'Akun staf tidak ditemukan.' });
    const u = await prisma.user.update({ where: { id }, data: d });
    await audit(req.user.id, 'STAFF_UPDATED', 'User', `#${id} ${Object.keys(d).join(', ')}`);
    res.json({ data: shapeUser(u) });
  } catch (e) {
    next(e);
  }
});

// Atur ulang password akun non-pasien (dokter, apoteker, admin). Pengguna diminta ganti password saat login berikutnya.
router.post('/users/:id/reset-password', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = z.object({ password: passwordSchema }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const cur = id ? await prisma.user.findFirst({ where: { id, role: { not: 'PATIENT' } } }) : null;
    if (!cur) return res.status(404).json({ message: 'Akun tidak ditemukan.' });
    await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(parsed.data.password), mustChangePassword: true } });
    await audit(req.user.id, 'PASSWORD_RESET', 'User', `#${id} ${cur.name}`);
    res.json({ data: { id } });
  } catch (e) {
    next(e);
  }
});

/* ---------- Laporan kas ---------- */

const WIB_MS = 7 * 3600 * 1000;
const wibDay = (d) => new Date(d.getTime() + WIB_MS).toISOString().slice(0, 10);
const blank = () => ({
  count: 0,
  consultationFee: 0,
  medicineTotal: 0,
  total: 0,
  byMethod: { CASH: { count: 0, total: 0 }, TRANSFER: { count: 0, total: 0 }, QRIS: { count: 0, total: 0 } },
});
function addInvoice(acc, inv) {
  acc.count += 1;
  acc.consultationFee += inv.consultationFee;
  acc.medicineTotal += inv.medicineTotal;
  acc.total += inv.total;
  if (inv.method && acc.byMethod[inv.method]) {
    acc.byMethod[inv.method].count += 1;
    acc.byMethod[inv.method].total += inv.total;
  }
}
const paidBetween = (from, to) =>
  prisma.invoice.findMany({
    where: { status: 'PAID', paidAt: { gte: from, lt: to } },
    select: { consultationFee: true, medicineTotal: true, total: true, method: true, paidAt: true },
    orderBy: { paidAt: 'asc' },
  });

// Rekap harian dalam satu bulan: /api/admin/reports/cash?month=2026-12
router.get('/reports/cash', async (req, res, next) => {
  try {
    const month = req.query.month ?? nowInClinic().date.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ message: 'Bulan harus berformat YYYY-MM.' });
    const [y, m] = month.split('-').map(Number);
    const nextMonth = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
    const rows = await paidBetween(new Date(`${month}-01T00:00:00+07:00`), new Date(`${nextMonth}-01T00:00:00+07:00`));
    const summary = blank();
    const days = new Map();
    for (const inv of rows) {
      addInvoice(summary, inv);
      const key = wibDay(inv.paidAt);
      if (!days.has(key)) days.set(key, blank());
      addInvoice(days.get(key), inv);
    }
    res.json({ data: { month, summary, days: [...days.entries()].map(([date, v]) => ({ date, ...v })) } });
  } catch (e) {
    next(e);
  }
});

// Rekap bulanan dalam satu tahun: /api/admin/reports/cash/monthly?year=2026
router.get('/reports/cash/monthly', async (req, res, next) => {
  try {
    const year = req.query.year ?? nowInClinic().date.slice(0, 4);
    if (!/^\d{4}$/.test(year)) return res.status(400).json({ message: 'Tahun harus berformat YYYY.' });
    const rows = await paidBetween(new Date(`${year}-01-01T00:00:00+07:00`), new Date(`${Number(year) + 1}-01-01T00:00:00+07:00`));
    const summary = blank();
    const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, ...blank() }));
    for (const inv of rows) {
      addInvoice(summary, inv);
      addInvoice(months[Number(wibDay(inv.paidAt).slice(5, 7)) - 1], inv);
    }
    res.json({ data: { year, summary, months } });
  } catch (e) {
    next(e);
  }
});

/* ---------- Pengaturan klinik ---------- */

router.get('/settings', async (_req, res, next) => {
  try {
    res.json({ data: await prisma.clinicSetting.findUnique({ where: { id: 1 } }) });
  } catch (e) {
    next(e);
  }
});

const settingSchema = z.object({
  name: z.string().trim().min(2, 'Nama klinik wajib diisi').max(100),
  address: z.string().trim().min(3, 'Alamat wajib diisi').max(300),
  phone: z.string().trim().min(3, 'Telepon wajib diisi').max(30),
  logoUrl: optText(300),
  bankName: optText(60),
  bankAccount: optText(60),
  qrisNote: optText(300),
});

router.put('/settings', async (req, res, next) => {
  try {
    const parsed = settingSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: firstError(parsed) });
    const data = clean(parsed.data);
    const row = await prisma.clinicSetting.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
    await audit(req.user.id, 'SETTINGS_UPDATED', 'ClinicSetting', Object.keys(data).join(', '));
    res.json({ data: row });
  } catch (e) {
    next(e);
  }
});

/* ---------- Audit log ---------- */

// /api/admin/audit?page=1&limit=50&action=STOCK_ADJUSTED
router.get('/audit', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const where = req.query.action ? { action: String(req.query.action) } : {};
    const [total, rows] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * limit, take: limit, include: { user: { select: { name: true, role: true } } } }),
    ]);
    res.json({
      data: {
        rows: rows.map((a) => ({ id: a.id, action: a.action, entity: a.entity, detail: a.detail, createdAt: a.createdAt, user: a.user?.name ?? null, role: a.user?.role ?? null })),
        page,
        limit,
        total,
      },
    });
  } catch (e) {
    next(e);
  }
});

export default router;
