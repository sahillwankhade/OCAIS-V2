# V1 Page and Route Inventory

## Overview

Complete inventory of all pages, routes, and API endpoints in OCAIS V1 discovered through static analysis of the file system and route handlers.

---

## 1. Public Routes (No Auth Required)

### 1.1 Landing & Health
| Path | Type | Component | Description |
|------|------|-----------|-------------|
| `/` | Page | `src/app/page.tsx` | Public landing page |
| `/health` | Page | `src/app/health/page.tsx` | Public health status |
| `/hospital/health` | Page | `src/app/hospital/health/page.tsx` | Hospital portal health |

### 1.2 Patient Portal Entry
| Path | Type | Component | Description |
|------|------|-----------|-------------|
| `/patient` | Page | `src/app/patient/page.tsx` | Patient workspace (redirects to login if no session) |
| `/patient/login` | Page | `src/app/patient/login/page.tsx` | Phone/OTP authentication |
| `/patient/privacy` | Page | `src/app/patient/privacy/page.tsx` | DPDP privacy notice |

### 1.3 Hospital Portal Entry
| Path | Type | Component | Description |
|------|------|-----------|-------------|
| `/hospital/login` | Page | `src/app/hospital/login/page.tsx` | Staff authentication with hospital/role selection |

### 1.4 Admin Portal Entry
| Path | Type | Component | Description |
|------|------|-----------|-------------|
| `/admin/login` | Page | `src/app/admin/login/page.tsx` | Super-admin authentication |
| `/admin` | Page | `src/app/admin/page.tsx` | Super-admin dashboard (protected) |

### 1.5 Display & Scan (Public with Doctor Context)
| Path | Type | Component | Description |
|------|------|-----------|-------------|
| `/display/[doctorId]` | Page | `src/app/display/[doctorId]/page.tsx` | Waiting room display board |
| `/scan/[doctorId]` | Page | `src/app/scan/[doctorId]/page.tsx` | Cabin QR scan kiosk |

---

## 2. Protected Patient Portal Routes

### 2.1 Core Patient Workspace
| Path | Type | Component | Auth Required |
|------|------|-----------|---------------|
| `/patient` | Layout | `src/app/patient/layout.tsx` | Patient session |
| `/patient/appointments` | Page | `src/app/patient/appointments/page.tsx` | Patient session |
| `/patient/profile` | Page | `src/app/patient/profile/page.tsx` | Patient session |
| `/patient/search` | Page | `src/app/patient/search/page.tsx` | Patient session |

### 2.2 Booking Flow
| Path | Type | Component | Auth Required |
|------|------|-----------|---------------|
| `/patient/book/[doctorId]` | Page | `src/app/patient/book/[doctorId]/page.tsx` | Patient session |
| `/patient/confirmation/[id]` | Page | `src/app/patient/confirmation/[id]/page.tsx` | Patient session |

### 2.3 Queue & Status
| Path | Type | Component | Auth Required |
|------|------|-----------|---------------|
| `/patient/queue/[id]` | Page | `src/app/patient/queue/[id]/page.tsx` | Patient session |

---

## 3. Protected Hospital Dashboard Routes

### 3.1 Dashboard Layout
| Path | Type | Component | Auth Required |
|------|------|-----------|---------------|
| `/dashboard` | Layout | `src/app/dashboard/layout.tsx` | Staff session (doctor/receptionist/admin) |

### 3.2 Dashboard Pages
| Path | Type | Component | Role Access |
|------|------|-----------|-------------|
| `/dashboard` | Page | `src/app/dashboard/page.tsx` | All staff |
| `/dashboard/reception` | Page | `src/app/dashboard/reception/page.tsx` | Receptionist, Admin |
| `/dashboard/consultation` | Page | `src/app/dashboard/consultation/page.tsx` | Doctor, Admin |
| `/dashboard/patients` | Page | `src/app/dashboard/patients/page.tsx` | Admin |
| `/dashboard/staff` | Page | `src/app/dashboard/staff/page.tsx` | Admin |
| `/dashboard/calendar` | Page | `src/app/dashboard/calendar/page.tsx` | Admin |
| `/dashboard/reports` | Page | `src/app/dashboard/reports/page.tsx` | Admin |
| `/dashboard/settings` | Page | `src/app/dashboard/settings/page.tsx` | Admin |
| `/dashboard/stations` | Page | `src/app/dashboard/stations/page.tsx` | Admin |
| `/dashboard/modify-staff` | Page | `src/app/dashboard/modify-staff/page.tsx` | Admin |

