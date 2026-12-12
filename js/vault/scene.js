// =====================================================================
//  ADMIN VAULT — 3D részecske-világ (Three.js, WebGL)
//  A kaszinó „világa” egy lassan forgó, részecskékből álló holografikus mag.
//  Az aktív játékosok fénypontként keringenek körülötte, minden lejátszott
//  kör egy fénycsóva a mag felé (zöld = nyerés, vörös = vesztés), a hibák
//  vörösre színezik a teret. Gyengébb gépen / effekt nélkül 2D tartalék fut.
// =====================================================================
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

function glowTexture(THREE, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color); gr.addColorStop(.25, color); gr.addColorStop(.5, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function createScene(canvas, { quality = 1 } = {}) {
  const qs = new URLSearchParams(location.search);
  // ?gl=1 → mindenképp 3D, ?gl=0 → mindenképp a könnyű 2D változat
  const lowEnd = qs.get('gl') === '0' || (!qs.has('gl') && ((navigator.hardwareConcurrency || 4) <= 2 || matchMedia('(prefers-reduced-motion: reduce)').matches));
  let THREE;
  try {
    if (lowEnd || quality <= 0) throw new Error('lowend');
    const probe = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!probe) throw new Error('nowebgl');
    THREE = await import(THREE_URL);
  } catch { return fallback2D(canvas); }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality > .7, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(quality > .7 ? 1.6 : 1, devicePixelRatio || 1));
  renderer.setClearColor(0x02040a, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x02040a, 0.045);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  camera.position.set(0, 3.2, 13);

  const tex = glowTexture(THREE);
  const world = new THREE.Group(); scene.add(world);

  // ---- mag: gömbfelszín részecskéi (Fibonacci-gömb), finom hullámzással a shaderben
  const N = Math.round(2600 * quality);
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * Math.PI * (3 - Math.sqrt(5));
    const R = 3.1 + (Math.random() - .5) * .08;
    pos.set([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R], i * 3); seed[i] = Math.random();
  }
  const coreGeo = new THREE.BufferGeometry();
  coreGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  coreGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const coreMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uTex: { value: tex }, uAlert: { value: 0 }, uPulse: { value: 0 }, uScale: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float seed; uniform float uTime; uniform float uPulse; uniform float uScale; varying float vS; varying float vY;
      void main(){ vec3 p = position; float w = sin(p.y*2.2 + uTime*1.3 + seed*6.28)*0.06 + uPulse*0.25*sin(seed*20.0+uTime*8.0);
        p += normalize(p)*w; vS = seed; vY = p.y;
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = (3.6 + seed*3.4 + uPulse*3.0) * uScale * (12.0 / -mv.z); }`,
    fragmentShader: `uniform sampler2D uTex; uniform float uAlert; uniform float uTime; varying float vS; varying float vY;
      void main(){ vec4 t = texture2D(uTex, gl_PointCoord); vec3 a = mix(vec3(0.0,1.0,0.82), vec3(0.45,0.35,1.0), smoothstep(-3.0,3.0,vY));
        vec3 c = mix(a, vec3(1.0,0.12,0.2), uAlert); float tw = 0.55 + 0.45*sin(uTime*2.0 + vS*30.0);
        gl_FragColor = vec4(c, t.a * (0.35 + 0.65*tw)); }`,
  });
  const core = new THREE.Points(coreGeo, coreMat); world.add(core);

  // ---- holografikus gyűrűk
  const ringMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(4.6, .012, 6, 160), ringMat(0x00ffd0)); ring1.rotation.x = Math.PI / 2.3; world.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(5.4, .01, 6, 160), ringMat(0x7c5cff)); ring2.rotation.x = Math.PI / 1.8; ring2.rotation.y = .5; world.add(ring2);
  const ring3 = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.65, 120), ringMat(0x00ffd0)); ring3.rotation.x = -Math.PI / 2; ring3.position.y = -3.6; world.add(ring3);

  // ---- digitális por (háttér)
  const D = Math.round(1800 * quality), dpos = new Float32Array(D * 3);
  for (let i = 0; i < D; i++) dpos.set([(Math.random() - .5) * 70, (Math.random() - .5) * 40, (Math.random() - .5) * 70], i * 3);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dpos, 3)),
    new THREE.PointsMaterial({ size: .16, map: tex, color: 0x5de9ff, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // ---- rácspadló
  const grid = new THREE.GridHelper(80, 80, 0x00ffd0, 0x0a3a40);
  grid.position.y = -5.2; grid.material.transparent = true; grid.material.opacity = .22; scene.add(grid);

  // ---- játékos-csomópontok és kör-csóvák
  const nodeMat = new THREE.SpriteMaterial({ map: tex, color: 0x9ffff0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const nodes = new Map();
  const streams = [];
  const winMat = new THREE.SpriteMaterial({ map: tex, color: 0x3dff9a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const loseMat = new THREE.SpriteMaterial({ map: tex, color: 0xff3b5c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const orbitPos = (k, t) => { const a = k * 6.283 + t * (.08 + (k * 7 % 1) * .06), tilt = (k * 13 % 1 - .5) * 1.6; return new THREE.Vector3(Math.cos(a) * 6.2, Math.sin(a * 1.3) * 1.2 + tilt, Math.sin(a) * 6.2); };

  let W = 0, H = 0, raf = 0, alive = true, alert = 0, pulse = 0, mx = 0, my = 0;
  const size = () => { const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; renderer.setSize(W, H, false); camera.aspect = W / Math.max(1, H); camera.updateProjectionMatrix(); };
  size(); const ro = new ResizeObserver(size); ro.observe(canvas);
  const pm = e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; };
  addEventListener('pointermove', pm, { passive: true });

  const clock = new THREE.Clock();
  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;
    coreMat.uniforms.uTime.value = t;
    alert = Math.max(0, alert - dt * .25); pulse = Math.max(0, pulse - dt * 1.4);
    coreMat.uniforms.uAlert.value = alert; coreMat.uniforms.uPulse.value = pulse;
    world.rotation.y = t * .07; core.rotation.x = Math.sin(t * .2) * .1;
    ring1.rotation.z = t * .15; ring2.rotation.z = -t * .1;
    dust.rotation.y = t * .01;
    camera.position.x += (mx * 4 - camera.position.x) * .03;
    camera.position.y += (3.2 - my * 3 - camera.position.y) * .03;
    camera.lookAt(0, 0, 0);
    let k = 0;
    for (const [, n] of nodes) { n.sprite.position.copy(orbitPos(n.k, t)); n.sprite.scale.setScalar(.38 + Math.sin(t * 3 + k++) * .05); }
    for (let i = streams.length - 1; i >= 0; i--) {
      const s = streams[i]; s.k += dt * s.v;
      const p = s.from.clone().lerp(new THREE.Vector3(0, 0, 0), Math.min(1, s.k));
      s.sprite.position.copy(p); s.sprite.material.opacity = Math.min(1, (1 - s.k) * 2);
      if (s.k >= 1) { world.remove(s.sprite); streams.splice(i, 1); pulse = Math.min(1, pulse + .15); }
    }
    renderer.render(scene, camera);
  }
  frame();

  return {
    mode: '3d',
    // aktív játékosok (user_activity alapján)
    setUsers(list) {
      const ids = new Set(list.map(u => u.id));
      for (const [id, n] of nodes) if (!ids.has(id)) { world.remove(n.sprite); nodes.delete(id); }
      list.forEach((u, i) => {
        if (nodes.has(u.id)) return;
        const sprite = new THREE.Sprite(nodeMat.clone()); sprite.material.color = new THREE.Color(u.color || '#9ffff0');
        world.add(sprite); nodes.set(u.id, { sprite, k: (i * .6180339) % 1 });
      });
    },
    // egy kör: csóva a játékos pontjától a mag felé
    pulse(win, amount = 100) {
      if (streams.length > 60) return;
      const keys = [...nodes.values()], n = keys[Math.floor(Math.random() * keys.length)];
      const from = n ? n.sprite.position.clone() : new THREE.Vector3((Math.random() - .5) * 14, (Math.random() - .5) * 4, (Math.random() - .5) * 14);
      const sprite = new THREE.Sprite((win ? winMat : loseMat).clone());
      sprite.scale.setScalar(.25 + Math.min(1.2, Math.log10(amount + 10) * .18));
      world.add(sprite); streams.push({ sprite, from, k: 0, v: .5 + Math.random() * .4 });
    },
    alert(level = 1) { alert = Math.min(1, alert + level); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', pm); renderer.dispose(); },
  };
}

// ---------------------------------------------------------------- 2D tartalék (WebGL nélkül / gyenge gépen)
function fallback2D(canvas) {
  const g = canvas.getContext('2d');
  let W, H, raf = 0, alive = true, alert = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const P = Array.from({ length: 220 }, () => ({ a: Math.random() * 6.28, r: 120 + Math.random() * 40, z: Math.random(), s: Math.random() * 1.6 + .4 }));
  const size = () => { const d = Math.min(1.5, devicePixelRatio || 1); W = canvas.width = canvas.clientWidth * d; H = canvas.height = canvas.clientHeight * d; };
  size(); addEventListener('resize', size);
  const draw = t => {
    g.fillStyle = '#02040a'; g.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, sc = Math.min(W, H) / 400;
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, 140 * sc); core.addColorStop(0, alert > .1 ? 'rgba(255,60,90,.25)' : 'rgba(0,255,208,.18)'); core.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = core; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (const p of P) { const a = p.a + t / 9000; const x = cx + Math.cos(a) * p.r * sc, y = cy + Math.sin(a) * p.r * sc * .45 + (p.z - .5) * 120 * sc; g.fillStyle = alert > .1 ? `rgba(255,60,90,${.3 + p.z * .5})` : `rgba(0,255,208,${.2 + p.z * .6})`; g.beginPath(); g.arc(x, y, p.s * sc * 1.2, 0, 6.28); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    alert = Math.max(0, alert - .01);
    if (alive && !still) raf = requestAnimationFrame(draw);
  };
  draw(0);
  return { mode: '2d', setUsers() {}, pulse() {}, alert(l = 1) { alert = l; }, destroy() { alive = false; cancelAnimationFrame(raf); } };
}
