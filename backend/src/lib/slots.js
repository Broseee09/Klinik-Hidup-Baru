export const CLINIC_TZ = 'Asia/Jakarta';
export const MAX_DAYS_AHEAD = 30;
// Status yang masih "memakai" slot. Ditolak / dibatalkan / tidak datang membebaskan slot.
export const BLOCKING_STATUSES = ['PENDING', 'APPROVED', 'IN_EXAMINATION', 'COMPLETED'];

export function nowInClinic() {
  const s = new Date().toLocaleString('sv-SE', { timeZone: CLINIC_TZ }); // "2026-11-30 13:02:11"
  const [date, time] = s.split(' ');
  const [h, m] = time.split(':').map(Number);
  return { date, minutes: h * 60 + m };
}

export const toMinutes = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export const toTime = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export const dateOnly = (s) => new Date(`${s}T00:00:00Z`);
export const dateStr = (d) => d.toISOString().slice(0, 10);
export const dayOfWeek = (s) => dateOnly(s).getUTCDay();

export function isValidDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = dateOnly(s);
  return !Number.isNaN(d.getTime()) && dateStr(d) === s;
}

export function addDays(s, n) {
  const d = dateOnly(s);
  d.setUTCDate(d.getUTCDate() + n);
  return dateStr(d);
}

// Dari jadwal praktik (mis. 08:00-12:00, 30 menit) jadi daftar jam: 08:00, 08:30, ... 11:30
export function generateTimes(schedules) {
  const out = new Set();
  for (const s of schedules) {
    const end = toMinutes(s.endTime);
    for (let t = toMinutes(s.startTime); t + s.slotMinutes <= end; t += s.slotMinutes) out.add(toTime(t));
  }
  return [...out].sort();
}

export async function getSlots(prisma, doctorId, date) {
  const now = nowInClinic();
  const schedules = await prisma.doctorSchedule.findMany({
    where: { doctorId, dayOfWeek: dayOfWeek(date), isActive: true },
  });
  const times = generateTimes(schedules);
  const taken = await prisma.appointment.findMany({
    where: { doctorId, date: dateOnly(date), status: { in: BLOCKING_STATUSES } },
    select: { time: true },
  });
  const takenSet = new Set(taken.map((t) => t.time));
  return times.map((time) => {
    const past = date < now.date || (date === now.date && toMinutes(time) <= now.minutes);
    return { time, available: !takenSet.has(time) && !past };
  });
}
