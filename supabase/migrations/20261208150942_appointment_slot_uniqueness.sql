-- 004_appointment_slot_uniqueness.sql
-- Prevent double-booking of exclusive appointment slots
-- This is a complementary constraint to the token uniqueness index

-- Unique constraint to prevent two active appointments from occupying the same slot
-- A "slot" is defined by doctor_id, slot_date, slot_start_time, slot_end_time
-- Only applies to active appointments (not COMPLETED, CANCELLED, NO_SHOW, SKIPPED)
CREATE UNIQUE INDEX uq_appointments_active_slot
    ON appointments (doctor_id, slot_date, slot_start_time, slot_end_time)
    WHERE deleted_at IS NULL
    AND state NOT IN ('COMPLETED', 'CANCELLED', 'NO_SHOW', 'SKIPPED');

-- Note: This complements the existing uq_appointments_active_token index which
-- enforces token_number uniqueness. Together they ensure:
-- 1. No two active appointments can have the same token_number for the same doctor/date
-- 2. No two active appointments can occupy the same time slot for the same doctor/date