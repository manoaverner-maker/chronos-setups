// Holt echte Streckenverläufe aus OpenStreetMap und schreibt sie als normierte
// SVG-Pfade in data/config/tracks.json.
//
// Jeder Pfad ist EINE geschlossene Runde, beginnt an Start/Ziel und laeuft in
// Fahrtrichtung — die App zeichnet ihn animiert nach und setzt den Marker auf den
// ersten Punkt.
//
// Vorgehen: OSM fuehrt die Kurse als "circuit"-Relationen. Aus deren Wegen wird ein
// Netz gebaut (Knoten = alle Kreuzungen, auch mitten im Weg) und darin die Runde
// gesucht, deren Laenge zur bekannten Streckenlaenge passt. Passt keine auf 2 %,
// bricht das Skript fuer die Strecke ab, statt eine falsche Variante zu schreiben.
//
// Lizenz: Kartendaten © OpenStreetMap-Mitwirkende, ODbL — im Footer der App genannt.
//
// Aufruf:  node scripts/import_track_layouts.mjs            (alle Strecken)
//          node scripts/import_track_layouts.mjs --dry      (nichts schreiben)
//          node scripts/import_track_layouts.mjs suzuka spa (nur diese)
//          … --cache=/pfad                                  (OSM-Antworten zwischenspeichern)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TRACKS_JSON = path.resolve(__dirname, '../data/config/tracks.json');
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const CACHE = args.find((a) => a.startsWith('--cache='))?.slice(8) ?? null;
const ONLY = args.filter((a) => !a.startsWith('--'));

// bbox: Sued, West, Nord, Ost. rel: OSM-Relation(en) der in ACC gefahrenen Variante.
// start: Start/Ziel [lat, lon]. cw: Fahrtrichtung im Uhrzeigersinn?
// ohne: OSM-Wege, die nicht zur Strecke gehoeren (z. B. Zufahrten).
// wege: einzelne OSM-Wege zusaetzlich zur Relation (Barcelona: La Caixa vor dem Umbau 2021).
// km: Laenge der in OSM kartierten Variante, falls sie von lengthKm abweicht.
const TRACKS = JSON.parse(fs.readFileSync(path.join(__dirname, 'track_layout_sources.json'), 'utf8')).tracks;

const API = 'https://api.openstreetmap.org/api/0.6';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  let last;
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'track-layout-import/2.0' } }).catch((e) => ({ ok: false, status: e.message }));
    if (res.ok) return res.json();
    last = res.status;
    if (res.status === 400 || res.status === 404) break;
    await wait(2000 * 2 ** i);
  }
  throw new Error(`OSM antwortet mit ${last}`);
}

// Alle raceway-Wege im Kartenausschnitt; zu grosse Ausschnitte werden geviertelt.
async function fetchBox([s, w, n, e], tiefe = 0) {
  try {
    return (await getJson(`${API}/map.json?bbox=${w},${s},${e},${n}`)).elements;
  } catch (err) {
    if (!/400/.test(err.message) || tiefe > 3) throw err;
    const a = (s + n) / 2, b = (w + e) / 2;
    const teile = [];
    for (const q of [[s, w, a, b], [s, b, a, e], [a, w, n, b], [a, b, n, e]]) teile.push(...await fetchBox(q, tiefe + 1));
    return teile;
  }
}

async function load(id, spec) {
  const file = CACHE && path.join(CACHE, `${id}.v2.json`);
  if (file && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  let el;
  if (spec.rel) {
    el = [];
    for (const r of spec.rel) el.push(...(await getJson(`${API}/relation/${r}/full.json`)).elements);
    for (const w of spec.wege ?? []) el.push(...(await getJson(`${API}/way/${w}/full.json`)).elements);
  } else {
    el = await fetchBox(spec.bbox);
  }
  const byKey = new Map(el.map((x) => [x.type + x.id, x]));
  const pit = new Set([...byKey.values()].filter((x) => x.type === 'relation')
    .flatMap((r) => r.members.filter((m) => /pit/i.test(m.role)).map((m) => m.ref)));
  const ways = [...byKey.values()].filter((x) => x.type === 'way' && x.nodes.length > 1 && !pit.has(x.id) && !(spec.ohne ?? []).includes(x.id)
    && x.tags?.area !== 'yes' && !/pit.?lane|boxengasse|karting|rallycross/i.test(`${x.tags?.name ?? ''} ${x.tags?.raceway ?? ''} ${x.tags?.service ?? ''}`)
    && (spec.rel || x.tags?.highway === 'raceway'));
  const nodes = {};
  for (const wy of ways) for (const k of wy.nodes) { const q = byKey.get('node' + k); if (q) nodes[k] = [q.lat, q.lon]; }
  const out = { ways: ways.map((x) => ({ id: x.id, nodes: x.nodes, name: x.tags?.name ?? '' })), nodes };
  if (file) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, JSON.stringify(out)); }
  return out;
}

