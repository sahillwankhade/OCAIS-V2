# OCAIS V2 - Healthcare Management Platform

## Overview
OCAIS V2 is a modular monolith healthcare management platform with five portal builds:
- **Patient Portal** (port 3000) - Patient-facing PWA for appointment booking, queue tracking
- **Hospital Portal** (port 3001) - Staff dashboard for doctors, receptionists, admins
- **Admin Portal** (port 3002) - Super admin interface for hospital onboarding
- **Display Portal** (port 3003) - Public display boards for waiting rooms
- **Scan Portal** (port 3004) - QR code scanner kiosks for cabin check-in

## Architecture
- **Monorepo** with pnpm workspaces
- **Packages**: shared, database, auth, ui, api, notifications, payments, realtime
- **Apps**: patient, hospital, admin, display, scan, shared
- **Database**: Supabase PostgreSQL with RLS
- **Auth**: Custom session cookies + PIN/TOTP MFA for staff

## Prerequisites
- Node.js >= 22.12.0
- pnpm >= 9.0.0
- Docker Desktop (for Supabase local development)
- Supabase CLI

## Quick Start

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Environment Setup
```bash
cp .env.example .env.local
# Edit .env.local with your Supabase credentials
```

### 3. Start Development Servers
```bash
# Start all portals (runs on ports 3000-3004)
pnpm run dev

# Or start individual portals:
pnpm --filter @ocaise/patient dev     # Port 3000
pnpm --filter @ocaise/hospital dev    # Port 3001
pnpm --filter @ocaise/admin dev       # Port 3002
pnpm --filter @ocaise/display dev     # Port 3003
pnpm --filter @ocaise/scan dev        # Port 3004
```

### 3. Database Setup
```bash
# Generate TypeScript types from Supabase
pnpm run db:generate

# Push schema to Supabase (when ready)
pnpm run db:push
```

## Commands

| Command | Description |
|---------|-------------|
| `pnpm install` | Install all dependencies |
| `pnpm run dev` | Start all dev servers |
| `pnpm run build` | Build all portals |
| `pnpm run build:patient` | Build patient portal |
| `pnpm run build:hospital` | Build hospital portal |
| `pnpm run build:admin` | Build admin portal |
| `pnpm run build:display` | Build display portal |
| `pnpm run build:scan` | Build scan portal |
| `pnpm run lint` | Run linting |
| `pnpm run typecheck` | Run TypeScript type checking |
| `pnpm run test` | Run all tests |
| `pnpm run test:unit` | Run unit tests |
| `pnpm run test:e2e` | Run E2E tests |
| `pnpm run format` | Format code with Prettier |
| `pnpm run db:generate` | Generate Supabase types |
| `pnpm run db:push` | Push schema to Supabase |
| `pnpm run db:reset` | Reset local database |
| `pnpm run validate:env` | Validate environment variables |

## Environment Variables

Copy `.env.example` to `.env.local` and fill in:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Auth
HMAC_SECRET_KEY=your-64-char-hex-key
QR_SIGNING_KEY=your-64-char-hex-key

# External services (when USE_MOCK_SERVICES=false)
MSG91_AUTH_KEY=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
GOOGLE_MAPS_API_KEY=
WHATSAPP_API_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=

# Demo mode
USE_MOCK_SERVICES=true
MOCK_OTP_CODE=123456
```

## Architecture

### Monorepo Structure
```
ocaise-v2/
├── apps/
│   ├── patient/      # Patient portal (port 3000)
│   ├── hospital/     # Hospital staff portal (port 3001)
│   ├── admin/        # Admin portal (port 3002)
│   ├── display/      # Display kiosk (port 3003)
│   ├── scan/         # Scan kiosk (port 3004)
│   └── shared/       # Shared Next.js config
├── packages/
│   ├── shared/       # Types, constants, utilities
│   ├── database/     # Supabase client, repositories
│   ├── auth/         # Session management, PIN/TOTP
│   ├── ui/           # Design system components
│   ├── api/          # API route handlers
│   ├── notifications/ # Notification adapters
│   ├── payments/     # Payment adapters
│   └── realtime/     # Supabase Realtime utilities
└── apps/shared/      # Shared Next.js config
```

### Portal Builds
Each portal builds as a separate Next.js application with its own origin:
- Patient: `https://patient.ocais.in`
- Hospital: `https://hospital.ocais.in`
- Admin: `https://admin.ocais.in`

## Tech Stack
- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript 5.x (strict)
- **Styling**: Tailwind CSS 3.4
- **Database**: Supabase PostgreSQL
- **Auth**: Custom session cookies + PIN/TOTP
- **Realtime**: Supabase Realtime
- **Testing**: Vitest + Playwright
- **Package Manager**: pnpm 9.x

## Security
- Custom session cookies (HttpOnly, Secure, SameSite=Strict)
- PIN + TOTP MFA for staff (mandatory)
- RLS on all database tables
- CSP headers
- Rate limiting
- PIN hashing with scrypt

## Testing
```bash
# Unit tests
pnpm run test:unit

# E2E tests
pnpm run test:e2e

# Linting
pnpm run lint

# Type checking
pnpm run typecheck
```

## Deployment
```bash
# Build all portals
pnpm run build

# Build individual portals
pnpm run build:patient
pnpm run build:hospital
pnpm run build:admin
pnpm run build:display
pnpm run build:scan
```

## Documentation
- [Phase 1 Documentation](../docs/phase-1/) - Reverse engineering audit
- [Phase 2 Documentation](../docs/phase-2/) - Architecture & design
- [Phase 3 Documentation](../docs/phase-3/) - Infrastructure setup

## License
Private - OCAIS Team