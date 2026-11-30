import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const ADMIN_PASSWORD = 'AdminKlinik123';
const DEMO_PASSWORD = 'DemoPassword123';

const POLI = [
  { name: 'Poli Umum', description: 'Pemeriksaan kesehatan umum, demam, flu, dan keluhan sehari-hari.', fee: 75000 },
  { name: 'Poli Gigi', description: 'Pemeriksaan, pembersihan, dan perawatan gigi serta mulut.', fee: 100000 },
  { name: 'Poli Anak', description: 'Kesehatan bayi dan anak, imunisasi, serta tumbuh kembang.', fee: 120000 },
  { name: 'Poli Kandungan', description: 'Kesehatan ibu hamil dan organ reproduksi wanita.', fee: 150000 },
  { name: 'Poli Mata', description: 'Pemeriksaan penglihatan dan penyakit mata.', fee: 130000 },
];

// days: 1 = Senin ... 6 = Sabtu. Tiap dokter punya jam praktik berbeda.
const DOCTORS = [
  { email: 'dr.sari@klinik.local', name: 'dr. Sari Wulandari', poli: 'Poli Umum', bio: 'Dokter umum, 8 tahun pengalaman.', days: [1, 3, 5], start: '08:00', end: '12:00' },
  { email: 'dr.budi@klinik.local', name: 'dr. Budi Santoso', poli: 'Poli Umum', bio: 'Dokter umum, fokus penyakit dalam ringan.', days: [2, 4, 6], start: '13:00', end: '17:00' },
  { email: 'drg.bima@klinik.local', name: 'drg. Bima Prakoso', poli: 'Poli Gigi', bio: 'Dokter gigi, spesialisasi perawatan saluran akar.', days: [1, 3, 5], start: '09:00', end: '13:00' },
  { email: 'drg.citra@klinik.local', name: 'drg. Citra Lestari', poli: 'Poli Gigi', bio: 'Dokter gigi, ramah anak.', days: [2, 4], start: '14:00', end: '18:00' },
  { email: 'dr.nadia@klinik.local', name: 'dr. Nadia Rahmawati, Sp.A', poli: 'Poli Anak', bio: 'Spesialis anak, imunisasi dan tumbuh kembang.', days: [1, 2, 4], start: '08:00', end: '11:00' },
  { email: 'dr.rendra@klinik.local', name: 'dr. Rendra Wijaya, Sp.A', poli: 'Poli Anak', bio: 'Spesialis anak, alergi dan asma.', days: [3, 5], start: '13:00', end: '16:00' },
  { email: 'dr.maya@klinik.local', name: 'dr. Maya Anggraini, Sp.OG', poli: 'Poli Kandungan', bio: 'Spesialis kandungan, pemantauan kehamilan.', days: [1, 3], start: '10:00', end: '14:00' },
  { email: 'dr.hendra@klinik.local', name: 'dr. Hendra Kusuma, Sp.OG', poli: 'Poli Kandungan', bio: 'Spesialis kandungan, program hamil.', days: [2, 5], start: '15:00', end: '18:00' },
  { email: 'dr.fajar@klinik.local', name: 'dr. Fajar Nugroho, Sp.M', poli: 'Poli Mata', bio: 'Spesialis mata, katarak dan glaukoma.', days: [2, 4, 6], start: '08:00', end: '12:00' },
  { email: 'dr.laila@klinik.local', name: 'dr. Laila Hakim, Sp.M', poli: 'Poli Mata', bio: 'Spesialis mata, gangguan refraksi.', days: [1, 3, 5], start: '14:00', end: '17:00' },
];

const MEDICINES = [
  { name: 'Paracetamol 500 mg', unit: 'tablet', price: 1500 },
  { name: 'Amoxicillin 500 mg', unit: 'kapsul', price: 3000 },
  { name: 'Ibuprofen 400 mg', unit: 'tablet', price: 2500 },
  { name: 'Cetirizine 10 mg', unit: 'tablet', price: 2000 },
  { name: 'Antasida Doen', unit: 'tablet', price: 1000 },
  { name: 'Vitamin C 500 mg', unit: 'tablet', price: 1200 },
  { name: 'Sirup Paracetamol Anak', unit: 'botol', price: 22000 },
  { name: 'Tetes Mata Artificial Tears', unit: 'botol', price: 35000 },
];

async function upsertUser(email, name, role, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name, role, passwordHash },
  });
}

async function main() {
  await prisma.clinicSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      name: 'Klinik Hidup Baru',
      address: 'Jl. Contoh No. 1, Salatiga',
      phone: '0298 123456',
      bankName: 'BCA',
      bankAccount: '1234567890 a.n. Klinik Hidup Baru',
      qrisNote: 'Scan QRIS di kasir klinik',
    },
  });

  await upsertUser('admin@klinik.local', 'Admin Klinik', 'ADMIN', ADMIN_PASSWORD);
  await upsertUser('apoteker@klinik.local', 'Apoteker Klinik', 'PHARMACIST', DEMO_PASSWORD);

  const pasien = await upsertUser('pasien@klinik.local', 'Pasien Demo', 'PATIENT', DEMO_PASSWORD);
  await prisma.patient.upsert({ where: { userId: pasien.id }, update: {}, create: { userId: pasien.id } });

  const poliByName = {};
  for (const p of POLI) {
    poliByName[p.name] = await prisma.poli.upsert({
      where: { name: p.name },
      update: {},
      create: { name: p.name, description: p.description },
    });
  }

  for (const d of DOCTORS) {
    const user = await upsertUser(d.email, d.name, 'DOCTOR', DEMO_PASSWORD);
    const poli = poliByName[d.poli];
    const fee = POLI.find((p) => p.name === d.poli).fee;
    const doctor = await prisma.doctor.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, poliId: poli.id, bio: d.bio, fee },
    });
    await prisma.doctorSchedule.deleteMany({ where: { doctorId: doctor.id } });
    await prisma.doctorSchedule.createMany({
      data: d.days.map((day) => ({ doctorId: doctor.id, dayOfWeek: day, startTime: d.start, endTime: d.end, slotMinutes: 30 })),
    });
  }

  for (const m of MEDICINES) {
    const medicine = await prisma.medicine.upsert({ where: { name: m.name }, update: {}, create: m });
    await prisma.medicineBatch.upsert({
      where: { medicineId_batchNumber: { medicineId: medicine.id, batchNumber: 'B-2026-01' } },
      update: {},
      create: { medicineId: medicine.id, batchNumber: 'B-2026-01', expiryDate: new Date('2028-12-31'), quantity: 200 },
    });
  }

  console.log('[seed] selesai: 5 poli, 10 dokter, 1 admin, 1 apoteker, 1 pasien, 8 obat.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
