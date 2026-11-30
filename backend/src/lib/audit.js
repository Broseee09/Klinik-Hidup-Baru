import { prisma } from './prisma.js';

// Catat aktivitas penting. Kegagalan mencatat tidak boleh menggagalkan proses utama.
export async function audit(userId, action, entity, detail) {
  try {
    await prisma.auditLog.create({ data: { userId, action, entity, detail } });
  } catch (e) {
    console.error('[audit] gagal mencatat', e.message);
  }
}
