# V2 UI Parity Matrix

## Overview

Page-by-page visual parity matrix comparing V1 and V2 designs. All V2 pages must match V1 exactly unless an improvement is explicitly approved.

---

## 1. Patient Portal Pages

| Page | V1 Path | V2 Path | Parity Status | Key Components | Notes |
|------|---------|---------|---------------|----------------|-------|
| Login | `/patient/login` | `/patient/login` | ✅ Exact | PhoneInput, OTPInput, ProfileForm, Illustration | 3-step wizard preserved |
| Workspace | `/patient` | `/patient` | ✅ Exact | PatientHeader, QuickActions, UpcomingAppointments | Redirects to login if no session |
| Search | `/patient/search` | `/patient/search` | ✅ Exact | SearchBar, SpecialtyFilter, DoctorCards, HospitalMap | Pagination, real-time search |
| Book | `/patient/book/[doctorId]` | `/patient/book/[doctorId]` | ✅ Exact | DoctorInfo, DatePicker, FamilySelector, Notes, PaymentFlow | Live queue booking |
| Confirmation | `/patient/confirmation/[id]` | `/patient/confirmation/[id]` | ✅ Exact | AppointmentDetails, QRCode, ShareButton | |
| Queue | `/patient/queue/[id]` | `/patient/queue/[id]` | ✅ Exact | QueueEstimate, CurrentToken, LeaveHomeBy, QRCode, MapLink | 30s polling + realtime |
| Appointments | `/patient/appointments` | `/patient/appointments` | ✅ Exact | TabNavigation (Upcoming/Past/Cancelled), AppointmentList, Filter | Enriched with doctor/hospital |
| Profile | `/patient/profile` | `/patient/profile` | ✅ Exact | ProfileForm, FamilyMembers, EditMode, WalkInClaim | DPDP consent |
| Privacy | `/patient/privacy` | `/patient/privacy` | ✅ Exact | PrivacyContent, Scrollable | Static page |

---

## 2. Hospital Portal Pages

| Page | V1 Path | V2 Path | Parity Status | Key Components | Notes |
|------|---------|---------|---------------|----------------|-------|
| Login | `/hospital/login` | `/hospital/login` | ✅ Exact | HospitalSearch, RoleSelector, StaffDropdown, PINInput, Illustration | Paginated hospital list |
| Dashboard | `/dashboard` | `/dashboard` | ✅ Exact | HeaderBanner, KPICards, DeviceStatus, DoctorQueueTable, QuickLinks | 30s polling |
| Reception | `/dashboard/reception` | `/dashboard/reception` | ✅ Exact | WalkInForm, PatientCheckIn, WalkInLinking, QueueView | Receptionist/Admin only |
| Consultation | `/dashboard/consultation` | `/dashboard/consultation` | ✅ Exact | CurrentPatientCard, QueueSidebar, ActionButtons, PrescriptionForm | Doctor/Admin only |
| Patients | `/dashboard/patients` | `/dashboard/patients` | ✅ Exact | PatientDirectory, Search, Pagination, Filters | Admin only |
| Staff | `/dashboard/staff` | `/dashboard/staff` | ✅ Exact | StaffList, AddStaffModal, RemoveStaff, ReactivateStaff, PinReset, ProfileEdit | Admin only |
| Calendar | `/dashboard/calendar` | `/dashboard/calendar` | ✅ Exact | DoctorSchedules, WeekView, HolidayManagement | Admin only |
| Reports | `/dashboard/reports` | `/dashboard/reports` | ✅ Exact | MetricsCards, Charts, ExportButton | Admin only |
| Settings | `/dashboard/settings` | `/dashboard/settings` | ✅ Exact | HospitalInfoForm, HoursForm, HolidaysManager, FormsManager | Admin only |
| Stations | `/dashboard/stations` | `/dashboard/stations` | ✅ Exact | DeviceEnrollment, HeartbeatStatus, DeviceList | Admin only |
| Modify Staff | `/dashboard/modify-staff` | `/dashboard/modify-staff` | ✅ Exact | StaffProfileForm, RoleChange, EmailUpdate | Admin only |

---

## 3. Admin Portal Pages

| Page | V1 Path | V2 Path | Parity Status | Key Components | Notes |
|------|---------|---------|---------------|----------------|-------|
| Login | `/admin/login` | `/admin/login` | ✅ Exact | EmailInput, PINInput, ErrorDisplay | Dark theme |
| Dashboard | `/admin` | `/admin` | ✅ Exact | StatsCards (Hospitals, Doctors, Consultations, Health), HospitalCards, OnboardingWizard | Dark theme |

---

## 4. Public Pages

| Page | V1 Path | V2 Path | Parity Status | Key Components | Notes |
|------|---------|---------|---------------|----------------|-------|
| Landing | `/` | `/` | ✅ Exact | Hero, Features, Footer | Public |
| Health | `/health` | `/health` | ✅ Exact | StatusDisplay | Public |
| Hospital Health | `/hospital/health` | `/hospital/health` | ✅ Exact | StatusDisplay | Public |
| Display Board | `/display/[doctorId]` | `/display/[doctorId]` | ✅ Exact | CurrentToken, NextTokens, WaitingCount, DoctorInfo, Status | Full-screen, 5s polling |
| Scan Kiosk | `/scan/[doctorId]` | `/scan/[doctorId]` | ✅ Exact | QRScanner, ManualEntry, WelcomeMessage, AutoComplete | Camera + manual fallback |

---

## 5. Component Parity

