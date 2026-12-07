# V1 UI Design Specification

## Overview

Documentation of the visual design system, component patterns, layouts, and responsive behavior of OCAIS V1 based on static analysis of components, CSS, and page implementations.

---

## 1. Design Tokens (from src/lib/design-tokens.ts)

### 1.1 Color Palette
```typescript
// Primary - Teal
teal: {
  50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4',
  400: '#2dd4bf', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e',
  800: '#115e59', 900: '#134e4a', 950: '#042f2e'
}

// Secondary - Slate
slate: {
  50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1',
  400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155',
  800: '#1e293b', 900: '#0f172a', 950: '#020617'
}

// Semantic Colors
emerald: { 50: '#ecfdf5', 100: '#d1fae5', 500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46' }
amber:   { 50: '#fffbeb', 100: '#fef3c7', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e' }
rose:    { 50: '#fff1f2', 100: '#ffe4e6', 500: '#f43f5e', 600: '#e11d48', 700: '#be123c', 800: '#9f1239' }
blue:    { 50: '#eff6ff', 100: '#dbeafe', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af' }
purple:  { 50: '#faf5ff', 100: '#f3e8ff', 500: '#a855f7', 600: '#9333ea', 700: '#7e22ce', 800: '#6b21a8' }
```

### 1.2 Typography
```typescript
fonts: {
  sans: 'Geist Variable (--font-geist)',
  display: 'Instrument Serif Italic (--font-display)'
}
```

### 1.3 Spacing Scale
```typescript
spacing: {
  1: '0.25rem', 2: '0.5rem', 3: '0.75rem', 4: '1rem',
  5: '1.25rem', 6: '1.5rem', 8: '2rem', 10: '2.5rem',
  12: '3rem', 16: '4rem', 20: '5rem', 24: '6rem'
}
```

### 1.4 Border Radius
```typescript
radius: {
  sm: '0.375rem', md: '0.5rem', lg: '0.75rem', xl: '1rem', '2xl': '1.5rem', full: '9999px'
}
```

### 1.5 Shadows
```typescript
shadow: {
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1)'
}
```

---

## 2. Layout Patterns

### 2.1 Root Layout (`src/app/layout.tsx`)
- Full-screen min-height
- `bg-slate-50` background
- `text-slate-900` text
- Antialiased, Geist sans font
- Service worker registration

### 2.2 Patient Portal Layout (`src/app/patient/layout.tsx`)
- `PatientHeader` - Top navigation with logo
- `PatientBottomNav` - Mobile bottom tab bar (5 tabs)
- Max-width container `max-w-md mx-auto`
- Generous vertical padding `py-8`

### 2.3 Hospital Dashboard Layout (`src/app/dashboard/layout.tsx`)
- `DashboardHeader` - Top bar with hospital name, role, user menu
- Left sidebar on desktop, drawer on mobile
- Content area: `max-w-7xl w-full mx-auto p-4 sm:p-6`
- `min-h-screen bg-slate-50 flex flex-col`

### 2.4 Admin Portal Layout (`src/app/admin/layout.tsx`)
- Dark theme: `bg-slate-900 text-white`
- Full-width with padding `p-6 sm:p-10`
- Stats cards grid, hospital management cards

---

## 3. Component Library

### 3.1 Navigation Components

#### DashboardHeader (`src/components/dashboard/DashboardHeader.tsx`)
- Hospital name, role badge
- User avatar/menu with sign out
- Responsive: hamburger menu on mobile
- Portal links (Patient app, Admin)

#### PatientHeader (`src/components/patient/PatientHeader.tsx`)
- Logo + "One Click AIS" branding
- Language selector (EN/HI/MR)
- Profile link (if authenticated)

#### PatientBottomNav (`src/components/patient/PatientBottomNav.tsx`)
- 5 tabs: Home, Book, Queue, Appointments, Profile
- Active state: teal icon/text
- Fixed bottom on mobile, hidden on desktop

### 3.2 Form Components

#### PortalSignIn (`src/components/PortalSignIn.tsx`)
- Card container: `bg-white rounded-3xl p-6 sm:p-8 shadow-xl`
- Title, description, form content
- Consistent spacing: `space-y-4` or `space-y-6`
- Input styling: `w-full border rounded-xl p-3 focus:border-teal-600`

### 3.3 Data Display Components

