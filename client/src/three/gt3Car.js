// Eigene, prozedural gebaute GT3-Modelle (keine Hersteller-Daten, keine fremden Modelle).
// Achsen: +z = Fahrtrichtung, +x = links, +y = oben, Einheit Meter, z = 0 mittig zwischen den Achsen.
import * as THREE from 'three';

// deck: Oberkante der Karosserie [z, y] · roof: Dachlinie · Haube/Heck ergeben den Charakter.
// glass = [Fuss der Frontscheibe z, Oberkante Frontscheibe z, Ende der Seitenscheibe z] · rearGlass: Heckscheibe
const SHAPES = {
  ferrari_296_gt3: {
    wb: 2.66, front: 2.36, rear: -2.14,
    deck: [[-2.14, 0.8], [-1.95, 0.93], [-1.4, 0.98], [-0.6, 0.92], [0.4, 0.86], [1.0, 0.8], [1.5, 0.73], [1.95, 0.63], [2.25, 0.53], [2.36, 0.46]],
    roof: [[-1.85, 0.92], [-1.3, 1.06], [-0.7, 1.18], [-0.15, 1.225], [0.2, 1.19], [0.6, 1.04], [1.0, 0.84], [1.15, 0.77]],
    fender: [0.13, 0.13], glass: [1.02, 0.28, -0.62], rearGlass: false, lamp: 'slit', grille: [0.5, 0.15, 0.3], intake: 'mid', accent: '#f4f4f4',
  },
  mercedes_amg_gt3_evo: {
    wb: 2.63, front: 2.42, rear: -2.3,
    deck: [[-2.3, 0.82], [-2.1, 0.94], [-1.4, 1.0], [-0.6, 0.95], [0.3, 0.94], [1.0, 0.92], [1.6, 0.87], [2.1, 0.79], [2.32, 0.72], [2.42, 0.64]],
    roof: [[-2.05, 0.93], [-1.5, 1.1], [-1.0, 1.215], [-0.55, 1.25], [-0.2, 1.215], [0.2, 1.06], [0.5, 0.93], [0.62, 0.87]],
    fender: [0.07, 0.1], glass: [0.5, -0.12, -1.02], rearGlass: true, lamp: 'oval', grille: [0.66, 0.17, 0.6], taper: 0.45, bars: true, intake: 'gill', accent: '#0f1114',
  },
  amr_v8_vantage_gt3: {
    wb: 2.7, front: 2.32, rear: -2.16,
    deck: [[-2.16, 0.86], [-1.95, 0.97], [-1.3, 0.99], [-0.5, 0.94], [0.4, 0.92], [1.0, 0.89], [1.6, 0.82], [2.0, 0.73], [2.22, 0.65], [2.32, 0.57]],
    roof: [[-2.0, 0.95], [-1.4, 1.12], [-0.85, 1.23], [-0.4, 1.255], [-0.02, 1.21], [0.35, 1.06], [0.65, 0.91], [0.78, 0.85]],
    fender: [0.09, 0.11], glass: [0.66, 0.04, -0.9], rearGlass: true, lamp: 'oval', grille: [0.7, 0.17, 0.5], taper: 0.55, vanes: true, intake: 'gill', accent: '#c8e64a',
  },
  porsche_992_gt3_r: {
    wb: 2.51, front: 2.2, rear: -2.4,
    deck: [[-2.4, 0.76], [-2.2, 0.88], [-1.6, 0.96], [-0.7, 0.93], [0.4, 0.9], [0.9, 0.84], [1.35, 0.75], [1.75, 0.66], [2.05, 0.57], [2.2, 0.49]],
    roof: [[-2.25, 0.86], [-1.7, 1.03], [-1.1, 1.18], [-0.5, 1.27], [-0.05, 1.28], [0.3, 1.21], [0.68, 1.03], [0.95, 0.87], [1.05, 0.81]],
    fender: [0.17, 0.12], glass: [0.95, 0.34, -0.72], rearGlass: true, lamp: 'round', grille: [0.64, 0.14, 0.35], taper: -0.25, intake: 'mid', accent: '#f5d90a',
  },
  ford_mustang_gt3: {
    wb: 2.72, front: 2.4, rear: -2.4,
    deck: [[-2.4, 0.94], [-2.2, 1.03], [-1.5, 1.05], [-0.6, 0.99], [0.4, 0.98], [1.1, 0.96], [1.7, 0.91], [2.1, 0.84], [2.3, 0.77], [2.4, 0.68]],
    roof: [[-2.1, 1.0], [-1.6, 1.13], [-1.0, 1.28], [-0.5, 1.33], [-0.1, 1.29], [0.3, 1.13], [0.62, 0.97], [0.75, 0.91]],
    fender: [0.06, 0.09], glass: [0.62, 0.0, -1.0], rearGlass: true, lamp: 'bars', grille: [0.56, 0.5, 0.66], lower: true, intake: 'gill', accent: '#f4f4f4',
  },
};

const R = 0.345; // Reifenradius
const ARCH = 0.388; // Radhaus
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

// Monotone kubische Interpolation: weiche Linien ohne Ueberschwinger.
function curve(p) {
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h;
    return p[i][1] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2 + p[i + 1][1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1);
  };
}

