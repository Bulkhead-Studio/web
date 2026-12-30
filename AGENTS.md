# Bulkhead Studio Web (`AGENTS.md`)

The site of **Bulkhead Studio** (`https://bulkhead.studio`, GitHub `Bulkhead-Studio/web`). Code, tests, module headers (`INVARIANT:`/`WHY:`), and `scripts/check-invariants.py` are the source of truth.

## Commands

```sh
npm run build && ./scripts/check-invariants.py && ./scripts/check-invariants.py --self-test
./scripts/check-private.sh
npx wrangler dev                      # real CSP; WebKit upgrades 127.0.0.1 under upgrade-insecure-requests (strip or use HTTPS + test delayed CSS)
node scripts/check-drawing.mjs        # after changing a line of the ship: loose ends, things out of place, a sinking deck
uv run scripts/build-type.py          # after using a character the font was cut without
./scripts/check-invariants.py --live  # after a deploy
```

## Non-Negotiable Site Invariants

- **Methodology (BPINP):** Follow BPINP (Best Part Is No Part) — keep changes clean and minimal, and research SOTA / existing solutions outside the repo before reinventing the wheel.
- **Git:** Work directly on `main` with linear commits (no feature branches, worktrees, or PRs); run the fast gate before pushing.
- **Say almost nothing:** `/`, `/privacy` and `/support` name no technology and no project. The home page is one quiet idea on one screen: a ship cut open, whose rooms flood one by one. No page explains it. No docs site, no `docs/`.
- **Quiet, and exact:** thin lines, four colours, one typeface. Every line ends on something and every object is recognisable at a glance; look at it zoomed in, in every state, before showing it. The plain pages float one of the ship's loose things on the same sea. Call the `juice` taste skill, where installed, before designing a page.
- **Fast, and no trackers:** no third-party request, cookie or analytics; strict CSP with no inline code; first load within the budget in `check-invariants.py`; plain pages ship no script.
- **It works without the show:** no script and reduced motion each still give a complete page.
- **Zero PII/secrets in Git:** Enforced by `scripts/check-private.sh` and `scripts/check-invariants.py`. Record stack/design choices and rejected options in [`DECISIONS.md`](DECISIONS.md).
