# Phase 7I implementation

Local engineering scope for verified-payment simulation and financial authority. Migration 44 adds private payment obligations, attempts, request tasks, callback evidence, captures, fulfilments, entitlements, receipts, balanced journals and review proposals. The booking allocator is shared with the existing reservation authority. Upgrade associations preserve the visit and token. Digital and cash collection are gated by isolated fixtures and the existing signed actor authority.

The adapter accepts only UPI, fixed single-use QR and transaction-scoped link requests. The [Razorpay QR API](https://razorpay.com/docs/api/qr-codes/create/), [UPI Link API](https://razorpay.com/docs/api/payments/payment-links/create-upi/) and [webhook validation guidance](https://razorpay.com/docs/webhooks/validate-test/) inform the boundary. Account access, actual QR/link creation, provider settlement evidence and live credentials require separately authorized verification. No external financial transaction is supported by the local simulation.

Patient and receptionist checkout use the signed payment API. History, receipt retrieval and financial oversight are scoped. The independent platform reviewer can approve evidence-backed synthetic settlement, remittance and exceptional refund proposals. Synthetic refund completion is a separate evidence command. Posted journals are append-only. Unknown-order captures enter unattributed suspense and appear in platform reconciliation. Scope-safe lookup recovers an existing obligation by reservation or visit on a fresh device.

Open commercial gates include legal merchant identity, tax treatment, provider fee evidence, real provider capability and credentials, cash limits, remittance deadline and legally required exception policy. No figures or deadlines have been inferred. Unicode receipt printing, physical printer acceptance, and external financial evidence remain acceptance gates.

Phase 7I.1 closes the legacy payment authority, adds independently reviewed unmatched payment association and uses Unicode PDF receipts. See [corrective closure](PHASE_7I_1_CORRECTIVE_CLOSURE_REPORT.md).