const rad = (d) => (d * Math.PI) / 180;
function dist([la1, lo1], [la2, lo2]) {
  const h = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const laenge = (pts) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);
function peilung([la1, lo1], [la2, lo2]) {
  return (Math.atan2((lo2 - lo1) * Math.cos(rad((la1 + la2) / 2)), la2 - la1) * 180) / Math.PI;
}
const winkel = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// Wege an allen Kreuzungen auftrennen -> Kanten zwischen Knoten.
function kanten({ ways, nodes }) {
  const zahl = new Map();
  for (const w of ways) w.nodes.forEach((n, i) => zahl.set(n, (zahl.get(n) ?? 0) + (i === 0 || i === w.nodes.length - 1 ? 2 : 1)));
  const out = [], gesehen = new Set();
  for (const w of ways) {
    let seg = [w.nodes[0]];
    for (let i = 1; i < w.nodes.length; i++) {
      seg.push(w.nodes[i]);
      if (zahl.get(w.nodes[i]) > 1 || i === w.nodes.length - 1) {
        const key = [seg.join(), seg.slice().reverse().join()].sort()[0];
        const pts = seg.map((n) => nodes[n]).filter(Boolean);
        if (!gesehen.has(key) && pts.length > 1) out.push({ a: seg[0], b: seg.at(-1), pts, km: laenge(pts) });
        gesehen.add(key);
        seg = [w.nodes[i]];
      }
    }
  }
  return out;
}

// Runde suchen: Tiefensuche ab der Kante, die Start/Ziel am naechsten liegt.
function sucheRunde(ks, start, soll) {
  const an = new Map();
  ks.forEach((k, i) => { for (const n of [k.a, k.b]) (an.get(n) ?? an.set(n, []).get(n)).push(i); });
  const naehe = (k) => Math.min(...k.pts.map((p) => dist(p, start)), ...k.pts.slice(1).map((p, i) => abstandSegment(start, k.pts[i], p)));
  const erste = ks.map((k, i) => [naehe(k), i]).sort((x, y) => x[0] - y[0]).slice(0, 4);
  let beste = null, schritte = 0;
  for (const [, i0] of erste) {
    const k0 = ks[i0];
    if (k0.a === k0.b) { pruefe(k0.pts, k0.km); continue; }
    schritte = 0;
    (function weiter(pts, hier, km, kn, benutzt) {
      if (schritte++ > 400000 || km > soll * 1.05) return;
      if (hier === k0.a) { pruefe(pts, km); return; }
      const rein = peilung(pts.at(-2), pts.at(-1));
      const opt = an.get(hier).filter((i) => !benutzt.has(i)).map((i) => {
        const k = ks[i], vor = k.a === hier;
        const p = vor ? k.pts : k.pts.slice().reverse();
        return { i, p, ziel: vor ? k.b : k.a, km: k.km, abw: winkel(rein, peilung(p[0], p[1])) };
      }).filter((o) => o.abw < 110 && !kn.has(o.ziel)).sort((x, y) => x.abw - y.abw);
      for (const o of opt) {
        benutzt.add(o.i); if (o.ziel !== k0.a) kn.add(o.ziel);
        weiter(pts.concat(o.p.slice(1)), o.ziel, km + o.km, kn, benutzt);
        benutzt.delete(o.i); kn.delete(o.ziel);
      }
    })(k0.pts.slice(), k0.b, k0.km, new Set([k0.b]), new Set([i0]));
    if (beste && Math.abs(beste.km - soll) < soll * 0.02) break;
  }
  return beste;
  function pruefe(pts, km) { if (!beste || Math.abs(km - soll) < Math.abs(beste.km - soll)) beste = { pts: pts.slice(), km }; }
}

