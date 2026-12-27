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
import gzip
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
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


def check_dead_code(root: Path) -> tuple[str, str]:
    gate = root / "scripts" / "check-dead-code.sh"
    if not gate.is_file():
        return "fail", "missing scripts/check-dead-code.sh -> run `aos gates sync`"
    r = run_cmd(["bash", str(gate), "--root", str(root)])
    if r.returncode != 0:
        return "fail", (r.stdout + "\n" + r.stderr).strip()
    return "pass", r.stdout.strip()


REQUIRED_DIST_ROUTES = (
    "index.html",
    "404.html",
    "agent-os/index.html",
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

AGENT_OS_ROUTE = "agent-os/index.html"

RETIRED_PRIVACY_REDIRECTS = (
    ("/tare/privacy", "/ballast/privacy", "301"),
    ("/tare/privacy/", "/ballast/privacy", "301"),
    ("/knurl/privacy", "/ballast/privacy", "301"),
    ("/knurl/privacy/", "/ballast/privacy", "301"),
    ("/gram/privacy", "/ballast/privacy", "301"),
    ("/gram/privacy/", "/ballast/privacy", "301"),
)

FORBIDDEN_HOME_PROJECT_RE = re.compile(
    r"\b(?:ballast|tare|knurl|gram|messanen|telegraph|quack|agent os)\b",
    re.IGNORECASE,
)

# The studio pages name no technology: such lists date faster than the site does. Extend this when a new one creeps in.
# Case matters, so that rust and a swift reply stay ordinary words.
FORBIDDEN_TECH_RE = re.compile(
    r"\b(?:CUDA|PTX|GPU|MCP|LLM|SDKs?|Rust|Swift(?:UI)?|TypeScript|Python|WebGL|WebGPU|HealthKit|WorkoutKit|CoreBluetooth|"
    r"Bluetooth|iCloud|Keychain|[Ii]nference|[Aa]gentic|[Hh]arness(?:es)?)\b|\bC\+\+"
)

# Agent OS works with any coding agent, so nothing on the site names one outside the prompt people copy. App policies may.
FORBIDDEN_VENDOR_RE = re.compile(
    r"\b(?:Claude|Codex|Cursor|Antigravity|Gemini|OpenAI|ChatGPT|Anthropic|Copilot|T3 Code)\b|\b(?:claude\.ai|openai\.com|anthropic\.com)\b"
)

# Verbatim from Pub. 102, page 22, in the order they are flown. Kept apart from src/data/signals.ts on purpose.
FLOWN = {
    "index.html": (
        "B. I am taking in, or discharging, or carrying dangerous goods.",
        "U. You are running into danger.",
        "L. You should stop your vessel instantly.",
        "K. I wish to communicate with you.",
        "H. I have a pilot on board.",
        "E. I am altering my course to starboard.",
        "A. I have a diver down; keep well clear at slow speed.",
        "D. Keep clear of me; I am maneuvering with difficulty.",
    ),
    "privacy/index.html": ("My vessel is “healthy” and I request free pratique.",),
    "support/index.html": ("I require assistance.",),
    "404.html": ("You are running into danger.",),
}

SITE = "https://bulkhead.studio/"
AGENT_OS_PROMPT = "src/data/agent-os-prompt.txt"
AGENT_OS_README = "https://raw.githubusercontent.com/Bulkhead-Studio/agent-os/main/README.md"
SHARE_IMAGE_SIZE = (1200, 630)
FIRST_LOAD_BUDGET = 70_000  # bytes, gzipped: home page HTML, its CSS and entry script, and the font
ALL_SCRIPT_BUDGET = 35_000  # bytes, gzipped: every script, including what loads after the first screen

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


class PromptText(HTMLParser):
    """Splits a page into the text of its .prompt element and the text of everything else, attributes included."""

    def __init__(self, html: str) -> None:
        super().__init__(convert_charrefs=True)
        self.prompt, self.rest, self._depth = "", "", 0
        self.feed(html)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        classes = (dict(attrs).get("class") or "").split()
        if self._depth or "prompt" in classes:
            self._depth += tag not in ("br", "wbr", "img", "input", "meta", "link")
        else:
            self.rest += "".join(f" {value} " for name, value in attrs if value and name in ("content", "alt", "aria-label", "title", "href"))

    def handle_endtag(self, tag: str) -> None:
        self._depth = max(0, self._depth - 1)

    def handle_data(self, data: str) -> None:
        if self._depth:
            self.prompt += data
        else:
            self.rest += data


def image_size(data: bytes) -> tuple[int, int] | None:
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    if data[:2] != b"\xff\xd8":
        return None
    i = 2
    while i + 9 < len(data) and data[i] == 0xFF:
        if data[i + 1] in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(data[i + 7 : i + 9], "big"), int.from_bytes(data[i + 5 : i + 7], "big")
        i += 2 + int.from_bytes(data[i + 2 : i + 4], "big")
    return None


def share_image_errors(dist: Path, rel: str, html: str) -> list[str]:
    match = re.search(r'<meta property="og:image" content="([^"]+)"', html)
    if not match:
        return [f"dist/{rel}: no og:image, so shared links show no picture"]
    if not match.group(1).startswith(SITE):
        return [f"dist/{rel}: og:image {match.group(1)} must be an address on {SITE}"]
    path = dist / match.group(1).removeprefix(SITE)
    if path.suffix.lower() not in (".png", ".jpg", ".jpeg"):
        return [f"dist/{rel}: og:image {path.name} must be PNG or JPEG (X does not support SVG cards)"]
    size = image_size(path.read_bytes()) if path.is_file() else None
    if size != SHARE_IMAGE_SIZE:
        return [f"dist/{rel}: og:image {path.name} is {size or 'missing or unreadable'}, expected {SHARE_IMAGE_SIZE}"]
    return []


def wording_errors(root: Path, rel: str, html: str) -> list[str]:
    """What a page says: the prompt only where it is offered, the flags verbatim, and no name it should not carry."""
    page, errors = PromptText(html), []
    if rel == AGENT_OS_ROUTE:
        source = root / AGENT_OS_PROMPT
        if not source.is_file() or page.prompt != source.read_text(encoding="utf-8"):
            errors.append(f"dist/{rel}: the prompt people copy differs from {AGENT_OS_PROMPT}")
    elif page.prompt:
        errors.append(f"dist/{rel}: carries the Agent OS prompt; hidden instructions for AI agents look like an attack")
    text, at = " ".join(page.rest.split()), 0
    for meaning in FLOWN.get(rel, ()):
        at = text.find(meaning, at)
        if at < 0:
            errors.append(f"dist/{rel}: flag wording changed or out of order, expected {meaning!r}")
            break
    tech = FORBIDDEN_TECH_RE.search(text) if rel in STEALTH_PUBLIC_ROUTES else None
    if tech:
        errors.append(f"dist/{rel}: names a technology ({tech.group(0)}) -> keep studio pages free of them")
    vendor = None if rel in UNLISTED_PRIVACY_ROUTES else FORBIDDEN_VENDOR_RE.search(text)
    if vendor:
        errors.append(f"dist/{rel}: names a vendor outside the prompt ({vendor.group(0)})")
    return errors


def script_vendor_errors(root: Path, dist: Path) -> list[str]:
    source, errors = root / AGENT_OS_PROMPT, []
    lines = source.read_text(encoding="utf-8").replace("\\", "").splitlines() if source.is_file() else []
    for path in sorted(dist.rglob("*.js")):
        code = path.read_text(encoding="utf-8", errors="replace").replace("\\", "")
        for line in filter(None, lines):
            code = code.replace(line, "")
        vendor = FORBIDDEN_VENDOR_RE.search(code)
        if vendor:
            errors.append(f"dist/{path.relative_to(dist).as_posix()}: names a vendor outside the prompt ({vendor.group(0)})")
    return errors


def budget_errors(dist: Path) -> list[str]:
    def zipped(path: Path) -> int:
        return path.stat().st_size if path.suffix == ".woff2" else len(gzip.compress(path.read_bytes()))

    home = (dist / "index.html").read_text(encoding="utf-8", errors="replace")
    queue = [dist / m for m in re.findall(r'(?:href|src)="/([^"]+\.(?:css|js|woff2))"', home)]
    linked: set[Path] = set()
    while queue:  # and whatever those scripts import before they run; import() comes later and does not count
        path = queue.pop().resolve()
        if path in linked or not path.is_file():
            continue
        linked.add(path)
        if path.suffix == ".js":
            code = path.read_text(encoding="utf-8", errors="replace")
            queue += [path.parent / m for m in re.findall(r'\bimport\s*(?:[^"\'()]*?\bfrom\s*)?["\'](\.{1,2}/[^"\']+)["\']', code)]
    first = zipped(dist / "index.html") + sum(zipped(path) for path in linked)
    scripts = sum(zipped(p) for p in dist.rglob("*.js"))
    errors = []
    if first > FIRST_LOAD_BUDGET:
        errors.append(f"dist/index.html: first load is {first:,} bytes gzipped, budget {FIRST_LOAD_BUDGET:,} -> load it after the first screen")
    if scripts > ALL_SCRIPT_BUDGET:
        errors.append(f"dist: all scripts are {scripts:,} bytes gzipped, budget {ALL_SCRIPT_BUDGET:,}")
    return errors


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
    inline_style_re = re.compile(r"<style\b|<[^>]+\sstyle\s*=", re.IGNORECASE)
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
        errors += wording_errors(root, rel, txt)
        errors += share_image_errors(dist, rel, txt)
        if FORBIDDEN_THIRD_PARTY_RE.search(txt):
            errors.append(f"dist/{rel}: forbidden third-party tracker/CDN origin detected")
    for asset in sorted(dist.rglob("*")):
        if asset.is_file() and asset.suffix.lower() in {".js", ".css"}:
            txt = asset.read_text(encoding="utf-8", errors="replace")
            if FORBIDDEN_THIRD_PARTY_RE.search(txt):
                errors.append(f"dist/{asset.relative_to(dist).as_posix()}: forbidden third-party origin detected")
    manifest = dist / "manifest.webmanifest"
    if manifest.is_file() and FORBIDDEN_TECH_RE.search(manifest.read_text(encoding="utf-8")):
        errors.append("dist/manifest.webmanifest: names a technology")
    errors += script_vendor_errors(root, dist)
    if (dist / "index.html").is_file():
        errors += budget_errors(dist)
    if errors:
        return "fail", "; ".join(errors[:5])
    return "pass", f"dist/ verified ({len(html_files)} pages, 0 inline scripts/styles, 0 trackers, {len(RETIRED_PRIVACY_REDIRECTS)} edge redirects)"


def check_live_edge(root: Path, base_url: str) -> tuple[str, str]:
    """Verify live edge responses with a browser UA (so Cloudflare injections are caught), and the prompt against its source."""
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
        ("/agent-os", False, False, False),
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
        if path == "/agent-os" and PromptText(body).prompt != (root / AGENT_OS_PROMPT).read_text(encoding="utf-8"):
            errors.append(f"{path}: the deployed prompt is not {AGENT_OS_PROMPT} -> redeploy")

    try:
        with urllib.request.urlopen(AGENT_OS_README, timeout=10) as resp:
            readme = re.search(r"```text\n(.*?)\n```", resp.read().decode("utf-8"), re.DOTALL)
        if not readme or readme.group(1) != (root / AGENT_OS_PROMPT).read_text(encoding="utf-8"):
            errors.append(f"the prompt in the agent-os README has changed -> update {AGENT_OS_PROMPT} and redeploy")
    except Exception as exc:
        errors.append(f"agent-os README: request failed ({exc})")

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
    # 1. Verify bundled check-docs, check-private & check-dead-code negative controls
    for name in ("check-docs.sh", "check-private.sh", "check-dead-code.sh"):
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
        prompt_file = p / AGENT_OS_PROMPT
        prompt_file.parent.mkdir(parents=True)
        prompt_file.write_text("Ask Claude <politely>.\n1. Look", encoding="utf-8")
        png = b"\x89PNG\r\n\x1a\n" + bytes(8) + (1200).to_bytes(4, "big") + (630).to_bytes(4, "big")
        share = f'<meta property="og:image" content="{SITE}card.png">'
        prompt = '<div class="prompt">Ask Claude &lt;politely&gt;.\n<b>1. Look</b></div>'

        def page(body: str = "", head: str = share) -> str:
            return f"<!doctype html><html><head>{head}</head><body>{body}</body></html>"

        flags = "<p>" + "</p><p>".join(FLOWN["index.html"]) + "</p>"
        for rel in REQUIRED_DIST_ROUTES:
            target = d / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            meta = '<meta name="robots" content="noindex, nofollow">' if rel in UNLISTED_PRIVACY_ROUTES else ""
            body = prompt if rel == AGENT_OS_ROUTE else " ".join(FLOWN.get(rel, ("ok",)))
            target.write_text(page(body, share + meta), encoding="utf-8")
        (d / "card.png").write_bytes(png)
        (d / "_redirects").write_text(valid_redirects, encoding="utf-8")
        st_dist_ok, detail_ok = check_dist_invariants(p)
        if st_dist_ok != "pass":
            errors.append(f"check_dist_invariants rejected valid dist fixture: {detail_ok}")
        # Each defect alone must fail, and for its own reason.
        defects = (
            ("index.html", "technology on the home page", page(flags + "Fast GPU inference"), "names a technology"),
            ("index.html", "technology in a description", page(flags, share + '<meta name="description" content="Built in Rust">'), "names a technology"),
            ("index.html", "the prompt hidden on the home page", page(flags + prompt), "carries the Agent OS prompt"),
            ("index.html", "a reworded flag", page(flags.replace("vessel instantly", "ship now")), "flag wording changed"),
            ("index.html", "flags out of order", page(flags.replace("U. You", "X. You") + "U. You are running into danger."), "flag wording changed"),
            ("index.html", "an inline style attribute", page(flags + '<p style="color:red">x</p>'), "inline <style>"),
            ("index.html", "a bloated first load", page(flags + os.urandom(80_000).hex()), "first load is"),
            ("index.html", "a missing share image", page(flags, share.replace("card", "gone")), "missing or unreadable"),
            ("index.html", "an SVG share image", page(flags, share.replace(".png", ".svg")), "must be PNG or JPEG"),
            ("index.html", "a share image on localhost", page(flags, share.replace(SITE, "http://localhost:4321/")), "must be an address on"),
            ("privacy/index.html", "a vendor on a studio page", page(FLOWN["privacy/index.html"][0] + "Works with Claude"), "names a vendor"),
            (AGENT_OS_ROUTE, "a changed prompt", page(prompt.replace("politely", "rudely")), "differs from"),
            (AGENT_OS_ROUTE, "a vendor outside the prompt", page(prompt + "For Codex"), "names a vendor"),
            (AGENT_OS_ROUTE, "a link to a vendor", page(prompt + '<a href="https://claude.ai">x</a>'), "names a vendor"),
        )
        for rel, name, html, reason in defects:
            good = (d / rel).read_text(encoding="utf-8")
            (d / rel).write_text(html, encoding="utf-8")
            status, detail = check_dist_invariants(p)
            if status != "fail" or reason not in detail:
                errors.append(f"check_dist_invariants missed {name}")
            (d / rel).write_text(good, encoding="utf-8")
        big = f"/* {os.urandom(40_000).hex()} */"
        scripts = (
            ("bloated scripts", {"late.js": big}, "", "all scripts are"),
            ("a heavy script pulled in by the first one", {"first.js": 'import{a}from"./late.js";', "late.js": big * 2}, '<script src="/first.js"></script>', "first load is"),
            ("a vendor named in a script", {"late.js": 'say("Paste it into Claude Code.")'}, "", "names a vendor"),
        )
        for name, files, tag, reason in scripts:
            for file, code in files.items():
                (d / file).write_text(code, encoding="utf-8")
            (d / "index.html").write_text(page(flags + tag), encoding="utf-8")
            status, detail = check_dist_invariants(p)
            if status != "fail" or reason not in detail:
                errors.append(f"check_dist_invariants missed {name}")
            for file in files:
                (d / file).unlink()
        (d / "late.js").write_text('say("Ask Claude <politely>.")', encoding="utf-8")
        (d / "support/index.html").write_text(page("I require assistance. Expect a swift reply; rust never sleeps."), encoding="utf-8")
        status, detail = check_dist_invariants(p)
        if status != "pass":
            errors.append(f"check_dist_invariants rejected the prompt in a script or ordinary words: {detail}")
        (d / "late.js").unlink()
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
        (d / "index.html").write_text(page(flags), encoding="utf-8")
        stale = d / "tare" / "privacy" / "index.html"
        stale.parent.mkdir(parents=True, exist_ok=True)
        stale.write_text("<!doctype html><body>stale</body>", encoding="utf-8")
        st_stale, _ = check_dist_invariants(p)
        if st_stale != "fail":
            errors.append("check_dist_invariants missed stale retired privacy HTML route")
    if errors:
        return "fail", "; ".join(errors)
    return "pass", "self-tests ok (docs, private, dead-code, syntax, makefile, csp, redirects, dist negative controls)"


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
        ("check-dead-code", check_dead_code),
        ("cloudflare-csp", check_cloudflare_csp),
        ("dist-invariants", check_dist_invariants),
        ("makefile-fail-closed", check_makefile_fail_closed),
    ]
    if args.live:
        live_url = args.live
        suite.append(("live-edge-canary", lambda root, u=live_url: check_live_edge(root, u)))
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
