# V2 System Architecture

> Historical Phase 2 planning record. [MASTER-SPEC-001](../V2_REQUIREMENTS.md) controls future product scope, the [master roadmap](./V2_IMPLEMENTATION_ROADMAP.md) controls sequencing, and the [accepted Phase 5 identity contract](../phase-5/V2_AUTH_IDENTITY_CONTRACT.md) describes the verified implementation. See the [compatibility assessment](./V2_FUTURE_DATA_AND_SECURITY_IMPACT.md) for planned amendments. Earlier custom authentication, three-build, exact visual clone and consultation-fee proposals are superseded.

## Executive Summary

This document defines the complete system architecture for OCAIS V2, a multi-tenant healthcare management platform. The architecture is designed as a **modular monolith** deployed as a single Next.js application with portal-based builds, using Supabase PostgreSQL as the database with Row Level Security (RLS) for tenant isolation.

---

## 1. Architecture Principles

| Principle | Application |
|-----------|-------------|
| **Simplicity First** (Ponytail) | Modular monolith over microservices; single deployment unit |
| **Security by Default** | RLS + application-level defense in depth; no service-role bypass |
| **Tenant Isolation** | Database-level enforcement via RLS policies + JWT claims |
| **Visual Parity** (Impeccable) | Preserve V1 design system exactly; no redesign without approval |
| **Operational Pragmatism** | Three portal builds, shared business logic, separate origins |
| **Testability** | Unit, integration, RLS, E2E, and load testing strategies defined |

---

## 2. System Context Diagram

```mermaid
C4Context
    title System Context - OCAIS V2

    Person(patient, "Patient", "Books appointments, tracks queue, views history")
    Person(doctor, "Doctor", "Manages consultations, prescriptions, queue")
    Person(receptionist, "Receptionist", "Walk-ins, check-ins, patient management")
    Person(hospital_admin, "Hospital Admin", "Staff, settings, schedules, reports")
    Person(super_admin, "Super Admin", "Hospital onboarding, system monitoring")

    System_Boundary(boundary, "OCAIS V2 Platform") {
        System(portal_patient, "Patient Portal", "Next.js PWA - booking, queue, profile")
        System(portal_hospital, "Hospital Portal", "Next.js App - dashboard, console, admin")
        System(portal_admin, "Admin Portal", "Next.js App - hospital management")
        System(display, "Display Board", "Public real-time queue display")
        System(scan, "Scan Kiosk", "Cabin QR scanner for patient check-in")
        System(api, "API Layer", "Next.js Route Handlers + Supabase RPCs")
        System(db, "Supabase PostgreSQL", "RLS-enforced multi-tenant database")
        System(realtime, "Supabase Realtime", "Live queue updates via WebSocket")
        System(auth, "Custom Auth", "Session cookies + JWT tokens")
    }

    System_Ext(supabase_auth, "Supabase Auth", "Optional future integration")
    System_Ext(msg91, "MSG91", "SMS OTP delivery")
    System_Ext(whatsapp, "Meta WhatsApp API", "Template notifications")
    System_Ext(razorpay, "Razorpay", "Payment processing")
    System_Ext(maps, "Google Maps", "Travel time estimates")
    System_Ext(push, "Web Push", "Patient notifications")

    Rel(patient, portal_patient, "HTTPS")
    Rel(doctor, portal_hospital, "HTTPS")
    Rel(receptionist, portal_hospital, "HTTPS")
    Rel(hospital_admin, portal_hospital, "HTTPS")
    Rel(super_admin, portal_admin, "HTTPS")
    Rel(patient, display, "Views")
    Rel(patient, scan, "Scans QR")
    
    Rel(portal_patient, api, "REST")
    Rel(portal_hospital, api, "REST")
    Rel(portal_admin, api, "REST")
    Rel(display, realtime, "WebSocket")
    Rel(scan, api, "REST")
    
    Rel(api, db, "SQL (RLS)")
    Rel(api, realtime, "Publish")
    Rel(api, auth, "Session/JWT")
    
    Rel(api, msg91, "SMS API")
    Rel(api, whatsapp, "Graph API")
    Rel(api, razorpay, "Payment API")
    Rel(api, maps, "Distance Matrix")
    Rel(api, push, "Push API")
```

