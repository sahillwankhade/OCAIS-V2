# Phase 6E · Super Admin

Supervisor accepted 6D.5 and 6D.5.1 at c24cfd0dfae8206b9ad363c00c80affae419f5ab (CI 49655385379). Verified complete Git bundle C:/Users/Sahil/ocais-6e-c24cfd0.bundle before editing.

6E.1 adds a separate in-memory Vite build served only on exact loopback host with the explicit flag. Run Node 22.16, set $env:OCAIS_ADMIN_PREVIEW='1' in PowerShell and run pnpm preview:admin. Open http://127.0.0.1:4319/preview. Reload resets the whole tab. Use fictional entries only. Authenticated Next routes are unchanged.
