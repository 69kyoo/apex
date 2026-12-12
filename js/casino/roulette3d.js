// =====================================================================
//  RULETT 3D — a Blenderben modellezett európai kerék (assets/models/
//  roulette.glb): fa tál golyópályával és gyémánt-ütközőkkel, forgórész
//  37 külön zsebbel (kiemeléshez), számgyűrű, rézkereszt és golyó.
//  A játék logikája (szögek, golyópálya) marad a roulette.js-ben, ez csak
//  megjeleníti: render(állapot) minden képkockán.
//  WebGL nélkül null, ilyenkor marad a 2D-s kerék.
// =====================================================================
const MODEL = 'assets/models/roulette.glb?v=1';
const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const SEG = Math.PI * 2 / 37;
// a tál profilja (sugár → magasság), a golyó középpontjához (+ golyósugár)
const TRACK = [[.92, -.02], [.9, -.045], [.86, -.06], [.78, -.1], [.72, -.13], [.69, -.135], [.58, -.15], [.0, -.15]];
const BALL_R = .026;
const trackY = r => {
  for (let i = 0; i < TRACK.length - 1; i++) {
    const [r0, y0] = TRACK[i], [r1, y1] = TRACK[i + 1];
    if (r <= r0 && r >= r1) return y0 + (y1 - y0) * (r0 - r) / (r0 - r1);
  }
  return r > TRACK[0][0] ? TRACK[0][1] : -.15;
};

