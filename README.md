<p align="center">
  <img src="assets/bulkhead-web-banner.svg" width="820" alt="A small ship in thin lines, cut open to show its six rooms" />
</p>

<p align="center">
  <a href=".agents/contract.toml"><img src="https://img.shields.io/badge/Agent--OS-Tier_2-efe9df?style=flat-square&labelColor=101116" alt="Agent-OS Tier 2" /></a>
  <a href="scripts/check-invariants.py"><img src="https://img.shields.io/badge/Gates-Self--Tested-3f9972?style=flat-square&labelColor=101116" alt="Self-tested invariants" /></a>
  <a href="SECURITY.md"><img src="https://img.shields.io/badge/Privacy-Zero_Trackers-3f9972?style=flat-square&labelColor=101116" alt="Zero Trackers" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-efe9df?style=flat-square&labelColor=101116" alt="MIT License" /></a>
</p>

---

**[`bulkhead.studio`](https://bulkhead.studio)** is a small ship, cut open. Click a room and it floods; the others stay dry, because that is what bulkheads are for. One static page, no trackers, and nothing on it says what it is made of.

## Start here

| Need | Entry Point |
|---|---|
| Agent instructions & verification gates | [`AGENTS.md`](AGENTS.md) |
| Architectural decisions & rejected options | [`DECISIONS.md`](DECISIONS.md) |
| Trust boundaries & security policy | [`SECURITY.md`](SECURITY.md) |
| Every line of the ship | [`src/data/drawing.js`](src/data/drawing.js) |
| How she floats · what a click does | [`afloat.js`](src/scripts/afloat.js) · [`ship.js`](src/scripts/ship.js) |
| No loose lines, nothing out of place | [`scripts/check-drawing.mjs`](scripts/check-drawing.mjs) |
| Canonical studio icon (SVG) | [`assets/bulkhead-icon.svg`](assets/bulkhead-icon.svg) |
| Executable invariants & negative controls | [`scripts/check-invariants.py`](scripts/check-invariants.py) |
