// Layout-Pfad ("Mx yLx y…Z") als Punktliste und Punkte nach Rundenanteil.
export function parseLayout(svg) {
  const pts = svg.replace(/^M|Z$/g, '').split('L').map((p) => p.trim().split(/[\s,]+/).map(Number));
  const cum = [0];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  return { pts, cum, total: cum[cum.length - 1] };
}

export function pointAt({ pts, cum, total }, share) {
  const s = (((share % 1) + 1) % 1) * total;
  let i = 0;
  while (cum[i + 1] < s) i++;
  const p = pts[i], q = pts[(i + 1) % pts.length];
  const t = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

/** Anzeigename: der Name, sonst "Kurve 5". */
export const cornerName = (c) => c.name ?? `Kurve ${c.nr}`;
