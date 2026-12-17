# V2 UI Design System

## UI-001

The [Clinical Wayfinding direction](../phase-6/PHASE_6A_DESIGN_DIRECTION.md) and [compact interface standard](../V2_REQUIREMENTS.md#ui-001--compact-and-accessible-interface-standard) supersede conflicting historical V1 examples below. Use the shared tokens in packages/ui/src/styles.css. Leave the browser root alone.

Normal-mode guidance in CSS pixels at default scale

| Element | Starting range |
| --- | --- |
| Page / section / card headings | 20–24 / 16–18 / 14–16 |
| Body / supporting copy / icons | 14–15 / 12–13 / 16–20 |
| Card padding / radius | 10–14 / 8–12 |
| Control gaps / section gaps | 8–12 / 12–20 |
| Mobile header / touch targets | About 48–56 / at least 44, retaining 48 for shared controls |

Use comfortable Patient spacing and denser staff lists. Allow labels and controls to grow in Hindi, Marathi, senior mode and zoom. Preserve prominent warnings, active tokens, Scan feedback and Display viewing distance. Test keyboard focus against navigation and measure real scroll and action positions. See [6C.2](../phase-6/PHASE_6C_2_COMPACT_UI_REFINEMENT.md).

---

## 1. Design Tokens (Preserved from V1)

### 1.1 Color Palette

```typescript
// Primary - Teal (Brand)
const teal = {
  50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4',
  400: '#2dd4bf', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e',
  800: '#115e59', 900: '#134e4a', 950: '#042f2e'
};

// Secondary - Slate (Neutral)
const slate = {
  50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1',
  400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155',
  800: '#1e293b', 900: '#0f172a', 950: '#020617'
};

// Semantic Colors
const emerald = { 50: '#ecfdf5', 100: '#d1fae5', 500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46' };
const amber   = { 50: '#fffbeb', 100: '#fef3c7', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e' };
const rose    = { 50: '#fff1f2', 100: '#ffe4e6', 500: '#f43f5e', 600: '#e11d48', 700: '#be123c', 800: '#9f1239' };
const blue    = { 50: '#eff6ff', 100: '#dbeafe', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af' };
const purple  = { 50: '#faf5ff', 100: '#f3e8ff', 500: '#a855f7', 600: '#9333ea', 700: '#7e22ce', 800: '#6b21a8' };
```

### 1.2 Typography

```typescript
const fonts = {
  sans: 'Geist Variable (--font-geist)',
  display: 'Instrument Serif Italic (--font-display)'
};

// Type Scale
const typography = {
  h1: 'text-3xl font-semibold tracking-tight',      // 30px
  h2: 'text-2xl font-bold',                          // 24px
  h3: 'text-xl font-bold',                           // 20px
  h4: 'text-lg font-bold',                           // 18px
  body: 'text-base font-medium',                     // 16px
  bodySmall: 'text-sm font-medium',                  // 14px
  caption: 'text-xs font-medium',                    // 12px
  label: 'text-[11px] font-bold uppercase tracking-tight', // 11px
  mono: 'font-mono tabular-nums'
};
```

### 1.3 Spacing Scale

```typescript
const spacing = {
  1: '0.25rem', 2: '0.5rem', 3: '0.75rem', 4: '1rem',
  5: '1.25rem', 6: '1.5rem', 8: '2rem', 10: '2.5rem',
  12: '3rem', 16: '4rem', 20: '5rem', 24: '6rem'
};
```

### 1.4 Border Radius

```typescript
const radius = {
  sm: '0.375rem', md: '0.5rem', lg: '0.75rem', xl: '1rem', '2xl': '1.5rem', full: '9999px'
};
```

### 1.5 Shadows

```typescript
const shadow = {
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1)'
};
```

### 1.6 Transitions

```typescript
const transition = {
  fast: '100ms ease',
  normal: '150ms ease',
  slow: '200ms ease'
};
```

---

## 2. Portal Themes

### 2.1 Patient Portal (Light)

```css
:root {
  --bg-primary: #f8fafc;        /* slate-50 */
  --bg-secondary: #ffffff;      /* white */
  --bg-tertiary: #f1f5f9;       /* slate-100 */
  --text-primary: #0f172a;      /* slate-900 */
  --text-secondary: #475569;    /* slate-600 */
  --text-muted: #94a3b8;        /* slate-400 */
  --border-primary: #e2e8f0;    /* slate-200 */
  --brand-primary: #0d9488;     /* teal-600 */
  --brand-hover: #0f766e;       /* teal-700 */
}
```

### 2.2 Hospital Portal (Light)

```css
:root {
  --bg-primary: #f8fafc;        /* slate-50 */
  --bg-secondary: #ffffff;      /* white */
  --bg-tertiary: #f1f5f9;       /* slate-100 */
  --text-primary: #0f172a;      /* slate-900 */
  --text-secondary: #475569;    /* slate-600 */
  --text-muted: #94a3b8;        /* slate-400 */
  --border-primary: #e2e8f0;    /* slate-200 */
  --brand-primary: #0d9488;     /* teal-600 */
  --brand-hover: #0f766e;       /* teal-700 */
}
```

### 2.3 Admin Portal (Dark)

```css
:root {
  --bg-primary: #0f172a;        /* slate-950 */
  --bg-secondary: #1e293b;      /* slate-900 */
  --bg-tertiary: #334155;       /* slate-800 */
  --text-primary: #f8fafc;      /* slate-50 */
  --text-secondary: #cbd5e1;    /* slate-300 */
  --text-muted: #64748b;        /* slate-500 */
  --border-primary: #334155;    /* slate-800 */
  --brand-primary: #14b8a6;     /* teal-500 */
  --brand-hover: #2dd4bf;       /* teal-400 */
}
```

---

## 3. Component Library

### 3.1 Button Variants

```tsx
// Primary
const btnPrimary = 'w-full bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md';

// Secondary (Outline)
const btnSecondary = 'py-2 px-4 border border-slate-300 rounded-xl hover:bg-slate-50 text-slate-700 font-medium';

// Ghost
const btnGhost = 'py-2 px-4 text-slate-400 hover:text-slate-600 font-medium';

// Destructive
const btnDestructive = 'bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 px-4 rounded-xl';

// Admin Dark Theme
const btnAdmin = 'bg-teal-600 hover:bg-teal-500 text-slate-950 font-black py-2.5 px-4 rounded-xl';
```

### 3.2 Input Fields

```tsx
// Standard
const inputStandard = 'w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-medium outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 bg-white';

// Search
const inputSearch = 'w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-medium outline-none focus:border-teal-600 shadow-sm';

// PIN (Numeric)
const inputPin = 'w-full py-3.5 px-3 text-center text-2xl font-mono tracking-widest border-2 border-teal-600 rounded-xl outline-none text-slate-900 font-bold bg-white';
```

### 3.3 Cards

```tsx
// Standard Card
const cardStandard = 'bg-white border border-slate-200 rounded-2xl p-4 shadow-sm';

// Section Container
const cardSection = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';

// KPI Card
const cardKPI = 'bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between';

// Admin Card
const cardAdmin = 'bg-slate-800/80 border border-slate-700 rounded-3xl p-6';
```

### 3.4 Status Badges

```tsx
// Appointment States
const badgeBooked = 'bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg text-xs font-bold';
const badgeCheckedIn = 'bg-amber-100 text-amber-800 px-2 py-0.5 rounded-lg text-xs font-bold';
const badgeInConsult = 'bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-lg text-xs font-bold';
const badgeCompleted = 'bg-slate-200 text-slate-700 px-2 py-0.5 rounded-lg text-xs font-bold';
const badgeCancelled = 'bg-rose-100 text-rose-800 px-2 py-0.5 rounded-lg text-xs font-bold';
const badgeNoShow = 'bg-rose-100 text-rose-800 px-2 py-0.5 rounded-lg text-xs font-bold';
const badgeSkipped = 'bg-amber-100 text-amber-800 px-2 py-0.5 rounded-lg text-xs font-bold';

// Doctor Status
const badgeActive = 'bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-full text-xs font-bold';
const badgeDelayed = 'bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full text-xs font-bold';
const badgePaused = 'bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full text-xs font-bold';
const badgeOffline = 'bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-xs font-bold';
```

### 3.5 Tables

```tsx
// Table Container
const tableContainer = 'overflow-x-auto';

// Table Header
const tableHeader = 'bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100';
const thStyle = 'py-3 px-4 text-left';

// Table Body
const tableBody = 'divide-y divide-slate-100 text-sm';
const trHover = 'hover:bg-slate-50/80 transition';
const tdStyle = 'py-3 px-4';
```

---

## 4. Layout Patterns

### 4.1 Patient Portal Layout

```tsx
// Root
<div className="min-h-screen bg-slate-50">
  <PatientHeader />
  <main className="patient-login w-full max-w-md mx-auto my-auto px-5 py-8">
    {/* Content */}
  </main>
  <PatientBottomNav />
</div>
```

### 4.2 Hospital Dashboard Layout

```tsx
<div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
  <DashboardHeader />
  <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-6">
    {/* Content */}
  </div>
</div>
```

### 4.3 Admin Portal Layout

```tsx
<div className="min-h-screen bg-slate-900 text-white p-6 sm:p-10 flex flex-col gap-8">
  {/* Header with stats */}
  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
    {/* Stat cards */}
  </div>
  {/* Hospital cards */}
</div>
```

### 4.4 Grid Patterns

```tsx
// KPI Cards: 2 → 3 → 6 columns
const gridKPI = 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3';

// Device Cards: 1 → 2 → 3 columns
const gridDevices = 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3';

// Hospital Cards: 1 → 2 columns
const gridHospitals = 'grid grid-cols-1 md:grid-cols-2 gap-4';

// Form Fields: 1 → 2 → 3 columns
const gridForm = 'grid grid-cols-1 sm:grid-cols-2 gap-3';
```

---

## 5. Responsive Breakpoints

| Breakpoint | Width | Usage |
|------------|-------|-------|
| `sm` | 640px | Tablet portrait, side-by-side forms |
| `md` | 768px | Tablet landscape, 3-col grids |
| `lg` | 1024px | Desktop, 6-col KPI grid |
| `xl` | 1280px | Wide desktop |

### 5.1 Navigation Responsive

- **Mobile (< md):** Hamburger menu, bottom nav (patient), drawer sidebar (dashboard)
- **Desktop (≥ md):** Full header, top navigation, sidebar always visible

---

## 6. Page-Specific Designs (Visual Parity)

### 6.1 Patient Login (`/patient/login`)

- 3-step wizard: Phone → OTP → Profile
- Mock OTP display in development
- DPDP consent checkbox required
- Illustration: `portal-patient.webp` (104×79)

### 6.2 Hospital Login (`/hospital/login`)

- Hospital search with pagination
- Role selector (Doctor/Receptionist/Admin)
- Staff dropdown filtered by role
- PIN input with demo hint
- Illustration: `portal-hospital.webp`

### 6.3 Dashboard (`/dashboard`)

- Header banner with quick actions
- 6 KPI cards responsive grid
- Device status section
- Doctor queues table (horizontal scroll on mobile)
- Quick links: Scan, Display, Console

### 6.4 Doctor Console (`/dashboard/consultation`)

- Current patient card (large, prominent)
- Queue sidebar with token numbers
- Action buttons: Start, Complete, Skip, No-show
- Prescription form (diagnosis, medications, advice)
- Real-time updates every 30s

### 6.5 Display Board (`/display/[doctorId]`)

- Full-screen, no chrome
- Large token number (current)
- Next 5 tokens
- Doctor name, specialization, cabin
- High contrast for visibility

### 6.6 Scan Kiosk (`/scan/[doctorId]`)

- Camera QR scanner
- Manual token entry fallback
- Welcome animation/message
- Auto-complete previous patient

### 6.7 Admin Dashboard (`/admin`)

- Dark theme throughout
- 4 stat cards (hospitals, doctors, consultations, health)
- Hospital onboarding wizard (modal/form)
- Hospital cards with "Open Portal" links

---

## 7. Icons & Visual Assets

### 7.1 Icon Library

- **Lucide React** for all UI icons
- Consistent sizing: `w-4 h-4` (small), `w-5 h-5` (medium), `w-7 h-7` (large)

### 7.2 Portal Illustrations

| File | Portal | Dimensions |
|------|--------|------------|
| `portal-patient.webp` | Patient | 104×79 |
| `portal-hospital.webp` | Hospital | (similar) |
| `portal-display.webp` | Display | (similar) |
| `portal-scan.webp` | Scan | (similar) |
| `clinic-model.webp` | Generic | (similar) |

### 7.3 PWA Icons

- `icon-192.svg` - 192×192 maskable
- `icon-512.svg` - 512×512 maskable
- Teal brand color `#205e46`

---

## 8. Animations & Transitions

### 8.1 Standard Transitions

```css
/* Default */
transition: all 150ms ease;

/* Button hover */
transition: colors 150ms ease;

/* Scale on active */
transition: transform 100ms ease;

/* Modal/Dialog */
transition: opacity 150ms ease, transform 150ms ease;
```

### 8.2 Loading States

- Skeleton not used; text "Loading..." or spinner
- 30-second auto-refresh on dashboard

### 8.3 Welcome Animation (Scan Kiosk)

- Token number appear animation
- "Welcome" message fade-in

---

## 9. Accessibility (WCAG 2.2 AA)

### 9.1 Semantic HTML

- Proper heading hierarchy (h1 → h2 → h3)
- `<label>` for all inputs with `htmlFor`
- `<button>` for actions, `<a>` for navigation
- `<main>`, `<nav>`, `<header>`, `<footer>` landmarks

### 9.2 ARIA

- `role="alert"` for error messages
- `role="status"` for loading states
- `aria-labelledby` for sections
- `aria-live="polite"` for queue updates

### 9.3 Focus Management

- Visible focus rings: `focus:border-teal-600 focus:ring-2 focus:ring-teal-500`
- `outline-none` with custom focus styles
- Focus trap in modals/dialogs

### 9.4 Color Contrast

| Combination | Ratio | WCAG |
|-------------|-------|------|
| slate-900 on white | 16.9:1 | AAA |
| slate-700 on white | 7.4:1 | AAA |
| teal-700 on white | 6.7:1 | AA (large) |
| Status badges | > 4.5:1 | AA |

### 9.5 Touch Targets

- Minimum 44×44px for all interactive elements
- Adequate spacing between adjacent targets

---

## 10. Internationalization (i18n)

### 10.1 Supported Locales

| Locale | Code | Direction | Status |
|--------|------|-----------|--------|
| English | en | LTR | Complete |
| Hindi | hi | LTR | Complete |
| Marathi | mr | LTR | Complete |

### 10.2 Implementation

```tsx
// Context provider
<I18nProvider locale={locale}>
  <App />
</I18nProvider>

// Usage
const { t } = useI18n();
<p>{t.auth.welcome}</p>
```

---

## 11. Visual Verification Checklist

| Page | Light Theme | Dark Theme | Mobile | Tablet | Desktop |
|------|-------------|------------|--------|--------|---------|
| Patient Login | ✅ | N/A | ✅ | ✅ | ✅ |
| Hospital Login | ✅ | N/A | ✅ | ✅ | ✅ |
| Dashboard | ✅ | N/A | ✅ | ✅ | ✅ |
| Doctor Console | ✅ | N/A | ✅ | ✅ | ✅ |
| Display Board | ✅ | N/A | ✅ | ✅ | ✅ |
| Scan Kiosk | ✅ | N/A | ✅ | ✅ | ✅ |
| Admin Dashboard | N/A | ✅ | ✅ | ✅ | ✅ |

---

## 12. Optional Improvements (Requires Approval)

| Improvement | Description | Impact |
|-------------|-------------|--------|
| Dark mode for patient/hospital | Add dark theme variants | Accessibility |
| Reduced motion | Respect `prefers-reduced-motion` | Accessibility |
| High contrast mode | Alternative palette | Accessibility |
| Animation library | Framer Motion for complex transitions | Polish |
| Component storybook | Documentation + testing | Maintainability |

---

*Design system preserves V1 visual identity exactly. Optional improvements require explicit approval.*