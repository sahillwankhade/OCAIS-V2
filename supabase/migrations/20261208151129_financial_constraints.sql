-- 005_financial_constraints.sql
-- Financial integrity constraints for payments and related tables

-- Ensure payments.amount is non-negative and within valid range
-- Using integer minor units (paise/cents) as specified in the requirements
ALTER TABLE payments ADD CONSTRAINT chk_payments_amount_nonnegative
    CHECK (amount >= 0);

-- Ensure appointments.amount_paid is non-negative
ALTER TABLE appointments ADD CONSTRAINT chk_appointments_amount_paid_nonnegative
    CHECK (amount_paid >= 0);

-- Ensure doctors.consultation_fee is positive
ALTER TABLE doctors ADD CONSTRAINT chk_doctors_consultation_fee_positive
    CHECK (consultation_fee > 0);

-- Payment status transitions validation
-- Ensure only valid payment status transitions are allowed
-- This is enforced at application level but we add a check constraint for data integrity
ALTER TABLE payments ADD CONSTRAINT chk_payments_status_valid
    CHECK (status IN ('PENDING', 'PAID', 'REFUNDED', 'FAILED'));

-- Ensure payment_method is valid
ALTER TABLE payments ADD CONSTRAINT chk_payments_method_valid
    CHECK (method IN ('CASH', 'UPI', 'CARD', 'RAZORPAY', 'ONLINE_MOCK'));