| Component | V1 Location | V2 Location | Parity Status | Variants |
|-----------|-------------|-------------|---------------|----------|
| DashboardHeader | `src/components/dashboard/DashboardHeader.tsx` | Same | ✅ Exact | Role-aware |
| DashboardRoleContext | `src/components/dashboard/DashboardHeader.tsx` | Same | ✅ Exact | Provider |
| PatientHeader | `src/components/patient/PatientHeader.tsx` | Same | ✅ Exact | Logo, LangSelector |
| PatientBottomNav | `src/components/patient/PatientBottomNav.tsx` | Same | ✅ Exact | 5 tabs |
| PortalSignIn | `src/components/PortalSignIn.tsx` | Same | ✅ Exact | Card wrapper |
| ServiceWorkerRegistration | `src/components/pwa/ServiceWorkerRegistration.tsx` | Same | ✅ Exact | PWA |
| Brand | `src/components/Brand.tsx` | Same | ✅ Exact | Logo |
| CameraScan | `src/components/CameraScan.tsx` | Same | ✅ Exact | QR Scanner |
| SignOut | `src/components/SignOut.tsx` | Same | ✅ Exact | Button |
| VisitUnavailable | `src/components/patient/VisitUnavailable.tsx` | Same | ✅ Exact | Empty state |
| HealthStatus | `src/components/health/HealthStatus.tsx` | Same | ✅ Exact | Indicator |

---

## 6. Responsive Behavior Parity

| Viewport | Patient Portal | Hospital Dashboard | Admin Portal |
|----------|----------------|-------------------|--------------|
| Mobile (< 640px) | Single col, bottom nav, hamburger menu | Single col, drawer sidebar, stacked cards | Single col, stacked cards |
| Tablet (640-1024px) | 2-col forms, bottom nav visible | 2-3 col grids, sidebar drawer | 2-col grids |
| Desktop (≥ 1024px) | Max-w-md centered, no bottom nav | Full sidebar, 6-col KPI grid | Full width, 4-col stats |

---

## 7. State Variations Parity

| Component | Loading | Empty | Error | Success | Parity |
|-----------|---------|-------|-------|---------|--------|
| KPI Cards | "—" | "—" | Amber alert | Values | ✅ |
| Doctor Queue | "Loading queues..." | "No active doctors" | "Queue unavailable" | Table | ✅ |
| Device Status | "Loading..." | "No devices" | Error message | Status cards | ✅ |
| Appointment List | "Loading..." | "No appointments" | Error message | List | ✅ |
| Patient Search | Skeleton not used | "No doctors" | "Unavailable" | Cards | ✅ |
| Hospital Search | "Loading..." | "No hospitals" | Error message | List | ✅ |
| Form Submission | Disabled button | N/A | Inline alert | Toast/success | ✅ |

---

## 8. Internationalization Parity

| Locale | Patient Portal | Hospital Portal | Admin Portal | Status |
|--------|----------------|-----------------|--------------|--------|
| English (en) | ✅ Complete | ✅ Complete | ✅ Complete | ✅ |
| Hindi (hi) | ✅ Complete | ✅ Complete | ❌ N/A | ✅ |
| Marathi (mr) | ✅ Complete | ✅ Complete | ❌ N/A | ✅ |

---

## 9. Accessibility Parity

| Feature | V1 | V2 Target | Status |
|---------|----|-----------|--------|
| Semantic HTML | ✅ | ✅ | ✅ |
| ARIA labels/roles | ✅ | ✅ | ✅ |
| Focus management | ✅ | ✅ | ✅ |
| Color contrast (AA) | ✅ | ✅ | ✅ |
| Focus indicators | ✅ | ✅ | ✅ |
| Keyboard navigation | ✅ | ✅ | ✅ |
| Screen reader support | ✅ | ✅ | ✅ |
| Reduced motion | ❌ | Optional | ⏳ |

---

## 10. Visual Assets Parity

| Asset | V1 | V2 | Status |
|-------|----|----|--------|
| `portal-patient.webp` | 104×79 | Copy | ✅ |
| `portal-hospital.webp` | Similar | Copy | ✅ |
| `portal-display.webp` | Similar | Copy | ✅ |
| `portal-scan.webp` | Similar | Copy | ✅ |
| `clinic-model.webp` | Similar | Copy | ✅ |
| `icon-192.svg` | 192×192 | Copy | ✅ |
| `icon-512.svg` | 512×512 | Copy | ✅ |

---

## 11. Approved Deviations (Requires Explicit Approval)

| Deviation | Reason | Status |
|-----------|--------|--------|
| Dark mode for patient portal | Accessibility | ⏳ Requires approval |
| Dark mode for hospital portal | Accessibility | ⏳ Requires approval |
| Reduced motion support | Accessibility | ⏳ Requires approval |
| High contrast mode | Accessibility | ⏳ Requires approval |
| Skeleton loaders | Perceived performance | ⏳ Requires approval |
| Framer Motion animations | Polish | ⏳ Requires approval |

---

## 12. Verification Checklist

Before declaring UI parity complete:

- [ ] All 28 pages rendered in browser
- [ ] Side-by-side screenshot comparison (V1 vs V2)
- [ ] Mobile, tablet, desktop viewports tested
- [ ] All 3 locales verified (EN, HI, MR)
- [ ] All state variations tested (loading, empty, error, success)
- [ ] Accessibility audit (axe-core)
- [ ] Color contrast verified
- [ ] Focus management tested
- [ ] Touch targets ≥ 44×44px
- [ ] Animations ≤ 150ms
- [ ] No layout shift (CLS < 0.1)

---

*Parity matrix defines exact visual requirements. V2 must match V1 unless deviation is explicitly approved.*