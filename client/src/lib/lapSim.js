// Fahrt um die Strecke: berechnet aus dem Layout-Pfad ein plausibles Tempoprofil.
// Rein optisch (Lichtpunkt + 3D-Auto) — keine Rundenzeit-Prognose, darum zeigt die App
// daraus auch keine Zahlen an.
const VMAX = 74; // m/s, ~265 km/h
const MU = 17; // Querbeschleunigung m/s^2 (GT3 mit Abtrieb)
const BRAKE = 15;
const accel = (v) => Math.max(0.6, 8.5 * (1 - (v / VMAX) ** 2));

export function buildLap(pathEl, lengthKm) {
  const total = pathEl.getTotalLength();
  const lengthM = (lengthKm || 5) * 1000;
  const n = Math.max(300, Math.min(1600, Math.round(lengthM / 12)));
  const ds = lengthM / n;
  const pts = Array.from({ length: n }, (_, i) => {
    const p = pathEl.getPointAtLength((i / n) * total);
    return [p.x, p.y];
  });
  const at = (i) => pts[((i % n) + n) % n];

  // Kruemmung ueber ein Fenster von ~±35 m, damit einzelne Kartenpunkte nicht als Kurve zaehlen.
  const w = Math.max(1, Math.round(35 / ds));
  const v = pts.map((_, i) => {
    const [a, b, c] = [at(i - w), at(i), at(i + w)];
    let d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
    d = Math.abs(((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    return Math.min(VMAX, Math.max(17, Math.sqrt(MU / Math.max(d / (w * ds), 1e-5))));
  });
  // Zwei Umlaeufe je Richtung, damit der Uebergang an Start/Ziel stimmt.
  for (let i = 2 * n; i > 0; i--) {
    const a = (i - 1) % n, b = i % n;
    v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * BRAKE * ds));
  }
  for (let i = 0; i < 2 * n; i++) {
    const a = i % n, b = (i + 1) % n;
    v[b] = Math.min(v[b], Math.sqrt(v[a] ** 2 + 2 * accel(v[a]) * ds));
  }
  const lapTime = v.reduce((s, x) => s + ds / x, 0);
  return { n, ds, pts, v, lapTime };
}

/** Zustand an Position s (Meter): Punkt, Tempo und Laengsbeschleunigung. */
export function sampleLap(lap, s) {
  const f = (((s / lap.ds) % lap.n) + lap.n) % lap.n;
  const i = Math.floor(f) % lap.n, j = (i + 1) % lap.n, t = f - Math.floor(f);
  const v = lap.v[i] + (lap.v[j] - lap.v[i]) * t;
  return {
    x: lap.pts[i][0] + (lap.pts[j][0] - lap.pts[i][0]) * t,
    y: lap.pts[i][1] + (lap.pts[j][1] - lap.pts[i][1]) * t,
    v,
    a: (lap.v[j] ** 2 - lap.v[i] ** 2) / (2 * lap.ds),
  };
}
