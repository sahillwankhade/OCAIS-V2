# OCAIS V2 - Healthcare Management Platform

## Overview
OCAIS V2 is a modular monolith healthcare management platform with five portal builds:
- **Patient Portal** (port 3000) - Patient-facing portal for appointment booking and queue tracking; PWA capabilities are planned
- **Hospital Portal** (port 3001) - Staff dashboard for doctors, receptionists, admins
- **Admin Portal** (port 3002) - Super admin interface for hospital onboarding
- **Display Portal** (port 3003) - Public display boards for waiting rooms
- **Scan Portal** (port 3004) - QR code scanner kiosks for cabin check-in

## Architecture
- **Monorepo** with pnpm workspaces
- **Packages**: shared, database, auth, ui, api, notifications, payments, realtime
- **Apps**: patient, hospital, admin, display, scan, shared
- **Database**: Supabase PostgreSQL with RLS
- **Auth**: Supabase Auth with bound application sessions; mandatory PIN + TOTP for staff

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
```

Use an isolated local Supabase target for development. Applying migrations to a hosted project requires separate authorization.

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
| `pnpm run db:push` | Apply migrations only to an explicitly authorized Supabase target |
| `pnpm run db:reset` | Reset local database |
| `pnpm run validate:env` | Validate environment variables |

## Environment Variables

Use the [tracked template](./.env.example) with local values and the [environment guide](./docs/phase-3/V2_ENVIRONMENT_CONFIGURATION.md) for public build inputs, server-only keys, trusted proxy settings and per-environment isolation. Do not apply historical provider or bootstrap examples to a running environment.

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
Patient, Hospital, Super Admin, Display and Scan build as separate Next.js applications with separate origins. The ports above are development defaults; production processes require explicit port/bind configuration. The [proposed topology](./docs/phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md#proposed-deployment-topology) uses placeholder hostnames, not live domain assignments.

## Tech Stack
- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript 5.x (strict)
- **Styling**: Tailwind CSS 3.4
- **Database**: Supabase PostgreSQL
- **Auth**: Supabase Auth as sole human token issuer; application sessions bound to the exact native session and portal
- **Realtime**: Supabase Realtime
- **Testing**: Vitest + Playwright
- **Package Manager**: pnpm 9.x

## Security
- Portal-specific, host-only production session cookies (HttpOnly, Secure, SameSite=Strict)
- Staff PIN + TOTP, Super Admin password + TOTP, and mandatory subsequent TOTP when enrolled by a patient
- RLS on all database tables
- Baseline security headers; portal CSP verification remains a hosted-readiness task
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

Hostinger is selected for future application hosting; the proposed VPS, container/ingress configuration and release plan are not deployed. CI validates but does not publish the portals. The commands below build local artifacts only. See [HOST-001](./docs/phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md) and [HOST-002](./docs/phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md).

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
- [Phase 1 audit](./docs/PHASE_1_FINAL_VERIFICATION_REPORT.md)
- [Phase 2 architecture](./docs/phase-2/V2_SYSTEM_ARCHITECTURE.md)
- [Phase 3 environment guide](./docs/phase-3/V2_ENVIRONMENT_CONFIGURATION.md)

## License
Private - OCAIS Team