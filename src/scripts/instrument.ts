/**
 * Mechanical Bulkhead Seam & Rotary Watertight Seal interaction engine.
 *
 * Owns:
 *   1. Draggable vertical bulkhead seam (--split: 38%..64%) coupled to rotary Seal core.
 *   2. Click/keyboard detent cycling (50% balanced, 60% Silicon bias, 42% Domains bias).
 *   3. Domain rail azimuth lock (000° / 072° / 144° / 216° / 288°) synced with header telemetry.
 *   4. Subtle brushed-titanium specular pointer lighting (rAF-coalesced, desktop hover only).
 *
 * INVARIANT: Utility routes (/privacy, per-app privacy routes, /support) never load this script (0 B JS).
 */

const MIN_SPLIT = 38;
const MAX_SPLIT = 64;
const DETENTS = [50, 60, 42] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function formatDeg(deg: number): string {
  const norm = ((Math.round(deg) % 360) + 360) % 360;
  return `${String(norm).padStart(3, '0')}°`;
}

function initBulkhead(): void {
  const hull = document.querySelector<HTMLElement>('[data-hull]');
  const handle = document.querySelector<HTMLElement>('[data-seam-handle]');
  const bezel = document.querySelector<SVGGElement>('[data-seal-bezel]');
  const sealBadge = document.querySelector<HTMLElement>('[data-seal-badge]');
  const azReadout = document.querySelector<HTMLElement>('[data-azimuth-readout]');
  const telemetry = document.querySelector<HTMLElement>('[data-telemetry-readout]');
  const telemetryLed = document.querySelector<HTMLElement>('[data-telemetry-led]');
  const detentButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-detent]'));
  const rails = Array.from(document.querySelectorAll<HTMLElement>('[data-domain-rail]'));

  if (!hull || !handle) return;

  let currentSplit = 50;
  let currentDeg = 0;
  let dragging = false;
  let didMove = false;
  let startX = 0;

  const setLedAccent = (accent: 'emerald' | 'brass'): void => {
    if (!telemetryLed) return;
    telemetryLed.classList.toggle('led--brass', accent === 'brass');
  };

  const applyDial = (deg: number, statusText: string, accent: 'emerald' | 'brass'): void => {
    currentDeg = deg;
    const label = formatDeg(deg);
    if (bezel) bezel.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    if (sealBadge) sealBadge.textContent = label;
    if (azReadout) azReadout.textContent = `AZ ${label}`;
    if (telemetry) telemetry.textContent = statusText;
    setLedAccent(accent);
  };

  const applySplit = (pct: number, customStatus?: string): void => {
    currentSplit = clamp(pct, MIN_SPLIT, MAX_SPLIT);
    hull.style.setProperty('--split', `${currentSplit.toFixed(2)}%`);

    const delta = currentSplit - 50;
    const state = Math.abs(delta) < 1.5 ? 'sealed' : delta > 0 ? 'local' : 'factory';
    hull.dataset.state = state;

    handle.setAttribute('aria-valuenow', String(Math.round(currentSplit)));
    const deg = delta * -4.5;
    const label = formatDeg(deg);
    const status =
      customStatus ??
      (state === 'sealed'
        ? `SEAL ENGAGED · ${label} · 0 B TELEMETRY`
        : state === 'local'
          ? `SILICON BIAS · ${Math.round(currentSplit)}% · LOCAL-FIRST`
          : `DOMAINS BIAS · ${100 - Math.round(currentSplit)}% · FULL STACK`);

    handle.setAttribute('aria-valuetext', `${Math.round(currentSplit)}% — ${status}`);
    applyDial(deg, status, state === 'factory' ? 'brass' : 'emerald');

    for (const btn of detentButtons) {
      const target = Number(btn.dataset.detent);
      btn.setAttribute('aria-pressed', String(Math.abs(target - currentSplit) < 1.5));
    }
  };

  // Drag scrub on desktop vertical seam
  handle.addEventListener('pointerdown', (event: PointerEvent) => {
    if (window.matchMedia('(max-width: 940px)').matches) return;
    dragging = true;
    didMove = false;
    startX = event.clientX;
    hull.classList.add('is-dragging');
    handle.setPointerCapture(event.pointerId);
  });

  handle.addEventListener('pointermove', (event: PointerEvent) => {
    if (!dragging) return;
    if (Math.abs(event.clientX - startX) > 4) didMove = true;
    const rect = hull.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((event.clientX - rect.left) / rect.width) * 100;
    applySplit(pct);
  });

  const finishDrag = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    hull.classList.remove('is-dragging');
    if (handle.hasPointerCapture(event.pointerId)) {
      handle.releasePointerCapture(event.pointerId);
    }
    if (!didMove) {
      // Short click cycles mechanical detents
      const idx = DETENTS.findIndex((d) => Math.abs(d - currentSplit) < 2);
      const next = DETENTS[(idx + 1) % DETENTS.length];
      applySplit(next);
    } else {
      // Magnetic snap to 50% center detent if close
      if (Math.abs(currentSplit - 50) < 3) {
        applySplit(50);
      }
    }
  };

  handle.addEventListener('pointerup', finishDrag);
  handle.addEventListener('pointercancel', finishDrag);

  // Mobile click cycles detents cleanly
  handle.addEventListener('click', () => {
    if (!window.matchMedia('(max-width: 940px)').matches) return;
    const idx = DETENTS.findIndex((d) => Math.abs(d - currentSplit) < 2);
    applySplit(DETENTS[(idx + 1) % DETENTS.length]);
  });

  // Keyboard control for slider accessibility
  handle.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      applySplit(currentSplit - 2);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      applySplit(currentSplit + 2);
    } else if (event.key === 'Home') {
      event.preventDefault();
      applySplit(MIN_SPLIT);
    } else if (event.key === 'End') {
      event.preventDefault();
      applySplit(MAX_SPLIT);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      applySplit(50);
    }
  });

  for (const btn of detentButtons) {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.detent);
      if (Number.isFinite(target)) applySplit(target);
    });
  }

  // Domain rail azimuth lock
  for (const rail of rails) {
    const engageRail = (): void => {
      const deg = Number(rail.dataset.deg ?? 0);
      const idx = rail.dataset.index ?? '01';
      const title = (rail.dataset.title ?? '').toUpperCase();
      const accent = rail.dataset.accent === 'brass' ? 'brass' : 'emerald';
      for (const r of rails) r.classList.toggle('is-active', r === rail);
      applyDial(deg, `LOCKED ${idx} · ${title} · ${formatDeg(deg)}`, accent);
    };

    const releaseRail = (): void => {
      rail.classList.remove('is-active');
      if (!rails.some((r) => r.classList.contains('is-active'))) {
        applySplit(currentSplit);
      }
    };

    rail.addEventListener('pointerenter', engageRail);
    rail.addEventListener('focus', engageRail);
    rail.addEventListener('click', engageRail);
    rail.addEventListener('pointerleave', releaseRail);
    rail.addEventListener('blur', releaseRail);
  }

  // Subtle brushed-titanium specular pointer lighting
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!prefersReduced && finePointer) {
    const surfaces = Array.from(document.querySelectorAll<HTMLElement>('.specular-surface'));
    for (const el of surfaces) {
      let rafId = 0;
      let lastX = 0;
      let lastY = 0;
      el.addEventListener(
        'pointermove',
        (event: PointerEvent) => {
          const rect = el.getBoundingClientRect();
          lastX = event.clientX - rect.left;
          lastY = event.clientY - rect.top;
          if (rafId) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            el.style.setProperty('--mx', `${lastX.toFixed(1)}px`);
            el.style.setProperty('--my', `${lastY.toFixed(1)}px`);
            el.style.setProperty('--spot-opacity', '1');
          });
        },
        { passive: true },
      );
      el.addEventListener(
        'pointerleave',
        () => {
          el.style.setProperty('--spot-opacity', '0.35');
        },
        { passive: true },
      );
    }
  }

  // Initial zeroed dial state
  applyDial(currentDeg, 'SEAL ENGAGED · 000° · 0 B TELEMETRY', 'emerald');
}

initBulkhead();
