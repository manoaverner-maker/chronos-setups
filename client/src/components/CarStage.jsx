import { useEffect, useRef, useState } from 'react';
import { buildLap, sampleLap } from '../lib/lapSim.js';

const LAP_SECONDS = 45; // so lange dauert eine Runde im Layout, unabhaengig von der Strecke

// Buehne nach unten weich in die Karte auslaufen lassen.
const FADE = 'linear-gradient(to bottom, #000 72%, transparent)';

/**
 * 3D-Auto ueber der Strecke: steht frontal, blendet auf, dreht nach rechts in die
 * Seitenansicht und faehrt dann die Runde. Der Punkt im Layout (dotRef) und das Auto
 * haengen am selben Tempoprofil: vor Kurven leuchten die Bremslichter, der Bug taucht ein.
 */
export default function CarStage({ carId, color, lengthKm, pathRef, dotRef, className = '' }) {
  const canvasRef = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | failed

  useEffect(() => {
    let stage = null, raf = 0, dead = false, visible = true;
    let t = 0, last = 0, s = 0, lap = null;
    const canvas = canvasRef.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tick = (now) => {
      raf = 0;
      if (dead) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      t += dt;
      if (!lap && pathRef.current) lap = buildLap(pathRef.current, lengthKm);
      const drive = lap ? sampleLap(lap, s) : { v: 0, a: 0 };
      if (lap && !still && t > 1.6) s += drive.v * dt * (lap.lapTime / LAP_SECONDS);
      if (lap && dotRef.current) {
        dotRef.current.setAttribute('transform', `translate(${drive.x} ${drive.y})`);
        dotRef.current.style.opacity = still ? 0 : Math.min(1, Math.max(0, t - 1.4));
        dotRef.current.dataset.brake = drive.a < -4 ? '1' : '0';
      }
      stage?.frame(t, dt, drive);
      schedule();
    };
    const schedule = () => { if (!raf && !dead && visible && !document.hidden && !(still && t > 0.5)) raf = requestAnimationFrame(tick); };
    const wake = () => { last = 0; schedule(); };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); });
    io.observe(canvas);
    document.addEventListener('visibilitychange', wake);
    // Ohne Dauerschleife (reduzierte Bewegung) nach Groessenaenderung einmal neu zeichnen.
    const ro = new ResizeObserver(() => { if (still && stage) stage.frame(9, 0, { v: 0, a: 0 }); });
    ro.observe(canvas);

    // three.js wird erst hier geladen, der Rest der Seite wartet nicht darauf.
    import('../three/carStage.js')
      .then(({ createStage }) => (dead ? null : createStage(canvas, { carId, color, still })))
      .then((created) => {
        if (dead) { created?.dispose(); return; }
        stage = created;
        t = 0; last = 0;
        stage.frame(0, 0, { v: 0, a: 0 });
        setState('ready');
        schedule();
      })
      .catch(() => { if (!dead) { setState('failed'); schedule(); } }); // z. B. kein WebGL: nur der Punkt faehrt

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', wake);
      stage?.dispose();
    };
  }, [carId, color, lengthKm, pathRef, dotRef]);

  return (
    <div className={`${className} ${state === 'failed' ? 'h-0 overflow-hidden' : ''}`} aria-hidden>
      <canvas ref={canvasRef} style={{ maskImage: FADE, WebkitMaskImage: FADE }}
        className={`block w-full h-full transition-opacity duration-500 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
}
