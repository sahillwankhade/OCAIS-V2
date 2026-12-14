# Phase 6D.2 · Payment and receipt contract

**Subsequent amendment.** [6D.2.1 smart operations](PHASE_6D_2_1_SMART_OPERATIONS.md) supersedes the earlier capacity sample, opening, missed-call and handover descriptions below.

[REC-SPEC-001](../V2_REQUIREMENTS.md#receptionist) · [PAY-SPEC-001](../V2_REQUIREMENTS.md#service-fee-policy) · [PAYMENT-SPEC-001](../V2_REQUIREMENTS.md#financial-infrastructure)

## Sample interactions

A regular walk-in costs ₹0. Paid assistance and eligible upgrades cost ₹20.00 including applicable taxes. There is no editable price, surcharge, consultation fee or priority. Pay Online opens a native Razorpay UPI dialog with a non-scannable symbol, intent identifier and illustrative expiry. The selector represents **synthetic server responses**. Production must never offer this selector or manual online approval.

| Response | Desk behaviour |
| --- | --- |
| Generating, waiting, verifying | Keep one intent. Dismissal returns focus and leaves cash locked. Resume the existing attempt. |
| Failed, expired, disconnected or unknown | Hold and reconcile. Only authoritative no-debit clearance permits a retry or cash. Neither expiry nor closure establishes failure. |
| Received pending fulfilment | Hold both methods and recover the existing result. |
| Verified and eligible | View the single sample fulfilment. Reopening uses the same token. |
| Late or exceptional | Hold for independent reconciliation. Never extend the reservation or automatically issue a token. Reload only resets fictional data. |

Collect Cash requires both hospital and collector authorization. Verify the summary, acknowledge physical receipt and use Confirm Cash & Issue Token or the upgrade equivalent. Selecting cash alone cannot record payment. Lost-response simulation recovers the original visit. Client guards only demonstrate the interaction. Reload loses all state and cannot initiate a payment.

## Phase 7I provider boundary

Public documentation reviewed on 14 December 2026. [QR enablement](https://razorpay.com/docs/payments/qr-codes/) requires a Dashboard or account contact request. Merchant eligibility, activation, environment availability and commercial approval remain gates. No merchant account or API was used.

- [Create](https://razorpay.com/docs/api/qr-codes/create/) via POST `/v1/payments/qr_codes` with `type=upi_qr`, `usage=single_use`, `fixed_amount=true`, `payment_amount=2000` in paise and a transaction-specific `close_by` Unix timestamp. Validate INR on the payment. Do not assume currency or order ID are creation fields. Never reuse a static merchant QR.
- Single-use expiry spans two minutes to two hours. A null expiry defaults to two hours and excessive values are capped. Check the returned expiry. If insufficient reservation time remains, withhold a new QR. If provider expiry exceeds policy, suppress it, enforce the earlier server deadline and request [closure](https://razorpay.com/docs/api/qr-codes/close/) of an active single-use QR via POST `/v1/payments/qr_codes/:id/close`. Handle a simultaneous payment or failed close through reconciliation.
- Bind the stable intent and reservation to tenant, beneficiary, assignment, appointment or upgrade target, merchant environment, QR and payment identifiers and applicable order. [Fetch QR payments](https://razorpay.com/docs/api/qr-codes/gst/fetch-payments/) and verify captured status, exact amount, INR, merchant, identifiers, association and eligibility. Order ID may be absent for standalone QR. Verify required orders for order-backed flows. Reject screenshots, verbal proof, typed references and browser success as evidence. Never request banking credentials, PIN or payment OTP.
- [Validate webhooks](https://razorpay.com/docs/webhooks/validate-test/) over the unmodified body with the webhook secret. Deduplicate event IDs and independently constrain provider payment and logical fulfilment. Reconcile missing or reordered events against server reads. Persist before acknowledgement. Resolve ambiguous create results before issuing another payable attempt.
- Require a fresh grant check for cash at commit. Atomically append amount in integer paise, INR, actor, hospital, time, intent, appointment, immutable evidence and remittance obligation. Retry by intent returns the original result. Reconcile each day. Outstanding equals own collected cash less verified remittances. Exclude online funds from cash due. Settlement is never another fee. No desk authority for corrections, refunds or settlement approval.

## Allocation, ownership and print

Same-day hospital-local opening defaults to two hours before session, never before the consultation date. Respect schedules, capacity, default 30% walk-in reserve, five-minute checkout (3–10 minutes) and at most three unresolved checkouts. Recheck eligibility, prevent duplicate active visits and allocate atomically from 001 per hospital, assignment and date after confirmation. Reset daily across shifts. Never recycle cancelled numbers or promise a token. Example 046 → 047 only follows a successful new allocation.

Use one fair queue. Only manual or authorized QR arrival with explicit confirmation can record check-in once. Payment and GPS do not establish arrival. Missed grace starts at actual call, default five minutes within 2–15. First verified return follows active consultation and any valid call. Preserve controlled recalls until closure. Scans never complete consultations.

A verified association can surface directly for the authorized patient or beneficiary. For unlinked visits use Patient Link Walk-in Booking after authentication. Slip, QR, mobile or OTP alone cannot establish historical ownership. Require hospital-assisted verification, independent same-hospital disposition and separate association authority. Deny conflicting, wrong-tenant and unauthorized claims without disclosing history. Pending stays pending. Repeats return existing linkage. No account merging, new charge or new booking. A verified paid visit gains private tracking after authorized association. Regular visits retain permitted ordinary history. Upgrade verifies eligibility and charges once against the same visit. Both flows preserve ID, token, doctor, tenant, arrival and order.

Reprints read the existing record. Public slips omit financial and patient details. Restrict private payment receipts to permitted recipients. The reference is a locator only. Select matching 58 mm, 80 mm or ordinary stock in the printer driver. Every sample carries **SAMPLE — NOT VALID**. Real PDF issuance, retention and audited reprint authorization remain pending. Preserve voluntary cancellation and no-show non-refund, mandatory cancellation disclosure, approved disruption remedies and independent legally required exceptional corrections.

## Enforcement and failure tests

| Phase | Required proof |
| --- | --- |
| 7A | Authoritative state transitions, intent keys, ownership, atomic visit and ledger invariants |
| 7D | Verified patient, guardian and delegated authority, wrong-owner and replay denials |
| 7E | Concurrent capacity, expiry, duplicate active visit and atomic daily sequence |
| 7F | Staff-scoped assistance, registration consent, booking and idempotent arrival |
| 7G | Only authorized consultation transitions |
| 7H | Fair calls, pause, recall ordering, stale estimates and recovery |
| 7I | Provider and cash checks above, entitlement, receipts, reconciliation and remittance |
| 7J | Essential notifications with deduplication and privacy |
| 7L | Integrated Patient visibility, authorized linkage, reconnect and result recovery |
| 8D | Concurrent retries, lost responses, webhook replay and reordering, late capture, cross-method races, ledger and settlement reconciliation |