---

## 3. Application Components

### 3.1 Portal Architecture (Three Builds, One Codebase)

```mermaid
graph TB
    subgraph "Single Next.js Codebase"
        shared[Shared Packages]
        patient_app[Patient Portal App]
        hospital_app[Hospital Portal App]
        admin_app[Admin Portal App]
    end
    
    shared -->|UI Components| patient_app
    shared -->|UI Components| hospital_app
    shared -->|UI Components| admin_app
    shared -->|Business Logic| patient_app
    shared -->|Business Logic| hospital_app
    shared -->|Business Logic| admin_app
    shared -->|Database Access| patient_app
    shared -->|Database Access| hospital_app
    shared -->|Database Access| admin_app
    shared -->|Auth| patient_app
    shared -->|Auth| hospital_app
    shared -->|Auth| admin_app
    
    patient_app -.->|Build: NEXT_PUBLIC_APP_PORTAL=patient| patient_build[patient.ocais.in]
    hospital_app -.->|Build: NEXT_PUBLIC_APP_PORTAL=hospital| hospital_build[hospital.ocais.in]
    admin_app -.->|Build: NEXT_PUBLIC_APP_PORTAL=admin| admin_build[admin.ocais.in]
```

**Portal Builds:**
| Portal | Origin | Purpose |
|--------|--------|---------|
| Patient | `https://patient.ocais.in` | Booking, queue, profile, search |
| Hospital | `https://hospital.ocais.in` | Dashboard, console, staff admin |
| Admin | `https://admin.ocais.in` | Hospital onboarding, system monitoring |

**Shared Code:**
- `src/lib/*` - Business logic, database, auth, utilities
- `src/components/*` - Shared UI components (design system)
- `src/types/*` - TypeScript types
- `src/app/api/*` - API route handlers (all portals)

---

## 4. Trust Boundaries

```mermaid
graph LR
    subgraph "Public Internet"
        patient_browser[Patient Browser]
        doctor_browser[Doctor Browser]
        admin_browser[Admin Browser]
        display_board[Display Board]
        scan_kiosk[Scan Kiosk]
    end

    subgraph "OCAIS V2 Platform (VPC)"
        subgraph "DMZ (Public Endpoints)"
            cdn[CDN / Edge]
            patient_api[Patient API]
            hospital_api[Hospital API]
            admin_api[Admin API]
            public_realtime[Realtime Public]
        end

        subgraph "Application Layer (Private)"
            app_server[Next.js App Server]
            api_handlers[API Route Handlers]
            auth_service[Auth Service]
            business_logic[Business Logic Layer]
        end

        subgraph "Data Layer (Private)"
            supabase_db[(Supabase PostgreSQL)]
            supabase_realtime[Realtime Engine]
            supabase_storage[File Storage]
        end
    end

    subgraph "External Services"
        msg91[MSG91 SMS]
        whatsapp[WhatsApp API]
        razorpay[Razorpay]
        maps[Google Maps]
        push[Web Push]
    end

    patient_browser -->|HTTPS| cdn
    doctor_browser -->|HTTPS| cdn
    admin_browser -->|HTTPS| cdn
    display_board -->|WSS| public_realtime
    scan_kiosk -->|HTTPS| cdn

    cdn --> patient_api
    cdn --> hospital_api
    cdn --> admin_api
    cdn --> public_realtime

    patient_api --> app_server
    hospital_api --> app_server
    admin_api --> app_server

    app_server --> auth_service
    app_server --> business_logic
    business_logic --> supabase_db
    business_logic --> supabase_realtime
    business_logic --> supabase_storage
    app_server --> msg91
    app_server --> whatsapp
    app_server --> razorpay
    app_server --> maps
    app_server --> push
```