export async function mountRoulette3D(host) {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
  let THREE, gltf, RoomEnvironment;
  try {
    const [T, { GLTFLoader }, R] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/environments/RoomEnvironment.js')]);
    THREE = T; RoomEnvironment = R.RoomEnvironment; gltf = await new GLTFLoader().loadAsync(MODEL);
  } catch (e) { console.warn('roulette3d', e); return null; }
  if (!host.isConnected) return null;

  const canvas = document.createElement('canvas'); canvas.className = 'r3d'; canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const badge = document.createElement('div'); badge.className = 'r3d-res'; host.append(badge);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture; room.dispose(); scene.environmentIntensity = .7;
  const camera = new THREE.PerspectiveCamera(30, 1, .05, 50);
  const key = new THREE.DirectionalLight(0xfff2dc, 2.6); key.position.set(-.8, 3, 1.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0005; key.shadow.normalBias = .01;
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: .5, far: 6 });
  scene.add(key);
  const css = getComputedStyle(document.body);
  const tone = (v, d) => { try { return new THREE.Color(css.getPropertyValue(v).trim() || d); } catch { return new THREE.Color(d); } };
  const rimA = new THREE.PointLight(tone('--t-acc', '#ff4fa3'), 6, 6); rimA.position.set(-1.8, .6, -1.2); scene.add(rimA);
  const rimB = new THREE.PointLight(tone('--t-acc2', '#5bf0e0'), 5, 6); rimB.position.set(1.8, .5, -1); scene.add(rimB);
  const warm = new THREE.PointLight(0xffc27a, 1.4, 4); warm.position.set(0, 1.2, .6); scene.add(warm);

  const wheel = gltf.scene; scene.add(wheel);
  const get = n => wheel.getObjectByName(n);
  const rotor = get('Rotor'), ball = get('Ball'), bowl = get('Bowl');
  if (!rotor || !ball) { renderer.dispose(); canvas.remove(); badge.remove(); return null; }
  wheel.traverse(o => { if (o.isMesh) { o.receiveShadow = true; } });
  ball.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  ball.visible = false;

  // számgyűrű: vászon-textúra (37 oszlop, a zsebek sorrendjében)
  const cv = document.createElement('canvas'); cv.width = 37 * 64; cv.height = 84;
  const g = cv.getContext('2d');
  ORDER.forEach((n, i) => {
    g.fillStyle = n === 0 ? '#11733f' : REDS.has(n) ? '#a8211b' : '#121214'; g.fillRect(i * 64, 0, 64, 84);
    g.fillStyle = '#f7f1e3'; g.font = '700 38px "Outfit","Chakra Petch",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), i * 64 + 32, 44);
    g.fillStyle = '#d9a441'; g.fillRect(i * 64, 0, 3, 84);
  });
  g.fillStyle = '#d9a441'; g.fillRect(0, 0, cv.width, 4); g.fillRect(0, 80, cv.width, 4);
  const ringTex = new THREE.CanvasTexture(cv); ringTex.colorSpace = THREE.SRGBColorSpace; ringTex.flipY = false;
  ringTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  rotor.traverse(o => {
    if (o.isMesh && o.material?.name === 'NumberRing') { o.material = o.material.clone(); o.material.map = ringTex; o.material.color.set(0xffffff); o.material.roughness = .35; o.material.needsUpdate = true; }
  });
  // zsebek: saját anyag a kiemeléshez
  const pockets = ORDER.map((n, i) => {
    const p = get('P' + String(i).padStart(2, '0'));
    if (!p) return null;
    const mesh = p.isMesh ? p : p.children.find(c => c.isMesh);
    if (mesh) mesh.material = mesh.material.clone();
    return { n, mesh };
  });

  // ---- méret, kamera
  let W = 1, H = 1, az = 0, azT = 0;
  const ro = new ResizeObserver(() => {
    W = host.clientWidth || 1; H = host.clientHeight || 1;
    renderer.setSize(W, H, false); camera.aspect = W / H;
    // a kerék (≈2,2 egység) férjen bele: széles nézetben a magasság, keskenyben a szélesség a szűk
    const vfit = 1.08 / Math.tan(camera.fov * Math.PI / 360);
    const hfit = 1.2 / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
    dist = Math.max(vfit * 1.02, hfit);
    camera.updateProjectionMatrix();
  });
  let dist = 4; ro.observe(host);
  const onMove = e => { const r = host.getBoundingClientRect(); azT = ((e.clientX - r.left) / r.width - .5) * .3; };
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', () => { azT = 0; });

  const v = new THREE.Vector3();
  let last = performance.now(), shownRes = null;
  function render(s) {
    const now = performance.now(), dt = Math.min((now - last) / 1000, .05); last = now;
    az += (azT - az) * Math.min(1, dt * 3);
    const el = .98; // ~56° fölülről
    camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist - .05, Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(0, -.13, .06);
    rotor.rotation.y = -s.wheelA;
    // golyó
    if (s.ball) {
      ball.visible = true;
      const t = Math.min(1, Math.max(0, (s.ballR - .7) / .3)), r = .51 + t * (.87 - .51);
      const B = -s.ballA;
      let y = trackY(r) + BALL_R;
      if (s.k != null && s.k > .6 && s.k < .97) y += Math.abs(Math.sin(s.k * 58)) * .045 * (1 - (s.k - .6) / .37);
      ball.position.set(Math.cos(B) * r, y, -Math.sin(B) * r);
    } else ball.visible = false;
    // zsebek kiemelése
    const glowOn = s.glowT > 0 && Math.sin(s.glowT * 10) > -.3;
    for (const p of pockets) {
      if (!p?.mesh) continue;
      const lit = (s.hover && s.hover.includes(p.n)) ? .55 : (glowOn && s.glowN === p.n) ? 1.6 : 0;
      p.mesh.material.emissive.setRGB(lit * .36, lit * .94, lit * .88);
    }
    // eredményjelvény a kerék fölött
    const res = s.anim ? null : s.result;
    if (res !== shownRes) {
      shownRes = res;
      badge.className = 'r3d-res' + (res != null ? ' on ' + (res === 0 ? 'g' : REDS.has(res) ? 'r' : 'k') : '');
      if (res != null) badge.textContent = res;
    }
    if (res != null) {
      v.set(0, .2, 0).project(camera);
      badge.style.transform = `translate(${(v.x * .5 + .5) * W}px, ${(-v.y * .5 + .5) * H}px) translate(-50%, -100%)`;
    }
    renderer.render(scene, camera);
  }
  return {
    render,
    destroy() {
      ro.disconnect(); host.removeEventListener('pointermove', onMove);
      renderer.dispose(); pmrem.dispose(); scene.environment?.dispose(); ringTex.dispose();
      canvas.remove(); badge.remove();
    },
  };
}
