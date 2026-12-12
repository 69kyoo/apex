// =====================================================================
//  EXTRÉM NYEREMÉNY — teljes képernyős 3D ünneplés nagy nyereménynél
//  (és a titkos páncélszekrénynél). Fénysugarak, lökéshullám, érme-
//  robbanás és -eső (a Blenderben készült érme, vault.glb), felpörgő szám.
//  Kimagasló = ugyanaz, mint az élő kijelzőn (023_big_wins.sql):
//  legalább 10 000 coin nyereség, vagy 20×-os szorzó legalább 1 000 coinnal.
//  Kattintásra vagy Esc-re bezárul. Mozgáscsökkentésnél csak a felirat.
// =====================================================================
import { sfx, fmt } from './core.js';

const COIN_MODEL = 'assets/models/vault.glb?v=1';
const TITLES = { 1: 'NAGY NYEREMÉNY!', 2: 'MEGA NYEREMÉNY!', 3: 'LEGENDÁS NYEREMÉNY!' };

/** 0 = nem kimagasló, 1 = nagy, 2 = mega, 3 = legendás */
export function bigTier(payout = 0, bet = 0) {
  const p = payout - bet, m = bet > 0 ? payout / bet : 0;
  if (!(p >= 10000 || (m >= 20 && p >= 1000))) return 0;
  return p >= 1e6 || m >= 1000 ? 3 : p >= 1e5 || m >= 100 ? 2 : 1;
}
/** kör eredményéből: ha kimagasló, ünnepel */
export function maybeBigWin(res) {
  const t = bigTier(res?.payout, res?.bet);
  return t ? extremeWin({ amount: res.payout, tier: t }) : Promise.resolve();
}

