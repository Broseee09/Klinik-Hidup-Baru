-- Satu slot (dokter + tanggal + jam) hanya boleh dipakai satu janji yang masih aktif.
-- Janji yang ditolak/dibatalkan/tidak datang tidak menghalangi slot dipesan ulang.
CREATE UNIQUE INDEX "Appointment_active_slot_key"
ON "Appointment" ("doctorId", "date", "time")
WHERE "status" IN ('PENDING', 'APPROVED', 'IN_EXAMINATION', 'COMPLETED');
