# Bulkhead Studio Web (`AGENTS.md`)

Landing & showcase site for **Bulkhead Studio** (`https://bulkhead.studio`, GitHub `Bulkhead-Studio/web`). Code, tests, module headers (`INVARIANT:`/`WHY:`), and `scripts/check-invariants.py` are the source of truth.

## Commands

```sh
./scripts/check-invariants.py && ./scripts/check-invariants.py --self-test
./scripts/check-docs.sh && ./scripts/check-private.sh
```

## Non-Negotiable Site Invariants

- **No docs site / zero `docs/` directory:** Showcase full-spectrum systems craft (GPU/AI inference, agent harnesses & MCP, 3D GPU simulation, Rust hardware appliances, native Apple instruments) and tiny privacy/support routes (`/privacy`, `/support`, `/ballast/privacy`, `/messanen/privacy`, with `301` edge redirects in `public/_redirects` for retired `/tare`, `/knurl`, `/gram` privacy URLs) — never a documentation portal.
- **Blazing fast & zero trackers:** Zero third-party analytics, pixels, cookie banners, or heavy JS bundles; static/edge-first for instant loads on Cloudflare Workers Static Assets (`bulkhead.studio`) with strict CSP and Lighthouse ~100 targets.
- **Naval Metal + Precision Minimalism:** Anchored on [`assets/bulkhead-icon.svg`](assets/bulkhead-icon.svg) (Watertight Seal); call the `juice` taste skill before designing pages/sections.
- **Zero PII/secrets in Git:** Enforced by `scripts/check-private.sh` and `scripts/check-invariants.py`. Record stack/design choices and rejected options in [`DECISIONS.md`](DECISIONS.md).