// Lokale Projektion in km um einen Bezugspunkt.
const proj = ([la, lo], [la0, lo0]) => [rad(lo - lo0) * 6371 * Math.cos(rad(la0)), rad(la - la0) * 6371];
function fusspunkt(p, a, b) {
  const [bx, by] = proj(b, a), [px, py] = proj(p, a);
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1)));
  return { t, d: Math.hypot(px - t * bx, py - t * by) };
}
function abstandSegment(p, a, b) { return fusspunkt(p, a, b).d; }

// Runde so drehen, dass sie an Start/Ziel beginnt, und in Fahrtrichtung bringen.
function ausrichten(pts, start, cw) {
  let r = pts.slice(0, -1);
  // Flaechenvorzeichen (lat nach oben): negativ = im Uhrzeigersinn.
  const flaeche = r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[1] * q[0] - q[1] * p[0]; }, 0);
  if ((flaeche < 0) !== cw) r.reverse();
  let best = { d: Infinity };
  r.forEach((p, i) => { const q = r[(i + 1) % r.length]; const f = fusspunkt(start, p, q); if (f.d < best.d) best = { ...f, i, p, q }; });
  const s0 = [best.p[0] + (best.q[0] - best.p[0]) * best.t, best.p[1] + (best.q[1] - best.p[1]) * best.t];
  return { pts: [s0, ...r.slice(best.i + 1), ...r.slice(0, best.i + 1)], versatz: best.d };
}

// Douglas-Peucker: haelt das JSON klein, ohne sichtbaren Unterschied (Toleranz in SVG-Einheiten).
function vereinfachen(p, tol) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)];
  let max = 0, idx = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[i][0] - a[0]) * dx + (p[i][1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(p[i][0] - a[0] - t * dx, p[i][1] - a[1] - t * dy);
    if (d > max) { max = d; idx = i; }
  }
  return max <= tol ? [a, b] : [...vereinfachen(p.slice(0, idx + 1), tol).slice(0, -1), ...vereinfachen(p.slice(idx), tol)];
}

// lat/lon -> 0..100, Seitenverhaeltnis erhalten, zentriert, Norden oben.
function toSvg(pts) {
  const xy = pts.map((p) => proj(p, pts[0])).map(([x, y]) => [x, -y]);
  const [xs, ys] = [xy.map((p) => p[0]), xy.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0);
  const q = xy.map(([x, y]) => [((x - x0 + (span - x1 + x0) / 2) / span) * 100, ((y - y0 + (span - y1 + y0) / 2) / span) * 100]);
  const v = vereinfachen(q, 0.08).map((p) => p.map((n) => Math.round(n * 100) / 100));
  return { n: v.length, svg: 'M' + v.map((p) => p.join(' ')).join('L') + 'Z' };
}

async function main() {
  const doc = JSON.parse(fs.readFileSync(TRACKS_JSON, 'utf8'));
  let fehler = 0;
  for (const t of doc.tracks) {
    const spec = TRACKS[t.id];
    if (!spec || (ONLY.length && !ONLY.includes(t.id))) continue;
    try {
      const soll = spec.km ?? t.lengthKm;
      const runde = sucheRunde(kanten(await load(t.id, spec)), spec.start, soll);
      if (!runde) throw new Error('keine geschlossene Runde gefunden');
      const abw = (runde.km / soll - 1) * 100;
      if (Math.abs(abw) > 2) throw new Error(`Laenge ${runde.km.toFixed(3)} statt ${soll} km`);
      const { pts, versatz } = ausrichten(runde.pts, spec.start, spec.cw);
      const { svg, n } = toSvg(pts);
      console.log(`${t.id.padEnd(16)} ${runde.km.toFixed(3)} / ${soll} km (${abw >= 0 ? '+' : ''}${abw.toFixed(1)} %)  ${n} Punkte  Start ${(versatz * 1000).toFixed(0)} m neben Linie`);
      t.layout = { status: 'osm', svg, viewBox: '0 0 100 100', source: 'OpenStreetMap (ODbL)' };
    } catch (e) {
      fehler++;
      console.log(`${t.id.padEnd(16)} FEHLER: ${e.message}`);
    }
  }
  if (!DRY) fs.writeFileSync(TRACKS_JSON, JSON.stringify(doc, null, 2) + '\n');
  if (fehler) { console.log(`${fehler} Strecke(n) unveraendert gelassen.`); process.exitCode = 1; }
}

main().catch((e) => { console.error(e); process.exit(1); });
