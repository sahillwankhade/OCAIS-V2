# V2 Project Structure

## Overview

Monorepo structure for OCAIS V2 with clear separation of concerns, shared packages, and portal-specific builds.

---

## 1. Root Structure

```
ocaise-v2/
├── .github/
│   ├── workflows/
│   │   ├── ci.yml
│   │   ├── security.yml
│   │   └── deploy.yml
│   └── dependabot.yml
├── .vscode/
│   ├── settings.json
│   └── extensions.json
├── docs/
│   ├── phase-1/           # Phase 1 documentation (read-only)
│   └── phase-2/           # Phase 2 documentation (this folder)
├── supabase/
│   ├── migrations/
│   ├── seed.sql
│   └── config.toml
├── packages/
│   ├── shared/            # Shared types, utilities, constants
│   ├── database/          # Database client, repositories, migrations
│   ├── auth/              # Authentication logic, session management
│   ├── ui/                # Design system components
│   ├── api/               # API route handlers (shared)
│   ├── notifications/     # Notification adapters
│   ├── payments/          # Payment adapters
│   └── realtime/          # Realtime client utilities
├── apps/
│   ├── patient/           # Patient portal (Next.js)
│   ├── hospital/          # Hospital portal (Next.js)
│   ├── admin/             # Admin portal (Next.js)
│   └── shared/            # Shared Next.js config, middleware
├── tools/
│   ├── generate-tokens.ts
│   └── validate-env.ts
├── turbo.json             # Turborepo config (if using)
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.json
├── tailwind.config.ts
├── next.config.ts
├── .env.example
├── .env.local             # Git ignored
├── .gitignore
├── .eslintrc.json
├── .prettierrc
├── README.md
└── LICENSE
```

---

## 2. Package Details

### 2.1 `packages/shared`

```
packages/shared/
├── src/
│   ├── types/
│   │   ├── index.ts           # Core domain types
│   │   ├── api.ts             # API request/response types
│   │   ├── database.ts        # Database row types
│   │   └── enums.ts           # TypeScript enums
│   ├── constants/
│   │   ├── design-tokens.ts   # Colors, spacing, typography
│   │   ├── app-constants.ts   # App-wide constants
│   │   └── regex.ts           # Validation regexes
│   ├── utils/
│   │   ├── date.ts            # Date formatting, clinic date
│   │   ├── validation.ts      # Zod schemas
│   │   ├── crypto.ts          # HMAC, signing utilities
│   │   ├── formatting.ts      # Currency, phone, PRN formatting
│   │   └── id.ts              # UUID v7 generation
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### 2.2 `packages/database`

```
packages/database/
├── src/
│   ├── client/
│   │   ├── supabase.ts        # Supabase client factories
│   │   ├── rls.ts             # RLS helper functions
│   │   └── pool.ts            # Connection pool config
│   ├── repositories/
│   │   ├── hospitals.ts
│   │   ├── doctors.ts
│   │   ├── patients.ts
│   │   ├── appointments.ts
│   │   ├── staff.ts
│   │   ├── prescriptions.ts
│   │   ├── payments.ts
│   │   ├── notifications.ts
│   │   └── audit.ts
│   ├── migrations/
│   │   └── *.sql              # Migration files (synced from supabase/migrations)
│   ├── rpc/
│   │   ├── booking.ts
│   │   ├── queue.ts
│   │   ├── scan.ts
│   │   ├── walkin.ts
│   │   └── dashboard.ts
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### 2.3 `packages/auth`

