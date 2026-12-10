# HOST-001 — Hostinger architecture amendment

**Owner decision:** Hostinger replaces the proposed Vercel deployment for future OCAIS V2 application hosting. This amends the hosting portions of completed Phase 2/3; it does not reopen them. The selected provider is settled. VPS tier, data center, OS image, packaging, operations and rollout remain proposals until measured and approved. No hosting, domain, deployment, provider settings or credentials were changed.

## Baseline and scope

The clean, registered Phase 5 worktree, upstream, remote and draft [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) matched `67275010c4aeaac50391427f576e751d3790b90a`. All six jobs passed on the [accepted exact-head run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48593904099). The baseline is 136 local tests, five portal builds and 26 migrations. Phase 5D.4V local contract validation is accepted; live MSG91 and exact-subject native revocation without the original JWT remain unverified, and both contact-changing recovery actions stay disabled.

The pre-amendment source archive is `D:/OCAIS-Backups/HOST-001-002-6727501-20261210/OCAIS-V2-6727501-source.zip`: **267 tracked files, 715,652 bytes**, SHA-256 `1e4cf8f1ec0a4f933133c31af476138e6af5068e386f6c5ad4b133c02fbf6cf9`. Archive line-ending conversion was disabled for the command only. All ZIP entry bytes were independently matched against the starting Git blobs, and the adjacent manifest records path, size, blob ID and SHA-256. This is a source backup, not a database backup or recovery drill. The original V1 and separate V2 checkouts were not edited.

