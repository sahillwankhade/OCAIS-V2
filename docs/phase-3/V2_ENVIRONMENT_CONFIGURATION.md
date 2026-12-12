# V2 Environment Configuration

## Current environment boundaries (HOST-002)

Use the [tracked example](../../.env.example) as an inventory, not a list of required or active production settings. For local development, keep local values in the ignored root `.env.local`; the [shared Next config](../../apps/shared/next.config.ts) reads it if present. Start from local Supabase/synthetic fixtures. Do not copy local env files or any unverified legacy setting into a hosted environment.

| Boundary | Current source and future hosted requirement |
| --- | --- |
| Public build inputs | Only client-safe values may use `NEXT_PUBLIC_*`. The database client uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; each build defines its portal. Verify build-inlined public values are for the intended environment before promotion. |
| Server-only auth | Use `SUPABASE_SERVICE_ROLE_KEY` only for authorized server calls. [Portal auth](../../apps/shared/src/portal-auth.ts) uses independent `OCAIS_AUTH_RATE_KEY`, `OCAIS_AUTH_TOKEN_KEY` and `OCAIS_AUTH_TOTP_KEY`, the active key ID, the optional complete fallback key set and an approved `OCAIS_PASSWORD_BLOCKLIST` path where required. Optional `OCAIS_AUTH_FALLBACK_RATE_KEY` charges both rate generations during coordinated overlap. Keep `OCAIS_AUTH_REWRAP_PROVIDER_STATE=false` during preparation and partial writer deployment. See the [synthetic rotation runbook](../phase-5/V2_KEY_ROTATION_AND_RETIREMENT_RUNBOOK.md); custody and hosted rollout remain future operating decisions. Do not configure a local human JWT signer or shared Super Admin PIN. |
| Private listeners and external origins | The five dev ports are 3000–3004; the production scripts are plain `next start` and need per-process port/bind configuration. Route five approved HTTPS origins through Nginx. `OCAIS_PATIENT_ORIGIN`, `OCAIS_HOSPITAL_ORIGIN` and `OCAIS_ADMIN_ORIGIN` require an exact serialized origin in production (no path or trailing slash); Display/Scan keep separate station-scoped origins. Set `OCAIS_AUTH_IP_HEADER` to the accepted `x-ocais-client-ip` only behind ingress that replaces it with a validated address and blocks direct listener access. |
| Environment and secret separation | Local/CI, staging and production must not share runtime credentials, targets or test modes. Keep sensitive values out of source, Docker build context, image layers, client bundles, CI logs and proxy logs. Inject narrowly scoped server secrets at runtime; approve server access and migration/release credentials separately. |
| Messaging and providers | Supabase generates and verifies patient authentication OTPs. MSG91 WhatsApp first and user-requested SMS fallback remain delivery only; Widget is the separate, gated contact-proof candidate. Follow the [5D.4V controlled validation checklist](../phase-5/V2_MSG91_CONFIGURATION_AND_LIVE_VALIDATION_CHECKLIST.md), not the earlier direct Meta examples. No live provider values were activated. |