let active = null, kit = null;
function loadKit() {
  kit ??= (async () => {
    const [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/environments/RoomEnvironment.js')]);
    let coin = null;
    try { coin = (await new GLTFLoader().loadAsync(COIN_MODEL)).scene.getObjectByName('Coin'); } catch {}
    return { THREE, RoomEnvironment, coin };
  })();
  kit.catch(() => { kit = null; });
  return kit;
}

export function extremeWin({ amount, tier = 1, secret = false }) {
  if (active) return active;
  active = play({ amount, tier: secret ? 3 : tier, secret }).finally(() => { active = null; });
  return active;
}

async function play({ amount, tier, secret }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = `xw xw-t${tier}${secret ? ' xw-secret' : ''}`;
  el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', secret ? 'Titkos páncélszekrény' : TITLES[tier]);
  el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="xw-flash"></div>
    <div class="xw-txt">
      ${secret ? '<span class="xw-kick">Megtaláltad Seszták bácsi</span>' : ''}
      <b class="xw-title">${secret ? 'TITKOS PÁNCÉLSZEKRÉNYÉT!' : TITLES[tier]}</b>
      <div class="xw-num">+0</div><span class="xw-sub">coin ${secret ? 'jóváírva. Senkinek egy szót se.' : 'a tiéd'}</span>
    </div>
    <button type="button" class="xw-skip">Tovább</button>`;
  document.body.append(el);
  const num = el.querySelector('.xw-num');
  const dur = secret ? 8.5 : [0, 4.6, 5.6, 6.8][tier], countDur = secret ? 4.6 : [0, 2.2, 3, 3.8][tier];

  let closeRes, closed = false, cleanup = null;
  const done = new Promise(r => (closeRes = r));
  const t0 = performance.now();
  const close = () => {
    if (closed) return; closed = true;
    num.textContent = '+' + fmt(amount);
    el.classList.add('out'); setTimeout(() => { el.remove(); cleanup?.(); closeRes(); }, 480);
    removeEventListener('keydown', onKey, true);
  };
  const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  el.addEventListener('click', () => { if (performance.now() - t0 > 700) close(); });
  el.querySelector('.xw-skip').focus({ preventScroll: true });
  sfx.boom(); sfx.big();

  // felpörgő szám (a hanggal együtt)
  let lastTick = 0;
  const count = () => {
    if (closed) return;
    const now = performance.now();   // a rAF-időbélyeg lehet t0 előtti is → negatív szám villanna fel
    const k = Math.min(1, Math.max(0, (now - t0) / 1000 / countDur)), e = 1 - Math.pow(1 - k, 3);
    num.textContent = '+' + fmt(Math.floor(amount * e));
    if (k < 1 && now - lastTick > 70) { lastTick = now; sfx.tick(.8 + e * .9); }
    if (k >= 1 && !num.dataset.done) { num.dataset.done = 1; el.classList.add('landed'); sfx.win(); setTimeout(() => !closed && sfx.big(), 160); }
    if (k < 1 || !num.dataset.done) requestAnimationFrame(count);
  };
  if (calm) { num.textContent = '+' + fmt(amount); setTimeout(close, 2600); return done; }
  requestAnimationFrame(count);
  setTimeout(close, dur * 1000);

  // ---- 3D réteg
  let K;
  try { K = await loadKit(); } catch { return done; }
  if (closed) return done;
  const { THREE, RoomEnvironment } = K;
  const canvas = el.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return done; }
  const small = innerWidth < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture; room.dispose();
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 200); camera.position.set(0, 0, 14);
  scene.add(new THREE.DirectionalLight(0xfff0d0, 2.4).translateX(3).translateY(5).translateZ(8));
  const warm = new THREE.PointLight(0xffb347, 60, 30); warm.position.set(0, 0, 4); scene.add(warm);

  // fénysugarak (forgó csíkok a középpont körül)
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(secret ? 0xffd34d : tier > 2 ? 0xff9de0 : 0xffc93c) }, uN: { value: secret ? 18 : 14 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT, uA, uN; uniform vec3 uC;
      void main(){ vec2 p = vUv - .5; float r = length(p), a = atan(p.y, p.x);
        float s = smoothstep(.15, .9, sin(a * uN + uT * 1.4) * .5 + .5) * .75 + smoothstep(.3, 1., sin(a * uN * .5 - uT * .9) * .5 + .5) * .45;
        float f = (1. - smoothstep(.0, .5, r)) * smoothstep(.0, .06, r);
        float core = (1. - smoothstep(.0, .16, r)) * .9;
        gl_FragColor = vec4(uC * (s * f + core), (s * f * .8 + core) * uA); }`,
  });
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), rayMat); rays.position.z = -6; scene.add(rays);
  // lökéshullám-gyűrűk
  const rings = [0, .35, secret ? .8 : 9].map(delay => {
    const m = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 96), new THREE.MeshBasicMaterial({ color: 0xffe39a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData.delay = delay; scene.add(m); return m;
  });
  // szikrák
  const SP = small ? 260 : 520, spGeo = new THREE.BufferGeometry(), spPos = new Float32Array(SP * 3), spVel = new Float32Array(SP * 3), spLife = new Float32Array(SP);
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,225,140,.9)'); gr.addColorStop(1, 'rgba(255,180,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ size: .32, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(sparks);
  const sparkBurst = (n, spd) => { for (let i = 0, made = 0; i < SP && made < n; i++) { if (spLife[i] > 0) continue; made++; spLife[i] = .8 + Math.random() * .9; spPos.set([0, 0, 0], i * 3); const a = Math.random() * 6.283, z = (Math.random() - .5) * 2, s = spd * (.4 + Math.random()); spVel.set([Math.cos(a) * s, Math.sin(a) * s, z * s * .4], i * 3); } };

  // érmék
  const coinGeo = K.coin?.geometry || new THREE.CylinderGeometry(.5, .5, .09, 40).rotateX(Math.PI / 2);
  const coinMat = K.coin?.material || new THREE.MeshStandardMaterial({ color: 0xffc93c, metalness: 1, roughness: .25 });
  const N = Math.round((secret ? 520 : [0, 160, 260, 400][tier]) * (small ? .55 : 1));
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, N); coins.frustumCulled = false; scene.add(coins);
  const cs = Array.from({ length: N }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N; i++) coins.setMatrixAt(i, zero);
  const coinScale = K.coin ? 1.35 : 1;
  let view = { w: 10, h: 10 };
  function launch(c, kind) {
    c.on = true; c.s = coinScale * (.75 + Math.random() * .6);
    c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    c.w.set((Math.random() - .5) * 16, (Math.random() - .5) * 16, (Math.random() - .5) * 16);
    if (kind === 'burst') { const a = Math.random() * 6.283, s = 9 + Math.random() * 15; c.p.set(0, 0, 1); c.v.set(Math.cos(a) * s, Math.sin(a) * s + 4, (Math.random() - .2) * 10); }
    else if (kind === 'fountain') { const side = Math.random() < .5 ? -1 : 1; c.p.set(side * view.w * (.25 + Math.random() * .25), -view.h / 2 - 1, (Math.random() - .5) * 4); c.v.set(-side * (2 + Math.random() * 5), 15 + Math.random() * 9, (Math.random() - .5) * 4); }
    else { c.p.set((Math.random() - .5) * view.w * 1.1, view.h / 2 + 1 + Math.random() * 4, (Math.random() - .5) * 6 - 1); c.v.set((Math.random() - .5) * 2, -3 - Math.random() * 4, 0); }
  }
  const fire = (n, kind) => { let made = 0; for (const c of cs) { if (made >= n) break; if (!c.on) { launch(c, kind); made++; } } };

  function size() {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w / h < .8 ? 64 : 50; camera.updateProjectionMatrix();
    view.h = 2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.z; view.w = view.h * camera.aspect;
  }
  size(); addEventListener('resize', size);

  let raf = 0, last = performance.now(), T = 0, nextRain = 0, shook = false;
  const beats = secret ? [0, .9, 1.8, 2.7, 3.6, countDur] : tier >= 2 ? [0, 1.1, countDur] : [0, countDur];
  const fired = new Set();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(Math.max((now - last) / 1000, 0), .05); last = now; T += dt;
    // ütemek: robbanás + szikra + rázás
    beats.forEach((b, i) => { if (T >= b && !fired.has(i)) { fired.add(i); fire(Math.round(N * (i ? .3 : .45)), 'burst'); sparkBurst(small ? 90 : 180, 12); if (i) { sfx.boom(); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } } });
    if (!shook) { shook = true; el.classList.add('shake'); }
    if (T < countDur + .6) { if (T > .25) fire(small ? 1 : 2, 'fountain'); }
    if (T > .6 && T > nextRain) { nextRain = T + (secret ? .015 : .03); fire(1, 'rain'); }
    // sugarak és gyűrűk
    rayMat.uniforms.uT.value = T; rayMat.uniforms.uA.value = Math.min(1, T * 2.2) * (closed ? 0 : 1);
    rays.rotation.z += dt * .12; rays.scale.setScalar(1 + Math.sin(T * 2.4) * .04 + (el.classList.contains('landed') ? .08 : 0));
    rings.forEach(r => { const t = T - r.userData.delay; if (t < 0 || t > 1.4) { r.material.opacity = 0; return; } r.scale.setScalar(.5 + t * 16); r.material.opacity = (1 - t / 1.4) * .9; });
    warm.intensity = 40 + Math.sin(T * 9) * 12;
    // szikrák
    for (let i = 0; i < SP; i++) {
      if (spLife[i] <= 0) { spPos[i * 3 + 2] = 999; continue; }
      spLife[i] -= dt; const j = i * 3;
      spVel[j + 1] -= 6 * dt; spVel[j] *= .985; spVel[j + 1] *= .985;
      spPos[j] += spVel[j] * dt; spPos[j + 1] += spVel[j + 1] * dt; spPos[j + 2] += spVel[j + 2] * dt;
    }
    spGeo.attributes.position.needsUpdate = true;
    // érmék fizikája
    for (let i = 0; i < N; i++) {
      const c = cs[i]; if (!c.on) continue;
      c.v.y -= 16 * dt; c.v.multiplyScalar(1 - dt * .35);
      c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      if (c.p.y < -view.h / 2 - 2.5 && c.v.y < 0) { c.on = false; coins.setMatrixAt(i, zero); continue; }
      q.setFromEuler(c.r); coins.setMatrixAt(i, m4.compose(c.p, q, sv.setScalar(c.s)));
    }
    coins.instanceMatrix.needsUpdate = true;
    // enyhe kamera-rázkódás az elején
    const sh = Math.max(0, .5 - T) * 2 + (el.classList.contains('landed') && T < countDur + .35 ? .5 : 0);
    camera.position.x = (Math.random() - .5) * .25 * sh; camera.position.y = (Math.random() - .5) * .25 * sh;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  cleanup = () => {
    cancelAnimationFrame(raf); removeEventListener('resize', size);
    renderer.dispose(); pmrem.dispose(); scene.environment?.dispose(); dot.dispose();
    rayMat.dispose(); spGeo.dispose(); rings.forEach(r => { r.geometry.dispose(); r.material.dispose(); });
    if (!K.coin) { coinGeo.dispose(); coinMat.dispose(); }
  };
  if (closed) cleanup();
  return done;
}