#### KPI Stat Cards (Dashboard)
```tsx
// Pattern used in dashboard/page.tsx
<div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
  <div className="flex items-center justify-between">
    <span className="text-[11px] font-bold text-slate-500 uppercase">{label}</span>
    <div className="p-1.5 rounded-lg {bg} {color}"><Icon /></div>
  </div>
  <div className="text-2xl font-black tabular-nums text-slate-900 mt-2">{value}</div>
</div>
```

#### Doctor Queue Table (Dashboard)
- Sticky header: `bg-slate-50 text-[11px] font-bold text-slate-500 uppercase`
- Token badges: `bg-emerald-50 text-emerald-700 border border-emerald-200`
- Status pills: color-coded (emerald/amber/rose)
- Hover: `hover:bg-slate-50/80`

#### Device Status Cards
- Grid: `sm:grid-cols-2 lg:grid-cols-3`
- Online: `bg-emerald-100 text-emerald-800`
- Offline: `bg-rose-100 text-rose-800`

### 3.4 Status Indicators

#### Appointment State Badges
| State | Colors |
|-------|--------|
| BOOKED | `bg-slate-100 text-slate-700` |
| CHECKED_IN | `bg-amber-100 text-amber-800` |
| IN_CONSULT | `bg-emerald-100 text-emerald-800` |
| COMPLETED | `bg-slate-200 text-slate-700` |
| CANCELLED | `bg-rose-100 text-rose-800` |
| NO_SHOW | `bg-rose-100 text-rose-800` |
| SKIPPED | `bg-amber-100 text-amber-800` |

#### Doctor Status
| Status | Colors |
|--------|--------|
| ACTIVE | `bg-emerald-100 text-emerald-900` |
| DELAYED | `bg-amber-100 text-amber-900` |
| PAUSED | `bg-rose-100 text-rose-800` |
| OFFLINE | `bg-slate-100 text-slate-600` |

### 3.5 Interactive Components

#### Buttons
```tsx
// Primary
className="w-full bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md"

// Secondary (outline)
className="py-2 px-4 border rounded-xl hover:bg-slate-100 text-slate-700"

// Ghost
className="py-2 px-4 text-slate-400 hover:text-white"

// Admin dark theme
className="bg-teal-600 hover:bg-teal-500 text-slate-950 font-black"
```

#### Links
```tsx
// Inline action links
className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"

// Admin portal
className="text-teal-400 hover:text-teal-300 font-bold"
```

### 3.6 Cards & Containers

#### Standard Card
```tsx
className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
```

#### Section Container
```tsx
className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
```

#### Admin Card (dark)
```tsx
className="bg-slate-800/80 border border-slate-700 rounded-3xl p-6"
```

### 3.7 Alerts & Empty States

#### Error Alert
```tsx
className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm flex items-center gap-2"
```

#### Success Message
```tsx
className="p-4 bg-emerald-500/20 border border-emerald-500 rounded-2xl text-xs text-emerald-200"
```

#### Loading State
```tsx
className="py-8 text-center text-slate-400" // "Loading..."
```

#### Empty State
```tsx
className="py-8 text-center text-slate-400" // "No data available"
```

---

## 4. Responsive Breakpoints

| Breakpoint | Width | Usage |
|------------|-------|-------|
| `sm` | 640px | Tablet portrait, side-by-side forms |
| `md` | 768px | Tablet landscape, 3-col grids |
| `lg` | 1024px | Desktop, 6-col KPI grid |
| `xl` | 1280px | Wide desktop |

### 4.1 Grid Patterns
```tsx
// KPI Cards: 2 → 3 → 6 columns
className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3"

// Device Cards: 1 → 2 → 3 columns
className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"

// Hospital Cards: 1 → 2 columns
className="grid grid-cols-1 md:grid-cols-2 gap-4"

// Form Fields: 1 → 2 → 3 columns
className="grid grid-cols-1 sm:grid-cols-2 gap-3"
```

### 4.2 Navigation Responsive
- **Mobile (< md):** Hamburger menu, bottom nav (patient), drawer sidebar (dashboard)
- **Desktop (≥ md):** Full header, top navigation, sidebar always visible

---

## 5. Page-Specific Designs

### 5.1 Patient Login (`/patient/login`)
- 3-step wizard: Phone → OTP → Profile
- Step indicator not explicit (card-based)
- Mock OTP display in development
- DPDP consent checkbox required
- Illustrations: `portal-patient.webp`

### 5.2 Hospital Login (`/hospital/login`)
- Hospital search with pagination
- Role selector (Doctor/Receptionist/Admin)
- Staff dropdown filtered by role
- PIN input with demo hint
- Illustrations: `portal-hospital.webp`

