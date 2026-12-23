// Eigene, prozedural gebaute GT3-Modelle (keine Hersteller-Daten, keine fremden Modelle).
// Achsen: +z = Fahrtrichtung, +x = links, +y = oben, Einheit Meter, z = 0 mittig zwischen den Achsen.
import * as THREE from 'three';

// deck: Oberkante der Karosserie [z, y] · roof: Dachlinie · Haube/Heck ergeben den Charakter.
const SHAPES = {
  ferrari_296_gt3: {
    wb: 2.66, front: 2.38, rear: -2.18,
    deck: [[-2.18, 0.82], [-1.9, 0.92], [-1.3, 0.95], [-0.5, 0.9], [0.5, 0.86], [1.1, 0.8], [1.6, 0.72], [2.05, 0.6], [2.38, 0.42]],
    roof: [[-1.75, 0.9], [-1.1, 1.05], [-0.5, 1.17], [0.0, 1.19], [0.45, 1.1], [0.95, 0.9], [1.2, 0.79]],
    fender: [0.1, 0.12], lamp: 'slit', grille: [0.62, 0.16, 0.33], intake: 'mid', stripe: '#f4f4f4',
  },
  mercedes_amg_gt3_evo: {
    wb: 2.63, front: 2.42, rear: -2.32,
    deck: [[-2.32, 0.8], [-2.0, 0.93], [-1.3, 0.97], [-0.5, 0.94], [0.3, 0.93], [1.0, 0.9], [1.6, 0.84], [2.1, 0.74], [2.42, 0.5]],
    roof: [[-2.05, 0.9], [-1.5, 1.07], [-0.9, 1.21], [-0.45, 1.24], [0.0, 1.16], [0.45, 0.97], [0.65, 0.9]],
    fender: [0.07, 0.1], lamp: 'oval', grille: [0.5, 0.2, 0.62], bars: true, intake: 'gill', stripe: '#14161a',
  },
  amr_v8_vantage_gt3: {
    wb: 2.7, front: 2.32, rear: -2.18,
    deck: [[-2.18, 0.86], [-1.9, 0.95], [-1.3, 0.96], [-0.5, 0.93], [0.4, 0.91], [1.1, 0.87], [1.6, 0.8], [2.05, 0.68], [2.32, 0.46]],
    roof: [[-2.0, 0.93], [-1.4, 1.09], [-0.8, 1.21], [-0.3, 1.23], [0.15, 1.14], [0.6, 0.95], [0.8, 0.88]],
    fender: [0.08, 0.1], lamp: 'oval', grille: [0.66, 0.18, 0.52], intake: 'gill', stripe: '#c8e64a',
  },
  porsche_992_gt3_r: {
    wb: 2.51, front: 2.2, rear: -2.42,
    deck: [[-2.42, 0.72], [-2.1, 0.86], [-1.5, 0.93], [-0.6, 0.91], [0.4, 0.88], [1.0, 0.8], [1.5, 0.72], [1.9, 0.62], [2.2, 0.42]],
    roof: [[-2.3, 0.78], [-1.8, 0.96], [-1.1, 1.14], [-0.4, 1.25], [0.05, 1.25], [0.45, 1.13], [0.9, 0.88], [1.05, 0.79]],
    fender: [0.15, 0.1], lamp: 'round', grille: [0.62, 0.17, 0.32], intake: 'mid', stripe: '#f5d90a',
  },
  ford_mustang_gt3: {
    wb: 2.72, front: 2.38, rear: -2.4,
    deck: [[-2.4, 0.94], [-2.0, 1.0], [-1.3, 1.01], [-0.5, 0.98], [0.4, 0.97], [1.1, 0.94], [1.7, 0.88], [2.15, 0.79], [2.38, 0.58]],
    roof: [[-2.15, 0.98], [-1.6, 1.12], [-0.9, 1.28], [-0.35, 1.31], [0.1, 1.21], [0.55, 1.02], [0.75, 0.95]],
    fender: [0.05, 0.09], lamp: 'bars', grille: [0.6, 0.52, 0.72], intake: 'gill', stripe: '#f4f4f4',
  },
};

