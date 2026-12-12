// =====================================================================
//  SESZTÁK-PÁNCÉLTEREM — 3D jelenet a kaszinó főoldalán (Three.js)
//  A modell Blenderben készült (assets/models/vault.glb): keret, ajtó
//  kerékzárral, egy érme és egy aranytömb. Az érmekupacot és a kipotyogó
//  érméket itt rakjuk össze példányosítva (InstancedMesh), hogy gyors legyen.
//  Kattintásra a kerék megpördül, az ajtó kitárul, és potyog az arany.
//  Csak akkor rajzol, ha látszik; mozgáscsökkentésnél állókép.
// =====================================================================
const MODEL = 'assets/models/vault.glb?v=1';

export function mountVault3D(host) {
  if (!host) return () => {};
  let dead = false, cleanup = () => {};
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    io.disconnect();
    init(host).then(fn => { if (dead) fn(); else cleanup = fn; }).catch(err => { console.warn('vault3d', err); host.classList.add('pv-off'); });
  }, { rootMargin: '200px' });
  io.observe(host);
  return () => { dead = true; io.disconnect(); cleanup(); };
}

async function init(host) {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('nincs WebGL');
  const [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
    import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/environments/RoomEnvironment.js')]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = host.querySelector('canvas');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture; room.dispose();
  scene.environmentIntensity = .9;

  const camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
  camera.position.set(0, .15, 7.2);

  // téma-színek: a kaszinó aktuális témájának kiemelőszíneit követi
  const css = getComputedStyle(document.body);
  const col = (v, d) => { const s = css.getPropertyValue(v).trim(); try { return new THREE.Color(s || d); } catch { return new THREE.Color(d); } };
  const accA = col('--t-acc', '#ff4fa3'), accB = col('--t-acc2', '#5bf0e0');

  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 6); scene.add(key);
  const rimA = new THREE.PointLight(accA, 18, 12); rimA.position.set(-3.2, 1.6, 2.2); scene.add(rimA);
  const rimB = new THREE.PointLight(accB, 14, 12); rimB.position.set(3.4, -1.4, 2.4); scene.add(rimB);
  const inner = new THREE.PointLight(0xffb347, 0, 6); inner.position.set(0, 0, -.8); scene.add(inner);

  const gltf = await new GLTFLoader().loadAsync(MODEL);
  const get = n => gltf.scene.getObjectByName(n);
  const frame = get('VaultFrame'), door = get('VaultDoor'), wheel = get('VaultWheel');
  const coinSrc = get('Coin'), barSrc = get('GoldBar');
  const rig = new THREE.Group(); scene.add(rig);
  rig.add(frame, door);

  // belső alagút: sötét henger a keret mögött, hogy legyen mélysége
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.4, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x1a1430, metalness: .6, roughness: .55, side: THREE.BackSide }));
  tunnel.rotation.x = Math.PI / 2; tunnel.position.z = -1.05; rig.add(tunnel);
  const back = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), new THREE.MeshStandardMaterial({ color: 0x120c22, metalness: .5, roughness: .6 }));
  back.position.z = -2.2; rig.add(back);

  // aranykupac a páncélterem mélyén (példányosítva)
  const coinGeo = coinSrc.geometry, coinMat = coinSrc.material, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
  const PILE = 140, pile = new THREE.InstancedMesh(coinGeo, coinMat, PILE);
  for (let i = 0; i < PILE; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 1.05;
    const x = Math.cos(a) * r, z = -1.3 - Math.random() * .8, h = (1.05 - r) * .75;
    v.set(x, -1.18 + Math.random() * h + .02, z);
    e.set((Math.random() - .5) * 1.1, Math.random() * 6.28, (Math.random() - .5) * 1.1); q.setFromEuler(e);
    pile.setMatrixAt(i, m4.compose(v, q, s1));
  }
  rig.add(pile);
  const bars = new THREE.InstancedMesh(barSrc.geometry, barSrc.material, 6);
  [[-.55, -1.1, -1.6], [.55, -1.1, -1.7], [0, -1.1, -1.95], [-.28, -.95, -1.75], [.28, -.95, -1.85], [0, -.8, -1.8]].forEach(([x, y, z], i) => {
    e.set(0, (i % 2 ? .25 : -.2), 0); q.setFromEuler(e); bars.setMatrixAt(i, m4.compose(v.set(x, y, z), q, s1));
  });
  rig.add(bars);

  // kipotyogó érmék (fizika: gravitáció + pattogás a padlón)
  const N = 70, flying = new THREE.InstancedMesh(coinGeo, coinMat, N); flying.frustumCulled = false; rig.add(flying);
  const fl = Array.from({ length: N }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N; i++) flying.setMatrixAt(i, zero);
  const FLOOR = -1.75;
  function spill() {
    fl.forEach((c, i) => {
      setTimeout(() => {
        c.on = true; c.p.set((Math.random() - .5) * 1.4, -.6 + Math.random() * .6, -.9);
        c.v.set((Math.random() - .5) * 2.6, 1.2 + Math.random() * 2.4, 2.4 + Math.random() * 2.2);
        c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        c.w.set((Math.random() - .5) * 18, (Math.random() - .5) * 18, (Math.random() - .5) * 18);
      }, i * 22);
    });
  }

  // állapot: ajtó-animáció
  let visible = true, raf = 0, last = performance.now(), idleSince = 0;
  let open = 0, target = 0, spin = 0, spinV = 0, busy = false, closeT = 0;
  function toggle() {
    if (busy) return;
    if (target === 0) {
      busy = true; spinV = calm ? 0 : 14; host.classList.add('pv-open');
      setTimeout(() => { target = 1; busy = false; if (!calm) setTimeout(spill, 380); }, calm ? 0 : 650);
      clearTimeout(closeT); closeT = setTimeout(() => { target = 0; host.classList.remove('pv-open'); }, 9000);
    } else { target = 0; host.classList.remove('pv-open'); clearTimeout(closeT); }
    kick();
  }
  canvas.addEventListener('click', toggle);
  host.querySelector('[data-pv-open]')?.addEventListener('click', toggle);

  // egér-billegés
  let tx = 0, ty = 0, mx = 0, my = 0;
  const onMove = ev => { const r = host.getBoundingClientRect(); tx = ((ev.clientX - r.left) / r.width - .5); ty = ((ev.clientY - r.top) / r.height - .5); kick(); };
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', () => { tx = ty = 0; kick(); });

  function size() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.z = w / h < .8 ? 12.5 : w / h < 1.1 ? 9.4 : w / h < 1.6 ? 8 : 7.2;     // keskeny kijelzőn hátrébb lép
    rig.position.x = w > 900 ? 1.25 : 0;                                 // széles nézetben jobbra, mellette a szöveg
    rig.position.y = w / h < 1.1 ? .95 : 0;                              // keskeny nézetben feljebb, alatta a szöveg
    camera.updateProjectionMatrix(); kick();
  }
  const ro = new ResizeObserver(size); ro.observe(host); size();

  // rajzolás csak ha látszik, és csak amíg történik valami
  const vis = new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }); vis.observe(host);
  function kick() { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frameFn); } }
  document.addEventListener('visibilitychange', kick);
  function frameFn(now) {
    raf = 0;
    const dt = Math.min((now - last) / 1000, .05); last = now;
    mx += (tx - mx) * Math.min(1, dt * 4); my += (ty - my) * Math.min(1, dt * 4);
    const idle = calm ? 0 : Math.sin(now / 2400) * .06;
    rig.rotation.y = mx * .5 + idle; rig.rotation.x = my * .25;
    open += (target - open) * Math.min(1, dt * (target ? 2.2 : 3));
    door.rotation.y = -open * 1.95;
    spinV *= Math.pow(.25, dt); spin += spinV * dt; wheel.rotation.z = spin + (calm ? 0 : Math.sin(now / 3000) * .05);
    inner.intensity = open * 22;
    let moving = false;
    for (let i = 0; i < N; i++) {
      const c = fl[i]; if (!c.on) continue; moving = true;
      c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt);
      c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      if (c.p.y < FLOOR && c.v.y < 0) { c.p.y = FLOOR; c.v.y *= -.42; c.v.x *= .7; c.v.z *= .7; c.w.multiplyScalar(.6); if (Math.abs(c.v.y) < .4) { c.v.y = 0; } }
      if (c.p.z > 4.2 || (c.v.lengthSq() < .02 && c.p.y <= FLOOR + .01)) { c.on = false; flying.setMatrixAt(i, zero); continue; }
      q.setFromEuler(c.r); flying.setMatrixAt(i, m4.compose(c.p, q, s1));
    }
    flying.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    const settling = Math.abs(target - open) > .002 || Math.abs(spinV) > .01 || moving || Math.abs(tx - mx) > .001 || Math.abs(ty - my) > .001;
    if (settling) idleSince = now;
    // finom tétlen lebegés 4 mp-ig a legutóbbi mozgás után, aztán leáll (nem fogyaszt)
    if (visible && !document.hidden && (settling || (!calm && now - idleSince < 4000))) raf = requestAnimationFrame(frameFn);
  }
  host.classList.add('pv-ready');
  kick();

  return () => {
    cancelAnimationFrame(raf); ro.disconnect(); vis.disconnect(); clearTimeout(closeT);
    document.removeEventListener('visibilitychange', kick);
    renderer.dispose(); pmrem.dispose(); scene.environment?.dispose();
  };
}
