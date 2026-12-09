-- seed.sql - Synthetic test data for OCAIS V2 local development
-- DO NOT apply to hosted Supabase without explicit authorization

-- ============================================================================
-- HOSPITAL A: City Medical Center
-- ============================================================================

INSERT INTO hospitals (id, name, address, city, state, pincode, phone, email, opening_time, closing_time, departments, timezone, created_at, updated_at)
VALUES (
    'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID,
    'City Medical Center',
    '123 Main Street',
    'Mumbai',
    'Maharashtra',
    '400001',
    '+91-22-2222-3333',
    'admin@citymedical.in',
    '08:00',
    '20:00',
    ARRAY['General Medicine', 'Cardiology', 'Pediatrics'],
    'Asia/Kolkata',
    NOW(),
    NOW()
);

-- Hospital A Admin
INSERT INTO staff_accounts (id, hospital_id, full_name, role, pin_hash, email, present_today, created_at, updated_at)
VALUES (
    'b2c3d4e5-f6a7-8901-2345-678901bcdef0'::UUID,
    'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID,
    'Dr. Priya Sharma',
    'admin',
    'mock_pin_hash_admin',
    'priya.sharma@citymedical.in',
    FALSE,
    NOW(),
    NOW()
);

-- Hospital A Doctors
INSERT INTO doctors (id, hospital_id, full_name, specialization, qualifications, experience_years, cabin_number, consultation_fee, avg_consult_duration_minutes, is_available, is_paused, delay_minutes, avatar_url, bio, created_at, updated_at)
VALUES
('c3d4e5f6-a7b8-9012-3456-78901cdef012'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'Dr. Ramesh Patel', 'Cardiology', 'MD, DM Cardiology', 12, 'C1', 800, 15, TRUE, FALSE, 0, 'https://picsum.photos/200', 'Senior Cardiologist with 12 years experience', NOW(), NOW()),
('d4e5f6a7-b8c9-0123-4567-8901cdef0123'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'Dr. Anjali Desai', 'Pediatrics', 'MBBS, DCH', 8, 'P1', 500, 12, TRUE, FALSE, 5, 'https://picsum.photos/201', 'Pediatrician specializing in viral illnesses', NOW(), NOW()),
('e5f6a7b8-c9d0-1234-5678-901cdefe0145'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'Dr. Vikram Malhotra', 'General Medicine', 'MBBS, MD General Medicine', 15, 'G1', 600, 10, TRUE, FALSE, 0, 'https://picsum.photos/202', 'General physician with focus on preventive care', NOW(), NOW());

-- Hospital A Receptionist
INSERT INTO staff_accounts (id, hospital_id, full_name, role, pin_hash, email, present_today, created_at, updated_at)
VALUES (
    'f6a7b8c9-d0e1-2345-6789-01cdefe01512'::UUID,
    'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID,
    'Riya Mehta',
    'receptionist',
    'mock_pin_hash_receptionist',
    'riya.mehta@citymedical.in',
    TRUE,
    NOW(),
    NOW()
);

-- Hospital A Patients
INSERT INTO patients (id, user_id, phone, prn, full_name, age, gender, blood_group, address, emergency_contact, email, communication_prefs, privacy_accepted_at, created_at, updated_at)
VALUES
('a1b2c3d4-e5f6-7890-1234-567890a1b234'::UUID, '11111111-1111-1111-1111-111111111111'::UUID, '9876543210', 'PRN001', 'Amit Shah', 34, 'MALE', 'O+', '45 Ground Floor, Andheri West, Mumbai', 'Sumit Shah - 9876543211', 'amit.shah@email.com', '{}', NOW(), NOW(), NOW()),
('a1b2c3d4-e5f6-7890-1234-567890a1b235'::UUID, '22222222-2222-2222-2222-222222222222'::UUID, '9876543212', 'PRN002', 'Sunita Patel', 42, 'FEMALE', 'A+', 'Unit 3, Chembur, Mumbai', 'Ramesh Patel - 9876543213', 'sunita.patel@email.com', '{}', NOW(), NOW(), NOW()),
('a1b2c3d4-e5f6-7890-1234-567890a1b236'::UUID, '33333333-3333-3333-3333-333333333333'::UUID, '9876543214', 'PRN003', 'Arjun Mehta', 28, 'MALE', 'B+', 'Shop 12, Lamington Road, Mumbai', 'Kumar Mehta - 9876543215', 'arjun.mehta@email.com', '{}', NOW(), NOW(), NOW());

