# V1 Feature Inventory

## Overview

Complete inventory of features discovered in OCAIS V1 through static code analysis. Each feature is categorized by portal and functional area.

---

## 1. Patient Portal Features

### 1.1 Authentication & Onboarding
| Feature | Status | Description |
|---------|--------|-------------|
| Phone-based OTP Login | ✅ Implemented | 10-digit Indian mobile number, 6-digit OTP via SMS |
| New Patient Registration | ✅ Implemented | Full name, age, gender, blood group, DPDP consent |
| Returning Patient Login | ✅ Implemented | OTP verification, session creation |
| Multi-language Support | ✅ Implemented | English, Hindi, Marathi (i18n) |
| Mock OTP Display | ✅ Development | Shows demo OTP in dev mode |

### 1.2 Appointment Booking
| Feature | Status | Description |
|---------|--------|-------------|
| Doctor Search & Discovery | ✅ Implemented | Search by name, specialty, city, hospital |
| Live Queue Booking | ✅ Implemented | Next available token, no fixed time slots |
| Family Member Booking | ✅ Implemented | Book for dependents (spouse, child, parent) |
| Booking Fee Payment | ✅ Implemented | ₹20 booking fee via Razorpay (mock in dev) |
| WhatsApp/SMS Confirmation | ✅ Implemented | Token number, QR code link, doctor details |

### 1.3 Queue Management
| Feature | Status | Description |
|---------|--------|-------------|
| Live Queue Status | ✅ Implemented | Real-time wait time, current token, position |
| Leave Home By Time | ✅ Implemented | Travel estimate + buffer notification |
| QR Code for Check-in | ✅ Implemented | HMAC-signed payload for cabin scan |
| Queue Refresh | ✅ Implemented | 30-second polling + realtime |

### 1.4 Patient Records
| Feature | Status | Description |
|---------|--------|-------------|
| Appointment History | ✅ Implemented | Upcoming, Past, Cancelled views |
| Profile Management | ✅ Implemented | Edit name, age, gender, blood group |
| Family Members | ✅ Implemented | Add/view dependents |
| Digital Forms | ✅ Partial | Consent, medical history forms |
| Walk-in Claiming | ✅ Implemented | Link walk-in receipt to account |

---

## 2. Hospital Portal Features

### 2.1 Staff Authentication
| Feature | Status | Description |
|---------|--------|-------------|
| Hospital Selection | ✅ Implemented | Search hospital directory by name/city |
| Role Selection | ✅ Implemented | Doctor, Receptionist, Admin |
| Staff Account Selection | ✅ Implemented | Dropdown of staff by role |
| PIN-based Login | ✅ Implemented | 6-16 digit PIN, scrypt hashed |
| Demo PIN | ✅ Development | Shows "123456" in mock mode |

### 2.2 Dashboard (Doctor/Receptionist/Admin)
| Feature | Status | Description |
|---------|--------|-------------|
| KPI Metrics | ✅ Implemented | Total appointments, in-consult, waiting, completed, revenue |
| Doctor Queue Table | ✅ Implemented | Current/next token, waiting count, status |
| Device Status | ✅ Implemented | Scan/Display heartbeat monitoring |
| Quick Links | ✅ Implemented | Scan kiosk, Display board, Doctor console |

### 2.3 Reception Workflow
| Feature | Status | Description |
|---------|--------|-------------|
| Walk-in Registration | ✅ Implemented | Name, age, gender, blood group, phone |
| Patient Check-in | ✅ Implemented | QR scan or manual check-in |
| Walk-in Linking | ✅ Implemented | Link walk-in to existing patient account |
| Real-time Queue Updates | ✅ Implemented | 30-second polling + realtime |

### 2.4 Doctor Console
| Feature | Status | Description |
|---------|--------|-------------|
| Current Patient View | ✅ Implemented | Token, name, age, gender, notes |
| State Transitions | ✅ Implemented | CHECKED_IN → IN_CONSULT → COMPLETED |
| Auto-complete on Next Scan | ✅ Implemented | Previous patient auto-completes |
| Consultation Timer | ✅ Implemented | Actual duration tracking |
| Prescription Entry | ✅ Implemented | Diagnosis, medications, advice, follow-up |
| Skip/No-Show Actions | ✅ Implemented | Patient state management |
| Doctor Pause/Delay | ✅ Implemented | Toggle pause, set delay minutes |

### 2.5 Staff Management (Admin)
| Feature | Status | Description |
|---------|--------|-------------|
| Add Staff | ✅ Implemented | Name, role, PIN (8-16 digits) |
| Remove Staff | ✅ Implemented | Soft disable (disabled_at) |
| Reactivate Staff | ✅ Implemented | Re-enable disabled accounts |
| PIN Reset | ✅ Implemented | Admin can reset staff PINs |
| Profile Update | ✅ Implemented | Name, email, role changes |
| Attendance Toggle | ✅ Implemented | Present today tracking |

### 2.6 Settings (Admin)
| Feature | Status | Description |
|---------|--------|-------------|
| Hospital Hours | ✅ Implemented | Opening/closing time |
| Contact Info | ✅ Implemented | Address, phone, email |
| Holidays | ✅ Implemented | Date-based holiday management |
| Digital Forms | ✅ Implemented | Consent, medical history forms |

