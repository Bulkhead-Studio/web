#!/usr/bin/env python3
"""Executable repository invariants & negative-control self-tests for bulkhead-web.

Owns: deterministic structural checks replacing prose guardrails in AGENTS.md.
Excludes: heavy builds or integration suites (invoked separately via repo test commands).

Pipeline:
  discover tracked files -> run scoped checks -> JSON or human scorecard (0=ok, 1=fail, 2=usage)
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable


def run_cmd(argv: list[str], *, cwd: Path | None = None, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        argv,
        cwd=str(cwd) if cwd else None,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def git_tracked_files(root: Path) -> list[str]:
    res = run_cmd(["git", "-C", str(root), "ls-files", "-coz", "--exclude-standard"])
    if res.returncode == 0:
        return sorted(p for p in res.stdout.split("\0") if p)
    return sorted(str(p.relative_to(root)) for p in root.rglob("*") if p.is_file() and ".git" not in p.parts)


def check_script_syntax(root: Path) -> tuple[str, str]:
    errors: list[str] = []
    counts = {"sh": 0, "py": 0, "json": 0}
    for rel in git_tracked_files(root):
        p = root / rel
        if not p.is_file() or p.is_symlink() or "third_party" in Path(rel).parts:
            continue
        if rel.endswith(".sh"):
            counts["sh"] += 1
            r = run_cmd(["bash", "-n", str(p)])
            if r.returncode != 0:
                errors.append(f"{rel}: {(r.stderr or r.stdout).strip()}")
        elif rel.endswith(".py"):
            counts["py"] += 1
            try:
                ast.parse(p.read_text(encoding="utf-8", errors="replace"), filename=rel)
            except SyntaxError as exc:
                errors.append(f"{rel}:{exc.lineno}: {exc.msg}")
        elif rel.endswith(".json"):
            counts["json"] += 1
            try:
                json.loads(p.read_text(encoding="utf-8", errors="replace"))
            except json.JSONDecodeError as exc:
                errors.append(f"{rel}: {exc}")
    if errors:
        return "fail", "; ".join(errors[:5])
    return "pass", f"syntax ok ({counts['sh']} .sh, {counts['py']} .py, {counts['json']} .json)"


def check_docs(root: Path) -> tuple[str, str]:
    gate = root / "scripts" / "check-docs.sh"
    if not gate.is_file():
        return "fail", "missing scripts/check-docs.sh -> run `aos gates sync`"
    r = run_cmd(["bash", str(gate), "--root", str(root)])
    if r.returncode != 0:
        return "fail", (r.stderr or r.stdout).strip()
    return "pass", r.stdout.strip()


def check_private(root: Path) -> tuple[str, str]:
    gate = root / "scripts" / "check-private.sh"
    if not gate.is_file():
        return "fail", "missing scripts/check-private.sh -> run `aos gates sync`"
    r = run_cmd(["bash", str(gate), "--root", str(root)])
    if r.returncode != 0:
        return "fail", (r.stdout + "\n" + r.stderr).strip()
    return "pass", r.stdout.strip()


REQUIRED_DIST_ROUTES = (
    "index.html",
    "404.html",
    "privacy/index.html",
    "support/index.html",
    "ballast/privacy/index.html",
)

ZERO_JS_ROUTES = (
    "404.html",
    "privacy/index.html",
    "support/index.html",
    "ballast/privacy/index.html",
)

UNLISTED_PRIVACY_ROUTES = (
    "ballast/privacy/index.html",
)

STEALTH_PUBLIC_ROUTES = (
    "index.html",
    "privacy/index.html",
    "support/index.html",
)

RETIRED_PRIVACY_REDIRECTS = (
    ("/tare/privacy", "/ballast/privacy", "301"),
    ("/tare/privacy/", "/ballast/privacy", "301"),
    ("/knurl/privacy", "/ballast/privacy", "301"),
    ("/knurl/privacy/", "/ballast/privacy", "301"),
    ("/gram/privacy", "/ballast/privacy", "301"),
    ("/gram/privacy/", "/ballast/privacy", "301"),
)

FORBIDDEN_HOME_PROJECT_RE = re.compile(
    r"\b(?:ballast|tare|knurl|gram|messanen|telegraph|quack)\b",
    re.IGNORECASE,
)

FORBIDDEN_THIRD_PARTY_RE = re.compile(
    r"fonts\.googleapis\.com|fonts\.gstatic\.com|googletagmanager\.com|google-analytics\.com|"
    r"plausible\.io|posthog\.com|segment\.com|hotjar\.com|clarity\.ms|connect\.facebook\.net|"
    r"cloudflareinsights\.com",
    re.IGNORECASE,
)

BROWSER_CANARY_HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}


def parse_redirects_rules(redirects_path: Path) -> set[tuple[str, str, str]]:
    rules: set[tuple[str, str, str]] = set()
    for raw in redirects_path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        if len(parts) >= 3:
            rules.add((parts[0], parts[1], parts[2]))
    return rules


def check_cloudflare_csp(root: Path) -> tuple[str, str]:
    headers_path = root / "public" / "_headers"
    redirects_path = root / "public" / "_redirects"
    wrangler_path = root / "wrangler.json"
    if not headers_path.is_file():
        return "fail", "missing public/_headers -> add Cloudflare strict CSP & security headers"
    if not redirects_path.is_file():
        return "fail", "missing public/_redirects -> add 301 edge redirects for retired privacy routes"
    if not wrangler_path.is_file():
        return "fail", "missing wrangler.json -> configure Cloudflare Workers Static Assets"
    try:
        wcfg = json.loads(wrangler_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return "fail", f"invalid wrangler.json: {exc}"
    if wcfg.get("assets", {}).get("directory") != "./dist":
        return "fail", "wrangler.json assets.directory must be './dist'"
    csp = ""
    for line in headers_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if stripped.lower().startswith("content-security-policy:"):
            csp = stripped.split(":", 1)[1].strip()
            break
    if not csp:
        return "fail", "public/_headers missing Content-Security-Policy header"
    required_tokens = ("default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'none'", "frame-ancestors 'none'")
    missing = [tok for tok in required_tokens if tok not in csp]
    if missing:
        return "fail", f"CSP missing required directives: {', '.join(missing)}"
    for forbidden in ("'unsafe-inline'", "'unsafe-eval'"):
        if forbidden in csp:
            return "fail", f"CSP must not allow {forbidden} -> keep external CSS/JS only"
    rules = parse_redirects_rules(redirects_path)
    missing_redirects = [f"{src} -> {dst} ({code})" for src, dst, code in RETIRED_PRIVACY_REDIRECTS if (src, dst, code) not in rules]
    if missing_redirects:
        return "fail", f"public/_redirects missing retired privacy redirect(s): {', '.join(missing_redirects)}"
    return "pass", "Cloudflare wrangler.json + public/_headers strict CSP + public/_redirects 301s verified"


def check_dist_invariants(root: Path) -> tuple[str, str]:
    dist = root / "dist"
    if not dist.is_dir():
        return "pass", "dist/ not built yet (run `npm run build` to verify static output)"
    errors: list[str] = []
    if (dist / "docs").exists():
        errors.append("dist/docs/ exists -> remove documentation routes")
    for rel in REQUIRED_DIST_ROUTES:
        if not (dist / rel).is_file():
            errors.append(f"missing built route dist/{rel}")
    dist_redirects = dist / "_redirects"
    if not dist_redirects.is_file():
        errors.append("missing built dist/_redirects -> ensure public/_redirects is copied into dist/")
    else:
        rules = parse_redirects_rules(dist_redirects)
        for src, dst, code in RETIRED_PRIVACY_REDIRECTS:
            if (src, dst, code) not in rules:
                errors.append(f"dist/_redirects missing {src} -> {dst} ({code})")
            stale_rel = src.strip("/")
            stale_html = dist / stale_rel / "index.html"
            if stale_html.exists():
                errors.append(f"stale retired route dist/{stale_rel}/index.html exists -> rely on 301 redirect only")
    sitemap_path = dist / "sitemap.xml"
    if sitemap_path.is_file():
        sitemap_txt = sitemap_path.read_text(encoding="utf-8", errors="replace")
        if FORBIDDEN_HOME_PROJECT_RE.search(sitemap_txt):
            errors.append("dist/sitemap.xml must exclude unlisted and retired per-app privacy routes")
    inline_script_re = re.compile(r"<script(?![^>]*\bsrc=)[^>]*>", re.IGNORECASE)
    any_script_re = re.compile(r"<script\b", re.IGNORECASE)
    inline_style_re = re.compile(r"<style\b", re.IGNORECASE)
    html_files = sorted(dist.rglob("*.html"))
    for p in html_files:
        rel = p.relative_to(dist).as_posix()
        txt = p.read_text(encoding="utf-8", errors="replace")
        if inline_script_re.search(txt):
            errors.append(f"dist/{rel}: inline <script> breaks strict CSP script-src 'self'")
        if inline_style_re.search(txt):
            errors.append(f"dist/{rel}: inline <style> breaks strict CSP style-src 'self'")
        if rel in ZERO_JS_ROUTES and any_script_re.search(txt):
            errors.append(f"dist/{rel}: utility route must ship 0 B JS")
        if rel in UNLISTED_PRIVACY_ROUTES and 'name="robots" content="noindex, nofollow"' not in txt:
            errors.append(f"dist/{rel}: unlisted App Store privacy route missing noindex meta tag")
        if rel in STEALTH_PUBLIC_ROUTES and FORBIDDEN_HOME_PROJECT_RE.search(txt):
            errors.append(f"dist/{rel}: public studio route must not expose individual project names")
        if FORBIDDEN_THIRD_PARTY_RE.search(txt):
            errors.append(f"dist/{rel}: forbidden third-party tracker/CDN origin detected")
    for asset in sorted(dist.rglob("*")):
        if asset.is_file() and asset.suffix.lower() in {".js", ".css"}:
            txt = asset.read_text(encoding="utf-8", errors="replace")
            if FORBIDDEN_THIRD_PARTY_RE.search(txt):
                errors.append(f"dist/{asset.relative_to(dist).as_posix()}: forbidden third-party origin detected")
    if errors:
        return "fail", "; ".join(errors[:5])
    return "pass", f"dist/ verified ({len(html_files)} pages, 0 inline scripts/styles, 0 trackers, {len(RETIRED_PRIVACY_REDIRECTS)} edge redirects)"


def check_live_edge(base_url: str) -> tuple[str, str]:
    """Verify live deployed edge responses using a browser UA so Cloudflare edge injections are caught."""
    class _NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> None:
            return None

    opener = urllib.request.build_opener(_NoRedirect())
    base = base_url.rstrip("/")

    def fetch(path: str) -> tuple[int, dict[str, str], str]:
        req = urllib.request.Request(f"{base}{path}", headers=BROWSER_CANARY_HEADERS)
        try:
            with opener.open(req, timeout=10) as resp:
                return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            return exc.code, {k.lower(): v for k, v in exc.headers.items()}, exc.read().decode("utf-8", errors="replace")

    errors: list[str] = []
    any_script_re = re.compile(r"<script\b", re.IGNORECASE)
    live_routes = (
        ("/", False, False, True),
        ("/privacy", True, False, True),
        ("/support", True, False, True),
        ("/ballast/privacy", True, True, False),
    )
    for path, zero_js, unlisted, stealth in live_routes:
        try:
            code, hdrs, body = fetch(path)
        except Exception as exc:
            errors.append(f"{path}: request failed ({exc})")
            continue
        if code != 200:
            errors.append(f"{path}: expected HTTP 200, got {code}")
            continue
        csp = hdrs.get("content-security-policy", "")
        if "connect-src 'none'" not in csp or "'unsafe-inline'" in csp:
            errors.append(f"{path}: weak or missing CSP header")
        if FORBIDDEN_THIRD_PARTY_RE.search(body):
            errors.append(f"{path}: third-party tracker/beacon detected in live HTML (disable Cloudflare Web Analytics auto-setup)")
        if zero_js and any_script_re.search(body):
            errors.append(f"{path}: live utility route must ship 0 <script> tags")
        if unlisted and 'name="robots" content="noindex, nofollow"' not in body:
            errors.append(f"{path}: missing noindex meta tag")
        if stealth and FORBIDDEN_HOME_PROJECT_RE.search(body):
            errors.append(f"{path}: stealth route exposed individual project name")

    for src, dst, expected_code in RETIRED_PRIVACY_REDIRECTS:
        try:
            code, hdrs, _ = fetch(src)
        except Exception as exc:
            errors.append(f"{src}: redirect check failed ({exc})")
            continue
        loc = hdrs.get("location", "")
        if str(code) != expected_code or not loc.endswith(dst):
            errors.append(f"{src}: expected {expected_code} -> {dst}, got {code} -> {loc!r}")

    if errors:
        return "fail", "; ".join(errors[:5])
    return "pass", f"live edge verified at {base} ({len(live_routes)} pages, 0 beacons, strict CSP, {len(RETIRED_PRIVACY_REDIRECTS)} redirects)"


def check_makefile_fail_closed(root: Path) -> tuple[str, str]:
    mk = root / "Makefile"
    if not mk.is_file():
        return "pass", "no Makefile"
    hits = [
        idx
        for idx, line in enumerate(mk.read_text(encoding="utf-8", errors="replace").splitlines(), 1)
        if re.search(r"Skipping\b", line, re.IGNORECASE) and not re.search(r"\bexit\s+[1-9]", line)
    ]
    if hits:
        return "fail", f"silent skip in Makefile line(s) {hits} -> fail closed with non-zero exit"
    return "pass", "Makefile fail-closed"


def selftest_controls(root: Path) -> tuple[str, str]:
    errors: list[str] = []
    # 1. Verify bundled check-docs & check-private negative controls
    for name in ("check-docs.sh", "check-private.sh"):
        gate = root / "scripts" / name
        if gate.is_file():
            r = run_cmd(["bash", str(gate), "--self-test"])
            if r.returncode != 0:
                errors.append(f"{name} --self-test failed: {(r.stderr or r.stdout).strip()}")
    # 2. Verify syntax, Makefile, CSP, redirects & dist negative controls catch synthetic defects
    with tempfile.TemporaryDirectory() as td:
        p = Path(td)
        (p / "bad.py").write_text("def broken(:\n    pass\n", encoding="utf-8")
        st, _ = check_script_syntax(p)
        if st != "fail":
            errors.append("check_script_syntax missed broken .py")
        (p / "Makefile").write_text("lint:\n\t@echo Skipping.\n", encoding="utf-8")
        st_mk, _ = check_makefile_fail_closed(p)
        if st_mk != "fail":
            errors.append("check_makefile_fail_closed missed silent Skipping")
        (p / "wrangler.json").write_text(json.dumps({"assets": {"directory": "./dist"}}), encoding="utf-8")
        (p / "public").mkdir()
        (p / "public" / "_headers").write_text("/*\n  Content-Security-Policy: default-src 'self' 'unsafe-inline'\n", encoding="utf-8")
        (p / "public" / "_redirects").write_text("/tare/privacy /ballast/privacy 301\n", encoding="utf-8")
        st_csp, _ = check_cloudflare_csp(p)
        if st_csp != "fail":
            errors.append("check_cloudflare_csp missed unsafe-inline/missing connect-src")
        (p / "public" / "_headers").write_text(
            "/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; frame-ancestors 'none'\n",
            encoding="utf-8",
        )
        st_redir, _ = check_cloudflare_csp(p)
        if st_redir != "fail":
            errors.append("check_cloudflare_csp missed incomplete retired privacy redirects")
        valid_redirects = "\n".join(f"{src} {dst} {code}" for src, dst, code in RETIRED_PRIVACY_REDIRECTS) + "\n"
        (p / "public" / "_redirects").write_text(valid_redirects, encoding="utf-8")
        st_cf_ok, _ = check_cloudflare_csp(p)
        if st_cf_ok != "pass":
            errors.append("check_cloudflare_csp rejected valid CSP + redirects fixture")
        d = p / "dist"
        for rel in REQUIRED_DIST_ROUTES:
            target = d / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            meta = '<meta name="robots" content="noindex, nofollow">' if rel in UNLISTED_PRIVACY_ROUTES else ""
            target.write_text(f"<!doctype html><html><head>{meta}</head><body>ok</body></html>", encoding="utf-8")
        (d / "_redirects").write_text(valid_redirects, encoding="utf-8")
        st_dist_ok, _ = check_dist_invariants(p)
        if st_dist_ok != "pass":
            errors.append("check_dist_invariants rejected valid dist fixture")
        (d / "index.html").write_text("<!doctype html><script>alert(1)</script>", encoding="utf-8")
        st_dist, _ = check_dist_invariants(p)
        if st_dist != "fail":
            errors.append("check_dist_invariants missed inline <script>")
        (d / "index.html").write_text("<!doctype html><link href='https://fonts.googleapis.com/css'>", encoding="utf-8")
        st_track, _ = check_dist_invariants(p)
        if st_track != "fail":
            errors.append("check_dist_invariants missed third-party font/tracker origin")
        (d / "index.html").write_text("<!doctype html><script src='https://static.cloudflareinsights.com/beacon.min.js'></script>", encoding="utf-8")
        st_cf_rum, _ = check_dist_invariants(p)
        if st_cf_rum != "fail":
            errors.append("check_dist_invariants missed cloudflareinsights.com RUM beacon")
        (d / "index.html").write_text("<!doctype html><p>Ballast app</p>", encoding="utf-8")
        st_stealth, _ = check_dist_invariants(p)
        if st_stealth != "fail":
            errors.append("check_dist_invariants missed project name leak on stealth homepage")
        (d / "index.html").write_text("<!doctype html><body>ok</body>", encoding="utf-8")
        stale = d / "tare" / "privacy" / "index.html"
        stale.parent.mkdir(parents=True, exist_ok=True)
        stale.write_text("<!doctype html><body>stale</body>", encoding="utf-8")
        st_stale, _ = check_dist_invariants(p)
        if st_stale != "fail":
            errors.append("check_dist_invariants missed stale retired privacy HTML route")
    if errors:
        return "fail", "; ".join(errors)
    return "pass", "self-tests ok (docs, private, syntax, makefile, csp, redirects, dist negative controls)"


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify bulkhead-web executable invariants.")
    ap.add_argument("--root", default="", help="Repository root")
    ap.add_argument("--json", action="store_true", help="Emit JSON scorecard")
    ap.add_argument("--self-test", action="store_true", help="Run negative-control self-tests")
    ap.add_argument("--live", nargs="?", const="https://bulkhead.studio", default="", help="Run live browser-UA edge canary against deployed URL (default: https://bulkhead.studio)")
    ap.add_argument("--scope", action="append", default=[], help="Comma-separated/repeatable check IDs")
    args = ap.parse_args()

    root = Path(args.root).resolve() if args.root else Path(__file__).resolve().parent.parent
    suite: list[tuple[str, Callable[[Path], tuple[str, str]]]] = [
        ("script-syntax", check_script_syntax),
        ("check-docs", check_docs),
        ("check-private", check_private),
        ("cloudflare-csp", check_cloudflare_csp),
        ("dist-invariants", check_dist_invariants),
        ("makefile-fail-closed", check_makefile_fail_closed),
    ]
    if args.live:
        live_url = args.live
        suite.append(("live-edge-canary", lambda _root, u=live_url: check_live_edge(u)))
    if args.self_test:
        suite.append(("self-test:controls", selftest_controls))

    if args.scope:
        requested = [tok.strip() for raw in args.scope for tok in raw.split(",") if tok.strip()]
        if not requested:
            ap.error("--scope requires at least one non-empty check ID")
        available = {cid for cid, _ in suite}
        unknown = sorted(set(requested) - available)
        if unknown:
            ap.error(f"unknown --scope check ID(s): {', '.join(unknown)}")
        wanted = set(requested)
        suite = [item for item in suite if item[0] in wanted]

    results: list[dict[str, Any]] = []
    failed = False
    for cid, fn in suite:
        t0 = time.monotonic()
        status, detail = fn(root)
        if status == "fail":
            failed = True
        results.append({"id": cid, "status": status, "duration_ms": int((time.monotonic() - t0) * 1000), "detail": detail})

    if args.json:
        print(json.dumps({"ok": not failed, "root": str(root), "checks": results}, indent=2))
    else:
        for r in results:
            print(f"[{r['status'].upper()}] {r['id']} ({r['duration_ms']}ms): {r['detail']}")
        if failed:
            print("check-invariants: FAILED", file=sys.stderr)
        else:
            print(f"check-invariants: OK ({len(results)} checks)")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
