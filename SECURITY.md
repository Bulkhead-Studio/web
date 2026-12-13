# Security & Privacy Policy (`bulkhead.studio`)

- **Zero trackers:** `bulkhead.studio` ships zero analytics scripts, ad pixels, telemetry beacons, or third-party tracking cookies.
- **Static & locked down:** Serve strictly static/pre-rendered assets on Cloudflare Workers Static Assets with strict CSP (`connect-src 'none'`, zero `'unsafe-inline'`) and HTTPS.
- **Zero secrets in Git:** Never commit Cloudflare API tokens, API keys, or personal contact data (`scripts/check-private.sh`).

Report security issues via GitHub Security Advisories on `Bulkhead-Studio/web`.