const R = 0.345; // Reifenradius
const ARCH = 0.405; // Radhaus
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
  const pos = [], idx = [];
  zs.forEach((z) => { for (let j = 0; j <= segs; j++) { const [x, y, dz = 0] = section(z, j / segs); pos.push(x, y, z + dz); } });
  const w = segs + 1;
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * w + j, b = a + 1, c = a + w, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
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
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vNo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal;');
    const decl = Object.keys(uniforms).map((k) => {
      const v = uniforms[k].value;
      return `uniform ${typeof v === 'number' ? 'float' : v.isColor || v.isVector3 ? 'vec3' : v.isVector2 ? 'vec2' : 'vec4'} ${k};`;
    }).join('\n');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec3 vNo;\n${decl}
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

const LAMPS = { // Umriss in der Frontansicht (ax, y)
  round: 'float lamp = length((vec2(ax,p.y)-vec2(.7,.66))*vec2(1.,.92))-.125; float drl = max(lamp, .004-min(abs(length(vec2(ax-.7,p.y-.66))-.085), min(length(vec2(ax-.7,p.y-.66))-.03, 1.)));',
  slit: 'vec2 q=vec2(ax-.7,p.y-.665-(ax-.7)*.22); float lamp = box(q,vec2(0.),vec2(.2,.05),.045); float drl = box(q,vec2(0.,.02),vec2(.18,.012),.01);',
  oval: 'vec2 q=vec2(ax-.72,p.y-.68-(ax-.72)*.18); float lamp = length(q*vec2(.55,1.35))-.1; float drl = max(lamp+.012, abs(q.y-.025)-.012);',
  bars: 'vec2 q=vec2(ax-.74,p.y-.72-(ax-.74)*.1); float lamp = box(q,vec2(0.),vec2(.17,.062),.03); float drl = max(lamp+.012, .012-min(abs(q.x+.08),min(abs(q.x),abs(q.x-.08)))-.02+.02); drl = max(lamp+.012, min(abs(q.x+.09),min(abs(q.x),abs(q.x-.09)))-.014);',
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
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.243, 0.011, 10, 64), mats.rim);
  lip.rotation.y = Math.PI / 2; lip.position.x = W / 2 - 0.012;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.236, 0.225, W * 0.9, 48, 1, true), mats.barrel);
  barrel.rotation.z = Math.PI / 2;
  spin.add(lip, barrel);
  // Zehn schlanke Doppelspeichen.
  const spokes = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.022, 0.03); shape.lineTo(-0.013, 0.24); shape.lineTo(0.013, 0.24); shape.lineTo(0.022, 0.03); shape.closePath();
  const sg = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 2 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(sg, mats.spoke);
    const h = new THREE.Group();
    m.rotation.y = Math.PI / 2; m.position.x = W / 2 - 0.05;
    h.add(m); h.rotation.x = (i / 10) * Math.PI * 2;
    spokes.add(h);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 24), mats.hub);
  hub.rotation.z = Math.PI / 2; hub.position.x = W / 2 - 0.02;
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

