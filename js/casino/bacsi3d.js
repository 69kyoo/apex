// =====================================================================
//  SESZTÁK BÁCSI 3D — a Blenderben modellezett házigazda
//  (assets/models/bacsi.glb, forrás: tools/blender/bacsi.py).
//  A csuklókat név szerint mozgatjuk: légzés, pislogás, szem- és
//  fejkövetés a kurzorral, a száj a hang hangerejére nyílik (voice.level()),
//  hangulatok: idle · smug (kezét dörzsöli) · shock (remeg, izzad) ·
//  cheer (ugrál, karját emeli) · sleep (bóbiskol).
//  WebGL nélkül vagy csökkentett mozgásnál null → marad a 2D-s rajz.
// =====================================================================
import * as voice from './voice.js?v=1';

const MODEL = 'assets/models/bacsi.glb?v=1';
let shared = null;
function load() {
  shared ??= (async () => {
    const [THREE, { GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }] = await Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/environments/RoomEnvironment.js')]);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL);
    return { THREE, gltf, RoomEnvironment };
  })();
  shared.catch(() => { shared = null; });
  return shared;
}
export const can3d = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('still')) return false;
  const c = document.createElement('canvas');
  return !!(c.getContext('webgl2') || c.getContext('webgl'));
};
export const preload = () => (can3d() ? load().catch(() => null) : null);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/**
 * @param {HTMLElement} host – ebbe kerül a vászon (kitölti)
 * @param {{framing?:'full'|'bust', getMood?:()=>string, isTalking?:()=>boolean}} o
 */