See the [Hostinger topology](../phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md#proposed-deployment-topology) and [runtime audit](./HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) for the isolated staging and production design. The six CI jobs remain validation-only. No production configuration or deployment was created.

## Archived Phase 3 examples — not operating instructions

The following original file layouts, env snippets, validation templates, credential lists, Vercel settings and rotation examples are preserved for historical reference only. Do not execute or provision from them. In particular, older JWT, mock OTP, proxy header, direct Meta and Super Admin bootstrap examples do not describe the current hosted requirements.

---

## 1. Environment Files

### File Structure
```
ocaise-v2/
├── .env.example          # Template (committed)
├── .env.local            # Local development (gitignored)
├── .env.development      # Development (gitignored)
├── .env.staging          # Staging (gitignored)
├── .env.production       # Production (gitignored)
└── .env                  # Not used (gitignored)
```

### Loading Priority (Next.js)
1. `.env.local` (highest priority)
2. `.env.development` / `.env.production` / `.env.staging`
3. `.env.example` (template only)

---

## 2. Environment Variables Reference

### Public Variables (Client-Safe)
Prefix: `NEXT_PUBLIC_`

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `NEXT_PUBLIC_APP_URL` | Patient portal URL | Yes | `http://localhost:3000` |
| `NEXT_PUBLIC_HOSPITAL_URL` | Hospital portal URL | Yes | `http://localhost:3001` |
| `NEXT_PUBLIC_ADMIN_URL` | Admin portal URL | Yes | `http://localhost:3002` |
| `NEXT_PUBLIC_DISPLAY_URL` | Display portal URL | No | `http://localhost:3003` |
| `NEXT_PUBLIC_SCAN_URL` | Scan portal URL | No | `http://localhost:3004` |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | Default locale | No | `en` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Yes | `https://xxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon key | Yes | `eyJ...` |
| `NEXT_PUBLIC_USE_MOCK_SERVICES` | Mock mode flag | No | `true` |
| `NEXT_PUBLIC_MOCK_OTP_CODE` | Mock OTP for testing | No | `123456` |

### Private Variables (Server-Only)
No `NEXT_PUBLIC_` prefix - only available server-side

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `HMAC_SECRET_KEY` | 64-char hex for session signing | Yes | `a1b2c3...` (64 chars) |
| `QR_SIGNING_KEY` | 64-char hex for QR tokens | Yes | `d4e5f6...` (64 chars) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Yes | `eyJ...` |
| `SUPABASE_JWT_SECRET` | JWT secret for Realtime | Yes | `your-jwt-secret` |
| `PORTAL_ORIGIN` | Production portal origin | Prod only | `https://patient.ocais.in` |
| `TRUSTED_CLIENT_IP_HEADER` | Proxy IP header | Optional | `x-forwarded-for` |
| `OTP_DAILY_SEND_LIMIT` | SMS daily limit | No | `1000` |

### External Services (Production Only)
Required when `USE_MOCK_SERVICES=false`

| Variable | Description | Provider |
|----------|-------------|----------|
| `MSG91_AUTH_KEY` | SMS API key | MSG91 |
| `MSG91_SENDER_ID` | SMS sender ID | MSG91 |
| `MSG91_OTP_TEMPLATE_ID` | OTP template ID | MSG91 |
| `RAZORPAY_KEY_ID` | Razorpay key ID | Razorpay |
| `RAZORPAY_KEY_SECRET` | Razorpay secret | Razorpay |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook secret | Razorpay |
| `GOOGLE_MAPS_API_KEY` | Maps API key | Google |
| `WHATSAPP_API_TOKEN` | WhatsApp Business API token | Meta |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp phone ID | Meta |
| `WHATSAPP_GRAPH_VERSION` | Graph API version | Meta |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Template language | Meta |
| `WHATSAPP_TOKEN_TEMPLATE` | Token template name | Meta |
| `WHATSAPP_DELAY_TEMPLATE` | Delay template name | Meta |
| `WHATSAPP_FOLLOWUP_TEMPLATE` | Follow-up template | Meta |
| `PUSH_NOTIFICATION_API_URL` | Push service URL | Custom |
| `PUSH_NOTIFICATION_API_TOKEN` | Push service token | Custom |
| `CHECKOUT_RECONCILIATION_SECRET` | Payment reconciliation | Internal |
| `CHECKOUT_PENDING_LIMIT` | Max pending checkouts | No (default: 3) |

### Demo/Development
| Variable | Description | Default |
|----------|-------------|---------|
| `USE_MOCK_SERVICES` | Enable mock providers | `true` (dev) |
| `MOCK_OTP_CODE` | Test OTP code | `123456` |
| `E2E_TEST_MODE` | Enable E2E test mode | `false` |

### Super Admin
| Variable | Description | Required |
|----------|-------------|----------|
| `SUPERADMIN_EMAIL` | Super admin email | Prod only |
| `SUPERADMIN_PIN` | Super admin PIN (12+ digits) | Prod only |

---

## 2. Environment-Specific Configurations

### Local Development (`.env.local`)
```bash
# Supabase (local or remote)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_JWT_SECRET=your-jwt-secret

# Auth
HMAC_SECRET_KEY=your-64-char-hex-key
QR_SIGNING_KEY=your-64-char-hex-key

# Mock mode (development)
USE_MOCK_SERVICES=true
MOCK_OTP_CODE=123456
NEXT_PUBLIC_USE_MOCK_SERVICES=true
NEXT_PUBLIC_MOCK_OTP_CODE=123456

# URLs
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_HOSPITAL_URL=http://localhost:3001
NEXT_PUBLIC_ADMIN_URL=http://localhost:3002
NEXT_PUBLIC_DISPLAY_URL=http://localhost:3003
NEXT_PUBLIC_SCAN_URL=http://localhost:3004
NEXT_PUBLIC_DEFAULT_LOCALE=en

# Demo
USE_MOCK_SERVICES=true
MOCK_OTP_CODE=123456
NEXT_PUBLIC_USE_MOCK_SERVICES=true
NEXT_PUBLIC_MOCK_OTP_CODE=123456

# Demo keys
SUPERADMIN_EMAIL=admin@ocais.in
SUPERADMIN_PIN=123456789012
```

### Development (`.env.development`)
```bash
# Supabase (remote dev project)
NEXT_PUBLIC_SUPABASE_URL=https://dev-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dev-anon-key
SUPABASE_SERVICE_ROLE_KEY=dev-service-role-key
SUPABASE_JWT_SECRET=dev-jwt-secret

# Auth
HMAC_SECRET_KEY=dev-hmac-key
QR_SIGNING_KEY=dev-qr-key

# Mock mode
USE_MOCK_SERVICES=true
MOCK_OTP_CODE=123456
NEXT_PUBLIC_USE_MOCK_SERVICES=true

# URLs (dev subdomains)
NEXT_PUBLIC_APP_URL=https://dev-patient.ocais.in
NEXT_PUBLIC_HOSPITAL_URL=https://dev-hospital.ocais.in
NEXT_PUBLIC_ADMIN_URL=https://dev-admin.ocais.in
NEXT_PUBLIC_DISPLAY_URL=https://dev-display.ocais.in
NEXT_PUBLIC_SCAN_URL=https://dev-scan.ocais.in
```

### Staging (`.env.staging`)
```bash
# Supabase (staging project)
NEXT_PUBLIC_SUPABASE_URL=https://staging-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=staging-anon-key
SUPABASE_SERVICE_ROLE_KEY=staging-service-role-key
SUPABASE_JWT_SECRET=staging-jwt-secret

# Auth
HMAC_SECRET_KEY=staging-hmac-key
QR_SIGNING_KEY=staging-qr-key

# Mock disabled
USE_MOCK_SERVICES=false
NEXT_PUBLIC_USE_MOCK_SERVICES=false

# URLs (staging subdomains)
NEXT_PUBLIC_APP_URL=https://staging-patient.ocais.in
NEXT_PUBLIC_HOSPITAL_URL=https://staging-hospital.ocais.in
NEXT_PUBLIC_ADMIN_URL=https://staging-admin.ocais.in
NEXT_PUBLIC_DISPLAY_URL=https://staging-display.ocais.in
NEXT_PUBLIC_SCAN_URL=https://staging-scan.ocais.in

# External services (staging credentials)
MSG91_AUTH_KEY=staging-msg91-key
RAZORPAY_KEY_ID=staging-razorpay-id
RAZORPAY_KEY_SECRET=staging-razorpay-secret
GOOGLE_MAPS_API_KEY=staging-maps-key
```

### Production (`.env.production`)
```bash
# Supabase (production project)
NEXT_PUBLIC_SUPABASE_URL=https://prod-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=prod-anon-key
SUPABASE_SERVICE_ROLE_KEY=prod-service-role-key
SUPABASE_JWT_SECRET=prod-jwt-secret

# Auth (unique per environment)
HMAC_SECRET_KEY=prod-hmac-key-64-chars
QR_SIGNING_KEY=prod-qr-key-64-chars

# Mock disabled
USE_MOCK_SERVICES=false
NEXT_PUBLIC_USE_MOCK_SERVICES=false

# URLs (production domains)
NEXT_PUBLIC_APP_URL=https://patient.ocais.in
NEXT_PUBLIC_HOSPITAL_URL=https://hospital.ocais.in
NEXT_PUBLIC_ADMIN_URL=https://admin.ocais.in
NEXT_PUBLIC_DISPLAY_URL=https://display.ocais.in
NEXT_PUBLIC_SCAN_URL=https://scan.ocais.in

# Production origins
PORTAL_ORIGIN=https://patient.ocais.in

# External services (production credentials)
MSG91_AUTH_KEY=prod-msg91-key
RAZORPAY_KEY_ID=prod-razorpay-id
RAZORPAY_KEY_SECRET=prod-razorpay-secret
RAZORPAY_WEBHOOK_SECRET=prod-webhook-secret
GOOGLE_MAPS_API_KEY=prod-maps-key
WHATSAPP_API_TOKEN=prod-whatsapp-token
WHATSAPP_PHONE_NUMBER_ID=prod-phone-id
```

---

## 3. Environment Validation

### Validation Script
Location: `tools/validate-env.ts`

```bash
# Run validation
pnpm run validate:env
```

### Validation Rules
| Variable | Validation |
|----------|------------|
| `HMAC_SECRET_KEY` | 64 hex chars, not default |
| `QR_SIGNING_KEY` | 64 hex chars, different from HMAC |
| `SUPABASE_SERVICE_ROLE_KEY` | Not mock, valid JWT format |
| `SUPABASE_JWT_SECRET` | Not mock, 32+ chars |
| `NEXT_PUBLIC_SUPABASE_URL` | Valid URL, https |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Valid JWT format |
| `NEXT_PUBLIC_APP_URL` | Valid URL, https in prod |
| `SUPERADMIN_PIN` | 12+ digits, not default |
| `USE_MOCK_SERVICES` | Must be `false` in production |
| `PORTAL_ORIGIN` | Required in production, https |

### Validation Command
```bash
# Run validation
pnpm run validate:env

# Or directly
tsx tools/validate-env.ts
```

### Validation Script Template
```typescript
// tools/validate-env.ts
import { config } from 'dotenv';
config({ path: '.env.local' });

const required = [
  'HMAC_SECRET_KEY',
  'QR_SIGNING_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_JWT_SECRET',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
];

const errors: string[] = [];

for (const key of required) {
  const value = process.env[key];
  if (!value) {
    errors.push(`Missing required: ${key}`);
  }
}

if (process.env.NODE_ENV === 'production') {
  if (process.env.USE_MOCK_SERVICES === 'true') {
    errors.push('USE_MOCK_SERVICES must be false in production');
  }
  if (!process.env.PORTAL_ORIGIN) {
    errors.push('PORTAL_ORIGIN required in production');
  }
}

if (errors.length > 0) {
  console.error('Environment validation failed:');
  errors.forEach(e => console.error(`  - ${e}`));
  process.exit(1);
}

console.log('Environment validation passed');
```

---

## 3. Key Generation

### Generate Secrets
```bash
# HMAC Secret Key (64 hex chars)
openssl rand -hex 32

# QR Signing Key (64 hex chars)
openssl rand -hex 32

# JWT Secret (32+ chars)
openssl rand -base64 32

# Super Admin PIN (12+ digits)
openssl rand -base64 12 | tr -dc '0-9' | head -c 12
```

### Generate All at Once
```bash
cat > .env.local << 'EOF'
# Generated $(date)
HMAC_SECRET_KEY=$(openssl rand -hex 32)
QR_SIGNING_KEY=$(openssl rand -hex 32)
SUPABASE_JWT_SECRET=$(openssl rand -base64 32)
SUPERADMIN_PIN=$(openssl rand -base64 12 | tr -dc '0-9' | head -c 12)
EOF
```

---

## 4. Secrets Management

### Local Development
- Store in `.env.local` (gitignored)
- Never commit `.env.local`
- Use `.env.example` as template

### CI/CD (GitHub Actions)
Store in GitHub Secrets:
```
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_JWT_SECRET
HMAC_SECRET_KEY
QR_SIGNING_KEY
SUPERADMIN_EMAIL
SUPERADMIN_PIN
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
WHATSAPP_API_TOKEN
MSG91_AUTH_KEY
```

### Vercel Environment Variables
Configure in Vercel dashboard per project:
- Production: `patient`, `hospital`, `admin`, `display`, `scan`
- Preview: Auto-created per PR
- Development: Manual

---

## 4. Validation Commands

```bash
# Validate environment
pnpm run validate:env

# Check for secrets in repo
pnpm run scan:secrets

# Audit dependencies
pnpm audit --audit-level=high
```

---

## 5. Key Rotation Schedule

| Secret | Rotation | Method |
|--------|----------|--------|
| HMAC_SECRET_KEY | 90 days | Generate new, update all envs |
| QR_SIGNING_KEY | 90 days | Generate new, update all envs |
| SUPABASE_SERVICE_ROLE_KEY | 90 days | Supabase dashboard → Regenerate |
| SUPABASE_JWT_SECRET | 90 days | Generate new, update all envs |
| SUPABASE_SERVICE_ROLE_KEY | 90 days | Supabase dashboard → Regenerate |
| RAZORPAY_KEY_SECRET | Per provider | Razorpay dashboard |
| RAZORPAY_WEBHOOK_SECRET | Per provider | Razorpay dashboard |
| SUPERADMIN_PIN | 90 days | Generate new, update env |
| SUPERADMIN_EMAIL | As needed | Update env |

---

**Document Version:** 1.0
**Date:** 2026-12-08
**Next Review:** Before each deployment