-- Hospital A Appointments (sample appointments for today)
INSERT INTO appointments (id, hospital_id, doctor_id, patient_id, family_member_id, token_number, slot_date, slot_start_time, slot_end_time, state, is_walk_in, source, payment_status, payment_method, amount_paid, created_at, updated_at)
VALUES
('11111111-1111-1111-1111-111111111111'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'c3d4e5f6-a7b8-9012-3456-78901cdef012'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890a1b234'::UUID, NULL, 1, CURRENT_DATE, '09:00', '09:15', 'COMPLETED', FALSE, 'booking', 'PAID', 'CASH', 800, NOW(), NOW()),
('22222222-2222-2222-2222-222222222222'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'c3d4e5f6-a7b8-9012-3456-78901cdef012'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890a1b235'::UUID, NULL, 2, CURRENT_DATE, '09:30', '09:45', 'COMPLETED', FALSE, 'booking', 'PAID', 'CASH', 800, NOW(), NOW()),
('33333333-3333-3333-3333-333333333333'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'd4e5f6a7-b8c9-0123-4567-8901cdef0123'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890a1b236'::UUID, NULL, 1, CURRENT_DATE, '10:00', '10:12', 'IN_CONSULT', FALSE, 'booking', 'PENDING', 'ONLINE_MOCK', 500, NOW(), NOW());

-- Hospital A Queue Positions
INSERT INTO queue_positions (id, appointment_id, position, estimated_wait_minutes, calculated_at)
VALUES
('44444444-4444-4444-4444-444444444444'::UUID, '33333333-3333-3333-3333-333333333333'::UUID, 1, 30, NOW());

-- Hospital A Prescriptions
INSERT INTO prescriptions (id, appointment_id, diagnosis, medications, advice, created_at, updated_at)
VALUES
('55555555-5555-5555-5555-555555555555'::UUID, '11111111-1111-1111-1111-111111111111'::UUID, ARRAY['Hypertension'], '[{"name": "Amlodipine", "dosage": "5mg", "frequency": "once daily", "durationDays": 30}]', 'Follow up in 3 months', NOW(), NOW());

-- Hospital A Payments (synthetic)
INSERT INTO payments (id, appointment_id, patient_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, status, method, webhook_payload, created_at, updated_at)
VALUES
('66666666-6666-6666-6666-666666666666'::UUID, '11111111-1111-1111-1111-111111111111'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890a1b234'::UUID, 'order_HospA_001', 'pay_HospA_001', 'sig_mock', 800, 'PAID', 'CASH', NULL, NOW(), NOW());

-- ============================================================================
-- HOSPITAL B: Heritage Clinic
-- ============================================================================

INSERT INTO hospitals (id, name, address, city, state, pincode, phone, email, opening_time, closing_time, departments, timezone, created_at, updated_at)
VALUES (
    'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID,
    'Heritage Clinic',
    '456 Heritage Street',
    'Bangalore',
    'Karnataka',
    '560001',
    '+91-80-2222-4444',
    'info@heritageclinic.in',
    '09:00',
    '18:00',
    ARRAY['Orthopedics', 'Physiotherapy'],
    'Asia/Kolkata',
    NOW(),
    NOW()
);

-- Hospital B Admin
INSERT INTO staff_accounts (id, hospital_id, full_name, role, pin_hash, email, present_today, created_at, updated_at)
VALUES (
    'b2c3d4e5-f6a7-8901-2345-678901bcdef2'::UUID,
    'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID,
    'Dr. Suresh Kumar',
    'admin',
    'mock_pin_hash_admin2',
    'suresh.kumar@heritageclinic.in',
    FALSE,
    NOW(),
    NOW()
);

-- Hospital B Doctors
INSERT INTO doctors (id, hospital_id, full_name, specialization, qualifications, experience_years, cabin_number, consultation_fee, avg_consult_duration_minutes, is_available, is_paused, delay_minutes, avatar_url, bio, created_at, updated_at)
VALUES
('d4e5f6a7-b8c9-0123-4567-8901cdef0213'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID, 'Dr. Nandini Raghavan', 'Orthopedics', 'MBBS, MS Orthopedics', 10, 'O1', 1000, 20, TRUE, FALSE, 0, 'https://picsum.photos/203', 'Orthopedic surgeon with 10 years experience', NOW(), NOW()),
('e5f6a7b8-c9d0-1234-5678-901cdef20145'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID, 'Dr. Karthik Rao', 'Physiotherapy', 'PT, MPT Sports Medicine', 6, 'P1', 400, 30, TRUE, FALSE, 0, 'https://picsum.photos/204', 'Physiotherapist specializing in sports injuries', NOW(), NOW());

-- Hospital B Receptionist
INSERT INTO staff_accounts (id, hospital_id, full_name, role, pin_hash, email, present_today, created_at, updated_at)
VALUES (
    'f6a7b8c9-d0e1-2345-6789-01cdef215123'::UUID,
    'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID,
    'Anjali Krishnan',
    'receptionist',
    'mock_pin_hash_receptionist2',
    'anjali.krishnan@heritageclinic.in',
    TRUE,
    NOW(),
    NOW()
);

-- Hospital B Patients
INSERT INTO patients (id, user_id, phone, prn, full_name, age, gender, blood_group, address, emergency_contact, email, communication_prefs, privacy_accepted_at, created_at, updated_at)
VALUES
('b2c3d4e5-f6a7-8901-2345-678901b2c345'::UUID, '44444444-4444-4444-4444-444444444444'::UUID, '9123456789', 'PRN004', 'Meera Iyer', 38, 'FEMALE', 'AB+', 'Apartment 3B, Indiranagar, Bangalore', 'Rajesh Iyer - 9123456788', 'meera.iyer@email.com', '{}', NOW(), NOW(), NOW()),
('b2c3d4e5-f6a7-8901-2345-678901b2c346'::UUID, '55555555-5555-5555-5555-555555555555'::UUID, '9123456890', 'PRN005', 'Vijay Singh', 45, 'MALE', 'B+', 'Plot 12, HSR Layout, Bangalore', 'Priya Singh - 9123456891', 'vijay.singh@email.com', '{}', NOW(), NOW(), NOW());

-- Hospital B Appointments
INSERT INTO appointments (id, hospital_id, doctor_id, patient_id, family_member_id, token_number, slot_date, slot_start_time, slot_end_time, state, is_walk_in, source, payment_status, payment_method, amount_paid, created_at, updated_at)
VALUES
('77777777-7777-7777-7777-777777777777'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID, 'd4e5f6a7-b8c9-0123-4567-8901cdef0213'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901b2c345'::UUID, NULL, 1, CURRENT_DATE, '09:30', '09:50', 'BOOKED', FALSE, 'booking', 'PENDING', 'ONLINE_MOCK', 1000, NOW(), NOW()),
('88888888-8888-8888-8888-888888888888'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID, 'e5f6a7b8-c9d0-1234-5678-901cdef20145'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901b2c346'::UUID, NULL, 1, CURRENT_DATE, '10:00', '10:30', 'BOOKED', FALSE, 'booking', 'PENDING', 'ONLINE_MOCK', 400, NOW(), NOW());

-- ============================================================================
-- CROSS-HOSPITAL PATIENT (for testing isolation)
-- ============================================================================

INSERT INTO patients (id, user_id, phone, prn, full_name, age, gender, blood_group, emergency_contact, created_at, updated_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccccc'::UUID, '66666666-6666-6666-6666-666666666666'::UUID, '9988776655', 'PRNCROSS', 'Samir Desai', 31, 'MALE', 'O+', 'Sister Rekha - 9988776654', NOW(), NOW());

-- Samir has appointments at both hospitals
INSERT INTO appointments (id, hospital_id, doctor_id, patient_id, token_number, slot_date, slot_start_time, slot_end_time, state, is_walk_in, source, payment_status, payment_method, amount_paid, created_at, updated_at)
VALUES
('99999999-9999-9999-9999-999999999999'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'c3d4e5f6-a7b8-9012-3456-78901cdef012'::UUID, 'cccccccc-cccc-cccc-cccc-cccccccccccc'::UUID, 10, CURRENT_DATE, '11:00', '11:15', 'BOOKED', FALSE, 'booking', 'PENDING', 'ONLINE_MOCK', 800, NOW(), NOW()),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901abcdef'::UUID, 'd4e5f6a7-b8c9-0123-4567-8901cdef0213'::UUID, 'cccccccc-cccc-cccc-cccc-cccccccccccc'::UUID, 2, CURRENT_DATE, '14:00', '14:20', 'IN_CONSULT', FALSE, 'booking', 'PENDING', 'ONLINE_MOCK', 1000, NOW(), NOW());

-- ============================================================================
-- DEVICE IDENTITIES (for testing)
-- ============================================================================

-- Scan Kiosk Device
INSERT INTO hospital_devices (device_id, hospital_id, doctor_id, device_type, last_seen_at, created_at)
VALUES
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'c3d4e5f6-a7b8-9012-3456-78901cdef012'::UUID, 'SCAN', NOW(), NOW());

-- Display Device
INSERT INTO hospital_devices (device_id, hospital_id, doctor_id, device_type, last_seen_at, created_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccccc'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'c3d4e5f6-a7b8-9012-3456-78901cdef012'::UUID, 'DISPLAY', NOW(), NOW());

-- ============================================================================
-- INACTIVE/REVOKED STAFF (for negative testing)
-- ============================================================================

INSERT INTO staff_accounts (id, hospital_id, doctor_id, full_name, role, pin_hash, email, present_today, disabled_at, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddddd'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'e5f6a7b8-c9d0-1234-5678-901cdefe0145'::UUID, 'Rita Sen', 'doctor', 'mock_pin_hash_inactive', 'rita.sen@citymedical.in', FALSE, NOW() - interval '1 day', NOW(), NOW());

-- ============================================================================
-- AUDIT LOGS (sample for testing)
-- ============================================================================

INSERT INTO audit_logs (id, hospital_id, user_id, role, action, entity_type, entity_id, old_state, new_state, metadata, ip_address, user_agent, request_id, created_at)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::UUID, 'a1b2c3d4-e5f6-7890-1234-567890abcdef'::UUID, 'b2c3d4e5-f6a7-8901-2345-678901bcdef0'::UUID, 'admin', 'CREATE', 'appointment', '33333333-3333-3333-3333-333333333333'::UUID, NULL, '{"state":"BOOKED"}', '{}', '127.0.0.1', 'test-agent/1.0', uuid_generate_v4(), NOW());

-- ============================================================================
-- END SEED DATA
-- ============================================================================

SELECT 'Seed data loaded successfully' as message;