export async function mountBacsi3D(host, { framing = 'full', getMood = () => 'idle', isTalking = () => false } = {}) {
  if (!can3d()) return null;
  let THREE, gltf, RoomEnvironment;
  try { ({ THREE, gltf, RoomEnvironment } = await load()); } catch (e) { console.warn('bacsi3d', e); return null; }
  if (!host.isConnected) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'bc3d'; canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch (e) { canvas.remove(); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture; room.dispose(); pmrem.dispose();
  scene.environmentIntensity = .55;
  const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(-1.2, 2.2, 2.4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc860, 1.6); rim.position.set(1.6, 1.2, -1.4); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xff4a6a, .9); rim2.position.set(-1.8, .6, -1.2); scene.add(rim2);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a0a18, .5));

  const cam = new THREE.PerspectiveCamera(20, 1, .1, 20);
  const look = framing === 'bust' ? new THREE.Vector3(0, .68, 0) : new THREE.Vector3(0, .54, 0);
  const dist = framing === 'bust' ? 2.25 : 3.45;
  cam.position.set(0, look.y + .06, dist); cam.lookAt(look);

  const fig = gltf.scene.clone(true);
  scene.add(fig);
  const N = n => fig.getObjectByName(n);
  const J = {};
  for (const n of ['Root', 'Body', 'Head', 'Jaw', 'LidL', 'LidR', 'PupilL', 'PupilR', 'BrowL', 'BrowR', 'ArmL', 'ArmR', 'Cap', 'Cigar', 'Ember', 'Sweat']) {
    const o = N(n); if (!o) continue;
    J[n] = o; o.userData.p0 = o.position.clone(); o.userData.r0 = o.rotation.clone(); o.userData.s0 = o.scale.clone();
  }
  if (J.Sweat) J.Sweat.visible = false;
  fig.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material?.map) o.material.map.anisotropy = 4; } });
  const ember = J.Ember?.children[0]?.material;

  // ---- méret
  let W = 0, H = 0;
  const resize = () => {
    const r = host.getBoundingClientRect(); const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === W && h === H) return; W = w; H = h;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // keskeny dobozban a teljes alak is beférjen
    cam.fov = framing === 'bust' ? 20 : clamp(20 / Math.min(1, cam.aspect / .82), 20, 30);
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  // ---- kurzorkövetés
  let px = 0, py = 0;
  const mv = e => {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height * .32;
    px = clamp((e.clientX - cx) / (innerWidth * .45), -1, 1); py = clamp((e.clientY - cy) / (innerHeight * .45), -1, 1);
  };
  addEventListener('pointermove', mv, { passive: true });

  // ---- láthatóság: ha nem látszik, nem rajzolunk
  let visible = true;
  const io = new IntersectionObserver(es => { visible = es[0]?.isIntersecting ?? true; }); io.observe(host);

  // ---- állapot
  const st = { yaw: 0, pitch: 0, jaw: 0, lid: .45, blinkT: 1.5, blink: 0, brow: 0, armUp: 0, rub: 0, shake: 0, jump: 0, sleep: 0, sweatY: 0, poke: 0 };
  let last = performance.now(), raf = 0, alive = true, t = 0;
  const frame = now => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden || !W) return;
    t += dt;
    const mood = getMood();
    const sleep = mood === 'sleep' ? 1 : 0, shock = mood === 'shock' ? 1 : 0, cheer = mood === 'cheer' ? 1 : 0, smug = mood === 'smug' ? 1 : 0;
    st.sleep = damp(st.sleep, sleep, 2.5, dt);

    // száj: valódi hang → hangerő; csak buborék (némítva) → kitalált csacsogás
    let open = voice.level();
    if (!open && isTalking()) open = Math.max(0, Math.sin(t * 17) * .5 + Math.sin(t * 7.3) * .35) * .8;
    if (shock && !open) open = .35;
    st.jaw = damp(st.jaw, open, 22, dt);

    // pislogás
    st.blinkT -= dt;
    if (st.blinkT <= 0) { st.blink = 1; st.blinkT = 2.2 + Math.random() * 3.5; }
    st.blink = Math.max(0, st.blink - dt * 7);
    const lidOpen = shock ? .12 : smug ? .95 : cheer ? .3 : .45;
    st.lid = damp(st.lid, sleep ? 2.15 : lidOpen, 10, dt);
    const lid = Math.max(st.lid, st.blink > 0 ? .45 + (2.15 - .45) * Math.sin(st.blink * Math.PI) : 0);
    st.brow = damp(st.brow, shock ? .022 : smug ? -.008 : cheer ? .012 : sleep ? -.01 : 0, 8, dt);
    st.armUp = damp(st.armUp, cheer ? 1 : shock ? .35 : 0, 6, dt);
    st.rub = damp(st.rub, smug ? 1 : 0, 6, dt);
    st.shake = damp(st.shake, shock, 10, dt);
    st.jump = damp(st.jump, cheer, 6, dt);
    st.poke = Math.max(0, st.poke - dt * 2.2);

    // fej: követi a kurzort (alváskor lebukik)
    st.yaw = damp(st.yaw, px * .45 * (1 - st.sleep), 5, dt);
    st.pitch = damp(st.pitch, py * .22 * (1 - st.sleep) + st.sleep * .32, 5, dt);
    const breathe = Math.sin(t * (sleep ? 1.4 : 2.1));

    if (J.Root) {
      const r = J.Root;
      r.position.y = r.userData.p0.y + Math.abs(Math.sin(t * 9)) * .07 * st.jump + Math.sin(st.poke * Math.PI) * .04;
      r.position.x = r.userData.p0.x + Math.sin(t * 60) * .006 * st.shake;
      r.rotation.z = Math.sin(t * .9) * .025 + Math.sin(t * 9) * .05 * st.jump - Math.sin(st.poke * Math.PI * 2) * .08;
      r.rotation.y = st.yaw * .25;
    }
    if (J.Body) J.Body.scale.set(1 + breathe * .006, 1 + breathe * .012, 1 + breathe * .01);
    if (J.Head) {
      const h = J.Head, r0 = h.userData.r0;
      h.rotation.set(r0.x + st.pitch, r0.y + st.yaw * .75, r0.z + st.sleep * .16 + Math.sin(t * 1.3) * .02 + Math.sin(t * 22) * .03 * st.shake);
    }
    if (J.Jaw) J.Jaw.rotation.x = J.Jaw.userData.r0.x + st.jaw * .42;
    for (const s of ['L', 'R']) {
      const l = J['Lid' + s]; if (l) l.scale.y = lid;
      const p = J['Pupil' + s]; if (p) { p.position.x = p.userData.p0.x + st.yaw * .012 / .45; p.position.y = p.userData.p0.y - st.pitch * .01 / .22; p.scale.setScalar(shock ? .7 : 1); }
      const b = J['Brow' + s]; if (b) { b.position.y = b.userData.p0.y + st.brow; b.rotation.z = b.userData.r0.z + (s === 'L' ? 1 : -1) * (smug ? -.18 : shock ? .2 : 0); }
    }
    // karok: dörzsölés (smug), emelés (cheer), csüngés (sleep)
    for (const [n, sg] of [['ArmL', 1], ['ArmR', -1]]) {
      const a = J[n]; if (!a) continue; const r0 = a.userData.r0;
      const rub = Math.sin(t * 16 + (sg > 0 ? 0 : Math.PI)) * .14 * st.rub;
      a.rotation.set(r0.x + rub * .6 - st.armUp * .6 + breathe * .02, r0.y + rub * sg * .5, r0.z + sg * (st.armUp * 1.05 + Math.sin(t * 9) * .15 * st.jump - st.sleep * .08));
    }
    if (J.Cap) J.Cap.position.y = J.Cap.userData.p0.y + Math.max(0, Math.sin(t * 9 - .4)) * .035 * st.jump + .02 * st.shake;
    if (J.Cigar) J.Cigar.rotation.x = J.Cigar.userData.r0.x - st.jaw * .25 + st.shake * .35 + Math.sin(t * 1.7) * .03;
    if (ember) ember.emissiveIntensity = 4 + Math.sin(t * 3.1) * 1.8 + Math.sin(t * 7.7) * .8 - st.sleep * 2;
    if (J.Sweat) {
      J.Sweat.visible = st.shake > .3;
      st.sweatY = (st.sweatY + dt * .09) % .12;
      J.Sweat.position.y = J.Sweat.userData.p0.y - st.sweatY;
    }
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(frame);

  return {
    canvas,
    poke() { st.poke = 1; },
    destroy() {
      if (!alive) return; alive = false;
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', mv);
      // a geometria és az anyagok a közös (gyorsítótárazott) modellé: nem dobjuk el
      scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove();
    },
  };
}
