import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cornerName, parseLayout, pointAt } from '../lib/trackGeometry.js';
import { LABEL_H, labelWidth, placeLabels } from '../lib/placeLabels.js';

const MIN = 1, MAX = 14;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Grosse Streckenkarte: wischen, mit zwei Fingern oder Mausrad zoomen, Kurve antippen.
// Ansicht = { k: Zoom, x, y: Verschiebung in px }; bei k = 1 fuellt die Strecke den Platz.
export default function TrackMapDialog({ track, onClose }) {
  const boxRef = useRef(null);
  const closeRef = useRef(null);
  const listRef = useRef(null);
  const pointers = useRef(new Map());
  const anim = useRef(0);
  const [size, setSize] = useState(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [active, setActive] = useState(null);

  const geo = useMemo(() => {
    const g = parseLayout(track.layout.svg);
    const xs = g.pts.map((p) => p[0]), ys = g.pts.map((p) => p[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const road = Array.from({ length: 700 }, (_, i) => pointAt(g, i / 700));
    return { ...g, box, road };
  }, [track]);
  const corners = useMemo(
    () => (track.corners ?? []).map((c) => ({ ...c, p: pointAt(geo, c.at), label: cornerName(c) })),
    [track, geo],
  );

  useLayoutEffect(() => {
    const el = boxRef.current;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Grundmassstab: Strecke mit Rand fuer die Schilder einpassen.
  const base = useMemo(() => {
    if (!size) return null;
    const [x0, y0, x1, y1] = geo.box;
    const padX = Math.min(110, size.w * 0.16), padY = 46;
    const s = Math.min((size.w - 2 * padX) / (x1 - x0), (size.h - 2 * padY) / (y1 - y0));
    return { s, x: size.w / 2 - (s * (x0 + x1)) / 2, y: size.h / 2 - (s * (y0 + y1)) / 2 };
  }, [size, geo]);

  // Die Strecke darf nie ganz aus dem Bild gewischt werden.
  const limit = useCallback((v) => {
    if (!base || !size) return v;
    const [x0, y0, x1, y1] = geo.box;
    const lim = (pos, a, b, off, len) => {
      const m = len * 0.35;
      return clamp(pos, m - (off + base.s * b) * v.k, len - m - (off + base.s * a) * v.k);
    };
    return { k: v.k, x: lim(v.x, x0, x1, base.x, size.w), y: lim(v.y, y0, y1, base.y, size.h) };
  }, [base, size, geo]);

  const zoomAt = useCallback((cx, cy, f, dx = 0, dy = 0) => {
    cancelAnimationFrame(anim.current);
    setView((v) => {
      const k = clamp(v.k * f, MIN, MAX), r = k / v.k;
      return limit({ k, x: cx - (cx - v.x) * r + dx, y: cy - (cy - v.y) * r + dy });
    });
  }, [limit]);

  const flyTo = useCallback((target) => {
    cancelAnimationFrame(anim.current);
    const to = limit(target);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setView(to); return; }
    let from = null;
    const t0 = performance.now();
    const step = (now) => {
      const t = clamp((now - t0) / 420, 0, 1), e = 1 - (1 - t) ** 3;
      setView((v) => { from ??= v; return { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }; });
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [limit]);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const focus = (i, k = Math.max(view.k, 3)) => {
    setActive(i);
    const [px, py] = corners[i].p;
    flyTo({ k, x: size.w / 2 - (base.x + base.s * px) * k, y: size.h / 2 - (base.y + base.s * py) * k });
  };
  useEffect(() => {
    if (active != null) listRef.current?.children[active]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [active]);

  // Mausrad: React haengt wheel passiv an, preventDefault braucht einen eigenen Listener.
  useEffect(() => {
    const el = boxRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  useEffect(() => {
    const before = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, []);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'Tab') { // Fokus bleibt im Dialog
      const f = [...e.currentTarget.querySelectorAll('button')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
      return;
    }
    const pan = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (pan) { e.preventDefault(); zoomAt(0, 0, 1, ...pan); }
    if (e.key === '+' || e.key === '=') zoomAt(size.w / 2, size.h / 2, 1.4);
    if (e.key === '-') zoomAt(size.w / 2, size.h / 2, 1 / 1.4);
  };

  const local = (e) => { const r = boxRef.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const tap = useRef(null); // { x, y, moved } bzw. Zeitpunkt des letzten Tipps fuer Doppeltipp
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const onDown = (e) => {
    if (e.button > 0) return;
    cancelAnimationFrame(anim.current);
    boxRef.current.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    const [x, y] = local(e);
    tap.current = pointers.current.size === 1 ? { x, y, moved: false } : null;
  };
  const onMove = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    if (tap.current && Math.hypot(cur[0] - tap.current.x, cur[1] - tap.current.y) > 8) tap.current.moved = true;
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, cur);
    if (!other) { zoomAt(0, 0, 1, cur[0] - prev[0], cur[1] - prev[1]); return; }
    const d = (p) => Math.max(10, Math.hypot(p[0] - other[0], p[1] - other[1]));
    const mid = [(prev[0] + other[0]) / 2, (prev[1] + other[1]) / 2];
    zoomAt(mid[0], mid[1], d(cur) / d(prev), (cur[0] - prev[0]) / 2, (cur[1] - prev[1]) / 2);
  };
  const onUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (e.type === 'pointercancel' || !tap.current || tap.current.moved) { tap.current = null; return; }
    const { x, y } = tap.current;
    tap.current = null;
    // Schild oder Punkt getroffen? Sonst Doppeltipp = hineinzoomen.
    const i = screen.findIndex((s) => Math.hypot(s.x - x, s.y - y) < 16
      || (s.r && x > s.r.x - 4 && x < s.r.x + s.r.w + 4 && y > s.r.y - 8 && y < s.r.y + LABEL_H + 8));
    if (i >= 0) { setActive(i); return; }
    const l = lastTap.current;
    if (e.timeStamp - l.t < 320 && Math.hypot(l.x - x, l.y - y) < 30) { zoomAt(x, y, 2); lastTap.current = { t: 0, x: 0, y: 0 }; } else { lastTap.current = { t: e.timeStamp, x, y }; setActive(null); }
  };

  // Schilder nur bei neuer Zoomstufe neu verteilen: beim Wischen bleiben sie ruhig.
  const kq = Math.round(Math.log(view.k) / Math.log(1.12));
  const rects = useMemo(() => {
    if (!base) return [];
    const s = base.s * 1.12 ** kq;
    return placeLabels(
      corners.map((c, i) => ({
        x: c.p[0] * s, y: c.p[1] * s,
        w: labelWidth(c.nr && c.name ? `${c.nr}  ${c.label}` : c.label),
        prio: (i === active ? 10 : 0) + (c.name ? 2 : 1) - (c.straight ? 1.5 : 0),
      })),
      geo.road.map((p) => [p[0] * s, p[1] * s]),
      // Ganze Strecke im Bild: kein Schild darf am Rand abgeschnitten sein.
      kq === 0 ? [4 - base.x, 4 - base.y, size.w - 4 - base.x, size.h - 4 - base.y] : null,
      // Platz der Zoomknoepfe unten rechts
      kq === 0 ? Array.from({ length: 7 }, (_, i) => ({ x: size.w - 60 - base.x, y: size.h - 164 + i * 22 - base.y, w: 60 })) : [],
    ).map((r, i) => r && { dx: r.x - corners[i].p[0] * s, dy: r.y - corners[i].p[1] * s, w: r.w });
  }, [base, size, kq, corners, geo, active]);

  const toScreen = ([px, py]) => [view.x + (base.x + base.s * px) * view.k, view.y + (base.y + base.s * py) * view.k];
  const screen = base ? corners.map((c, i) => {
    const [x, y] = toScreen(c.p), r = rects[i];
    return { x, y, r: r && { x: x + r.dx, y: y + r.dy, w: r.w } };
  }) : [];
  const line = clamp(5 + view.k * 1.4, 6, 16);
  const hidden = rects.filter((r) => !r).length;

  // Start/Ziel: Querstrich zur Fahrtrichtung, Pfeil daneben.
  const start = base && (() => {
    const [x, y] = toScreen(geo.pts[0]);
    const [a, b] = [pointAt(geo, -0.002), pointAt(geo, 0.002)];
    return { x, y, deg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  })();

  const btn = 'w-11 h-11 rounded-xl border border-line bg-bg2 text-xl leading-none text-ink hover:border-car transition-colors';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Streckenkarte ${track.displayName}`} onKeyDown={onKeyDown}
      className="map-dialog fixed inset-0 z-50 flex flex-col bg-bg">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-line">
        <div className="min-w-0">
          <h2 className="display text-xl sm:text-2xl font-bold leading-tight truncate">{track.displayName}</h2>
          <p className="text-xs text-muted truncate">
            {hidden > 0 ? 'Hineinzoomen zeigt weitere Kurvennamen' : `${track.lengthKm?.toFixed(3)} km · Norden ist oben`}
          </p>
        </div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Karte schließen" className={btn}>×</button>
      </div>

      <div ref={boxRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        className="relative flex-1 min-h-0 overflow-hidden select-none cursor-grab active:cursor-grabbing" style={{ touchAction: 'none' }}>
        {base && (
          <svg width={size.w} height={size.h} className="absolute inset-0" aria-hidden>
            <g transform={`translate(${view.x + base.x * view.k} ${view.y + base.y * view.k}) scale(${base.s * view.k})`}
              fill="none" strokeLinejoin="round" strokeLinecap="round">
              <path d={track.layout.svg} stroke="var(--car-accent)" strokeOpacity="0.16" strokeWidth={line + 12} vectorEffect="non-scaling-stroke" />
              <path d={track.layout.svg} stroke="var(--car-accent)" strokeWidth={line} vectorEffect="non-scaling-stroke" />
              <path d={track.layout.svg} stroke="var(--bg-2)" strokeWidth={line - 3.5} vectorEffect="non-scaling-stroke" />
            </g>
            <g transform={`translate(${start.x} ${start.y}) rotate(${start.deg})`}>
              <rect x="-2" y={-line / 2 - 5} width="4" height={line + 10} rx="1" fill="#fff" />
              <path d={`M8 ${-line / 2 - 10}h12m-5 -4l5 4l-5 4`} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            {screen.map((s, i) => {
              const c = corners[i], on = i === active;
              return (
                <g key={c.at}>
                  {!c.straight && <circle cx={s.x} cy={s.y} r={on ? 6.5 : 4} fill={on ? '#fff' : 'var(--ink)'} stroke="var(--bg)" strokeWidth="1.5" />}
                  {s.r && (
                    <g transform={`translate(${s.r.x} ${s.r.y})`}>
                      <rect width={s.r.w} height={LABEL_H} rx="7" fill={on ? '#fff' : 'var(--bg-2)'} fillOpacity={c.straight && !on ? 0 : 0.94}
                        stroke={on ? '#fff' : 'var(--line)'} strokeOpacity={c.straight && !on ? 0 : 1} />
                      <text x="9" y="16.5" fontSize="12.5" fontWeight="600" fontStyle={c.straight ? 'italic' : 'normal'}
                        fill={on ? '#07080b' : c.straight ? 'var(--muted)' : 'var(--ink)'} style={{ whiteSpace: 'pre' }}>
                        {c.nr && c.name && <tspan fill={on ? '#07080b' : 'var(--muted)'}>{c.nr}{'  '}</tspan>}{c.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        <div className="absolute right-3 bottom-3 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Vergrößern" className={btn} onClick={() => zoomAt(size.w / 2, size.h / 2, 1.6)}>+</button>
          <button type="button" aria-label="Verkleinern" className={btn} onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.6)}>−</button>
          <button type="button" aria-label="Ganze Strecke zeigen" className={btn} onClick={() => { setActive(null); flyTo({ k: 1, x: 0, y: 0 }); }}>
            <svg viewBox="0 0 20 20" className="w-5 h-5 mx-auto" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /></svg>
          </button>
        </div>
      </div>

      {/* Kurven in Fahrreihenfolge: antippen springt hin. */}
      <div ref={listRef} className="flex gap-2 overflow-x-auto px-4 sm:px-6 py-3 border-t border-line" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {corners.map((c, i) => (
          <button key={c.at} type="button" onClick={() => focus(i)} aria-pressed={i === active}
            className={`shrink-0 h-10 px-3 rounded-xl border text-sm font-medium whitespace-nowrap transition-colors
              ${i === active ? 'bg-ink text-bg border-ink' : `border-line hover:border-car ${c.straight ? 'text-muted italic' : 'text-ink'}`}`}>
            {c.nr && c.name && <span className="opacity-60 mr-1.5 tabular-nums">{c.nr}</span>}{c.label}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