function textDecal(text, { w = 1024, h = 160, font = '700 112px Rajdhani, Inter, sans-serif', color = '#fff' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2, w - 20);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCar(carId, color) {
  const S = SHAPES[carId] ?? SHAPES.ferrari_296_gt3;
  const zf = S.wb / 2, zr = -S.wb / 2;
  const deckC = curve(S.deck), roofC = curve(S.roof);
  const [grW, grLo, grHi] = S.grille;
  const paint = new THREE.Color(color);
  const lights = { value: 0 }, brake = { value: 0 };

  // Halbe Breite in der Draufsicht: eingezogene Tueren, breite Kotfluegel, runde Nase.
  const halfW = (z) => {
    let w = 0.965 + 0.05 * bump(z, zf, 0.5) + 0.06 * bump(z, zr, 0.6) - 0.05 * bump(z, 0.1, 0.45);
    const nf = smooth(S.front - 0.75, S.front, z), nr = smooth(S.rear + 0.5, S.rear, z);
    return w * (1 - 0.2 * nf ** 2) * (1 - 0.07 * nr ** 2);
  };
  const bottom = (z) => 0.11 + 0.1 * smooth(S.rear + 0.6, S.rear, z);
  const topAt = (z, ax, w) => {
    const u = ax / w;
    const f = S.fender[0] * bump(z, zf, 0.42) * bump(u, 0.8, 0.26) + S.fender[1] * bump(z, zr, 0.5) * bump(u, 0.84, 0.24);
    return f - 0.03 * bump(z, zf + 0.1, 0.5) * (1 - smooth(0.2, 0.7, u));
  };
  // Nase und Heck in der Draufsicht runden.
  const plan = (z, x) => -0.3 * smooth(S.front - 0.5, S.front, z) * (Math.abs(x) / 0.95) ** 2.4
    + 0.14 * smooth(S.rear + 0.4, S.rear, z) * (Math.abs(x) / 0.95) ** 3;
  const bodySection = (z, t) => {
    const w = halfW(z), top = deckC(z), bot = bottom(z);
    const a = Math.PI * (2 * t - 0.5); // ab unten Mitte, Normalen nach aussen
    const yc = bot + (top - bot) * 0.5, hh = (top - bot) / 2;
    const cx = pw(Math.cos(a), 0.3), sy = pw(Math.sin(a), 0.42);
    const x = cx * w * (sy > 0 ? 1 - 0.05 * sy : 1 - 0.03 * -sy);
    let y = yc + sy * hh;
    if (sy > 0) y += topAt(z, Math.abs(x), w) * smooth(0, 0.9, sy) - 0.02 * (Math.abs(x) / w) ** 4;
    return [x, y, plan(z, x)];
  };

  const car = new THREE.Group();
  const chassis = new THREE.Group(); // nickt/wankt, die Raeder bleiben am Boden
  car.add(chassis);

  const bodyMat = paintByPosition(new THREE.MeshPhysicalMaterial({
    color: paint, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide,
  }), {
    uL: lights, uB: brake, uStripe: { value: new THREE.Color(S.stripe) }, uZ: { value: new THREE.Vector4(zf, zr, S.front, S.rear) },
  }, `
    // Radhaeuser ausschneiden
    for (int i=0;i<2;i++){ float zc = i==0?uZ.x:uZ.y; vec2 q = vec2(p.z-zc, p.y-${R.toFixed(3)});
      if (ax>.55 && (length(q)<${ARCH.toFixed(3)} || (abs(q.x)<${ARCH.toFixed(3)} && q.y<0.))) discard;
      float lip = on(abs(length(q)-${(ARCH + 0.008).toFixed(3)})-.009)*step(0.,q.y)*step(.6,ax); gMix=max(gMix,lip); gCol=mix(gCol,vec3(.012),lip); }
    float front = step(uZ.z-.75, p.z), back = step(p.z, uZ.w+.3);
    // Rennstreifen ueber Haube und Heck
    float st = on(abs(ax-.2)-.075)*step(.55,p.y)*(1.-front*step(p.y,${(grHi + 0.05).toFixed(2)}));
    gCol=mix(gCol,uStripe,st); gMix=max(gMix,st); gRough=mix(gRough,.3,st);
    // Farbkeil an der Flanke
    float wedge = step(.8,ax)*on(max(p.y-(.3+.13*smoothstep(-1.6,1.4,-p.z)), -(p.y-.2)));
    gCol=mix(gCol,uStripe,wedge); gMix=max(gMix,wedge); gRough=mix(gRough,.3,wedge);
    // Carbon unten
    float low = 1.-smoothstep(.195,.2,p.y); gCol=mix(gCol,vec3(.014),low); gMix=max(gMix,low); gRough=mix(gRough,.55,low);
    // Kuehlergrill
    float gr = on(box(vec2(ax,p.y), vec2(0.,${((grLo + grHi) / 2).toFixed(3)}), vec2(${grW.toFixed(2)},${((grHi - grLo) / 2).toFixed(3)}), .05))*front*step(.15,vNo.z);
    float mesh = ${S.bars ? 'step(.35,fract(p.x*13.+.5))*.5' : 'step(.8,fract(p.x*34.))*.12+step(.8,fract(p.y*34.))*.12'};
    gCol=mix(gCol,vec3(.006)+mesh*vec3(.35),gr); gMix=max(gMix,gr); gRough=mix(gRough,.4,gr);
    // seitliche Lufteinlaesse vorne
    float ca = on(box(vec2(ax,p.y), vec2(.78,.33), vec2(.11,.085), .03))*front*step(.15,vNo.z);
    gCol=mix(gCol,vec3(.006),ca); gMix=max(gMix,ca); gRough=mix(gRough,.6,ca);
    // Haubenentlueftung
    float hv = on(box(vec2(ax,p.z), vec2(.42,uZ.x-.12), vec2(.13,.2), .05))*step(.6,vNo.y);
    gCol=mix(gCol,vec3(.008)+.05*step(.55,fract(p.z*16.)),hv); gMix=max(gMix,hv); gRough=mix(gRough,.7,hv);
    // Fugen
    float seam = step(.7,ax)*step(.24,p.y)*step(p.y,.93)*max(on(abs(p.z-(.62-.12*p.y))-.0045), on(abs(p.z+.52-.1*p.y)-.0045));
    seam = max(seam, step(.6,vNo.y)*on(abs(p.z-uZ.z+.42)-.0045)*step(ax,.8));
    gCol=mix(gCol,vec3(.0),seam); gMix=max(gMix,seam*.85);
    // Lufteinlass hinter Tuer bzw. Kiemen hinter dem Vorderrad
    ${S.intake === 'mid'
    ? 'float si = on(box(vec2(p.z+p.y*.25,p.y), vec2(-.52,.66), vec2(.085,.13), .04))*step(.7,ax);'
    : 'float si = on(box(vec2(p.z-p.y*.2,p.y), vec2(.68,.52), vec2(.05,.16), .03))*step(.7,ax);'}
    gCol=mix(gCol,vec3(.004),si); gMix=max(gMix,si); gRough=mix(gRough,.7,si);
    // Scheinwerfer
    { ${LAMPS[S.lamp]} float f = step(uZ.z-.95,p.z)*step(.02,vNo.z+vNo.y*.3);
      float l = on(lamp)*f, d = on(drl)*f;
      gCol=mix(gCol,vec3(.03,.032,.036),l); gMix=max(gMix,l); gRough=mix(gRough,.12,l);
      gEmi += (vec3(.9,.95,1.)*d*3.2 + vec3(.9,.95,1.)*l*.35)*uL; }
    // Rueckleuchten
    { float t = on(box(vec2(ax,p.y), vec2(.62,.74), vec2(.26,.022), .02))*back*step(vNo.z,-.1);
      gCol=mix(gCol,vec3(.12,.0,.0),t); gMix=max(gMix,t); gEmi += vec3(1.,.03,.02)*t*(.5*uL+3.5*uB); }
  `);
  const zsBody = [...range(S.rear, S.rear + 0.3, 14), ...range(S.rear + 0.3, S.front - 0.5, 110).slice(1), ...range(S.front - 0.5, S.front, 26).slice(1)];
  const body = new THREE.Mesh(loft(zsBody, bodySection, 96), bodyMat);
  chassis.add(body);
  // Front- und Heckabschluss
  for (const [z, s] of [[S.front, 1], [S.rear, -1]]) {
    const cap = loft(range(0, 1, 16), (k, t) => {
      const [x0, y0] = bodySection(z, s > 0 ? t : 1 - t); const yc = (deckC(z) + bottom(z)) / 2;
      const x = x0 * (1 - k);
      return [x, yc + (y0 - yc) * (1 - k), z + plan(z, x) + s * 0.07 * Math.sqrt(1 - (1 - k) ** 2) - k];
    }, 96);
    chassis.add(new THREE.Mesh(cap, bodyMat));
  }

  // Kabine
  const [r0, r1] = [S.roof[0][0], S.roof.at(-1)[0]];
  const peak = Math.max(...S.roof.map((p) => p[1]));
  const zPeak = S.roof.find((p) => p[1] === peak)[0];
  const cabMat = paintByPosition(new THREE.MeshPhysicalMaterial({
    color: 0x05070a, metalness: 0.1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide,
  }), { uPaint: { value: paint }, uStripe: { value: new THREE.Color(S.stripe) } }, `
    float nx = abs(vNo.x);
    float roof = smoothstep(.70,.72,vNo.y)*(1.-smoothstep(${(zPeak + 0.2).toFixed(2)},${(zPeak + 0.205).toFixed(2)},p.z));
    float back = 1.-smoothstep(${(zPeak - 0.8).toFixed(2)},${(zPeak - 0.795).toFixed(2)}, p.z + (p.y-1.)*.6);
    float bp = on(abs(p.z+.42-.12*p.y)-.035)*step(.3,nx);
    float ap = on(abs(nx-.52)-.09)*step(${(zPeak + 0.1).toFixed(2)},p.z);
    float paintM = max(max(roof, back*step(.25,nx)), max(bp, ap));
    ${S.intake === 'mid' ? 'paintM = max(paintM, back);' : ''}
    float st = on(abs(ax-.2)-.075)*step(.6,vNo.y)*paintM;
    gCol = mix(uPaint, uStripe, st); gMix = paintM; gRough = .28;
    // Sonnenblende
    float sun = on(abs(p.y-${(peak - 0.115).toFixed(3)})-.04)*step(${zPeak.toFixed(2)},p.z)*(1.-step(.5,abs(vNo.x)));
    gCol = mix(gCol, vec3(.02), sun); gMix = max(gMix, sun); gRough = mix(gRough,.3,sun);
  `);
  const cab = loft(range(r0, r1, 90), (z, t) => {
    const d = deckC(z) - 0.1, h = roofC(z) - d;
    const a = Math.PI * (1 - t);
    const s = pw(Math.sin(a), 0.55), c = pw(Math.cos(a), 0.62);
    const k = smooth(0, 0.35, (z - r0) / (r1 - r0)) * (1 - 0.25 * smooth(0.6, 1, (z - r0) / (r1 - r0)));
    const base = 0.62 + 0.2 * k;
    const cowl = 1 - smooth(0.78, 1, (z - r0) / (r1 - r0)); // Scheibe laeuft unter die Haube
    return [-c * (base - 0.2 * k * s), d + h * s * cowl];
  }, 64);
  chassis.add(new THREE.Mesh(cab, cabMat));

  const carbon = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, metalness: 0.3, roughness: 0.42, clearcoat: 0.6 });
  const paintMat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.35, roughness: 0.32, clearcoat: 1 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); chassis.add(m); return m;
  };

  // Splitter, Schweller, Diffusor
  const sp = new THREE.Shape();
  const sw = 0.93, sz = S.front;
  sp.moveTo(-sw, 0); sp.lineTo(-sw, -0.42); sp.quadraticCurveTo(-0.72, -0.56, 0, -0.58); sp.quadraticCurveTo(0.72, -0.56, sw, -0.42); sp.lineTo(sw, 0); sp.closePath();
  add(new THREE.ExtrudeGeometry(sp, { depth: 0.022, bevelEnabled: false, curveSegments: 24 }), carbon, 0, 0.075, sz - 0.5, -Math.PI / 2);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.1, 0.05, S.wb - 0.86), carbon, s * 0.93, 0.12, 0);
    add(new THREE.BoxGeometry(0.09, 0.012, 0.3), carbon, s * 0.93, 0.36, sz - 0.4, 0.22, s * -0.3, 0); // Dive Planes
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
  const wingY = 1.24, wingZ = S.rear + 0.14, span = 1.82;
  const wg = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false, curveSegments: 16 });
  wg.translate(0, 0, -span / 2);
  add(wg, carbon, 0, wingY, wingZ, 0, -Math.PI / 2, 0).rotation.set(0, -Math.PI / 2, -0.1);
  for (const s of [-1, 1]) {
    const ep = new THREE.Shape();
    ep.moveTo(-0.2, -0.13); ep.lineTo(0.17, -0.13); ep.lineTo(0.2, 0.07); ep.lineTo(-0.2, 0.09); ep.closePath();
    add(new THREE.ExtrudeGeometry(ep, { depth: 0.014, bevelEnabled: false }), paintMat, s * (span / 2) + (s > 0 ? 0.014 : 0), wingY, wingZ, 0, -Math.PI / 2, 0);
    const neck = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.36, deckC(S.rear + 0.5) - 0.02, S.rear + 0.55), new THREE.Vector3(s * 0.36, wingY - 0.03, S.rear + 0.36),
      new THREE.Vector3(s * 0.36, wingY + 0.1, S.rear + 0.2), new THREE.Vector3(s * 0.36, wingY + 0.05, S.rear + 0.05)]);
    const ng = new THREE.TubeGeometry(neck, 24, 0.024, 8); chassis.add(new THREE.Mesh(ng, carbon));
  }

  // Spiegel
  const zw = 0.55 * r1 + 0.1;
  for (const s of [-1, 1]) {
    const m = add(new THREE.SphereGeometry(0.1, 24, 16), paintMat, s * 0.97, deckC(zw) + 0.12, zw); m.scale.set(1, 0.62, 0.7);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), carbon, s * 0.86, deckC(zw) + 0.06, zw, 0, 0, s * -1.05);
  }
  add(new THREE.CylinderGeometry(0.003, 0.005, 0.24, 6), carbon, 0, peak + 0.1, zPeak - 0.35, -0.25);

  // Beschriftung an den Tueren
  const tex = textDecal('CHRONOS MOTORSPORT');
  for (const s of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(1.0, 0.156, 24, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { // an die Tuerflaeche anschmiegen
      const z = 0.04 - s * p.getX(i), y = 0.56 + p.getY(i);
      let best = 0, near = 9;
      for (let t = 0.1; t < 0.45; t += 0.002) { const q = bodySection(z, t), d = Math.abs(q[1] - y); if (d < near) { near = d; best = Math.abs(q[0]); } }
      p.setXYZ(i, s * (best + 0.006), y, z);
    }
    geo.computeVertexNormals();
    chassis.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })));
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
    rim: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.25 }),
    barrel: new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.8, roughness: 0.5, side: THREE.DoubleSide }),
    spoke: new THREE.MeshStandardMaterial({ color: 0x565b63, metalness: 0.9, roughness: 0.32, transparent: true }),
    hub: new THREE.MeshStandardMaterial({ color: new THREE.Color(S.stripe), metalness: 0.4, roughness: 0.35 }),
    blur: new THREE.MeshStandardMaterial({ map: blurTexture(), metalness: 0.7, roughness: 0.4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    disc: new THREE.MeshStandardMaterial({ color: 0x3c3a3a, metalness: 0.7, roughness: 0.5, emissive: 0xff3300, emissiveIntensity: 0 }),
    caliper: new THREE.MeshStandardMaterial({ color: new THREE.Color(S.stripe), roughness: 0.4 }),
  };
  const spins = [];
  for (const z of [zf, zr]) for (const s of [-1, 1]) {
    const w = wheel(mats);
    w.group.position.set(s * 0.835, R, z);
    if (s < 0) w.group.rotation.y = Math.PI;
    car.add(w.group);
    spins.push([w.spin, s]);
  }

  return {
    object: car, chassis, zf, radius: R, front: S.front,
    lampPos: [0.7, S.lamp === 'bars' ? 0.72 : 0.67, S.front - 0.22],
    /** Raeder um den Winkel drehen (vorwaerts), Speichen je nach Tempo verwischen. */
    roll(angle, speed) {
      for (const [w, s] of spins) w.rotation.x += s * angle;
      const b = smooth(6, 26, speed);
      mats.spoke.opacity = 1 - 0.85 * b; mats.blur.opacity = 0.9 * b;
    },
    setLights(v) { lights.value = v; },
    setBrake(v) { brake.value = v; mats.disc.emissiveIntensity = v * 0.6; },
  };
}