```
packages/auth/
├── src/
│   ├── session/
│   │   ├── cookie.ts          # Session cookie management
│   │   ├── store.ts           # Session database operations
│   │   ├── validation.ts      # Session validation logic
│   │   └── rotation.ts        # Credential rotation
│   ├── credentials/
│   │   ├── pin.ts             # PIN hashing (scrypt)
│   │   ├── totp.ts            # TOTP for MFA
│   │   └── verification.ts    # PIN/TOTP verification
│   ├── middleware/
│   │   ├── requireSession.ts  # Session requirement helpers
│   │   ├── requireClinic.ts   # Hospital-scoped helpers
│   │   └── rateLimit.ts       # Rate limiting middleware
│   ├── adapters/
│   │   ├── patient.ts         # Patient OTP flow
│   │   ├── staff.ts           # Staff PIN flow
│   │   └── admin.ts           # Super admin flow
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### 2.4 `packages/ui`

```
packages/ui/
├── src/
│   ├── components/
│   │   ├── primitives/
│   │   │   ├── Button.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Select.tsx
│   │   │   ├── Badge.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── Table.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── Toast.tsx
│   │   │   └── Spinner.tsx
│   │   ├── forms/
│   │   │   ├── FormField.tsx
│   │   │   ├── FormSection.tsx
│   │   │   └── ValidationMessage.tsx
│   │   ├── navigation/
│   │   │   ├── Header.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   ├── BottomNav.tsx
│   │   │   └── Breadcrumbs.tsx
│   │   ├── data/
│   │   │   ├── KPICard.tsx
│   │   │   ├── QueueTable.tsx
│   │   │   ├── DoctorQueueCard.tsx
│   │   │   ├── DeviceStatusCard.tsx
│   │   │   └── StatCard.tsx
│   │   ├── patient/
│   │   │   ├── PatientHeader.tsx
│   │   │   ├── PatientBottomNav.tsx
│   │   │   └── QueueEstimate.tsx
│   │   ├── hospital/
│   │   │   ├── DashboardHeader.tsx
│   │   │   ├── DoctorConsole.tsx
│   │   │   └── WalkInForm.tsx
│   │   ├── admin/
│   │   │   ├── AdminHeader.tsx
│   │   │   ├── HospitalCard.tsx
│   │   │   └── OnboardingWizard.tsx
│   │   ├── display/
│   │   │   ├── DisplayBoard.tsx
│   │   │   └── TokenDisplay.tsx
│   │   └── scan/
│   │       ├── ScanKiosk.tsx
│   │       └── ManualEntry.tsx
│   ├── hooks/
│   │   ├── useSession.ts
│   │   ├── useRealtime.ts
│   │   ├── useQueue.ts
│   │   └── useTranslation.ts
│   ├── providers/
│   │   ├── SessionProvider.tsx
│   │   ├── RealtimeProvider.tsx
│   │   └── I18nProvider.tsx
│   ├── styles/
│   │   ├── globals.css
│   │   ├── design-tokens.css
│   │   └── portal-themes.css
│   └── index.ts
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.js
└── vitest.config.ts
```

### 2.5 `packages/api`

```
packages/api/
├── src/
│   ├── routes/
│   │   ├── auth/
│   │   │   ├── patient.ts
│   │   │   ├── staff.ts
│   │   │   └── admin.ts
│   │   ├── hospitals.ts
│   │   ├── doctors.ts
│   │   ├── appointments.ts
│   │   ├── dashboard/
│   │   │   ├── overview.ts
│   │   │   ├── devices.ts
│   │   │   ├── queue-action.ts
│   │   │   ├── walk-in.ts
│   │   │   ├── forms.ts
│   │   │   ├── staff.ts
│   │   │   ├── patients.ts
│   │   │   └── settings.ts
│   │   ├── queue.ts
│   │   ├── devices.ts
│   │   ├── realtime.ts
│   │   ├── scan.ts
│   │   ├── notifications.ts
│   │   ├── admin/
│   │   │   ├── staff.ts
│   │   │   └── directory.ts
│   │   ├── patient/
│   │   │   ├── profile.ts
│   │   │   └── directory.ts
│   │   ├── payments.ts
│   │   └── health.ts
│   ├── middleware/
│   │   ├── validation.ts
│   │   ├── error-handling.ts
│   │   └── rate-limiting.ts
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### 2.6 `packages/notifications`

