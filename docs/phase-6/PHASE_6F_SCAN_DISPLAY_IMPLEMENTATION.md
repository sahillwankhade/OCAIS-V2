# Phase 6F · Optional stations

The supervisor accepted Phase 6E as a synthetic presentation baseline at 640e51b438416ba0db21ccc2bcd5b55d27f0b693, CI 49730462302. Git verified complete source bundle C:/Users/Sahil/ocais-6f-640e51b.bundle before work. Phase 6G retains outstanding Super Admin workflow translations, form copy and native-language review.

## 6F.1 · Scan

In PowerShell on Node 22 set $env:OCAIS_SCAN_PREVIEW='1' and run pnpm preview:scan. Open http://127.0.0.1:4320/preview. This in-memory build requires exact loopback Host and GET path. No production Next page, station handler or login changes.

Hospital A, assignment A. Simulate A46 or type the same sample. Retry or reset clears presentation only. A43 already arrived. In Station settings try BAD, OLD, OTHER, OTHER-DESK, DAY, CANCEL, DONE, HOLD or MISS, camera fallback and disconnection. Samples age out after five minutes. Refresh samples preserves arrival evidence. Reload creates a new synthetic shift. No camera permission or credentials are requested.

## 6F.2 · Display

In another Node 22 PowerShell set $env:OCAIS_DISPLAY_PREVIEW='1' and run pnpm preview:display. Open http://127.0.0.1:4321/preview. Choose the whole hospital, a department, doctor, cabin or one-doctor layout. In Station settings simulate incoming authorized calls for cabin 3 and separate interruption scenarios. The board cannot initiate clinical actions. Only the synthetic event identifier survives tab reload in session storage. A new tab without an opener starts a fresh exercise. Audio defaults off.

## 6F.3 · Integrated proof and ownership

See the [station contract](PHASE_6F_STATION_AND_PUBLIC_PROJECTION_CONTRACT.md) and [checks and captures](PHASE_6F_VERIFICATION.md). 7A owns station, arrival and public data contracts. 7C owns cabin and device administration. 7F owns authoritative arrival. 7H owns queue and announcement events. 7L owns integrated synchronization. 7M owns real camera, TV, multi-device and disconnection exercises. Phase 8 verifies races, authorization, duplication and replay. Phase 9 verifies privacy, device security and recovery. Preserve optional hardware and separate DEPLOY-001 rollout.
