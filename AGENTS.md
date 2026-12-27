# Bulkhead Studio Web (`AGENTS.md`)

The site of **Bulkhead Studio** (`https://bulkhead.studio`, GitHub `Bulkhead-Studio/web`). Code, tests, module headers (`INVARIANT:`/`WHY:`), and `scripts/check-invariants.py` are the source of truth.

## Commands

```sh
npm run build && ./scripts/check-invariants.py && ./scripts/check-invariants.py --self-test
./scripts/check-docs.sh && ./scripts/check-private.sh && ./scripts/check-dead-code.sh
npx wrangler dev                      # real CSP; WebKit upgrades 127.0.0.1 under upgrade-insecure-requests (strip or use HTTPS + test delayed CSS)
uv run scripts/build-type.py          # after using a character the font was cut without
./scripts/check-invariants.py --live  # after a deploy, or when the agent-os README prompt changes
```

## Non-Negotiable Site Invariants

- **Say almost nothing:** `/`, `/privacy` and `/support` name no technology and no project. The home page is one idea, BULKHEAD in three materials (flags, weld, water), and no page explains it. No docs site, no `docs/`.
- **Every page is a signal flag** from the International Code of Signals, worded verbatim (`src/data/signals.ts`). A new page picks the flag whose meaning fits. Call the `juice` taste skill, where installed, before designing one.
- **Agent OS prompt:** `src/data/agent-os-prompt.txt` is the prompt in the `Bulkhead-Studio/agent-os` README, character for character. Its page names no vendor outside that prompt.
- **Fast, and no trackers:** no third-party request, cookie or analytics; strict CSP with no inline code; first load within the budget in `check-invariants.py`; steel and water load after the first screen; plain pages ship no script.
- **It works without the show:** no script, no WebGL and reduced motion each still give a complete page.
- **Zero PII/secrets in Git:** Enforced by `scripts/check-private.sh` and `scripts/check-invariants.py`. Record stack/design choices and rejected options in [`DECISIONS.md`](DECISIONS.md).
