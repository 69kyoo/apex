// =====================================================================
//  KRUPIÉ — Blenderben modellezett 3D figura (assets/models/croupier.glb)
//  Részei külön csuklókkal: törzs, fej, szemek, felkar, alkar, kéz, pakli,
//  kártyalap. A mozgást itt számoljuk: kétcsontos IK a karokra, pislogás,
//  légzés. A Káosz Keréknél ő rántja meg a kereket, a blackjacknél ő osztja
//  a lapokat. Ortografikus kamera: 1 világegység = 1 képpont, így a
//  2D-s játéktér pontjait közvetlenül meg tudja célozni.
//  Mozgáscsökkentésnél és WebGL nélkül nem jelenik meg (null).
// =====================================================================
const MODEL = 'assets/models/croupier.glb?v=1';
let shared = null;
function load() {
  shared ??= (async () => {
    const [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/environments/RoomEnvironment.js')]);
    const gltf = await new GLTFLoader().loadAsync(MODEL);
    return { THREE, gltf, RoomEnvironment };
  })();
  shared.catch(() => { shared = null; });
  return shared;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t);
const outBack = t => { const c = 1.6; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };

/**
 * @param {HTMLElement} host – ebbe kerül a vászon (position:absolute, inset:0)
 * @param {{mode:'wheel'|'blackjack', layer?:HTMLElement, rim?:()=>{cx:number,cy:number,R:number}}} o
 *   rim: a Káosz Kerék pereme képpontban (a kerék elé, a jobb alsó részére áll)
 */
export async function mountCroupier(host, { mode = 'wheel', layer = host, rim: rimFn = null } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
  let THREE, gltf, RoomEnvironment;
  try { ({ THREE, gltf, RoomEnvironment } = await load()); } catch (e) { console.warn('croupier3d', e); return null; }
  if (!host.isConnected) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'cr3d cr3d-' + mode; canvas.setAttribute('aria-hidden', 'true');
  layer.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture; room.dispose();
  scene.environmentIntensity = .75;
  const key = new THREE.DirectionalLight(0xfff1e0, 2.1); key.position.set(-.4, .9, 1); scene.add(key);
  const css = getComputedStyle(document.body);
  const tone = (v, d) => { try { return new THREE.Color(css.getPropertyValue(v).trim() || d); } catch { return new THREE.Color(d); } };
  const rim = new THREE.DirectionalLight(tone('--t-acc2', '#5bf0e0'), 1.6); rim.position.set(1, .3, -.6); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(tone('--t-acc', '#ff4fa3'), 1.1); rim2.position.set(-1, .2, -.5); scene.add(rim2);
  // 1 egység = 1 CSS-képpont; y lefelé negatív
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -3000, 3000);

  // ---- figura összerakása
  const src = gltf.scene.clone(true);
  const get = n => src.getObjectByName(n);
  const torso = get('Torso'), head = get('Head'), eyes = [get('EyeL'), get('EyeR')].filter(Boolean);
  const arm = s => ({ up: get('UpperArm' + s), fo: get('Forearm' + s), hand: get('Hand' + s), side: s === 'L' ? 1 : -1 });   // a GLTFLoader kiveszi a pontot a nevekből
  const R = arm('R'), L = arm('L');
  const deck = get('Deck'), cardSrc = get('Card');
  if (!torso || !head || !R.up || !L.up || !cardSrc) { renderer.dispose(); canvas.remove(); return null; }
  cardSrc.removeFromParent();
  if (mode !== 'blackjack' && deck) deck.visible = false;
  const root = new THREE.Group(); scene.add(root);
  root.add(torso);
  // anyagok: a fényesebb, rajzfilmesebb hatásért kis környezeti fény
  torso.traverse(o => { if (o.isMesh) { o.material.envMapIntensity = .9; o.frustumCulled = false; } });
  for (const A of [R, L]) {
    A.S = A.up.position.clone();                  // váll (törzs-koordinátában)
    A.L1 = A.fo.position.length();                // felkar
    A.L2 = A.hand.position.length() + .09;        // alkar + markolatpont a tenyérben
    A.target = new THREE.Vector3(); A.pole = new THREE.Vector3(A.side * 1, -.7, -.6).normalize();
  }
  const headRest = head.quaternion.clone();
  const eyeScale = eyes.map(e => e.scale.y);

  // ---- méretezés: a játéktér méretéből
  let W = 1, H = 1, k = 200;
  const place = { x: 0, y: 0 };
  function layout() {
    W = host.clientWidth || 1; H = host.clientHeight || 1;
    renderer.setSize(W, H, false);
    camera.left = 0; camera.right = W; camera.top = 0; camera.bottom = -H; camera.updateProjectionMatrix();
    if (mode === 'wheel') {
      // a kerék elé áll, a jobb alsó negyedbe: a bal (kinti) keze épp eléri a peremet
      k = clamp(Math.min(H * .46, W * .5) / 1.15, 70, 320);
      place.y = H + k * .03;
      const g = rimFn?.(), shY = place.y - k * .5;
      const rx = g && Math.abs(shY - g.cy) < g.R ? g.cx + Math.sqrt(g.R * g.R - (shY - g.cy) ** 2) : W - k * .2;
      place.x = clamp(rx - k * .62, k * .5, W - k * .42);
      root.rotation.set(.13, .3, 0);
    } else {
      k = clamp(Math.min(H * .4, W * .42) / 1.15, 70, 300);
      place.x = k * .56 + 6; place.y = H * .5;
      root.rotation.set(.16, .38, 0);
    }
    root.scale.setScalar(k);
    root.position.set(place.x, -place.y, 0);
  }
  const ro = new ResizeObserver(layout); ro.observe(host); layout();

  // ---- segédek: képernyőpont → törzs-koordináta
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const screenToTorso = (px, py, depth = .22) => {
    root.updateMatrixWorld(true);
    // a képsík pontja a figura előtt (depth egységnyivel a kamera felé)
    tmp.set(px, -py, (root.position.z + depth * k));
    return torso.worldToLocal(tmp.clone());
  };
  const gripWorld = (A, out) => { A.hand.updateMatrixWorld(true); return out.set(0, -.09, 0).applyMatrix4(A.hand.matrixWorld); };
  const torsoToScreen = v => { torso.updateMatrixWorld(true); const w = v.clone().applyMatrix4(torso.matrixWorld); return { x: w.x, y: -w.y }; };

  function solve(A, T) {
    const d = tmp.subVectors(T, A.S);
    let dist = d.length(); const max = (A.L1 + A.L2) * .995, min = Math.abs(A.L1 - A.L2) + .02;
    if (dist > max) { d.multiplyScalar(max / dist); dist = max; } else if (dist < min) { d.multiplyScalar(min / Math.max(dist, 1e-4)); dist = min; }
    const dir = d.normalize();
    const cosA = clamp((A.L1 * A.L1 + dist * dist - A.L2 * A.L2) / (2 * A.L1 * dist), -1, 1), a = Math.acos(cosA);
    const perp = tmp2.copy(A.pole).addScaledVector(dir, -A.pole.dot(dir)).normalize();
    const elbowDir = perp.multiplyScalar(Math.sin(a)).addScaledVector(dir, Math.cos(a)).normalize();
    A.up.quaternion.setFromUnitVectors(DOWN, elbowDir);
    const E = elbowDir.clone().multiplyScalar(A.L1).add(A.S);
    const fd = new THREE.Vector3().addVectors(A.S, d.multiplyScalar(dist)).sub(E).normalize();
    qi.copy(A.up.quaternion).invert();
    A.fo.quaternion.setFromUnitVectors(DOWN, fd.applyQuaternion(qi));
  }

  // ---- alappózok (törzs-koordinátában)
  const REST = mode === 'blackjack'
    ? { R: new THREE.Vector3(-.2, -.12, .3), L: new THREE.Vector3(.2, .08, .32) }
    : { R: new THREE.Vector3(-.3, -.24, .16), L: new THREE.Vector3(.26, -.2, .22) };
  R.target.copy(REST.R); L.target.copy(REST.L);
  let lookAt = null, lookW = 0;          // képernyőpont, amerre néz
  let lean = 0, bounce = 0;

  // ---- idővonalak: egyszerre egy mozdulat
  let act = null;
  const run = (dur, step, done) => new Promise(res => {
    if (act) act.cut?.();
    act = { t: 0, dur, step, done: () => { done?.(); res(); }, cut: () => res() };
  });

  /** Káosz Kerék: a kéz a perem egy pontjához nyúl, megfogja, és lerántja.
   *  rimFn() → {cx, cy, R} képpontban. A visszaadott ígéret a rántás kezdetén teljesül. */
  function spin(rimArg = rimFn) {
    const g = rimArg(), A = L;          // a bal keze esik a perem felé
    const sh = torsoToScreen(A.S), reach = (A.L1 + A.L2) * k * .9;
    let th = 0;
    // a perem azon pontja, amely a vállától jobbra-fölfelé, kényelmes karnyújtásnyira van
    let best = Infinity;
    for (let a = -1.4; a <= .6; a += .02) {
      const x = g.cx + Math.cos(a) * g.R, y = g.cy + Math.sin(a) * g.R, d = Math.hypot(x - sh.x, y - sh.y);
      if (d > reach || y < 8) continue;
      const score = Math.abs(d - reach * .82) + (x < sh.x + k * .1 ? k : 0) + (y > sh.y + k * .1 ? k * .5 : 0);
      if (score < best) { best = score; th = a; }
    }
    const P = a => screenToTorso(g.cx + Math.cos(a) * g.R, g.cy + Math.sin(a) * g.R);
    const from = A.target.clone();
    let pulled = null;
    const p = new Promise(r => (pulled = r));
    // a célpontot minden képkockán újraszámoljuk, mert közben a törzs is dől
    run(1.55, (t, dt) => {
      if (t < .42) { const e = smooth(t / .42); A.target.lerpVectors(from, P(th), e); lean = e; }
      else if (t < .5) A.target.copy(P(th));
      else if (t < .8) { if (pulled) { pulled(); pulled = null; } A.target.copy(P(th + smooth((t - .5) / .3) * .55)); }
      else { const e = smooth((t - .8) / .75); A.target.lerpVectors(P(th + .55), REST.L, e); lean = 1 - e; }
      lookAt = { x: g.cx + Math.cos(th) * g.R, y: g.cy + Math.sin(th) * g.R }; lookW = t < 1.2 ? 1 : 1 - (t - 1.2) / .35;
    }, () => { lean = 0; lookW = 0; pulled?.(); });
    return p;
  }

  // ---- blackjack: lap a pakliból a célhelyre
  function deal(rect, { faceDown = false } = {}) {
    if (mode !== 'blackjack') return Promise.resolve();
    const to = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: rect.width, h: rect.height };
    const card = cardSrc.clone(true); card.visible = false; scene.add(card);
    const deckPos = L.target.clone().add(new THREE.Vector3(-.07, .02, .07));
    const from = R.target.clone();
    const dirS = new THREE.Vector3();
    let released = null;
    return run(.62, t => {
      if (t < .16) { R.target.lerpVectors(from, deckPos, smooth(t / .16)); }
      else if (t < .3) {
        card.visible = true;
        // kifelé lendít a cél irányába
        const s = torsoToScreen(deckPos); dirS.set(to.x - s.x, to.y - s.y, 0).normalize();
        const wind = screenToTorso(s.x + dirS.x * k * .3, s.y + dirS.y * k * .3, .4);
        R.target.lerpVectors(deckPos, wind, smooth((t - .16) / .14));
      } else {
        if (!released) {
          const p = gripWorld(R, new THREE.Vector3());
          released = { p, t0: t, q: card.quaternion.clone() };
        }
        R.target.lerp(REST.R, .12);
      }
      if (!released) {
        // a lap a kézben: a markolatpontban, a kéz forgatásával
        gripWorld(R, card.position); R.hand.getWorldQuaternion(card.quaternion);
        card.quaternion.multiply(q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
        card.scale.setScalar(k);
      } else {
        const e = clamp((t - released.t0) / (.62 - released.t0), 0, 1), f = 1 - Math.pow(1 - e, 2.2);
        const end = new THREE.Vector3(to.x, -to.y, 900);
        card.position.lerpVectors(released.p, end, f);
        card.position.y += Math.sin(e * Math.PI) * k * .35;
        // a cél felé fordul: hátlap a néző felé, közben egy pörgés
        q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, (1 - f) * Math.PI * 2 * (to.x > place.x ? -1 : 1), 'ZYX'));
        card.quaternion.copy(released.q).slerp(q, f);
        card.scale.set(k + (to.w / .1 - k) * f, k + (to.w / .1 - k) * f, k + (to.h / .14 - k) * f);
      }
      lookAt = to; lookW = 1;
    }, () => { card.removeFromParent(); lookW = 0; });
  }

  // ---- futás
  let raf = 0, last = performance.now(), time = 0, blinkAt = 1.5 + Math.random() * 2, blink = 0, visible = true;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }); io.observe(host);
  function kick() { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', kick);
  function frame(now) {
    raf = 0;
    const dt = Math.min((now - last) / 1000, .05); last = now; time += dt;
    // légzés, ringatózás (előbb a törzs, hogy a mozdulat célpontjai már ehhez igazodjanak)
    torso.scale.set(1, 1 + Math.sin(time * 1.7) * .012, 1);
    root.position.y = -place.y + Math.sin(time * 1.7) * k * .006;
    torso.rotation.z = Math.sin(time * .6) * .025 + lean * (mode === 'wheel' ? -.1 : 0);
    torso.rotation.y = lean * (mode === 'wheel' ? .16 : 0);
    if (act) { act.t += dt; const a = act; a.step(Math.min(a.t, a.dur), dt); if (a.t >= a.dur && act === a) { act = null; a.done(); } }
    // pislogás
    blinkAt -= dt; if (blinkAt < 0) { blink = .14; blinkAt = 2.2 + Math.random() * 3.2; }
    blink = Math.max(0, blink - dt);
    eyes.forEach((e, i) => e.scale.y = eyeScale[i] * (blink > 0 ? .12 : 1));
    // fej: a cél felé, különben enyhe billegés
    q.copy(headRest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(time * .5) * .04, Math.sin(time * .37) * .12, Math.sin(time * .8) * .03)));
    if (lookAt && lookW > 0) {
      const hp = new THREE.Vector3(); head.getWorldPosition(hp);
      const dx = lookAt.x - hp.x, dy = -lookAt.y - hp.y;
      const yaw = clamp(dx / (k * 1.6), -.7, .7) - root.rotation.y * .6, pitch = clamp(-dy / (k * 1.6), -.45, .5);
      qi.setFromEuler(new THREE.Euler(pitch, yaw, 0));
      q.slerp(qi.premultiply(headRest), clamp(lookW, 0, 1) * .85);
    }
    head.quaternion.slerp(q, Math.min(1, dt * 7));
    // karok (bal: pakli / csípő; jobb: mozdulat vagy pihenő + finom lengés)
    if (!act) { R.target.lerp(REST.R, Math.min(1, dt * 4)); L.target.lerp(REST.L, Math.min(1, dt * 4)); }
    const idleR = tmp2.set(Math.sin(time * 1.3) * .01, Math.sin(time * 1.7) * .012, 0);
    solve(R, R.target.clone().add(act ? tmp2.set(0, 0, 0) : idleR));
    solve(L, L.target.clone().add(new THREE.Vector3(0, Math.sin(time * 1.7 + 1) * .01, 0)));
    renderer.render(scene, camera);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  kick();

  return {
    spin, deal,
    get busy() { return !!act; },
    destroy() {
      cancelAnimationFrame(raf); raf = 0; visible = false; act?.cut?.(); act = null;
      ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', kick);
      renderer.dispose(); pmrem.dispose(); scene.environment?.dispose(); canvas.remove();
    },
  };
}