function loft(zs, section, segs) {
  const pos = [], idx = [], uv = [];
  zs.forEach((z) => { for (let j = 0; j <= segs; j++) { const [x, y, dz = 0] = section(z, j / segs); pos.push(x, y, z + dz); uv.push(z, j / segs); } });
  const w = segs + 1;
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * w + j, b = a + 1, c = a + w, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const pw = (c, e) => Math.sign(c) * Math.abs(c) ** e;

// Blendet Farben/Rauheit positionsabhaengig in ein Standardmaterial ein.
function paintByPosition(mat, uniforms, glsl) {
  mat.customProgramCacheKey = () => glsl; // sonst teilen sich Karosserie und Kabine ein Programm
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vNo; varying vec2 vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal; vS = uv;');
    const decl = Object.keys(uniforms).map((k) => {
      const v = uniforms[k].value;
      return `uniform ${typeof v === 'number' ? 'float' : v.isColor || v.isVector3 ? 'vec3' : v.isVector2 ? 'vec2' : 'vec4'} ${k};`;
    }).join('\n');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec3 vNo; varying vec2 vS;\n${decl}
        float box(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
        float on(float d){ return 1.-smoothstep(-.004,.004,d); }
        vec3 gCol; float gMix; float gRough; vec3 gEmi;
        void classify(){ gCol=vec3(0.); gMix=0.; gRough=.6; gEmi=vec3(0.); vec3 p=vP; float ax=abs(p.x);
        ${glsl} }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nclassify(); diffuseColor.rgb = mix(diffuseColor.rgb, gCol, gMix);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, gRough, gMix);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmi;');
    if (mat.clearcoat > 0) {
      s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - gMix * smoothstep(.3,.5,gRough);');
    }
  };
  return mat;
}

const LAMPS = { // Umriss (lamp) und leuchtende Elemente (drl) in der Frontansicht
  round: 'vec2 q=vec2(ax-.7,p.y-.665); float lamp = length(q*vec2(1.,.92))-.122; vec2 e=abs(q)-vec2(.036); float drl = max(length(q)-.092, max(length(e)-.024, -1.)); drl=min(drl, abs(length(q)-.104)-.004);',
  slit: 'vec2 q=vec2(ax-.7,p.y-.665-(ax-.7)*.22); float lamp = box(q,vec2(0.),vec2(.2,.055),.045); float drl = min(box(q,vec2(0.,.033),vec2(.18,.006),.005), min(length(q-vec2(-.05,-.008))-.021, length(q-vec2(.03,-.004))-.021));',
  oval: 'vec2 q=vec2(ax-.7,p.y-.7-(ax-.7)*.2); float lamp = length(q*vec2(.55,1.3))-.105; float drl = min(max(lamp+.012, abs(q.y+.045)-.006), min(length(q-vec2(-.06,.008))-.026, length(q-vec2(.04,.008))-.026));',
  bars: 'vec2 q=vec2(ax-.75,p.y-.74-(ax-.75)*.1); float lamp = box(q,vec2(0.),vec2(.17,.058),.03); float drl = max(lamp+.014, min(abs(q.x+.09),min(abs(q.x+.03),abs(q.x-.03)))-.007);',
};

function wheel(mats) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  g.add(spin);
  const W = 0.3;
  const prof = [[0.24, -W / 2], [0.3, -W / 2], [0.33, -W / 2 + 0.012], [R, -W / 2 + 0.04], [R, W / 2 - 0.04], [0.33, W / 2 - 0.012], [0.3, W / 2], [0.24, W / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  const tyre = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), mats.tyre);
  tyre.rotation.z = -Math.PI / 2;
  spin.add(tyre);
  const wall = new THREE.Mesh(new THREE.RingGeometry(0.256, 0.326, 72), mats.wall);
  wall.rotation.y = Math.PI / 2; wall.position.x = W / 2 + 0.002;
  spin.add(wall);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.243, 0.011, 10, 64), mats.rim);
  lip.rotation.y = Math.PI / 2; lip.position.x = W / 2 - 0.012;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.236, 0.225, W * 0.9, 48, 1, true), mats.barrel);
  barrel.rotation.z = Math.PI / 2;
  spin.add(lip, barrel);
  const spokes = new THREE.Group();
  // Zehn Speichen, nach innen gewoelbt, zur Felge hin gegabelt.
  const pos = [], idx = [];
  const bar = (o0, o1, w0, w1) => { // Querschnitt entlang des Radius, o = seitlicher Versatz
    const b = pos.length / 3, n = 8;
    for (let i = 0; i <= n; i++) {
      const t = i / n, rad = 0.05 + 0.188 * t, off = o0 + (o1 - o0) * t ** 1.5, w = w0 + (w1 - w0) * t;
      const face = W / 2 - 0.075 + 0.055 * t ** 2.2, dep = 0.03 - 0.012 * t;
      pos.push(face - dep, rad, off - w, face, rad, off - w * 0.6, face, rad, off + w * 0.6, face - dep, rad, off + w);
      if (i < n) for (let k = 0; k < 3; k++) { const a = b + i * 4 + k; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    }
  };
  bar(0, 0.03, 0.013, 0.009); bar(0, -0.03, 0.013, 0.009);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx);
  const flat = sg.toNonIndexed(); flat.computeVertexNormals();
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(flat, mats.spoke); m.rotation.x = (i / 10) * Math.PI * 2; spokes.add(m);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.05, 6), mats.hub);
  hub.rotation.z = -Math.PI / 2; hub.position.x = W / 2 - 0.045;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.062, 0.03, 32), mats.spoke);
  cone.rotation.z = -Math.PI / 2; cone.position.x = W / 2 - 0.08; spokes.add(cone);
  spokes.add(hub);
  spin.add(spokes);
  // Verwischte Speichen: blendet bei Tempo ueber die einzelnen Speichen.
  const blur = new THREE.Mesh(new THREE.CircleGeometry(0.238, 48), mats.blur);
  blur.rotation.y = Math.PI / 2; blur.position.x = W / 2 - 0.03;
  g.add(blur);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.03, 48), mats.disc);
  disc.rotation.z = Math.PI / 2; disc.position.x = 0.02;
  spin.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.09), mats.caliper);
  caliper.position.set(0.03, 0.02, -0.15);
  g.add(caliper);
  return { group: g, spin };
}

function blurTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(190,195,205,1)'); g.addColorStop(0.18, 'rgba(120,125,135,.95)'); g.addColorStop(0.3, 'rgba(95,100,110,.75)');
  g.addColorStop(0.9, 'rgba(70,74,82,.45)'); g.addColorStop(1, 'rgba(70,74,82,.2)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function tyreTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.translate(512, 512); x.fillStyle = 'rgba(235,235,235,.9)'; x.font = '700 92px Rajdhani, Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const off of [0, Math.PI]) [...'CHRONOS'].forEach((ch, i) => { x.save(); x.rotate(off + (i - 3) * 0.14); x.fillText(ch, 0, -458); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function numberPlate() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#f5f5f2'; x.beginPath(); x.roundRect(6, 6, 500, 500, 26); x.fill();
  x.fillStyle = '#101114'; x.fillRect(6, 408, 500, 72);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 390px Rajdhani, Inter, sans-serif'; x.fillText('26', 256, 226);
  x.fillStyle = '#f5f5f2'; x.font = '700 60px Rajdhani, Inter, sans-serif'; x.fillText('ASPL RACING', 256, 448, 460);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textDecal(text, { w = 1024, h = 160, font = '700 112px Rajdhani, Inter, sans-serif', color = '#fff' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2, w - 20);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** simple: ohne Innenraum und Tiefe hinter den Oeffnungen, fuer das Spiegelbild im Boden. */
export function createCar(carId, color, { simple = false } = {}) {
  const S = SHAPES[carId] ?? SHAPES.ferrari_296_gt3;
  const zf = S.wb / 2, zr = -S.wb / 2;
  const deckC = curve(S.deck), roofC = curve(S.roof);
  const [grW, grLo, grHi] = S.grille;
  const paint = new THREE.Color(color);
  const lights = { value: 0 }, brake = { value: 0 };

  // Halbe Breite in der Draufsicht: eingezogene Tueren, breite Kotfluegel, runde Nase.
  const halfW = (z) => {
    let w = 0.945 + 0.075 * bump(z, zf, 0.42) + 0.085 * bump(z, zr, 0.55) - 0.045 * bump(z, 0.1, 0.5);
    const nf = smooth(S.front - 0.75, S.front, z), nr = smooth(S.rear + 0.5, S.rear, z);
    return w * (1 - 0.12 * nf ** 2) * (1 - 0.07 * nr ** 2);
  };
  const bottom = (z) => 0.11 + 0.1 * smooth(S.rear + 0.6, S.rear, z);
  const topAt = (z, ax, w) => {
    const u = ax / w;
    const f = S.fender[0] * bump(z, zf, 0.42) * bump(u, 0.8, 0.26) + S.fender[1] * bump(z, zr, 0.5) * bump(u, 0.84, 0.24);
    return f - 0.03 * bump(z, zf + 0.1, 0.5) * (1 - smooth(0.2, 0.7, u));
  };
  // Nase und Heck in der Draufsicht runden.
  const plan = (z, x) => -0.34 * smooth(S.front - 0.5, S.front, z) * (Math.abs(x) / 0.95) ** 2.4
    + 0.14 * smooth(S.rear + 0.4, S.rear, z) * (Math.abs(x) / 0.95) ** 3;
  const bodySection = (z, t) => {
    const w = halfW(z), top = deckC(z), bot = bottom(z);
    const q4 = Math.min(3, Math.floor(t * 4)); // Punkte an Flanke und Dachmitte verdichten
    const a = (Math.PI / 2) * (q4 + smooth(0, 1, t * 4 - q4) - 1); // ab unten Mitte, Normalen nach aussen
    const yc = bot + (top - bot) * 0.5, hh = (top - bot) / 2;
    const cx = pw(Math.cos(a), 0.3), sy = pw(Math.sin(a), 0.36);
    const yn = (sy + 1) / 2;
    const x = cx * w * (1 - 0.09 * smooth(0.55, 1, yn) - 0.035 * smooth(0.35, 0, yn) * (1 - bump(z, zf, 0.5) - bump(z, zr, 0.5)));
    const yAbs = yc + sy * hh, door = smooth(zf - 0.42, zf - 0.75, z) * smooth(zr + 0.35, zr + 0.75, z);
    const inset = 0.05 * door * smooth(0.7, 0.62, yAbs) * smooth(0.16, 0.36, yAbs);
    let y = yAbs;
    if (sy > 0) y += topAt(z, Math.abs(x), w) * smooth(0, 0.9, sy) - 0.02 * (Math.abs(x) / w) ** 4;
    // ausgestellte Radlaeufe: Wulst rund um den Ausschnitt
    let lip = 0;
    if (Math.abs(x) > 0.5) for (const c of [zf, zr]) lip += 0.032 * bump(Math.hypot(z - c, yAbs - R), ARCH + 0.015, 0.055) * smooth(0.12, 0.3, yAbs) * smooth(0.95, 0.75, yn);
    return [x - Math.sign(x) * (inset - lip), y, plan(z, x)];
  };

  const car = new THREE.Group();
  const chassis = new THREE.Group(); // nickt/wankt, die Raeder bleiben am Boden
  car.add(chassis);

  // Ausschnitte in der Karosserie. Dieselben Masken nutzen die Teile dahinter (Kuehlernetz, Leuchten).
  const grY = ((grLo + grHi) / 2).toFixed(3), grH = ((grHi - grLo) / 2).toFixed(3);
  const MASKS = `
    float front = step(uZ.z-.75, p.z), back = step(p.z, uZ.w+.3), nose = step(uZ.z-.4, p.z);
    float dGr = box(vec2(ax+(p.y-${grLo.toFixed(2)})*${(S.taper ?? 0).toFixed(2)},p.y), vec2(0.,${grY}), vec2(${grW.toFixed(2)},${grH}), .05);
    ${S.lower ? 'dGr = min(dGr, box(vec2(ax,p.y), vec2(0.,.27), vec2(.6,.1), .05));' : ''}
    float dCa = box(vec2(ax+(p.y-.33)*.25,p.y), vec2(.79,.32), vec2(.1,.085), .03);
    ${LAMPS[S.lamp]} float lampF = step(uZ.z-.95,p.z)*step(.02,vNo.z+vNo.y*.3)*step(${(ARCH + 0.03).toFixed(3)}, length(vec2(p.z-uZ.x,p.y-${R.toFixed(3)})));
  `;
  const zVec = { value: new THREE.Vector4(zf, zr, S.front, S.rear) };
  const [zBase, zTop, zSide] = S.glass;
  const [r0, r1] = [S.roof[0][0], S.roof.at(-1)[0]];
  const bodyMat = paintByPosition(new THREE.MeshPhysicalMaterial({
    color: paint, metalness: 0.2, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide,
  }), {
    uL: lights, uB: brake, uStripe: { value: new THREE.Color(S.accent) }, uZ: zVec,
  }, `
    // Radhaeuser ausschneiden
    for (int i=0;i<2;i++){ float zc = i==0?uZ.x:uZ.y; vec2 q = vec2(p.z-zc, p.y-${R.toFixed(3)});
      if (ax>.55 && (length(q)<${ARCH.toFixed(3)} || (abs(q.x)<${ARCH.toFixed(3)} && q.y<0.))) discard;
      float lip = on(abs(length(q)-${(ARCH + 0.008).toFixed(3)})-.009)*step(0.,q.y)*step(.6,ax); gMix=max(gMix,lip); gCol=mix(gCol,vec3(.012),lip); }
    ${MASKS}
    if (nose>.5 && min(dGr,dCa)<0.) discard;
    if (lampF>.5 && lamp<0.) discard;
    // offen unter der Kabine, sonst schaut man durch die Scheiben auf ein Blech
    if (vNo.y>.5 && ax<.72 && p.z>${(r0 + 0.35).toFixed(2)} && p.z<${(zBase - 0.02).toFixed(2)}) discard;
    // Lackierung: dunkler Keil an der Flanke mit Akzentlinie, Akzent am Nasenrand
    float cut1 = .33 + .3*smoothstep(-.2,-1.9,p.z) - .1*smoothstep(.4,1.9,p.z);
    float side = max(step(.6,ax), front), dark = side*on(p.y-cut1);
    gCol=mix(gCol,vec3(.012),dark); gMix=max(gMix,dark); gRough=mix(gRough,.32,dark);
    float acc = side*on(abs(p.y-cut1-.012)-.012);
    gCol=mix(gCol,uStripe,acc); gMix=max(gMix,acc); gRough=mix(gRough,.32,acc);
    // Carbon unten
    float low = 1.-smoothstep(.195,.2,p.y); gCol=mix(gCol,vec3(.014),low); gMix=max(gMix,low); gRough=mix(gRough,.55,low);
    // dunkle Kanten um die Oeffnungen
    float rimE = nose*on(min(dGr,dCa)-.012); gCol=mix(gCol,vec3(.008),rimE); gMix=max(gMix,rimE); gRough=mix(gRough,.5,rimE);
    // Haubenentlueftung
    float hv = on(box(vec2(ax,p.z), vec2(.42,uZ.x-.12), vec2(.13,.2), .05))*step(.6,vNo.y);
    if (hv>.5 && fract(p.z*16.)<.5) discard;
    gCol=mix(gCol,vec3(.014),hv); gMix=max(gMix,hv); gRough=mix(gRough,.7,hv);
    // Kiemen ueber den Vorderraedern und Abluft dahinter
    float lv = on(box(vec2(ax,p.z), vec2(.79,uZ.x+.02), vec2(.075,.17), .03))*step(.75,vNo.y);
    if (lv>.5 && fract(p.z*19.)<.5) discard;
    gCol=mix(gCol,vec3(.014),lv); gMix=max(gMix,lv); gRough=mix(gRough,.7,lv);
    float ex = on(box(vec2(p.z-(p.y-.3)*.35,p.y), vec2(uZ.x-.56,${S.intake === 'gill' ? '.42), vec2(.07,.24' : '.34), vec2(.09,.16'}), .05))*step(.6,ax);
    if (box(vec2(p.z-(p.y-.3)*.35,p.y), vec2(uZ.x-.56,${S.intake === 'gill' ? '.42), vec2(.07,.24' : '.34), vec2(.09,.16'}), .05)<-.012 && ax>.6) discard;
    gCol=mix(gCol,vec3(.012),ex); gMix=max(gMix,ex); gRough=mix(gRough,.8,ex);
    // Fugen
    float seam = step(.7,ax)*step(.24,p.y)*step(p.y,.93)*max(on(abs(p.z-(.62-.12*p.y))-.0045), on(abs(p.z+.52-.1*p.y)-.0045));
    seam = max(seam, step(.6,vNo.y)*on(abs(p.z-uZ.z+.42)-.0045)*step(ax,.8));
    gCol=mix(gCol,vec3(.0),seam); gMix=max(gMix,seam*.85);
    // Lufteinlass hinter Tuer bzw. Kiemen hinter dem Vorderrad
    ${S.intake === 'mid'
    ? 'float dSi = box(vec2(p.z+p.y*.25,p.y), vec2(-.52,.66), vec2(.085,.13), .04); if (dSi<-.01 && ax>.7) discard; float si = on(dSi)*step(.7,ax);'
    : 'float si = 0.;'}
    gCol=mix(gCol,vec3(.004),si); gMix=max(gMix,si); gRough=mix(gRough,.7,si);
    // Dichtung um den Scheinwerfer
    { float lb = on(lamp-.009)*lampF; gCol=mix(gCol,vec3(.004),lb); gMix=max(gMix,lb); gRough=mix(gRough,.4,lb); }
    // Rueckleuchten
    { float t = on(box(vec2(ax,p.y), vec2(.62,.74), vec2(.26,.022), .02))*back*step(vNo.z,-.1);
      gCol=mix(gCol,vec3(.12,.0,.0),t); gMix=max(gMix,t); gEmi += vec3(1.,.03,.02)*t*(.5*uL+3.5*uB); }
    if (!gl_FrontFacing) { gCol = vec3(.006); gMix = 1.; gRough = 1.; gEmi = vec3(0.); }
  `);
  const zsBody = [...range(S.rear, S.rear + 0.3, 14), ...range(S.rear + 0.3, S.front - 0.5, 170).slice(1), ...range(S.front - 0.5, S.front, 26).slice(1)];
  const skins = [loft(zsBody, bodySection, 128)];
  // Front- und Heckabschluss
  for (const [z, s] of [[S.front, 1], [S.rear, -1]]) {
    const cap = loft(range(0, 1, 16), (k, t) => {
      const [x0, y0] = bodySection(z, s > 0 ? t : 1 - t); const yc = (deckC(z) + bottom(z)) / 2;
      const x = x0 * (1 - k);
      return [x, yc + (y0 - yc) * (1 - k), z + plan(z, x) + s * 0.07 * Math.sqrt(1 - (1 - k) ** 2) - k];
    }, 128);
    skins.push(cap);
  }
  for (const g of skins) chassis.add(new THREE.Mesh(g, bodyMat));

  // Dieselbe Haut noch einmal, versetzt und nur innerhalb der Masken sichtbar: Kuehlernetz, Leuchtengehaeuse, Glas.
  const frontSkin = simple ? null : loft([...range(S.front - 1, S.front - 0.5, 14), ...range(S.front - 0.5, S.front, 26).slice(1)], bodySection, 128);
  const layer = (mat, dx, dy, dz, order = 0) => {
    if (simple) return;
    for (const g of [frontSkin, skins[1]]) { const m = new THREE.Mesh(g, mat); m.position.set(dx, dy, dz); m.renderOrder = order; chassis.add(m); }
  };
  layer(paintByPosition(new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.4, roughness: 0.6 }), { uZ: zVec }, `
    ${MASKS}
    if (nose<.5 || min(dGr,dCa)>.09) discard;
    vec2 h = vec2(p.x*42., p.y*42.); h.x += .5*step(1.,mod(h.y,2.)); vec2 c = fract(h)-.5; // Wabennetz
    gCol = vec3(.004)+vec3(.035)*smoothstep(.36,.46,length(c)); gMix = 1.; gRough = .5;
  `), 0, 0, -0.085);
  if (S.vanes) layer(paintByPosition(new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.35 }), { uZ: zVec }, `
    ${MASKS}
    if (nose<.5 || dGr>.02 || fract(p.y*13.)<.72) discard;
    gCol = vec3(.03); gMix = 1.; gRough = .35;
  `), 0, 0, -0.03);
  layer(paintByPosition(new THREE.MeshPhysicalMaterial({ metalness: 0.5, roughness: 0.3, clearcoat: 0.5 }), { uZ: zVec, uL: lights }, `
    ${MASKS}
    if (lampF<.5 || lamp>.05) discard;
    float d = on(drl), ring = on(abs(drl-.009)-.005)*(1.-d);
    gCol = vec3(.012)+vec3(.25)*ring+vec3(.02)*step(.5,fract(q.y*60.)); gMix = 1.; gRough = .25;
    gEmi = vec3(.9,.95,1.)*d*(.12+2.4*uL);
  `), 0, -0.012, -0.045);
  const glassMat = (uniforms, glsl, base) => {
    const m = paintByPosition(new THREE.MeshPhysicalMaterial({ color: 0x020304, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, depthWrite: false }), uniforms, glsl);
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { // Spiegelungen bleiben deckend, der Rest ist durchsichtig
      inner(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a = clamp(${base.toFixed(2)} + dot(outgoingLight, vec3(.45)), 0., .96);\n#include <opaque_fragment>`);
    };
    return m;
  };
  layer(glassMat({ uZ: zVec }, `${MASKS} if (lampF<.5 || lamp>0.) discard; gCol = vec3(0.); gMix = 0.; gRough = .03;`, 0.08), 0, 0, 0, 4);

  // Kabine
  const peak = Math.max(...S.roof.map((p) => p[1]));
  const zPeak = S.roof.find((p) => p[1] === peak)[0];
  const GLASS = `
    // vS.y laeuft quer ueber die Kabine: a = 0 Dachmitte, 1 = Fuss der Scheibe
    float a = abs(vS.y-.5)*2., z = vS.x;
    float zp = mix(${zTop.toFixed(2)}, ${zBase.toFixed(2)}, smoothstep(.42,1.,a));     // A-Saeule
    float zc = mix(${(zSide - 0.12).toFixed(2)}, ${(zSide + 0.1).toFixed(2)}, smoothstep(.95,.5,a)); // C-Saeule
    float wind = on(zp+.035-z) * on(a-.93);
    float sideG = on(z-zp+.045) * on(zc-z) * on(.56-a) * on(a-.9);
    float rearG = ${S.rearGlass ? `on(a-.5)*on(z-(${(zSide - 0.05).toFixed(2)}))*on((${(r0 + 0.32).toFixed(2)})-z)` : '0.'};
    float edge = max(on(abs(a-.56)-.014), on(abs(a-.9)-.012))*on(z-zp+.03)*on(zc-.02-z);
    float bp = on(abs(z-(${(zSide + 0.36).toFixed(2)}))-.022)*sideG;
    float frame = max(edge, bp);
    float sun = wind*on(z-zp-.2)*on(a-.8);
    float clear = max(wind, max(sideG, rearG))*(1.-frame)*(1.-sun);
  `;
  const cabMat = paintByPosition(new THREE.MeshPhysicalMaterial({
    color: 0x040506, metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide,
  }), { uPaint: { value: paint }, uStripe: { value: new THREE.Color(S.accent) } }, `
    ${GLASS}
    if (clear>.5) discard;
    float paintM = 1.-max(wind, max(sideG, rearG));
    gCol = mix(uPaint, vec3(.01), frame); gMix = max(paintM, frame); gRough = mix(.42, .5, frame);
    // Blende mit Akzentlinie oben an der Frontscheibe
    gCol = mix(gCol, uPaint*.12, sun); gMix = max(gMix, sun); gRough = mix(gRough,.3,sun);
    float sl = wind*on(abs(z-zp-.2)-.008)*on(a-.8);
    gCol = mix(gCol, uStripe, sl); gMix = max(gMix, sl);
    ${S.intake === 'mid' && !S.rearGlass ? 'float lou = on(a-.42)*on(z+.75)*on(-1.5-z); gCol = mix(gCol, vec3(.006)+.03*step(.6,fract(z*11.)), lou); gRough = mix(gRough,.6,lou);' : ''}
    float ra = on(box(vec2(p.x,z), vec2(0.,${(zPeak + 0.05).toFixed(2)}), vec2(.1,.13), .04))*step(.8,vNo.y);
    gCol = mix(gCol, vec3(.008), ra); gMix = max(gMix, ra);
    if (!gl_FrontFacing) { gCol = vec3(.012); gMix = 1.; gRough = 1.; }
  `);
  const cabSection = (z, t) => {
    const d = deckC(z) - 0.1, h = roofC(z) - d;
    const a = Math.PI * (1 - t);
    const s = pw(Math.sin(a), 0.55), c = pw(Math.cos(a), 0.62);
    const k = smooth(0, 0.35, (z - r0) / (r1 - r0)) * (1 - 0.25 * smooth(0.6, 1, (z - r0) / (r1 - r0)));
    const base = 0.64 + 0.2 * k;
    const cowl = 1 - smooth(0.78, 1, (z - r0) / (r1 - r0)); // Scheibe laeuft unter die Haube
    return [-c * (base - 0.23 * k * s), d + h * s * cowl];
  };
  const cab = loft(range(r0, r1, 120), cabSection, 96);
  chassis.add(new THREE.Mesh(cab, cabMat));
  const pane = new THREE.Mesh(cab, glassMat({}, `${GLASS} if (clear<.5) discard; gCol = vec3(0.); gMix = 0.; gRough = .03;`, 0.3));
  pane.renderOrder = 4; chassis.add(pane);

  const carbon = new THREE.MeshPhysicalMaterial({ color: 0x08090a, metalness: 0, roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.35, envMapIntensity: 0.6 });
  const paintMat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.35, roughness: 0.32, clearcoat: 1 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e6ec, metalness: 1, roughness: 0.2, envMapIntensity: 1.8 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); chassis.add(m); return m;
  };

  // Innenraum: Armaturen, Sitz, Fahrer, Lenkrad und Ueberrollkaefig
  const matt = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.9 });
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0x55595f, metalness: 0.3, roughness: 0.5 });
  const dx = 0.34, zs = zSide + 0.62; // Fahrer links, Sitzposition
  add(new THREE.BoxGeometry(1.5, 0.02, 2.0), matt, 0, 0.3, zs);
  add(new THREE.BoxGeometry(1.36, 0.2, 0.34), matt, 0, deckC(zBase) - 0.14, zBase - 0.26, 0.15);
  add(new THREE.BoxGeometry(0.2, 0.1, 0.02), new THREE.MeshBasicMaterial({ color: 0x1d4f6e }), dx, deckC(zBase) - 0.02, zBase - 0.44, 0.3);
  add(new THREE.TorusGeometry(0.135, 0.017, 10, 36), matt, dx, 0.83, zs + 0.44, -0.35);
  add(new THREE.BoxGeometry(0.17, 0.07, 0.03), matt, dx, 0.83, zs + 0.44, -0.35);
  add(new THREE.BoxGeometry(0.46, 0.62, 0.12), matt, dx, 0.66, zs - 0.16, -0.25);
  for (const e of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.24, 0.26), matt, dx + e * 0.19, 0.97, zs - 0.13, -0.1); // Kopfstuetzen
  const suit = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.85 });
  add(new THREE.CapsuleGeometry(0.17, 0.26, 6, 18), suit, dx, 0.62, zs - 0.02, -0.2).scale.set(1.15, 1, 0.8);
  for (const e of [-1, 1]) add(new THREE.CapsuleGeometry(0.045, 0.32, 4, 10), suit, dx + e * 0.17, 0.77, zs + 0.24, 1.35, 0, e * 0.12);
  const helmet = add(new THREE.SphereGeometry(0.135, 28, 20), paintMat, dx, 0.99, zs + 0.02); helmet.scale.set(0.92, 1.02, 1.1);
  const visor = add(new THREE.SphereGeometry(0.137, 28, 10, 0, Math.PI, 1.15, 0.6), new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.05, clearcoat: 1 }), dx, 0.99, zs + 0.025); visor.scale.set(0.94, 1.02, 1.11);
  const tube = (pts) => !simple && add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v)), false, 'catmullrom', 0.12), 40, 0.02, 8), tubeMat, 0, 0, 0);
  const roofIn = (z) => roofC(z) - 0.055, zh = zSide + 0.33;
  tube([[-0.62, 0.35, zh], [-0.6, 0.85, zh], [-0.42, roofIn(zh), zh], [0.42, roofIn(zh), zh], [0.6, 0.85, zh], [0.62, 0.35, zh]]);
  tube([[-0.6, 0.45, zh], [0.4, roofIn(zh) - 0.02, zh]]); tube([[0.6, 0.45, zh], [-0.4, roofIn(zh) - 0.02, zh]]);
  for (const e of [-1, 1]) {
    tube([[e * 0.44, roofIn(zh), zh], [e * 0.45, roofIn(zTop) - 0.01, zTop - 0.02], [e * 0.66, deckC(zBase) - 0.06, zBase - 0.16], [e * 0.68, 0.45, zBase - 0.2]]);
    tube([[e * 0.66, 0.62, zh], [e * 0.68, 0.5, zBase - 0.2]]); tube([[e * 0.66, 0.42, zh], [e * 0.68, 0.72, zBase - 0.2]]);
    tube([[e * 0.42, roofIn(zh), zh], [e * 0.45, 0.72, r0 + 0.5]]);
  }
  // Scheibenwischer, Abschlepphaken, Haubenverschluesse
  const wy = (z) => cabSection(z, 0.5)[1] + 0.012;
  const wiper = (z0, x0, z1, x1, w) => {
    const A = new THREE.Vector3(x0, wy(z0), z0), B = new THREE.Vector3(x1, wy(z1), z1);
    const m = add(new THREE.BoxGeometry(w, 0.012, A.distanceTo(B)), matt, 0, 0, 0); m.position.copy(A).lerp(B, 0.5); m.lookAt(car.localToWorld(B.clone()));
  };
  wiper(zBase - 0.12, 0.02, zTop + 0.24, 0.1, 0.022); wiper(zBase - 0.2, 0.08, zTop + 0.2, 0.14, 0.012);
  const red = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 });
  add(new THREE.TorusGeometry(0.032, 0.008, 8, 20), red, -0.42, S.lower ? 0.25 : S.grille[1] + 0.06, S.front + plan(S.front, 0.42) + 0.035, 0, Math.PI / 2);
  for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 16), matt, e * 0.5, deckC(S.front - 0.5) + topAt(S.front - 0.5, 0.5, halfW(S.front - 0.5)) + 0.004, S.front - 0.5 + plan(S.front - 0.5, 0.5), 0.35);
  if (S.bars) for (let i = -7; i <= 7; i++) { // senkrechte Chromstreben im Grill
    const x = i * 0.083, hi = Math.min(grHi, grLo + (grW - Math.abs(x)) / S.taper) - 0.015, lo = grLo + 0.015;
    if (hi - lo < 0.05) continue;
    add(new THREE.CylinderGeometry(0.012, 0.012, hi - lo, 12), chrome, x, (hi + lo) / 2, S.front + plan(S.front, x) + 0.005).scale.z = 1.7;
  }

  // Splitter, Schweller, Diffusor
  const sp = new THREE.Shape();
  const sw = 0.93, sz = S.front;
  sp.moveTo(-sw, 0); sp.lineTo(-sw, -0.2); sp.quadraticCurveTo(-0.62, -0.53, 0, -0.56); sp.quadraticCurveTo(0.62, -0.53, sw, -0.2); sp.lineTo(sw, 0); sp.closePath();
  add(new THREE.ExtrudeGeometry(sp, { depth: 0.014, bevelEnabled: false, curveSegments: 24 }), carbon, 0, 0.075, sz - 0.5, -Math.PI / 2);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.1, 0.05, S.wb - 0.86), carbon, s * 0.93, 0.12, 0);
    add(new THREE.BoxGeometry(0.09, 0.012, 0.3), carbon, s * 0.93, 0.46, sz - 0.42, 0.22, s * -0.3, 0); // Dive Planes
  }
  add(new THREE.BoxGeometry(1.5, 0.02, 0.5), carbon, 0, 0.17, S.rear + 0.3, 0.2);
  for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(0.012, 0.16, 0.42), carbon, i * 0.22, 0.19, S.rear + 0.24, 0.1);
  for (const s of [-1, 1]) {
    const ex = add(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x888b90, metalness: 1, roughness: 0.35, side: THREE.DoubleSide }), s * 0.16, 0.36, S.rear - 0.03, Math.PI / 2);
    ex.name = 'auspuff';
  }

  // Heckfluegel mit Schwanenhals-Stuetzen
  const af = new THREE.Shape();
  af.moveTo(0.17, 0); af.quadraticCurveTo(0.12, 0.05, 0, 0.042); af.quadraticCurveTo(-0.12, 0.03, -0.18, 0.045); af.quadraticCurveTo(-0.06, -0.012, 0.17, 0);
  const wingY = peak - 0.03, wingZ = S.rear + 0.12, span = 1.82;
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 16 });
  wg.translate(0, 0, -span / 2);
  add(wg, carbon, 0, wingY, wingZ, 0, -Math.PI / 2, 0).rotation.set(0, -Math.PI / 2, -0.1);
  for (const s of [-1, 1]) {
    const ep = new THREE.Shape();
    ep.moveTo(-0.17, -0.09); ep.lineTo(0.13, -0.1); ep.lineTo(0.17, 0.055); ep.lineTo(-0.17, 0.075); ep.closePath();
    add(new THREE.ExtrudeGeometry(ep, { depth: 0.014, bevelEnabled: false }), paintMat, s * (span / 2) + (s > 0 ? 0.014 : 0), wingY, wingZ, 0, -Math.PI / 2, 0);
    // Schwanenhals als flache Platte: vom Heck hoch und von oben an das Profil
    const zd = 0.62, yd = deckC(S.rear + zd) - 0.04 - wingY;
    const nk = new THREE.Shape();
    nk.moveTo(zd - 0.12, yd); nk.lineTo(zd + 0.06, yd);
    nk.bezierCurveTo(0.46, 0.02, 0.36, 0.13, 0.12, 0.125); nk.lineTo(-0.04, 0.045); nk.lineTo(0.06, 0.04);
    nk.bezierCurveTo(0.26, 0.1, 0.34, 0.02, zd - 0.12, yd);
    add(new THREE.ExtrudeGeometry(nk, { depth: 0.016, bevelEnabled: false, curveSegments: 16 }), carbon, s * 0.34, wingY, wingZ - 0.12, 0, -Math.PI / 2, 0);
  }

  // Spiegel
  const zw = zBase - 0.2;
  for (const s of [-1, 1]) {
    const mg = new THREE.Shape();
    mg.moveTo(s * -0.09, -0.045); mg.lineTo(s * 0.07, -0.05); mg.quadraticCurveTo(s * 0.1, 0, s * 0.08, 0.045); mg.lineTo(s * -0.08, 0.05); mg.closePath();
    const hg = new THREE.ExtrudeGeometry(mg, { depth: 0.07, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 10 });
    hg.translate(0, 0, -0.03); hg.scale(1, 0.85, 1);
    add(hg, paintMat, s * 0.99, deckC(zw) + 0.1, zw, 0, s * -0.12, 0);
    add(new THREE.BoxGeometry(0.24, 0.014, 0.05), carbon, s * 0.86, deckC(zw) + 0.045, zw, 0, 0, s * 0.35);
  }
  add(new THREE.CylinderGeometry(0.003, 0.005, 0.24, 6), carbon, 0, peak + 0.1, zPeak - 0.35, -0.25);

  // Beschriftung: Tuer, Startnummer, Blende
  const decal = (tex, geo) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
    geo.computeVertexNormals(); chassis.add(m);
  };
  const onSide = (tex, s, w, h, zc, yc) => { // an die Flanke anschmiegen
    const geo = new THREE.PlaneGeometry(w, h, 24, 14), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = zc - s * p.getX(i), y = yc + p.getY(i);
      let best = 0, near = 9;
      for (let t = 0.05; t < 0.45; t += 0.001) { const q = bodySection(z, t), d = Math.abs(q[1] - y); if (d < near) { near = d; best = Math.abs(q[0]); } }
      p.setXYZ(i, s * (best + 0.016), y, z);
    }
    decal(tex, geo);
  };
  const tex = textDecal('CHRONOS MOTORSPORT'), plate = numberPlate();
  for (const s of [-1, 1]) { onSide(plate, s, 0.29, 0.29, 0.42, 0.55); onSide(tex, s, 0.72, 0.1125, -0.12, 0.53); }
  { // Schriftzug auf der Blende
    const geo = new THREE.PlaneGeometry(0.86, 0.12, 24, 6), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = zTop + 0.115 - p.getY(i) + 0.32 * x * x;
      let y = 0, near = 9;
      for (let t = 0.2; t < 0.8; t += 0.004) { const q = cabSection(z, t), d = Math.abs(q[0] - x); if (d < near) { near = d; y = q[1]; } }
      p.setXYZ(i, x, y + 0.012, z);
    }
    decal(textDecal('CHRONOS', { w: 1024, h: 143, font: '700 120px Rajdhani, Inter, sans-serif' }), geo);
  }

  // dunkle Radhaeuser + Unterboden
  const dark = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.DoubleSide });
  for (const z of [zf, zr]) {
    const c = add(new THREE.CylinderGeometry(ARCH + 0.004, ARCH + 0.004, 1.92, 40, 1, true, -0.6, Math.PI + 1.2), dark, 0, R, z, 0, 0, Math.PI / 2);
    c.rotation.set(0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(1.0, 0.4, 0.8), dark, 0, 0.34, z);
    // Innenwand: verdeckt die gegenueberliegende Flanke, unten ueber dem Boden gekappt
    for (const s of [-1, 1]) add(new THREE.CircleGeometry(ARCH + 0.004, 40, -0.6, Math.PI + 1.2), dark, s * 0.66, R, z, 0, Math.PI / 2);
  }

  const mats = {
    tyre: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.82 }),
    wall: new THREE.MeshStandardMaterial({ map: tyreTexture(), transparent: true, roughness: 0.8, depthWrite: false }),
    rim: new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 1, roughness: 0.28 }),
    barrel: new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.8, roughness: 0.5, side: THREE.DoubleSide }),
    spoke: new THREE.MeshStandardMaterial({ color: 0x24262a, metalness: 0.75, roughness: 0.34, transparent: true, side: THREE.DoubleSide }),
    hub: new THREE.MeshStandardMaterial({ color: new THREE.Color(S.accent), metalness: 0.4, roughness: 0.35 }),
    blur: new THREE.MeshStandardMaterial({ map: blurTexture(), metalness: 0.7, roughness: 0.4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    disc: new THREE.MeshStandardMaterial({ color: 0x3c3a3a, metalness: 0.7, roughness: 0.5, emissive: 0xff3300, emissiveIntensity: 0 }),
    caliper: new THREE.MeshStandardMaterial({ color: new THREE.Color(S.accent), roughness: 0.4 }),
  };
  const spins = [];
  for (const z of [zf, zr]) for (const s of [-1, 1]) {
    const w = wheel(mats);
    w.group.position.set(s * 0.835, R, z);
    if (s < 0) w.group.rotation.y = Math.PI;
    car.add(w.group);
    spins.push([w.spin, s]);
  }

  const lampY = S.lamp === 'bars' ? 0.74 : S.lamp === 'oval' ? 0.7 : 0.665;
  let lampZ = S.front;
  while (lampZ > zf && deckC(lampZ) + topAt(lampZ, 0.7, halfW(lampZ)) < lampY + 0.02) lampZ -= 0.01;
  return {
    object: car, chassis, zf, radius: R, front: S.front,
    lampPos: [0.7, lampY, lampZ + plan(lampZ, 0.7)],
    /** Raeder um den Winkel drehen (vorwaerts), Speichen je nach Tempo verwischen. */
    roll(angle, speed) {
      for (const [w, s] of spins) w.rotation.x += s * angle;
      const b = smooth(6, 26, speed);
      mats.spoke.opacity = 1 - 0.85 * b; mats.blur.opacity = 0.9 * b;
    },
    setLights(v) { lights.value = v; },
    setBrake(v) { brake.value = v; mats.disc.emissiveIntensity = v * 0.35; },
  };
}
