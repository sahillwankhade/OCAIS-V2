# V2 Security and Threat Model

> Historical Phase 2 threat assessment. [HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) and the [HOST-002 security checks](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md#security-boundary-and-future-verification) supersede the Vercel-specific ingress, WAF, secrets, monitoring and operations assumptions. The original controls below are not evidence that hosted controls exist; preserve the [accepted Phase 5 identity boundary](../phase-5/V2_AUTH_IDENTITY_CONTRACT.md).

## Overview

Comprehensive threat model and security architecture for OCAIS V2, addressing healthcare data protection requirements and V1 vulnerabilities.

---

## 1. Asset Classification

| Asset | Classification | Sensitivity | Regulatory |
|-------|---------------|-------------|------------|
| Patient PII (name, phone, PRN) | PHI | Critical | DPDP Act, HIPAA-equivalent |
| Clinical records (appointments, prescriptions) | PHI | Critical | DPDP Act, clinical retention laws |
| Staff credentials (PIN hashes) | Auth Secrets | Critical | Internal policy |
| Payment data (Razorpay order IDs) | Financial | High | PCI DSS (via Razorpay) |
| Audit logs | Security | High | Compliance audit |
| Session tokens | Auth Secrets | High | Internal policy |
| Hospital configuration | Operational | Medium | Internal policy |

---

## 2. Threat Model (STRIDE)

### 2.1 Spoofing

| Threat | Impact | Likelihood | Mitigation |
|--------|--------|------------|------------|
| Patient impersonation via stolen OTP | Access to patient records, booking fraud | Medium | Rate limiting, short OTP expiry (5 min), device fingerprinting |
| Staff impersonation via stolen PIN | Clinical data access, queue manipulation | High | PIN + TOTP for doctors, rate limiting, session binding |
| Super admin impersonation | Full system compromise | Low | Email + PIN + TOTP, IP allowlisting |
| Station impersonation | Unauthorized scans, display manipulation | Medium | Station session exchange, doctor binding |

### 2.2 Tampering

| Threat | Impact | Likelihood | Mitigation |
|--------|--------|------------|------------|
| Appointment state manipulation | Clinical workflow disruption, billing fraud | High | RLS + state machine RPCs, audit logging |
| Prescription modification | Patient safety risk | Critical | Structured prescriptions, audit trail, doctor-only write |
| Payment amount modification | Financial loss | High | Razorpay signature verification, server-side validation |
| QR code tampering | Unauthorized cabin access | Medium | HMAC-SHA256 signatures, expiry, doctor binding |
| Database direct manipulation | Data integrity loss | Low | No direct DB access, all via RPCs, audit triggers |

### 2.3 Repudiation

| Threat | Impact | Likelihood | Mitigation |
|--------|--------|------------|------------|
| Doctor denies prescription | Legal liability | Medium | Immutable audit logs, digital signatures |
| Patient denies booking | Billing disputes | Low | Signed QR tokens, audit trail |
| Staff denies action | Accountability gap | Medium | Session-bound audit logs, request IDs |
| Payment webhook replay | Duplicate charges | Medium | Idempotency keys, webhook signature verification |

### 2.4 Information Disclosure

| Threat | Impact | Likelihood | Mitigation |
|--------|--------|------------|------------|
| Cross-hospital patient data access | Privacy violation, regulatory penalty | Critical | RLS on ALL tables, hospital_id JWT claim |
| Staff credential exposure | Account takeover | High | PIN hashes never in API responses, service-role only |
| Clinical data in logs | Privacy violation | Medium | Structured logging with redaction |
| Error messages with stack traces | System reconnaissance | Low | Generic error responses, detailed server logs only |
| Patient directory cross-hospital | Privacy violation | High | RLS on patient search, hospital-scoped RPCs |

### 2.5 Denial of Service

| Threat | Impact | Likelihood | Mitigation |
|--------|--------|------------|------------|
| Booking API flooding | Legitimate patients blocked | Medium | Rate limiting (10/min/patient), advisory locks |
| OTP SMS exhaustion | Budget exhaustion, service disruption | Medium | Daily SMS budget limit (1000), per-phone limits |
| Realtime connection exhaustion | Resource exhaustion | Low | Connection limits, short token expiry |
| Database connection exhaustion | Service outage | Low | PgBouncer pooling, connection limits |
| Large payload uploads | Memory exhaustion | Low | Payload size limits, streaming |

### 2.6 Elevation of Privilege

| Threat | Impact | Likelihood | Mitigation |
|--------|--------|------------|------------|
| Patient → Staff role escalation | Full hospital access | High | Role in JWT claim, RLS enforces role checks |
| Receptionist → Admin escalation | Staff management, settings | Medium | Role checked in middleware + RLS |
| Doctor → Superadmin escalation | System compromise | Low | Superadmin role separate, email+PIN+TOTP |
| Service role misuse | RLS bypass | Critical | Service role only for explicit RPCs, audited |

---

## 3. Attack Surface Analysis

### 3.1 External Attack Surface

| Entry Point | Auth Required | Rate Limited | Risk |
|-------------|---------------|--------------|------|
| `/api/patient/auth` | No | Yes (4-8/min) | Medium |
| `/api/hospital/auth` | No | Yes (8/min) | High |
| `/api/admin/auth` | No | Yes (8/min) | High |
| `/api/hospitals` (GET) | Optional | No | Low |
| `/api/doctors/[id]/slots` | Optional | No | Low |
| `/api/realtime/token` | Yes | No | Medium |
| `/api/scan` | Station | Yes (60/min) | Medium |
| `/api/payments/webhook` | Signature | No | Medium |

### 3.2 Internal Attack Surface

| Component | Access | Risk |
|-----------|--------|------|
| Supabase Dashboard | Service role key | Critical |
| Database direct access | Service role | Critical |
| Vercel Environment Variables | Deploy keys | High |
| GitHub Repository | Source code | Medium |
| CI/CD Pipeline | Build tokens | Medium |

---

## 4. Security Controls by Layer

### 4.1 Network Layer

| Control | Implementation |
|---------|----------------|
| TLS 1.3 | Vercel edge termination |
| HSTS | `Strict-Transport-Security: max-age=31536000; includeSubDomains` |
| Certificate Pinning | Not implemented (managed by Vercel) |
| DDoS Protection | Vercel built-in |

### 4.2 Application Layer

| Control | Implementation |
|---------|----------------|
| Input Validation | Zod schemas on all API inputs |
| Output Encoding | React auto-escaping, DOMPurify for HTML |
| CSP | Comprehensive policy (see below) |
| CSRF | SameSite=Strict cookies, no CSRF tokens needed |
| CORS | Origin-per-portal, no wildcard |
| Security Headers | See Section 5 |

### 4.3 Database Layer

| Control | Implementation |
|---------|----------------|
| RLS | Enabled on ALL tables |
| Parameterized Queries | Supabase client only |
| Audit Triggers | On all clinical tables |
| Soft Delete | `deleted_at` column + partial indexes |
| Encryption at Rest | Supabase managed (AES-256) |
| Encryption in Transit | TLS 1.3 to Supabase |

---

## 5. Security Headers

```typescript
// next.config.ts
const securityHeaders = [
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff'
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY'
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin'
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=()'
  },
  {
    key: 'Content-Security-Policy',
    value: `
      default-src 'self';
      base-uri 'self';
      object-src 'none';
      frame-ancestors 'none';
      form-action 'self';
      script-src 'self' 'unsafe-inline' 'unsafe-eval';
      style-src 'self' 'unsafe-inline';
      img-src 'self' data: https:;
      font-src 'self';
      connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://api.msg91.com https://graph.facebook.com;
      media-src 'self';
      worker-src 'self' blob:;
    `.replace(/\s{2,}/g, ' ').trim()
  }
];
```

---

## 6. Data Protection

### 6.1 Encryption

| Data | At Rest | In Transit | Key Management |
|------|---------|------------|----------------|
| Database | Supabase AES-256 | TLS 1.3 | Supabase managed |
| File Storage | Supabase AES-256 | TLS 1.3 | Supabase managed |
| Secrets | Vercel Env Vars | N/A | Vercel managed |
| Session Cookies | N/A | TLS 1.3 | HMAC-SHA256 (app-level) |
| PIN Hashes | scrypt (N=16384) | N/A | App-level |

### 6.2 Data Minimization

| Principle | Implementation |
|-----------|----------------|
| Collect only needed | No SSN, no full address unless required |
| Retention limits | See retention policy |
| Pseudonymization | PRN instead of name in logs |
| Access logging | All clinical access audited |

### 6.3 Right to Erasure (DPDP Act)

```sql
-- Patient requests erasure
-- 1. Soft delete patient record
UPDATE patients SET deleted_at = NOW() WHERE id = $1;

-- 2. Anonymize audit logs (retain for compliance)
UPDATE audit_logs 
SET user_id = NULL, metadata = metadata - 'patient_name' 
WHERE user_id = $1;

-- 3. Anonymize payments
UPDATE payments SET patient_id = NULL WHERE patient_id = $1;
```

---

## 7. Incident Response

### 7.1 Detection

| Signal | Tool | Response Time |
|--------|------|---------------|
| Failed auth spikes | Rate limiting metrics | < 5 min |
| RLS policy violations | Supabase logs | < 15 min |
| Anomalous data access | Audit log analysis | < 1 hour |
| Payment webhook failures | Webhook monitoring | < 5 min |
| Realtime connection spikes | Supabase metrics | < 15 min |

### 7.2 Response Procedures

| Incident Type | Immediate Action | Investigation | Recovery |
|---------------|------------------|---------------|----------|
| Credential compromise | Revoke all sessions, force PIN reset | Audit log review | Notify affected users |
| Data breach | Isolate affected hospital, revoke keys | Forensic analysis | Regulatory notification (72h DPDP) |
| Service role key leak | Rotate key immediately | Audit all service role usage | Deploy new key |
| Ransomware | Isolate DB, restore from PITR | Verify backup integrity | Restore, verify |

### 7.3 Communication

| Audience | Channel | Timeline |
|----------|---------|----------|
| Internal team | Slack #security-incidents | Immediate |
| Affected hospitals | Email + dashboard banner | < 24 hours |
| Patients (if PII exposed) | SMS + email | < 72 hours (DPDP) |
| Regulators | Formal notification | < 72 hours (DPDP) |

---

## 8. Compliance Mapping

| Requirement | Standard | Implementation |
|-------------|----------|----------------|
| Data minimization | DPDP Act §7 | Collect only required fields |
| Purpose limitation | DPDP Act §7 | Clinical use only, no marketing |
| Storage limitation | DPDP Act §8 | Retention policy enforced |
| Security safeguards | DPDP Act §10 | This threat model + controls |
| Breach notification | DPDP Act §11 | 72-hour notification procedure |
| Data protection officer | DPDP Act §12 | Designated DPO |
| Consent management | DPDP Act §6 | Explicit consent at registration |
| Right to access | DPDP Act §14 | `/api/patient/profile` export |
| Right to erasure | DPDP Act §15 | Soft delete + anonymization |
| Cross-border transfer | DPDP Act §16 | Supabase India region only |

---

## 9. Penetration Testing Scope

### 9.1 In-Scope

- All API endpoints (authenticated and public)
- Authentication flows (OTP, PIN, session)
- Authorization checks (RLS, middleware)
- Payment flow (Razorpay integration)
- Realtime subscriptions
- File upload (if any)
- Webhook handling

### 9.2 Out-of-Scope

- Supabase infrastructure
- Vercel infrastructure
- Third-party providers (MSG91, Meta, Razorpay, Google)
- Physical security

### 9.3 Test Cases Priority

| Priority | Test Case |
|----------|-----------|
| Critical | Cross-hospital data access via RLS bypass |
| Critical | Appointment state manipulation |
| Critical | PIN hash exposure in API responses |
| Critical | Service role RLS bypass |
| High | Session fixation/hijacking |
| High | Payment amount tampering |
| High | QR code replay/replay |
| Medium | Rate limiting bypass |
| Medium | CSP bypass |
| Low | Information disclosure in errors |

---

## 10. Security Testing in CI/CD

```yaml
# .github/workflows/security.yml
name: Security Tests
on: [push, pull_request]
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run SAST
        uses: github/codeql-action/init@v2
      - name: Dependency scan
        run: npm audit --audit-level=high
      - name: Secret scan
        uses: trufflesecurity/trufflehog@v3
      - name: Container scan
        run: docker scan ocais-image
```

---

## 10. Open Security Decisions

| Decision | Options | Recommendation |
|----------|---------|----------------|
| WAF | Vercel WAF / Cloudflare / None | **Vercel WAF** (integrated) |
| SIEM | Custom / Datadog / Splunk / None | **Datadog** (integrated with Vercel) |
| Vulnerability scanning frequency | Weekly / Monthly / Per-release | **Per-release + weekly** |
| Bug bounty program | Yes / No | **Yes** (after launch) |
| Security training for team | Annual / Quarterly | **Quarterly** |

---

*Threat model complete. Security controls mapped to all identified V1 vulnerabilities and healthcare requirements.*