---

## 3. Admin Portal Features

### 3.1 Hospital Management
| Feature | Status | Description |
|---------|--------|-------------|
| Hospital Onboarding | ✅ Implemented | Name, city, state, phone, admin credentials |
| Hospital Directory | ✅ Implemented | List all registered hospitals |
| Hospital Status | ✅ Implemented | Active tenant indicator |
| Admin Login Link | ✅ Implemented | Direct link with credentials |

### 3.2 System Monitoring
| Feature | Status | Description |
|---------|--------|-------------|
| Network Stats | ✅ Implemented | Hospital count, doctor count, consultations |
| Platform Health | ✅ Implemented | Uptime percentage display |

---

## 4. Cabin Display & Scan Features

### 4.1 Display Board (`/display/[doctorId]`)
| Feature | Status | Description |
|---------|--------|-------------|
| Current Token | ✅ Implemented | Large font, color-coded |
| Next Tokens | ✅ Implemented | Upcoming 5 tokens |
| Waiting Count | ✅ Implemented | Real-time count |
| Doctor Status | ✅ Implemented | Active/Delayed/Paused/Offline |
| Auto-refresh | ✅ Implemented | 5-second polling |

### 4.2 Scan Kiosk (`/scan/[doctorId]`)
| Feature | Status | Description |
|---------|--------|-------------|
| QR Code Scanner | ✅ Implemented | Camera-based QR scanning |
| Manual Token Entry | ✅ Implemented | Fallback for camera issues |
| Patient Welcome Message | ✅ Implemented | Token #, name, "Please proceed" |
| Auto-complete Previous | ✅ Implemented | Completes previous IN_CONSULT |

---

## 5. Real-time & Notifications

### 5.1 Real-time Updates
| Feature | Status | Description |
|---------|--------|-------------|
| Supabase Realtime | ✅ Implemented | Channel subscriptions for queue changes |
| Short-lived Tokens | ✅ Implemented | JWT tokens with RLS claims |
| Token Rotation | ✅ Implemented | Automatic refresh |

### 5.2 Notifications
| Feature | Status | Description |
|---------|--------|-------------|
| SMS (MSG91) | ✅ Adapter | OTP, booking confirmations |
| WhatsApp (Meta Graph) | ✅ Adapter | Token, delay, follow-up templates |
| Push Notifications | ✅ Adapter | Web push for patient updates |
| Follow-up Reminders | ✅ Implemented | Post-consultation notifications |

---

## 6. Payment & Billing

### 6.1 Booking Fee
| Feature | Status | Description |
|---------|--------|-------------|
| Razorpay Integration | ✅ Implemented | Hosted checkout, webhooks |
| Mock Payment | ✅ Development | Auto-verified in dev mode |
| Pending Limit | ✅ Implemented | Max 3 unresolved checkouts per patient |

### 6.2 Revenue Tracking
| Feature | Status | Description |
|---------|--------|-------------|
| Daily Revenue | ✅ Implemented | Booking fees only (₹20) |
| Consultation Fees | ⚠️ Partial | Stored but not tracked in dashboard |

---

## 7. Security & Compliance

### 7.1 Data Protection
| Feature | Status | Description |
|---------|--------|-------------|
| Row Level Security | ✅ Implemented | All core tables have RLS policies |
| Session Validation | ✅ Implemented | Credential version rotation |
| Audit Logging | ✅ Implemented | Clinical read/write operations |
| PIN Hashing | ✅ Implemented | scrypt with 16-byte salt |
| QR Token Signing | ✅ Implemented | HMAC-SHA256 |

### 7.2 Rate Limiting
| Feature | Status | Description |
|---------|--------|-------------|
| Auth Attempts | ✅ Implemented | Per-account, per-IP limits |
| OTP Spending | ✅ Implemented | Daily SMS budget limit |
| Ingress Control | ✅ Implemented | Shared bucket for all auth |

---

## 8. Multi-language Support

| Language | Code | Status |
|----------|------|--------|
| English | en | ✅ Complete |
| Hindi | hi | ✅ Complete |
| Marathi | mr | ✅ Complete |

---

## 9. Testing Infrastructure

| Test Type | Tool | Coverage |
|-----------|------|----------|
| Unit Tests | Vitest | Auth, state machine, queue logic |
| E2E Tests | Playwright | Full flows, offline, realtime |
| RLS Tests | Custom SQL | Data isolation, booking concurrency |
| Security Tests | Custom | Session security, clinical guards |

---

## 10. Missing / Incomplete Features

| Feature | Status | Notes |
|---------|--------|-------|
| Lab Results | ❌ Missing | No lab integration |
| Insurance Claims | ❌ Missing | No billing module |
| Pharmacy Integration | ❌ Missing | No e-prescription |
| Telemedicine | ❌ Missing | No video consultation |
| Analytics/Reports | ⚠️ Basic | Only daily KPIs |
| Multi-clinic Doctor | ❌ Missing | Doctor tied to single hospital |
| Appointment Reminders | ⚠️ Partial | Only follow-up, no pre-visit |
| Data Export | ❌ Missing | No GDPR/DPDP export |
| Soft Delete/Archive | ❌ Missing | CASCADE deletes only |

---

*Inventory generated from static code analysis of OCAIS V1 (2026-12-08)*