**Trust Boundary Rules:**
1. **Public → Application**: All traffic terminates at CDN/Edge; only validated requests reach app server
2. **Application → Database**: All queries via service-role client WITH RLS enforcement via JWT claims
3. **Application → External**: Outbound only; API keys in env vars; request signing where required
4. **Realtime**: Short-lived JWT tokens (5 min) with `hospital_id` and `role` claims

---

## 5. Request Lifecycle

### 5.1 Authenticated Request (Patient Portal)

```mermaid
sequenceDiagram
    participant Patient as Patient Browser
    participant CDN as CDN/Edge
    participant App as Next.js App
    participant Auth as Auth Middleware
    participant DB as Supabase (RLS)
    
    Patient->>CDN: GET /api/appointments (cookie: ocais_session)
    CDN->>App: Forward request
    App->>Auth: Middleware validates session
    Auth->>DB: Verify session token (app_sessions table)
    DB-->>Auth: Session valid + claims (hospital_id, role, subject_id)
    Auth->>App: Attach claims to request
    App->>DB: Query appointments (RLS auto-filters by hospital_id)
    DB-->>App: Filtered results
    App-->>Patient: JSON response
```

### 5.2 Real-time Subscription

```mermaid
sequenceDiagram
    participant Client as Patient Browser
    participant TokenAPI as /api/realtime/token
    participant Realtime as Supabase Realtime
    
    Client->>TokenAPI: GET /api/realtime/token
    TokenAPI->>Client: Short-lived JWT (5 min, hospital_id claim)
    Client->>Realtime: Connect with JWT
    Realtime->>Client: Subscribe to clinic_queue:doctor_id=X
    Note over Realtime,Client: Server publishes on appointment state changes
    Realtime-->>Client: Real-time updates
```

---

## 6. Data Flow

### 6.1 Appointment Booking Flow

```mermaid
flowchart TD
    A[Patient selects doctor/date] --> B{Doctor available?}
    B -->|No| C[Show unavailable]
    B -->|Yes| D[POST /api/appointments]
    D --> E[Validate session + hospital]
    E --> F[Call reserve_checkout RPC]
    F --> G{Atomic reservation OK?}
    G -->|Conflict| H[409 Conflict]
    G -->|Success| I[Create Razorpay order]
    I --> J[Redirect to Razorpay]
    J --> K[Payment webhook]
    K --> L[Verify signature]
    L --> M[Update appointment PAID]
    M --> N[Generate QR payload]
    N --> O[Send WhatsApp/SMS]
    O --> P[Return success]
```

### 6.2 Cabin QR Scan Flow

```mermaid
flowchart TD
    A[Patient scans QR at cabin] --> B[POST /api/scan]
    B --> C[Verify HMAC signature]
    C --> D[Verify doctor_id matches cabin]
    C --> E[Verify slot_date = today]
    C --> F[Verify not expired]
    D & E & F --> G{All valid?}
    G -->|No| H[Return error]
    G -->|Yes| I[Auto-complete prev IN_CONSULT]
    I --> J[Transition: BOOKED/CHECKED_IN → IN_CONSULT]
    J --> K[Record consultation_start_time]
    K --> L[Publish realtime update]
    L --> M[Return welcome message]
```

---

## 7. Authentication Flow