### 5.3 Dashboard (`/dashboard`)
- Header banner with quick actions
- 6 KPI cards responsive grid
- Device status section
- Doctor queues table (horizontal scroll on mobile)
- Quick links: Scan, Display, Console

### 5.4 Doctor Console (`/dashboard/consultation`)
- Current patient card (large, prominent)
- Queue sidebar with token numbers
- Action buttons: Start, Complete, Skip, No-show
- Prescription form (diagnosis, medications, advice)
- Real-time updates every 30s

### 5.5 Display Board (`/display/[doctorId]`)
- Full-screen, no chrome
- Large token number (current)
- Next 5 tokens
- Doctor name, specialization, cabin
- High contrast for visibility

### 5.6 Scan Kiosk (`/scan/[doctorId]`)
- Camera QR scanner
- Manual token entry fallback
- Welcome animation/message
- Auto-complete previous patient

### 5.7 Admin Dashboard (`/admin`)
- Dark theme throughout
- 4 stat cards (hospitals, doctors, consultations, health)
- Hospital onboarding wizard (modal/form)
- Hospital cards with "Open Portal" links

---

## 6. Icons & Visual Assets

### 6.1 Icon Library
- **Lucide React** for all UI icons
- Consistent sizing: `w-4 h-4` (small), `w-5 h-5` (medium), `w-7 h-7` (large)

### 6.2 Portal Illustrations
| File | Portal | Dimensions |
|------|--------|------------|
| `portal-patient.webp` | Patient | 104×79 |
| `portal-hospital.webp` | Hospital | (similar) |
| `portal-display.webp` | Display | (similar) |
| `portal-scan.webp` | Scan | (similar) |
| `clinic-model.webp` | Generic | (similar) |

### 6.3 PWA Icons
- `icon-192.svg` - 192×192 maskable
- `icon-512.svg` - 512×512 maskable
- Teal brand color `#205e46`

---

## 7. Animations & Transitions

### 7.1 Standard Transitions
```tsx
transition: "all 150ms ease" // default
transition: "colors 150ms ease" // button hover
transition: "transform 150ms ease" // scale on active
```

### 7.2 Loading States
- Skeleton not used; text "Loading..." or spinner
- 30-second auto-refresh on dashboard

### 7.3 Welcome Animation (Scan Kiosk)
- Token number appear animation
- "Welcome" message fade-in

---

## 8. Accessibility

### 8.1 Semantic HTML
- Proper heading hierarchy (h1 → h2 → h3)
- `<label>` for all inputs with `htmlFor`
- `<button>` for actions, `<a>` for navigation

### 8.2 ARIA
- `role="alert"` for error messages
- `role="status"` for loading states
- `aria-labelledby` for sections

### 8.3 Focus Management
- Visible focus rings: `focus:border-teal-600 focus:ring-2 focus:ring-teal-500`
- `outline-none` with custom focus styles

### 8.4 Color Contrast
- Text on white: slate-900 (16.9:1), slate-700 (7.4:1)
- Teal-700 on white: 6.7:1 (AA large text)
- Status badges meet AA requirements

---

## 9. Internationalization (i18n)

### 9.1 Supported Locales
| Locale | Code | Direction |
|--------|------|-----------|
| English | en | LTR |
| Hindi | hi | LTR |
| Marathi | mr | LTR |

### 9.2 Implementation
- `src/lib/i18n/` - Context provider, dictionaries
- `useI18n()` hook for translations
- All patient-facing text externalized
- RTL not needed (all LTR)

---

## 10. Limitations (Visual Behavior Not Inspectable via Static Analysis)

The following could not be fully verified through static code analysis alone:
- Actual animation timing and easing curves
- Hover/focus/active state visual fidelity
- Color rendering in different lighting/browsers
- Touch interaction behavior on mobile
- Screen reader announcement accuracy
- Performance of real-time updates (30s polling vs realtime)
- Offline queue sync behavior

---

## 11. Recommended V2 Design Preservation

1. **Keep exact color palette** - Teal primary, slate neutral
2. **Preserve component patterns** - Card, badge, button, table
3. **Maintain responsive grids** - 2/3/6 col KPI, 1/2/3 col cards
4. **Keep portal-specific themes** - Light (patient/hospital), dark (admin)
5. **Preserve illustration style** - WebP portal illustrations
6. **Maintain animation timing** - 150ms standard transitions
7. **Keep accessibility patterns** - ARIA, focus management, contrast
8. **Preserve i18n structure** - Dictionary-based, context provider

---

*Specification generated from static code analysis of OCAIS V1 (2026-12-08)*