```
packages/notifications/
├── src/
│   ├── adapters/
│   │   ├── sms.ts           # MSG91
│   │   ├── whatsapp.ts      # Meta Graph API
│   │   ├── push.ts          # Web Push (VAPID)
│   │   └── email.ts         # Future
│   ├── templates/
│   │   ├── booking-confirmation.ts
│   │   ├── queue-update.ts
│   │   ├── delay-alert.ts
│   │   ├── follow-up-reminder.ts
│   │   ├── payment-receipt.ts
│   │   └── walkin-receipt.ts
│   ├── dispatcher.ts
│   ├── queue.ts
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### 2.7 `packages/payments`

```
packages/payments/
├── src/
│   ├── adapters/
│   │   ├── razorpay.ts
│   │   └── mock.ts
│   ├── webhooks/
│   │   ├── razorpay.ts
│   │   └── verification.ts
│   ├── reconciliation.ts
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### 2.8 `packages/realtime`

```
packages/realtime/
├── src/
│   ├── client.ts
│   ├── channels.ts
│   ├── tokens.ts
│   ├── hooks/
│   │   └── useRealtime.ts
│   └── index.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## 3. Portal Applications

### 3.1 `apps/patient`

```
apps/patient/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── login/
│   │   │   └── page.tsx
│   │   ├── search/
│   │   │   └── page.tsx
│   │   ├── book/
│   │   │   └── [doctorId]/
│   │   │       └── page.tsx
│   │   ├── confirmation/
│   │   │   └── [id]/
│   │   │       └── page.tsx
│   │   ├── queue/
│   │   │   └── [id]/
│   │   │       └── page.tsx
│   │   ├── appointments/
│   │   │   └── page.tsx
│   │   ├── profile/
│   │   │   └── page.tsx
│   │   └── privacy/
│   │       └── page.tsx
│   ├── components/
│   │   └── patient-specific/
│   ├── lib/
│   │   └── patient-specific-utils.ts
│   └── styles/
│       └── patient.css
├── next.config.ts
├── package.json
├── tsconfig.json
└── tailwind.config.ts
```

### 3.2 `apps/hospital`

```
apps/hospital/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── login/
│   │   │   └── page.tsx
│   │   ├── dashboard/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   ├── reception/
│   │   │   │   └── page.tsx
│   │   │   ├── consultation/
│   │   │   │   └── page.tsx
│   │   │   ├── patients/
│   │   │   │   └── page.tsx
│   │   │   ├── staff/
│   │   │   │   └── page.tsx
│   │   │   ├── calendar/
│   │   │   │   └── page.tsx
│   │   │   ├── reports/
│   │   │   │   └── page.tsx
│   │   │   ├── settings/
│   │   │   │   └── page.tsx
│   │   │   ├── stations/
│   │   │   │   └── page.tsx
│   │   │   └── modify-staff/
│   │   │       └── page.tsx
│   │   └── health/
│   │       └── page.tsx
│   ├── components/
│   │   └── hospital-specific/
│   └── lib/
│       └── hospital-specific-utils.ts
├── next.config.ts
├── package.json
├── tsconfig.json
└── tailwind.config.ts
```

### 3.3 `apps/admin`

```
apps/admin/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── login/
│   │   │   └── page.tsx
│   │   └── health/
│   │       └── page.tsx
│   ├── components/
│   │   └── admin-specific/
│   └── lib/
│       └── admin-specific-utils.ts
├── next.config.ts
├── package.json
├── tsconfig.json
└── tailwind.config.ts
```

### 3.4 `apps/shared`

```
apps/shared/
├── src/
│   ├── middleware.ts
│   ├── instrumentation.ts
│   ├── lib/
│   │   ├── portals.ts
│   │   └── clinic-date.ts
│   └── styles/
│       └── globals.css
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## 4. Configuration Files

### 4.1 `package.json` (Root)

