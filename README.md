# OCAIS V2

**Same-day appointments and live queues for outpatient clinics and hospitals.**

OCAIS connects patients, reception desks, doctors and waiting-room displays to the same visit record. Patients can see how many people are ahead of them. Staff can manage online bookings and walk-ins in one queue, confirm arrivals and keep patients informed when a doctor takes a break.

> **Development and acceptance testing** · Use synthetic accounts, simulated payments and test notifications. Live provider delivery, production deployment and hospital pilot approval remain outstanding.

[Follow a visit](#a-visit-from-booking-to-completion) · [Explore the portals](#five-portals-one-visit) · [Run locally](#run-locally) · [Test a booking](#test-a-booking-across-portals) · [Project documentation](#project-documentation)

## A visit from booking to completion

Imagine Meera needs a consultation today. She wants to know whether the doctor is available, when to leave home and which cabin to visit when she arrives.

1. **Find care.** Meera selects a hospital and doctor. The app checks today's availability and shows the current queue and estimated wait when available. She can book for herself or an authorized family member.
2. **Confirm the booking.** Meera reviews the ₹20 service fee and cancellation terms. Checkout temporarily holds capacity. Once the server verifies payment, it confirms her appointment and assigns token **012**.
3. **Follow the queue.** In **Track my queue**, Meera sees her token, the current cabin token, her position and arrival instructions. The wait is an estimate. A break, a recall or a longer consultation can change it.
4. **Check in.** At the hospital, Meera presents her arrival QR code or asks the receptionist to confirm her arrival. Repeating the check-in must leave one arrival record.
5. **See the doctor.** The doctor calls the next eligible patient. The waiting-room display shows the token and cabin. Clinical documentation stays within the authorized staff workspace.
6. **Review the visit.** When the doctor completes the consultation, the visit leaves Meera's active queue. She can still find it in **Visits** and access her payment receipt.

**Why a token and a queue position differ.** If someone ahead of Meera cancels, her position may improve while her token stays **012**. A second doctor may also issue **012** that day. OCAIS uses the appointment identity to keep those visits separate.

## Five portals, one visit

| Portal | Who uses it | Typical work | Default development URL |
| --- | --- | --- | --- |
| **Patient** | Patients and authorized family members | Find care, book, follow active queues, show arrival QR codes, review visits and receipts | [3000](http://127.0.0.1:3000/) |
| **Hospital** | Receptionists, doctors and hospital administrators | Register walk-ins, confirm arrivals, run consultations, manage staff and schedules | [3001](http://127.0.0.1:3001/) |
| **Admin** | Super Admins and authorized reviewers | Onboard hospitals, review financial exceptions, publish notices and inspect platform reports | [3002](http://127.0.0.1:3002/) |
| **Display** | Waiting-room visitors at an enrolled station | See anonymous token calls, cabin numbers, breaks and recalls | [3003](http://127.0.0.1:3003/) |
| **Scan** | Authorized check-in stations | Verify arrival QR codes and report invalid or repeated scans | [3004](http://127.0.0.1:3004/) |

The Hospital portal adapts to the active role. In a single-doctor clinic, one operator may switch between assigned roles. In a larger hospital, separate staff members can work concurrently across departments and branches. Each action still requires the appropriate permission.

Patient-facing options include English, Hindi and Marathi, Senior Citizen Mode and Low Data Mode. Patients without smartphones can register at reception and follow printed token slips and public announcements.

## Booking and queue rules

| Visit type | OCAIS service fee | What the patient receives |
| --- | ---: | --- |
| Online booking | ₹20 | Confirmed appointment, token, private queue tracking and receipt |
| Regular walk-in | ₹0 | Desk registration, token and access to public queue information |
| Paid walk-in | ₹20 | Walk-in registration with private tracking and receipt |
| Eligible walk-in upgrade | ₹20 | Tracking for the existing visit, preserving its token, arrival state and queue position |

**Paying never moves someone ahead in the queue.** The doctor’s consultation fee is separate and remains outside OCAIS. The service fee belongs to OCAIS. Voluntary cancellations and ordinary no-shows follow the disclosed non-refund policy. Duplicate debits and undelivered services have a separate review workflow.

- **Availability** depends on the hospital's local date, verified doctor attendance, booking window and remaining capacity. The default is 30 visits per doctor assignment per day, with 30% protected for walk-ins. Authorized administrators can adjust these settings.
- **Reservations** hold capacity for five minutes by default. A pending payment does not issue a token. Late or uncertain payments enter reconciliation before another collection is attempted.
- **Tokens** start at `001` for each hospital, doctor assignment and consultation date. They reset daily. Cancellation never makes a token available for reuse.
- **Arrival** requires an authorized QR scan or manual confirmation. Optional travel guidance cannot check a patient in.
- **Connectivity** can interrupt a visit update. Clients should indicate stale information, recover the latest server state on reconnect and avoid issuing official tokens offline.

## How the application fits together

OCAIS uses a modular monolith in a pnpm workspace. Five Next.js applications share TypeScript packages and a PostgreSQL database. The product focuses on outpatient flow. Pharmacy, comprehensive electronic health records and doctor billing are outside its scope.

The portals use Next.js 15 with the App Router, TypeScript 5 and Tailwind CSS 3.4. Turborepo coordinates workspace tasks. Vitest covers unit behavior, while Playwright and axe-core support browser and accessibility checks.

| Location | Responsibility |
| --- | --- |
| [apps/](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9/apps/) | Patient, Hospital, Admin, Display and Scan applications |
| [apps/shared/](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9/apps/shared/) | Shared application configuration and cross-portal code |
| [packages/](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9/packages/) | Shared types, UI, authentication, database, API, notifications, payments and realtime modules |
| [supabase/](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9/supabase/) | Local Supabase configuration and database migrations |
| [tools/](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9/tools/) | Environment validation, previews and automated checks |
| [docs/](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/) | Product requirements, architecture, implementation and acceptance evidence |

**A booking write.** The server checks the user, beneficiary, doctor assignment and available capacity. PostgreSQL coordinates the reservation and confirmed visit. For paid visits, fulfilment links payment evidence, the appointment, token, tracking permission, receipt and balanced journal entries. Retrying an interrupted command must recover its result without duplicating those records.

**A queue update.** Supabase Realtime helps open screens refresh when staff change a visit. A patient sees their own authorized visits, a doctor sees their assignment and a display receives only public queue information. After a disconnect, each client reloads its permitted view from the server.

**Access and reporting.** Supabase Auth works with application sessions, staff PIN and TOTP MFA, server-side permissions and PostgreSQL row-level security. Sensitive administrative actions require recent authentication. Reports and PDF, XLSX and CSV exports are scoped to the requesting role. Independent reviewers handle designated financial decisions.

## Run locally

The workflows and setup below refer to the [Phase 7L snapshot](https://github.com/sahillwankhade/OCAIS-V2/tree/be98f247b47d4389720b8bfc6a151ccabff0b0c9) in [draft PR #5](https://github.com/sahillwankhade/OCAIS-V2/pull/5). To try that version in a separate directory, run the following commands.

```sh
git clone https://github.com/sahillwankhade/OCAIS-V2.git OCAIS-V2-demo
cd OCAIS-V2-demo
git switch --detach be98f247b47d4389720b8bfc6a151ccabff0b0c9
```

These instructions cover a fresh development checkout. For an existing populated acceptance environment, use its launch procedure and assigned URLs. Private HTTPS and preview ports can differ from the development defaults above.

### 1. Install the prerequisites

- Node.js **22.12.0 or newer** in the Node 22 line
- pnpm **9.0.0**, pinned in [package.json](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/package.json)
- Docker Desktop running with persistent local storage
- Supabase CLI matching the version in [CI](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/.github/workflows/ci.yml)

From the repository root, install dependencies and start an isolated local database.

```sh
pnpm install --frozen-lockfile
supabase start
supabase migration list --local
```

Keep local service credentials out of screenshots, shared logs and commits.

### 2. Configure the local environment

Copy [.env.example](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/.env.example) to `.env.local` if you do not already have one. In PowerShell, use the following command.

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

On macOS or Linux, use `cp -n .env.example .env.local`.

| Settings | Local setup |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Use the URL and public key for the local Supabase project. |
| `SUPABASE_SERVICE_ROLE_KEY` | Use the matching local server credential. Never expose it to client code. |
| `HMAC_SECRET_KEY`, `QR_SIGNING_KEY` | Generate independent local secrets using the formats in the template. |
| Portal URLs and `OCAIS_*_ORIGIN` | Match the exact scheme, hostname and port used by each portal. Use one hostname consistently for local testing. |
| `OCAIS_AUTH_*` | Follow the template for separate authentication keys and any required server configuration. |
| `USE_MOCK_SERVICES` | Keep set to `true` during local acceptance. Use approved synthetic fixtures for sign-in, payment and delivery tests. |

A sample OTP in an environment file does not establish a working test account. Authenticated journeys require local test identities, appropriate staff enrollment and configured authentication fixtures. See the [signed browser runner](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/tools/run-auth-browser-tests.ts) and [CI workflow](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/.github/workflows/ci.yml) for the isolated test setup. Keep personal credentials and MFA enrollment material outside Git.

### 3. Start the portals

```sh
pnpm run validate:env
pnpm run dev
```

To run one portal, use its workspace name. For example, start the patient application with `pnpm --filter @ocaise/patient dev`. The other package suffixes are `hospital`, `admin`, `display` and `scan`.

> **Protect existing records.** A database reset can erase local test data. Neither `pnpm run db:reset` nor `pnpm run db:push` belongs in routine startup. Verify the target and a restorable backup before any destructive operation. Hosted changes require separate authorization.

## Test a booking across portals

Use separate browser profiles for a synthetic patient, a receptionist and a doctor assigned to the same facility. Choose an active doctor with available capacity. For the station checks, enroll Scan and Display against the same facility and queue.

| Action | Expected result |
| --- | --- |
| Patient selects **Book now** and completes simulated payment | One appointment, one token and one receipt appear. The correct hospital and doctor can see the visit. |
| Receptionist confirms arrival, then Scan processes the same QR | The second attempt reports the existing arrival or rejects the duplicate. The queue contains one visit. |
| Doctor calls the patient and starts the consultation | The correct cabin token updates on eligible patient screens and Display. No patient name or clinical note appears on Display. |
| Doctor completes the consultation | The visit leaves the active queue and remains in history. Other eligible visits stay active. |
| Patient books two eligible visits and cancels one | Only the cancelled visit leaves the active list. Its history remains available. The other visit keeps its original token. |

Compare appointment IDs across **Visits**, **Track my queue** and the authorized staff views. Count only active visits eligible for private tracking when comparing queue cards. Check the result before and after a refresh. Record any disagreement with the role, action, expected result and sanitized evidence.

### Developer checks

| Command | What it runs |
| --- | --- |
| `pnpm run test` or `pnpm run test:unit` | Vitest unit suite |
| `pnpm run lint` and `pnpm run typecheck` | ESLint and workspace TypeScript checks |
| `pnpm run build` | All five production builds |
| `pnpm run build:patient` | One portal build. Replace `patient` with another portal suffix as needed. |
| `pnpm run test:smoke` | Browser smoke checks, including Patient and Hospital |
| `pnpm run test:admin` and `pnpm run test:stations` | Platform administration and station browser suites |
| `pnpm run test:accessibility` | Automated accessibility checks |
| `pnpm run test:auth-browser` | Signed browser journeys with configured local Auth fixtures |
| `pnpm run db:generate` | Regenerate TypeScript definitions from the local public schema |

Install the browser runtime with `pnpm exec playwright install chromium` before the first Chromium run. The [CI workflow](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/.github/workflows/ci.yml) defines the complete verification sequence, including database integration, authorization, dependency review and secret scanning. A unit-test pass covers only one part of that sequence.

### Common setup issues

- **No doctors available.** Check the facility's activation, the doctor's assignment, attendance, local session date, booking window and capacity.
- **Sign-in returns to the login screen.** Compare the configured origin with the browser address. Check the test identity and local Auth fixtures before requesting another OTP.
- **A phone cannot open a laptop URL.** On a phone, `127.0.0.1` refers to the phone itself. Use the approved private HTTPS endpoint for device testing. Keep database and administration ports private.
- **An old queue state remains visible.** Check the selected facility and appointment, connection status and realtime recovery. Capture the discrepancy before refreshing.

## Project documentation

- [Product requirements and business rules](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/V2_REQUIREMENTS.md)
- [Implementation roadmap](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/phase-2/V2_IMPLEMENTATION_ROADMAP.md)
- [Business workflows and event contracts](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/phase-7/V2_BUSINESS_API_AND_EVENT_CONTRACTS.md)
- [Payment ledger and reconciliation](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/phase-7/V2_PAYMENT_LEDGER_AND_RECONCILIATION_DESIGN.md)
- [Cross-portal integration scenarios](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/phase-7/PHASE_7L_SCENARIO_COVERAGE_MATRIX.md)
- [Preliminary interaction inventory](https://github.com/sahillwankhade/OCAIS-V2/blob/be98f247b47d4389720b8bfc6a151ccabff0b0c9/docs/phase-7/PHASE_8_TEST_001_PRELIMINARY_INTERACTION_INVENTORY.md)

## License

Project maintained by the OCAIS team. Contact the maintainers for permission to use or redistribute the source.