---

## 4. API Endpoints (40+ endpoints)

### 4.1 Authentication APIs (5)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/auth/session` | `src/app/api/auth/session/route.ts` | Get current session |
| DELETE | `/api/auth/session` | `src/app/api/auth/session/route.ts` | Logout (revoke session) |
| POST | `/api/patient/auth` | `src/app/api/patient/auth/route.ts` | Patient OTP send/verify, profile creation |
| POST | `/api/hospital/auth` | `src/app/api/hospital/auth/route.ts` | Staff PIN login, hospital/staff directory |
| POST | `/api/admin/auth` | `src/app/api/admin/auth/route.ts` | Super-admin email/PIN login |

### 4.2 Hospital & Directory APIs (3)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/hospitals` | `src/app/api/hospitals/route.ts` | Search/filter hospitals |
| PATCH | `/api/hospitals` | `src/app/api/hospitals/route.ts` | Update hospital (admin) |
| POST | `/api/hospitals` | `src/app/api/hospitals/route.ts` | Register new hospital (superadmin) |

### 4.3 Doctor Management APIs (6)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/doctors` | `src/app/api/doctors/route.ts` | List doctors |
| POST | `/api/doctors` | `src/app/api/doctors/route.ts` | Create doctor + staff account (admin) |
| GET | `/api/doctors/[doctorId]` | `src/app/api/doctors/[doctorId]/route.ts` | Get doctor details |
| PATCH | `/api/doctors/[doctorId]` | `src/app/api/doctors/[doctorId]/route.ts` | Update doctor (admin) |
| DELETE | `/api/doctors/[doctorId]` | `src/app/api/doctors/[doctorId]/route.ts` | Delete doctor (admin) |
| GET | `/api/doctors/[doctorId]/schedule` | `src/app/api/doctors/[doctorId]/schedule/route.ts` | Get doctor schedule |
| PATCH | `/api/doctors/[doctorId]/schedule` | `src/app/api/doctors/[doctorId]/schedule/route.ts` | Update schedule (admin) |
| GET | `/api/doctors/[doctorId]/slots` | `src/app/api/doctors/[doctorId]/slots/route.ts` | Get available slots |

### 4.4 Appointment APIs (4)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/appointments` | `src/app/api/appointments/route.ts` | List appointments (patient/staff) |
| POST | `/api/appointments` | `src/app/api/appointments/route.ts` | Book appointment (patient) |
| GET | `/api/appointments/[id]` | `src/app/api/appointments/[id]/route.ts` | Get appointment details |
| PATCH | `/api/appointments/[id]` | `src/app/api/appointments/[id]/route.ts` | Update appointment state |

### 4.5 Appointment Sub-routes (2)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/appointments/[id]/travel` | `src/app/api/appointments/[id]/travel/route.ts` | Travel estimate for appointment |
| POST | `/api/payments` | `src/app/api/payments/route.ts` | Payment webhooks/handling |
| POST | `/api/payments/webhook` | `src/app/api/payments/webhook/route.ts` | Razorpay webhook |
| POST | `/api/payments/reconcile` | `src/app/api/payments/reconcile/route.ts` | Payment reconciliation |

### 4.6 Dashboard APIs (10)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/dashboard/overview` | `src/app/api/dashboard/overview/route.ts` | Hospital dashboard KPIs & queues |
| GET | `/api/dashboard/devices` | `src/app/api/dashboard/devices/route.ts` | Device heartbeat status |
| POST | `/api/dashboard/doctor/queue-action` | `src/app/api/dashboard/doctor/queue-action/route.ts` | Doctor queue actions (skip, recall, etc.) |
| POST | `/api/dashboard/reception/walk-in` | `src/app/api/dashboard/reception/walk-in/route.ts` | Create walk-in appointment |
| GET | `/api/dashboard/forms` | `src/app/api/dashboard/forms/route.ts` | Digital forms |
| GET | `/api/dashboard/staff` | `src/app/api/dashboard/staff/route.ts` | Staff list |
| PATCH | `/api/dashboard/staff` | `src/app/api/dashboard/staff/route.ts` | Update staff |
| POST | `/api/dashboard/staff` | `src/app/api/dashboard/staff/route.ts` | Add staff |
| GET | `/api/dashboard/patients` | `src/app/api/dashboard/patients/route.ts` | Patient directory |
| GET | `/api/dashboard/settings` | `src/app/api/dashboard/settings/route.ts` | Settings |
| PATCH | `/api/dashboard/settings` | `src/app/api/dashboard/settings/route.ts` | Update settings |