```json
{
  "name": "ocais-v2",
  "private": true,
  "workspaces": [
    "packages/*",
    "apps/*"
  ],
  "scripts": {
    "dev:patient": "pnpm --filter @ocaise/patient dev",
    "dev:hospital": "pnpm --filter @ocaise/hospital dev",
    "dev:admin": "pnpm --filter @ocaise/admin dev",
    "build:patient": "pnpm --filter @ocaise/patient build",
    "build:hospital": "pnpm --filter @ocaise/hospital build",
    "build:admin": "pnpm --filter @ocaise/admin build",
    "build:all": "pnpm run build:patient && pnpm run build:hospital && pnpm run build:admin",
    "lint": "eslint . --ext .ts,.tsx",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:generate": "supabase gen types typescript --local > packages/shared/src/types/database.ts",
    "db:push": "supabase db push",
    "db:reset": "supabase db reset",
    "db:migrate": "supabase migration new",
    "validate:env": "tsx tools/validate-env.ts"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "eslint": "^9.0.0",
    "prettier": "^3.0.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0",
    "tsx": "^4.0.0"
  },
  "engines": {
    "node": ">=20.0.0",
    "pnpm": ">=9.0.0"
  }
}
```

### 4.2 `pnpm-workspace.yaml`

```yaml
packages:
  - packages/*
  - apps/*
```

### 4.3 `turbo.json` (Optional)

```json
{
  "$schema": "https://turbo.build/schema.json",
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "dist/**"]
    },
    "lint": {},
    "typecheck": {},
    "test": {
      "outputs": ["coverage/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
```

### 4.4 `tsconfig.json` (Root)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "preserve",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "baseUrl": ".",
    "paths": {
      "@ocaise/shared/*": ["packages/shared/src/*"],
      "@ocaise/database/*": ["packages/database/src/*"],
      "@ocaise/auth/*": ["packages/auth/src/*"],
      "@ocaise/ui/*": ["packages/ui/src/*"],
      "@ocaise/api/*": ["packages/api/src/*"],
      "@ocaise/notifications/*": ["packages/notifications/src/*"],
      "@ocaise/payments/*": ["packages/payments/src/*"],
      "@ocaise/realtime/*": ["packages/realtime/src/*"]
    }
  },
  "exclude": ["node_modules", ".next", "dist"]
}
```

### 4.5 `tailwind.config.ts` (Root)

```typescript
import type { Config } from 'tailwindcss';
import designTokens from '@ocaise/shared/constants/design-tokens';

const config: Config = {
  content: [
    './apps/**/*.{ts,tsx}',
    './packages/ui/**/*.{ts,tsx}',
    './packages/shared/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        teal: designTokens.teal,
        slate: designTokens.slate,
        emerald: designTokens.emerald,
        amber: designTokens.amber,
        rose: designTokens.rose,
        blue: designTokens.blue,
        purple: designTokens.purple
      },
      fontFamily: {
        sans: ['var(--font-geist)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'serif']
      },
      spacing: designTokens.spacing,
      borderRadius: designTokens.radius,
      boxShadow: designTokens.shadow,
      transitionDuration: {
        fast: '100ms',
        normal: '150ms',
        slow: '200ms'
      }
    }
  },
  plugins: []
};

export default config;
```

---

## 5. Build & Deployment

### 5.1 Portal Builds

```bash
# Patient portal
NEXT_PUBLIC_APP_PORTAL=patient pnpm run build:patient

# Hospital portal
NEXT_PUBLIC_APP_PORTAL=hospital pnpm run build:hospital

# Admin portal
NEXT_PUBLIC_APP_PORTAL=admin pnpm run build:admin
```

### 5.2 Environment Variables per Portal

| Portal | Required Origins |
|--------|------------------|
| Patient | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_HOSPITAL_URL`, `NEXT_PUBLIC_ADMIN_URL` |
| Hospital | Same three distinct HTTPS origins |
| Admin | Same three distinct HTTPS origins |

---

## 6. Development Workflow

```bash
# Start all portals in dev
pnpm run dev:patient    # Port 3000
pnpm run dev:hospital   # Port 3001
pnpm run dev:admin      # Port 3002

# Or use Turborepo
turbo run dev --filter=@ocaise/patient --filter=@ocaise/hospital --filter=@ocaise/admin
```

---

*Project structure designed for modularity, shared code reuse, and independent portal deployment.*