| Previous proposal | Amended direction |
| --- | --- |
| Vercel edge/serverless hosting, Vercel preview and deployment secrets | Hostinger for app hosting. Candidate: India KVM 4, Ubuntu 24.04 LTS, Docker Compose, Nginx, Let's Encrypt; operator-owned patching, ingress, monitoring and deployment. PR CI remains validation only. |
| Earlier three-build deployment proposal or shared routing | Keep the five existing independent Next.js applications and origins, with existing modular monolith workspace packages. No separate business-service rewrite or shared public API gateway. |
| Platform-integrated operations | GitHub Actions still validates the source. Future releases use approved immutable images and gates. PostgreSQL, Auth and Storage remain managed by Supabase; preserve the current service-mediated protected live path. |
| Earlier direct Meta and SMS delivery proposals | Preserve [5D.4V](../phase-5/V2_PHASE_5D_OWNER_DECISIONS.md#5d4v-owner-channel-decision-and-limits): Supabase issues and verifies login OTPs; MSG91 WhatsApp first, user-requested SMS fallback under shared limits, no enrolled TOTP bypass. Widget replacement-contact proof is separate and still gated. Web Push and in-app are routine channels; essential MSG91 delivery is policy-bound. Razorpay remains the approved payment provider, not an activated webhook. |

A self-managed VPS is a better planning fit than assuming shared/managed web hosting can run five long-lived Node processes, controlled proxy streaming and a future worker. The trade-off versus the earlier managed proposal is direct responsibility for runtime security, capacity, certificates and recovery. Do not choose a larger tier or multi-host design before 9B/10A evidence.

## Proposed deployment topology

This diagram is a plan, not an as-built or approved production environment. One VPS represents one environment; do not place staging and production into the same trust boundary.

```mermaid
flowchart LR
    Client["Patients, staff and restricted station devices"] --> DNS["Five exact DNS names per environment"]
    DNS -->|HTTPS| N
    subgraph VPS["Candidate Hostinger VPS — Ubuntu 24.04 LTS"]
        N["Nginx ingress and Let's Encrypt TLS"]
        subgraph PRIVATE["Non-public Compose networks"]
            P["Patient :3000"]
            H["Hospital :3001"]
            A["Super Admin :3002"]
            D["Display :3003"]
            S["Scan :3004"]
            W["Future notification worker — no ingress"]
        end
        N --> P
        N --> H
        N --> A
        N --> D
        N --> S
    end
    P --> SB["Managed Supabase: PostgreSQL, Auth, Storage, Realtime"]
    H --> SB
    A --> SB
    D --> SB
    S --> SB
    W -.-> SB
    P -.-> R["Razorpay — future approved payment routes"]
    W -.-> MSG["MSG91 / Web Push — future approved delivery"]
    AUTH["Supabase Auth OTP generation and verification"] -.-> MSG
    G["GitHub Actions and candidate registry"] -.-> VPS
```

The Supabase Auth-to-MSG91 edge denotes a future, verified delivery relay; it is **not** a direct unauthenticated call or a substitute login issuer. Enable no outbound integration or callback before its approved stage. App-to-Supabase traffic uses authorized HTTPS/TLS and the managed project's actual connection controls; no claim of private provider peering.

| Portal | Proposed external origin (placeholder only) | Private port |
| --- | --- | ---: |
| Patient | `https://patient.ocais.example` | 3000 |
| Hospital | `https://hospital.ocais.example` | 3001 |
| Super Admin | `https://admin.ocais.example` | 3002 |
| Display | `https://display.ocais.example` | 3003 |
| Scan | `https://scan.ocais.example` | 3004 |

Verify domain control before choosing DNS names. Point each approved A record (and AAAA only with verified IPv6 routing/firewall) at the authorized ingress. Terminate TLS at Nginx, automate [ACME renewal](https://letsencrypt.org/docs/challenge-types/) and alert on failure. Only the reverse proxy exposes application traffic on 80/443; management SSH is separately restricted, and no application or PostgreSQL port is directly public. Route exact hostnames to the intended service, reject unknown hosts, preserve host-only cookies and origin controls, disable shared caching for protected content, and validate stream behavior as specified in [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md). Shared packages are build dependencies, not a sixth server.

## Environments, workers and operating responsibilities

- **Development:** local pnpm applications and Docker-backed Supabase CLI with synthetic fixtures; existing PR CI is not a preview deployment.
- **Staging:** when authorized, a separate target, origins, Supabase project, signing/key material, identities, data and provider test credentials. Use production-shaped packaging and only synthetic/provider-sandbox traffic. No automatic PR access to deployment credentials.
- **Production:** independent domains and provider projects, separately approved release access, narrowly scoped runtime credentials and reviewed migration gates. Confirm data residency, actual Supabase region/versions/quotas and measured VPS-to-Supabase latency; national availability does not prove the planned pair meets security or latency targets.
- **Background work:** no running notification worker or scheduler in the accepted source. Phase 7J owns durable job intake, bounded attempts, expiry, safe claiming/deduplication and delivery reconciliation; run an independently managed process without a listener when needed, not one timer per portal. Measure reporting and worker contention before separating them. Keep vendor adapters replaceable and the MSG91/Supabase trust boundaries intact.
- **Operations:** Hostinger operates the underlying VPS service; OCAIS must assign owners for OS and container updates, registry, firewall/SSH, Nginx, TLS, logs, incident response and backups. Monitor host CPU/memory/disk, portal error/latency/restart rates, time-to-first-frame and stream closures, certificate expiry, upstream Supabase limits and future worker age/failures. Use independent uptime signals and redact logs; do not assume an integrated Vercel analytics/WAF/SIEM replacement is enabled.

A single VPS, proxy and network can take all five portals offline. Supabase being external preserves a data/service boundary, not end-to-end availability. Measure 9B CPU/headroom, per-portal RSS and connection caps during concurrent requests, Hospital/Display streams, reporting spikes, worker bursts and deploy/restart overhead. Estimate total memory from all five Node peaks plus proxy, OS, worker, logs and headroom; bound throughput by VPS and Supabase bottlenecks, not vendor marketing or an inferred patient/hospital count. Scale vertically first if measured, then assess separate workers, additional hosts, health-checked load balancing and independent failure zones. Re-test per-origin cookies, shared release/key compatibility, protected non-caching, revocation and worker deduplication with multiple replicas.

Keep encrypted off-site copies of approved deploy metadata/configuration and recovery materials separate from the VPS and its provider snapshots. Plan managed database backup/PITR and separate Storage object backup, with authorized access and retention. Phase 9E must prove isolated restore with keys/roles, RLS, login, storage and operational checks; use measured RPO/RTO and an owner-approved restore/roll-forward order. A weekly Hostinger backup, Git archive or image tag alone is not a recovery capability.

## Sizing and costs (public snapshot, 2026-12-10)

The [Hostinger India VPS page](https://www.hostinger.com/in/vps-hosting) displayed the following options. Prices are **₹ per month equivalents** for the advertised **24-month** purchase/renewal periods, **excluding GST**. Renewal figures are the published snapshot, not guarantees or a short-term quote. Confirm currency, taxes/GST invoice treatment, term, add-ons, refund/renewal rules and availability using the actual authorized quote; no purchase or reservation was made.

| Plan | vCPU / RAM / NVMe / bandwidth | Promo ₹/mo; 24-month upfront | Advertised renewal ₹/mo; 24-month equivalent |
| --- | --- | ---: | ---: |
| KVM 1 | 1 / 4 GB / 50 GB / 4 TB | 599; 14,376 | 999; 23,976 |
| KVM 2 | 2 / 8 GB / 100 GB / 8 TB | 779; 18,696 | 1,199; 28,776 |
| KVM 4 | 4 / 16 GB / 200 GB / 16 TB | 1,099; 26,376 | 2,399; 57,576 |
| KVM 8 | 8 / 32 GB / 400 GB / 32 TB | 2,199; 52,776 | 4,399; 105,576 |

Development needs no new hosting. For a restricted pilot, evaluate KVM 2 against a production-shaped workload or test the KVM 4 candidate for representative evidence; neither is approved for actual traffic. KVM 4 is the initial commercial **candidate**, not a capacity guarantee. KVM 8 or multiple hosts is a measured scale option, not a procurement default. [Hostinger location guidance](https://www.hostinger.com/support/1583267-where-are-hostinger-servers-located/) lists India for VPS; confirm the exact site, plan and availability. Its [Ubuntu VPS](https://www.hostinger.com/vps/ubuntu-hosting) and [Docker/Ubuntu guide](https://www.hostinger.com/tutorials/how-to-install-docker-on-ubuntu) support the planning choice, not confirmation of an unpurchased India image or running setup. Review the [hosting agreement](https://www.hostinger.com/in/legal/hosting-agreement) for backup/operating responsibilities.

Budget for VPS renewal and a separate nonproduction target, confirmed domain registration/renewal, monitoring/log retention, encrypted off-site storage/egress/restore drills and operator time. [Supabase pricing](https://supabase.com/pricing) shows a USD $25/month Pro example (with $10/mo compute credit in the advertised example); actual project/compute count, storage, egress, Auth, Realtime and PITR/backup costs depend on the selected configuration. Do not assume all projects are covered by the base subscription. Track currency conversion and taxes separately. Budget per approved [WhatsApp](https://msg91.com/in/pricing/whatsapp) and [SMS](https://msg91.com/in/pricing/sms) delivery, Widget and retry terms, DLT/sender setup, credits and applicable tax based on account quotes and measured volume. Include Razorpay transaction fees separately from hosting. No assumption changes the ₹20 booking revenue model or approved messaging cost policy.

## Document precedence and preservation

The active [master requirements](../V2_REQUIREMENTS.md), [system architecture](./V2_SYSTEM_ARCHITECTURE.md), [infrastructure plan](./V2_INFRASTRUCTURE_PLAN.md), [stack decisions](./V2_TECH_STACK_DECISIONS.md), [roadmap](./V2_IMPLEMENTATION_ROADMAP.md), [traceability](./V2_REQUIREMENTS_TRACEABILITY.md) and [environment guide](../phase-3/V2_ENVIRONMENT_CONFIGURATION.md) point to this amendment. The [D20 decision](../V2_REQUIREMENTS_ROADMAP_REVISION_REPORT.md#outstanding-decisions-and-risks) and [foundation decisions](../phase-3/V2_FOUNDATION_DECISIONS.md) distinguish selected hosting from sizing and implementation. The [original ADRs](./V2_ARCHITECTURE_DECISION_RECORDS.md), [scalability estimates](./V2_SCALABILITY_PLAN.md) and [threat assessment](./V2_SECURITY_AND_THREAT_MODEL.md) retain the earlier examples as historical, not as live controls or promises. The [Phase 2](./PHASE_2_COMPLETION_REPORT.md) and [Phase 3](../phase-3/PHASE_3_COMPLETION_REPORT.md) completion reports and the [CI optimization audit](../phase-3/CI_OPT_001_WORKFLOW_AUDIT.md) remain unchanged.

## Roadmap and open approval points

Follow the [existing roadmap](./V2_IMPLEMENTATION_ROADMAP.md): **5E** hosted Auth/runtime compatibility after its existing gates, **9B** workload and capacity evidence, **9D** monitors/on-call/incident drills, **9E** verified restore, **10A** final sizing and design approval, **10D** production container/proxy/CI configuration, **10E** separately authorized deployment, **11** controlled pilot, **12** measured commercial scaling. No deployment workflow, Dockerfile, proxy config, provider onboarding or platform purchase is part of HOST-001/HOST-002.

Outstanding decisions: exact site/plan/OS and architecture, domain control, staging topology, registry/signing and role custody, regional and data requirements, backup/retention and recovery targets, proxy abuse boundary verification, actual provider contracts and spend. [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) records audit evidence, local checks and what has not been verified on Hostinger.
