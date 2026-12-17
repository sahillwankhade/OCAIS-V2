# Phase 6G.3 · Performance, low-data, PWA and offline presentation

## Optimization and measurements

Prebuilt public JavaScript and CSS from the isolated preview servers are
gzip-compressed according to `Accept-Encoding`, including numeric quality
weights and wildcard refusal. Request-dependent output and HTML are not
compressed or cached by this helper.

Measured from the current built assets through loopback HTTP:

| Asset                          | Identity bytes | Gzip bytes | Reduction |
| ------------------------------ | -------------: | ---------: | --------: |
| Super Admin preview JavaScript |        310,815 |     96,812 |     68.9% |
| Super Admin preview CSS        |         22,018 |      5,745 |     73.9% |

Chrome DevTools MCP used 360px, mobile/touch emulation, Fast 3G, 4× CPU
throttling and reduced motion. The interrupted pre-compression capture showed
FCP 1,500ms, load 3,172ms, 6 requests and 500,043 transfer bytes. The fresh
post-compression capture at the same viewport showed FCP 1,336ms, load
1,863ms, 6 requests and 270,822 transfer bytes with no horizontal overflow.
These are local browser emulations, not production performance claims.

Low-data mode is explicit, visible, persistent and reversible. It selects a
system font stack, suppresses decorative elements and removes animation and
transition time. The synthetic portals have no remote media or task API, so
there was no protected payload pruning to simulate. No external request was
needed for the rendered Super Admin preview.

## PWA and offline boundaries

All five portals expose a manifest with its own `id`, `start_url`, `scope`,
standalone display and 192/512px icons. Patient, Hospital and Super Admin
register one portal-scoped worker only from their public launch route. Scan and
Display install no worker.

The worker handles only an exact-scope GET navigation, requests the network with
`cache=no-store`, and returns a static HTTP 503 offline page when the network is
unavailable. It never calls Cache Storage and never stores HTML, API payloads,
authentication data or another session. Retry performs a fresh network request.
The offline response carries `Cache-Control: no-store`, a restrictive CSP,
`nosniff`, and language-marked English, Hindi and Marathi regions.

Chrome DevTools MCP verified on the production Super Admin shell:

- scope `/admin`, one active registration for `/admin`;
- empty Cache Storage;
- an offline reload titled `OCAIS · Offline`, with Hindi/Marathi paragraphs and
  individually marked retry text;
- reconnect and Retry returned to the online page;
- `/ocais-192.png` returned 200, removing the former `/favicon.ico` 404.

Playwright launch coverage passed 5/5 and also rejects registration on `/login`,
`/api/auth`, `/dashboard` and `/preview`.

The final Display correction wraps destination labels and scales token
numbers to fit narrow containers on one line. [CI run 49909496957](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49909496957)
passed all six gates at `93ecaee`, including scoped launch and offline
isolation browser checks.

## Physical and integrated network checklist — PENDING

| Check                                                                                   | Owner                            | Result        |
| --------------------------------------------------------------------------------------- | -------------------------------- | ------------- |
| Installed Patient PWA on physical Android and iOS, update while one client remains open | 6H/MOBILE-001                    | Not performed |
| Existing/revoked sessions, logout across tabs, shared device and cache inspection       | 7M and security acceptance       | Not performed |
| Actual offline, slow, interrupted and flaky network behavior on devices                 | 7M                               | Not performed |
| Multi-device reconciliation without duplicate arrival, booking or call events           | 7M                               | Not performed |
| Physical camera fallback, TV/display rendering, speaker and installed voice             | 7M                               | Not performed |
| Hosted/proxy compression, TLS, real Core Web Vitals and operator-network budgets        | Later authorized deployment gate | Not performed |

Local emulation does not close the release-level `OFFLINE-001` or Phase 7M
hardware/recovery gates.