```mermaid
sequenceDiagram
    participant User
    participant App
    participant DB
    participant SMS as MSG91
    
    alt Patient Login
        User->>App: POST /api/patient/auth {action: SEND_OTP, phone}
        App->>SMS: Send OTP
        SMS-->>App: Success
        App-->>User: OTP sent
        User->>App: POST /api/patient/auth {action: VERIFY_OTP, phone, otp}
        App->>SMS: Verify OTP
        SMS-->>App: Valid/Invalid
        alt Valid OTP
            App->>DB: Find/Create patient
            App->>DB: Create session (app_sessions)
            App-->>User: Set-Cookie: ocais_session
        else Invalid
            App-->>User: 400 Invalid OTP
        end
    else Staff Login
        User->>App: POST /api/hospital/auth {hospitalId, role, staffId, pin}
        App->>DB: Find staff_account (service role)
        App->>DB: Verify PIN (scrypt)
        App->>DB: Check rate limit (auth_attempts)
        alt Valid PIN
            App->>DB: Create session with hospital_id, role, staff_id
            App-->>User: Set-Cookie: ocais_session
        else Invalid
            App-->>User: 401 Invalid credentials
        end
    end
```

---

## 8. Deployment Topology

```mermaid
graph TB
    subgraph "Production"
        DNS[DNS: *.ocais.in]
        DNS -->|A/AAAA| Vercel[Vercel Edge Network]
        
        subgraph "Vercel Deployment"
            PatientBuild[Patient Portal Build]
            HospitalBuild[Hospital Portal Build]
            AdminBuild[Admin Portal Build]
            APIFunctions[API Route Functions]
            Middleware[Edge Middleware]
        end
        
        Vercel --> PatientBuild
        Vercel --> HospitalBuild
        Vercel --> AdminBuild
        Vercel --> APIFunctions
        Vercel --> Middleware
        
        APIFunctions -->|Private Network| Supabase[(Supabase PostgreSQL)]
        APIFunctions -->|HTTPS| ExternalServices[External APIs]
        Middleware -->|Edge| SupabaseAuth[Supabase Auth Optional]
    end
    
    subgraph "Supabase Project"
        Postgres[(PostgreSQL + RLS)]
        Realtime[Realtime Engine]
        Storage[File Storage]
        Auth[Auth Optional]
    end
    
    Supabase -.->|Separate Project| Postgres
    Supabase -.->|Separate Project| Realtime
    Supabase -.->|Separate Project| Storage
```

**Deployment Strategy:**
- **Platform**: Vercel (native Next.js support, edge functions)
- **Builds**: Three separate builds triggered by `NEXT_PUBLIC_APP_PORTAL`
- **Domains**: Three distinct origins (required for cookie isolation)
- **Database**: Supabase managed PostgreSQL (separate project from V1)
- **Secrets**: Vercel Environment Variables (never in code)
- **CI/CD**: GitHub Actions → Vercel preview → production on main branch

---

## 9. Architecture Decision Records Summary

| ADR | Decision | Rationale |
|-----|----------|-----------|
| ADR-001 | Modular monolith | Simpler ops, shared types, single deploy; portals are build-time variants |
| ADR-002 | Custom session auth | V1 pattern works; Supabase Auth adds complexity for marginal gain |
| ADR-003 | RLS + App-level auth | Defense in depth; service-role bypass eliminated |
| ADR-004 | UUID v7 for IDs | Time-ordered, no collision, better index locality |
| ADR-005 | Soft-delete (deleted_at) | Preserve clinical history; no cascade deletes |
| ADR-006 | Three portal builds | Cookie isolation; different CSP/origins; V1 proven pattern |
| ADR-007 | Supabase Realtime | Managed WebSocket; RLS-scoped tokens; V1 proven |
| ADR-008 | Adapter pattern for externals | Mock/prod separation; testability; V1 proven |

---

## 10. Open Questions for User Approval

| Question | Options | Recommendation |
|----------|---------|----------------|
| PIN-only for doctors? | PIN / PIN+TOTP / Passkey | PIN+TOTP for doctors; PIN for receptionist/admin |
| Supabase Auth integration? | Full / Hybrid / None | Hybrid: Supabase Auth for patients, custom for staff |
| Consultation fee tracking? | Track / Don't track | Track (V1 stores but doesn't report) |
| Multi-hospital doctors? | Allow / Disallow | Allow with primary hospital + secondary affiliations |

---

*Architecture designed per Phase 1 findings. Pending Phase 2 review and approval.*
