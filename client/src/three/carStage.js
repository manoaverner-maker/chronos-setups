// Buehne fuer das 3D-Auto: Studiolicht, spiegelnder Boden, Kamerafahrt und Fahrzustand.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { createCar } from './gt3Car.js';

// Werkstatt-Umgebung "Autoshop 01" von Oliksiy Yakovlyev, Poly Haven, CC0 — verkleinert, Boden abgedunkelt.
const ENV_URL = new URL('./autoshop.hdr', import.meta.url).href;

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const INTRO = { light: 0.35, turn: 0.95, turnEnd: 3.3 };

async function loadEnv(renderer) {
  const hdr = await new RGBELoader().loadAsync(ENV_URL).catch(() => null);
  if (!hdr) return studioEnv(renderer);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromEquirectangular(hdr).texture;
  pm.dispose(); hdr.dispose();
  return t;
}

// Ersatz ohne Netz: Lichtbaender.
function studioEnv(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x06070a);
  const strip = (w, h, x, y, z, k, c = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0.5, 0); s.add(m);
  };
  strip(9, 1.1, 0, 6, 0, 6); strip(9, 0.5, 0, 5, 3.5, 4); strip(9, 0.5, 0, 5, -3.5, 3);
  strip(10, 0.35, 0, 2.6, 8, 3); strip(1.2, 4, -8, 2.5, 3, 4, 0xbfd6ff); strip(1.2, 4, 8, 2.5, 3, 4, 0xffe6c4);
  strip(10, 0.4, 0, 2.2, -8, 3);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(225,238,255,.5)'); g.addColorStop(0.5, 'rgba(190,215,255,.1)'); g.addColorStop(1, 'rgba(190,215,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export async function createStage(canvas, { carId, color, still = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  scene.environment = await loadEnv(renderer);
  scene.environmentIntensity = 0.62;
  const cam = new THREE.PerspectiveCamera(15, 2, 0.1, 80);
  const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(3, 6, 6); scene.add(key);

  const car = createCar(carId, color);
  const rig = new THREE.Group(); // dreht Auto + Fahrbahnstreifen gemeinsam
  rig.add(car.object); scene.add(rig);

  // Spiegelung: dasselbe Auto an y=0 gekippt, darunter ein fast deckender Boden.
  const mirror = new THREE.Group(); mirror.scale.y = -1; scene.add(mirror);
  const mirrored = createCar(carId, color, { simple: true }); mirror.add(mirrored.object);
  const floorMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: 'varying vec3 w; void main(){ float r = length(w.xz*vec2(.8,1.)); gl_FragColor = vec4(mix(vec3(.105,.115,.14),vec3(.03,.036,.048),smoothstep(.2,3.4,r)), mix(.84,.97,smoothstep(.5,2.6,r))*(1.-smoothstep(2.2,5.2,r))); }',
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 64), floorMat); floor.rotation.x = -Math.PI / 2; floor.renderOrder = 1; scene.add(floor);
  // Kontaktschatten
  const shC = document.createElement('canvas'); shC.width = 128; shC.height = 256;
  { const x = shC.getContext('2d'); x.filter = 'blur(14px)'; x.fillStyle = 'rgba(0,0,0,.95)'; x.fillRect(28, 30, 72, 196); }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 6.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; shadow.renderOrder = 2; rig.add(shadow);

  // Lichtstreifen auf der Fahrbahn, laufen gegen die Fahrtrichtung.
  const N = 34, streaks = [];
  const stMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), stMat, N);
  inst.renderOrder = 3; inst.frustumCulled = false; rig.add(inst);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < N; i++) { const side = rnd() < 0.5 ? -1 : 1; streaks.push({ x: side * (1.15 + rnd() * 2.2), z: rnd() * 12 - 6, l: 0.5 + rnd(), w: 0.008 + rnd() * 0.014 }); }

  const glowT = glowTexture(), glows = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    g.position.set(s * car.lampPos[0], car.lampPos[1], car.lampPos[2] + 0.06); car.chassis.add(g); glows.push(g);
  }

  let w = 0, h = 0, pitch = 0, brake = 0;
  function resize() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch || (cw === w && ch === h)) return;
    w = cw; h = ch;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  }

  const M = new THREE.Matrix4();
  /** t = Sekunden seit Start, dt = Schritt, drive = { v (m/s), a (m/s²) } aus der Rundenfahrt. */
  function frame(t, dt, drive) {
    resize();
    if (!w) return;
    const k = still ? 1 : ease(clamp01((t - INTRO.turn) / (INTRO.turnEnd - INTRO.turn)));
    const yaw = (k * Math.PI) / 2 - 0.1 * k + (still ? 0 : 0.035 * Math.sin(t * 0.45) * k);
    rig.rotation.y = yaw; mirror.rotation.y = yaw;

    // Abstand so waehlen, dass das Auto in jeder Lage den Rahmen fuellt: vorne schmal, seitlich lang.
    const halfV = Math.tan((cam.fov * Math.PI) / 360);
    const needW = 1.25 + (2.62 - 1.25) * Math.sin((k * Math.PI) / 2);
    const dist = Math.max(needW / (halfV * cam.aspect), 0.92 / halfV) + 1.0 + 1.0 * (1 - k);
    cam.position.set(0, 0.95 + 0.25 * k, dist);
    cam.lookAt(0, 0.62, 0);

    const v = still ? 0 : drive.v * clamp01((t - INTRO.turn) / 1.6);
    const a = still ? 0 : drive.a * k;
    for (const c of [car, mirrored]) c.roll((v / c.radius) * dt * 0.42, v); // 0.42: sonst flimmern die Speichen rueckwaerts
    pitch += (THREE.MathUtils.clamp(a * -0.0011, -0.011, 0.016) - pitch) * Math.min(1, dt * 6);
    brake += ((a < -4 ? 1 : 0) - brake) * Math.min(1, dt * 12);
    // Zweimal kurz aufblenden, dann Dauerlicht.
    const on = still ? 1 : t < INTRO.light ? 0 : t < INTRO.light + 0.1 ? 1 : t < INTRO.light + 0.2 ? 0.15 : 1;
    for (const c of [car, mirrored]) {
      c.chassis.rotation.x = pitch; c.chassis.position.y = Math.sin(t * 31) * 0.0011 * Math.min(1, v / 40);
      c.setLights(on); c.setBrake(brake);
    }
    const face = Math.max(0, Math.cos(yaw));
    for (const g of glows) { g.material.opacity = on * (0.08 + 0.42 * face); g.scale.setScalar(0.3 + 0.55 * face); }

    stMat.opacity = 0.5 * clamp01(v / 60) * k;
    streaks.forEach((s, i) => {
      s.z -= v * dt * 0.35; if (s.z < -6) s.z += 12;
      const len = s.l * (0.3 + v / 28), fade = Math.max(0, 1 - Math.abs(s.z) / 6);
      M.makeScale(s.w * fade, 1, len); M.setPosition(s.x, 0.012, s.z); inst.setMatrixAt(i, M);
    });
    inst.instanceMatrix.needsUpdate = true;
    renderer.render(scene, cam);
  }

  function dispose() {
    scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } });
    scene.environment?.dispose();
    renderer.dispose();
  }
  return { frame, dispose };
}