### 4.7 Queue APIs (1)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/queue/[doctorId]` | `src/app/api/queue/[doctorId]/route.ts` | Live queue status for doctor |

### 4.8 Device APIs (2)
| Method | Path | File | Description |
|--------|------|------|-------------|
| POST | `/api/device/heartbeat` | `src/app/api/device/heartbeat/route.ts` | Record device heartbeat |
| POST | `/api/device/enroll` | `src/app/api/device/enroll/route.ts` | Enroll new device |

### 4.9 Real-time & Scan APIs (2)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/realtime/token` | `src/app/api/realtime/token/route.ts` | Generate RLS-scoped realtime token |
| POST | `/api/scan` | `src/app/api/scan/route.ts` | Process cabin QR scan |

### 4.10 Notification & Follow-up APIs (1)
| Method | Path | File | Description |
|--------|------|------|-------------|
| POST | `/api/notifications/follow-up` | `src/app/api/notifications/follow-up/route.ts` | Send follow-up notifications |

### 4.11 Admin Staff Management (2)
| Method | Path | File | Description |
|--------|------|------|-------------|
| POST | `/api/admin/staff` | `src/app/api/admin/staff/route.ts` | Create staff account (superadmin) |
| PATCH | `/api/admin/staff` | `src/app/api/admin/staff/route.ts` | Unlock staff sign-in |

### 4.12 Patient Directory (1)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/patient/directory` | `src/app/api/patient/directory/route.ts` | Patient directory search |

### 4.13 Admin Directory (1)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/admin/directory` | `src/app/api/admin/directory/route.ts` | Admin hospital directory |

### 4.14 Patient Profile (1)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/patient/profile` | `src/app/api/patient/profile/route.ts` | Get patient profile |
| POST | `/api/patient/profile` | `src/app/api/patient/profile/route.ts` | Claim walk-in, add family member |

### 4.15 Health Check (1)
| Method | Path | File | Description |
|--------|------|------|-------------|
| GET | `/api/health` | `src/app/api/health/route.ts` | Health check endpoint |

---

## 5. Route Protection Matrix

| Route Pattern | Auth Required | Roles Allowed |
|--------------|---------------|---------------|
| `/patient/*` | Patient session | patient |
| `/dashboard/*` | Staff session | doctor, receptionist, admin |
| `/admin/*` | Superadmin session | superadmin |
| `/api/patient/*` | Patient session | patient |
| `/api/dashboard/*` | Staff session | doctor, receptionist, admin |
| `/api/admin/*` | Superadmin session | superadmin |
| `/api/hospital/auth` | None (public) | - |
| `/api/hospitals` (GET) | Optional | - |
| `/api/doctors/[id]/slots` | Optional | - |
| `/display/*` | None (public) | - |
| `/scan/*` | None (public) | - |
| `/api/scan` | Station/Doctor session | station, doctor |
| `/api/realtime/token` | Any valid session | patient, doctor, receptionist, admin |

---

## 6. Middleware Protection

**File:** `src/middleware.ts`

The middleware handles:
- Portal-specific routing based on `NEXT_PUBLIC_APP_PORTAL`
- Session cookie validation for protected routes
- Redirect to appropriate login pages
- Security headers enforcement

---

## 7. Verification Notes

- **Total Pages:** 28 pages across 5 portal layouts
- **Total API Endpoints:** 40+ route handlers
- **All protected routes verified** to check session/role via `requireSession` or `getSession`
- **Public routes confirmed** to not require authentication
- **Role-based access** enforced at API level, not just UI

*Inventory generated from static code analysis of OCAIS V1 (2026-12-08)*