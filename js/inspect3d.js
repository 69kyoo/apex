// =====================================================================
//  3D AOI-VIZSGÁLAT — a beültetési rajz részecskékből összeálló 3D panelként
//  Az alkatrészek Blenderben készültek (assets/models/pcb-kit.glb); itt a
//  felületükből mintavételezett pontfelhőt rakjuk a 2D rajz pontos helyeire.
//  Egy rajzolási hívás, egy shader: összeállás, pásztázó AOI-kamera,
//  robbantott nézet, kijelölés. Csak amíg nyitva van, addig fut.
// =====================================================================
const KIT = 'assets/models/pcb-kit.glb?v=1';
const CX = 505, CY = 289, U = 10;                 // SVG → világ: (svg - közép) / 10
const W = (x, y) => [(x - CX) / U, (y - CY) / U];
const OUTLINE = [[150, 18], [198, 18], [198, 48], [844, 48], [860, 64], [860, 548], [848, 560], [162, 560], [150, 548]];
const HOLES = [[174, 33], [247, 86], [722, 86], [215, 525], [826, 520]];
const TINT = { R: '#4da3ff', C: '#ffb04a', CP: '#2ef0b4', CR: '#ff5a7a', L: '#ff6ad5', Q: '#55e0ff', U: '#9d82ff', TP: '#ffd44a', J: '#2fd3ff' };
const ROLE = { Metal: '#d9e5ff', Alu: '#cfe6ff', Solder: '#d9e5ff', Gold: '#ffc94a', Mark: '#ffffff', Stripe: '#ffffff', Substrate: '#35d08a', Lens: '#8fe3ff' };
const KIND_HU = { R: 'Ellenállás, 0603', C: 'Kerámia kondenzátor, 0603', CP: 'Elektrolit kondenzátor', CR: 'Dióda, SMA tok', L: 'Árnyékolt induktivitás', Q: 'Tranzisztor, SOT-23', TP: 'Mérőpont', J: 'Csatlakozó' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

let open = false;
export async function openInspect3D(ctx) {
  if (open) return; open = true;
  try { await run(ctx); } catch (err) { open = false; document.querySelector('.aoi3d')?.remove(); console.warn('aoi3d', err); ctx.toast?.('A 3D nézethez WebGL kell, ez a böngésző most nem adja.'); }
}

async function run({ job, parts, opTitle, unlock, toast, chime, mention }) {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('nincs WebGL');
  css();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4;
  const Q = small ? .55 : 1;

  // ---------- felület ----------
  const ov = document.createElement('div');
  ov.className = 'aoi3d'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '3D AOI-vizsgálat');
  ov.innerHTML = `
    <canvas></canvas>
    <div class="a3-load"><i></i><span>Panel betöltése…</span></div>
    <header class="a3-top">
      <div class="a3-id"><b>AOI 3D</b><span>PN ${esc(job.pn)} <em>${esc(opTitle)}</em></span></div>
      <div class="a3-scan" hidden><i><em></em></i><span></span></div>
      <button class="a3-x" title="Bezárás (Esc)" aria-label="Bezárás">✕</button>
    </header>
    <div class="a3-tip" hidden></div>
    <aside class="a3-card" hidden></aside>
    <div class="a3-res" hidden></div>
    <footer class="a3-bar">
      <button data-k="scan" title="Szkennelés (szóköz)">Szkennelés</button>
      <button data-k="explode" aria-pressed="false" title="Robbantott nézet (E)">Robbantott nézet</button>
      <button data-k="spin" aria-pressed="true" title="Automatikus forgatás (R)">Forgatás</button>
      <span class="a3-hint">Húzd: forgatás. Görgő vagy csippentés: nagyítás. Kattints egy alkatrészre.</span>
    </footer>`;
  document.body.appendChild(ov);
  const $ = s => ov.querySelector(s);
  const canvas = $('canvas');
  requestAnimationFrame(() => ov.classList.add('in'));

  const [THREE, { GLTFLoader }, { MeshSurfaceSampler }, { OrbitControls }] = await Promise.all([
    import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/math/MeshSurfaceSampler.js'), import('three/addons/controls/OrbitControls.js')]);
  const gltf = await new GLTFLoader().loadAsync(KIT);
  if (!ov.isConnected) return;

  // ---------- sablonok: modellenként egyszer mintavételezünk ----------
  const tmp = new THREE.Vector3();
  const area = g => { const p = g.attributes.position, ix = g.index; let a = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) { const i0 = ix ? ix.getX(i) : i, i1 = ix ? ix.getX(i + 1) : i + 1, i2 = ix ? ix.getX(i + 2) : i + 2;
      A.fromBufferAttribute(p, i0); B.fromBufferAttribute(p, i1); C.fromBufferAttribute(p, i2); a += B.sub(A).cross(C.sub(A)).length() / 2; } return a; };
  const TPL = {};
  const BUDGET = { Res: 150, Cap: 150, Elko: 700, Diode: 170, Inductor: 260, SOT: 140, QFP: 1300, SOIC: 950, BGA: 3000, TestPt: 70, Header: 4200, Socket: 1100, AoiHead: 3800 };
  for (const [name, count] of Object.entries(BUDGET)) {
    const obj = gltf.scene.getObjectByName(name); if (!obj) continue;
    const meshes = []; obj.traverse(o => o.isMesh && meshes.push(o));
    const areas = meshes.map(m => area(m.geometry)), tot = areas.reduce((a, b) => a + b, 0) || 1;
    const pos = [], role = [];
    meshes.forEach((m, i) => {
      const n = Math.max(3, Math.round(count * Q * areas[i] / tot));
      const s = new MeshSurfaceSampler(new THREE.Mesh(m.geometry.index ? m.geometry.toNonIndexed() : m.geometry)).build();
      for (let k = 0; k < n; k++) { s.sample(tmp); pos.push(tmp.x, tmp.y, tmp.z); role.push(m.material.name); }
    });
    TPL[name] = { pos, role };
  }

  // ---------- pontfelhő összerakása ----------
  const R = rng(hash(job.pn) + 7);
  const P = [], S = [], Cc = [], PART = [], DEL = [], LIFT = [], SIZE = [];
  const col = new THREE.Color();
  const push = (x, y, z, hex, part, delay, lift, size, k = 1) => {
    P.push(x, y, z);
    const a = R() * Math.PI * 2, r = 30 + R() * 55;
    S.push(Math.cos(a) * r, 16 + R() * 38, Math.sin(a) * r);
    col.set(hex); Cc.push(col.r * k, col.g * k, col.b * k);
    PART.push(part); DEL.push(delay); LIFT.push(lift); SIZE.push(size);
  };
  const [minX] = W(116, 0), [maxX] = W(902, 0), span = maxX - minX;
  const xDelay = x => (x - minX) / span;

  // panel: felső és alsó felület, élek, furatok
  const TH = .8, holes = HOLES.map(([x, y]) => W(x, y));
  const okPt = (sx, sy) => inPoly(sx, sy, OUTLINE) && !HOLES.some(([hx, hy]) => (sx - hx) ** 2 + (sy - hy) ** 2 < 121);
  for (let i = 0, n = 26000 * Q; i < n;) {
    const sx = 150 + R() * 710, sy = 18 + R() * 542; if (!okPt(sx, sy)) continue; i++;
    const [x, z] = W(sx, sy); push(x, 0, z, '#0e7a5c', -1, xDelay(x) * .25, 0, .15, .85);
  }
  for (let i = 0, n = 7000 * Q; i < n;) {
    const sx = 150 + R() * 710, sy = 18 + R() * 542; if (!okPt(sx, sy)) continue; i++;
    const [x, z] = W(sx, sy); push(x, -TH, z, '#0b5a46', -5, xDelay(x) * .25, -2.6, .15, .7);
  }
  for (let e = 0; e < OUTLINE.length; e++) {
    const [ax, ay] = W(...OUTLINE[e]), [bx, by] = W(...OUTLINE[(e + 1) % OUTLINE.length]);
    const len = Math.hypot(bx - ax, by - ay), n = Math.ceil(len / (small ? .14 : .08));
    for (let k = 0; k < n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = ay + (by - ay) * t;
      push(x, 0, z, '#3be8ff', -1, xDelay(x) * .22, 0, .14);
      push(x, -TH, z, '#2bb8d8', -1, xDelay(x) * .22, -2.6, .14, .7);
      if (k % 3 === 0) { const h = R(); push(x, -TH * h, z, '#2bb8d8', -1, xDelay(x) * .22, -2.6 * h, .12, .45); }
    }
  }
  for (const [hx, hz] of holes) for (let k = 0; k < 90 * Q + 20; k++) {
    const a = k / (90 * Q + 20) * Math.PI * 2, rr = k % 2 ? 1.1 : .75;
    push(hx + Math.cos(a) * rr, .01, hz + Math.sin(a) * rr, k % 2 ? '#ffc94a' : '#3be8ff', -1, xDelay(hx) * .22, 0, .12);
  }

  // rézpályák (Manhattan-útvonalak, 45°-os töréssel) és átvezetések
  const list = [...parts.entries()].map(([ref, p]) => ({ ref, ...p }));
  const centerOf = p => {
    if (p.kind === 'R' || p.kind === 'C') return p.vert ? [p.x + 10, p.y + 8.5] : [p.x + 9.5, p.y + 10];
    if (p.kind === 'TP') return [p.x + 10, p.y + 10];
    if (p.kind === 'CR') return [p.x + 19, p.y + 9.5];
    if (p.kind === 'CP') return [p.x + 20, p.y + 17.5];
    if (p.kind === 'L') return [p.x + 20, p.y + 9];
    if (p.kind === 'Q') return [p.x + 10, p.y + 16];
    return [p.x + p.w / 2, p.y + p.h / 2];
  };
  const small2 = list.filter(p => p.ref !== 'U1' && p.ref !== 'J2');
  const traceLine = (ax, az, bx, bz, d) => { const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / (small ? .2 : .13)));
    for (let k = 0; k <= n; k++) { const t = k / n; push(ax + (bx - ax) * t, .03, az + (bz - az) * t, '#ff8a3a', -2, d, .9, .11, .9); } };
  for (let i = 0; i < Math.min(150, small2.length); i++) {
    const a = small2[Math.floor(R() * small2.length)], ca = centerOf(a);
    const near = small2.filter(b => b !== a && Math.abs(centerOf(b)[0] - ca[0]) < 140 && Math.abs(centerOf(b)[1] - ca[1]) < 110);
    if (!near.length) continue;
    const b = near[Math.floor(R() * near.length)];
    const [ax, az] = W(...ca), [bx, bz] = W(...centerOf(b));
    const dx = bx - ax, dz = bz - az, c = Math.min(Math.abs(dx), Math.abs(dz)) * .6, d = .15 + xDelay(Math.min(ax, bx)) * .25;
    const mx = bx - Math.sign(dx) * c;
    traceLine(ax, az, mx, az, d); traceLine(mx, az, bx, az + Math.sign(dz) * c, d); traceLine(bx, az + Math.sign(dz) * c, bx, bz, d);
    for (let k = 0; k < 10; k++) { const ang = k / 10 * Math.PI * 2; push(mx + Math.cos(ang) * .28, .04, az + Math.sin(ang) * .28, '#ffc94a', -2, d, .9, .1); }
  }

  // alsó szitanyomat (csak alulról látszik)
  {
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 180; const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.font = '700 64px "Chakra Petch", Arial'; g.textAlign = 'center'; g.fillText(`APEX  ${job.pn}`, 450, 74);
    g.font = '600 40px "IBM Plex Sans", Arial'; g.fillText('Kézzel nem fogdosni!', 450, 148);
    const d = g.getImageData(0, 0, 900, 180).data, step = small ? 4 : 3;
    for (let y = 0; y < 180; y += step) for (let x = 0; x < 900; x += step) if (d[(y * 900 + x) * 4 + 3] > 128)
      push((x - 450) * .045, -TH - .02, -(y - 90) * .045 + 4, '#ffffff', -5, .2, -2.6, .12, .9);
  }

  // alkatrészek
  const PARTS = []; // index → adatok (kijelöléshez)
  const place = (tplName, pi, wx, wz, rot, sx = 1, sz = 1) => {
    const t = TPL[tplName]; if (!t) return;
    const p = PARTS[pi], tint = TINT[p.kind] || '#9d82ff', cs = Math.cos(rot), sn = Math.sin(rot);
    const base = .3 + xDelay(wx) * .42 + R() * .06, lift = 3.4 + R() * 1.8;
    for (let k = 0; k < t.role.length; k++) {
      const lx = t.pos[k * 3] * sx, ly = t.pos[k * 3 + 1], lz = t.pos[k * 3 + 2] * sz;
      const x = wx + lx * cs + lz * sn, z = wz - lx * sn + lz * cs;
      const roleCol = ROLE[t.role[k]];
      push(x, ly, z, roleCol || tint, pi, base, lift + ly * 1.2, roleCol ? .1 : .115, roleCol ? .8 : 1);
    }
  };
  for (const p of list) {
    const i = PARTS.length; PARTS.push(p);
    const [cx, cy] = centerOf(p), [wx, wz] = W(cx, cy), V = -Math.PI / 2;
    p.cw = [wx, wz];
    if (p.ref === 'U1') {
      p.kind = 'U'; p.label = 'FPGA, BGA tok';
      place('BGA', i, ...W(794, 112), 0, 9.2 / 8.8, 1.045); place('BGA', i, ...W(794, 229.5), 0, 9.2 / 8.8, 10.3 / 8.8);
    } else if (p.ref === 'J2') { place('Header', i, ...W(164, 297), V); }
    else if (p.kind === 'R') place('Res', i, wx, wz, p.vert ? V : 0);
    else if (p.kind === 'C') place('Cap', i, wx, wz, p.vert ? V : 0);
    else if (p.kind === 'CP') place('Elko', i, wx, wz, 0);
    else if (p.kind === 'CR') place('Diode', i, wx, wz, 0);
    else if (p.kind === 'L') place('Inductor', i, wx, wz, 0);
    else if (p.kind === 'Q') place('SOT', i, wx, wz, V);
    else if (p.kind === 'TP') place('TestPt', i, wx, wz, 0);
    else if (p.kind === 'U') { const bw = p.w - 14, bh = p.h - 12; place(p.quad ? 'QFP' : 'SOIC', i, wx, wz, 0, bw / U / 4, bh / U / 4); p.label = p.quad ? 'IC, QFP tok' : 'IC, SOIC tok'; }
  }
  for (const [ref, sy] of [['J3', 124], ['J4', 234]]) {
    const i = PARTS.length, p = { ref, kind: 'J', val: 'Aljzat, 8 pólus', x: 860, y: sy - 52, w: 42, h: 104 }; PARTS.push(p);
    p.cw = W(881, sy); place('Socket', i, ...p.cw, -Math.PI / 2);
  }

  // padló-rács a mélységérzethez
  for (let gx = -70; gx <= 70; gx += small ? 3 : 2) for (let gz = -60; gz <= 60; gz += small ? 3 : 2)
    push(gx, -14, gz, '#1d3c7a', -3, 0, -2, .22, .55 * Math.max(0, 1 - Math.hypot(gx, gz) / 75));

  const N = P.length / 3;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('aStart', new THREE.Float32BufferAttribute(S, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(Cc, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(PART, 1));
  geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(DEL, 1));
  geo.setAttribute('aLift', new THREE.Float32BufferAttribute(LIFT, 1));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(SIZE, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 120);

  const VERT = `
    uniform float uT, uTime, uHover, uSel, uFlag, uScanX, uScan, uExplode, uPx, uFade, uGlow, uBelow, uDim;
    attribute vec3 aStart; attribute vec3 aColor; attribute float aPart, aDelay, aLift, aSize;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float e = clamp((uT - aDelay) / .42, 0., 1.); e = e * e * (3. - 2. * e);
      float isP = step(0., aPart);
      float isH = step(abs(aPart - uHover), .5) * isP, isS = step(abs(aPart - uSel), .5) * isP, isF = step(abs(aPart - uFlag), .5) * isP;
      vec3 p = position;
      p.y += aLift * uExplode + isH * .5 + isS * 1.1;
      float ang = (1. - e) * 2.8, c = cos(ang), s = sin(ang);
      vec3 st = vec3(c * aStart.x - s * aStart.z, aStart.y, s * aStart.x + c * aStart.z);
      vec3 q = mix(st, p, e);
      q.y += sin(e * 3.14159) * 4. * fract(aDelay * 17.31 + aSize * 3.);
      q += (1. - e) * vec3(sin(uTime * 1.3 + aDelay * 40.), cos(uTime * 1.1 + aDelay * 31.), sin(uTime * .9 + aDelay * 23.)) * .8;
      vec4 mv = modelViewMatrix * vec4(q, 1.);
      gl_Position = projectionMatrix * mv;
      float dx = (p.x - uScanX) * 1.2, scan = uScan * exp(-dx * dx) * step(-1.5, aPart);
      float done = uScan * smoothstep(.5, -2., p.x - uScanX) * step(-.5, aPart) * .35;
      float flag = isF * (.55 + .45 * sin(uTime * 7.));
      vec3 col = aColor * (uGlow + isH * .7 + isS * .45 + done) * (1. - flag * .5) + vec3(.4, .95, 1.) * scan * 1.7 + vec3(1., .45, .1) * flag * 1.3;
      vColor = col * (1. - uDim * .62 * (1. - isS));
      vAlpha = (.18 + .82 * e) * uFade * (aPart < -4.5 ? uBelow : 1.);
      gl_PointSize = min(20., aSize * uPx * (1. + scan * .9 + isH * .3 + flag * .4 - isS * .3) / -mv.z);
    }`;
  const FRAG = `
    varying vec3 vColor; varying float vAlpha;
    void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.; if (r > 1.) discard;
      gl_FragColor = vec4(vColor * exp(-r * 3.2) * vAlpha, 1.); }`;
  const uniforms = { uT: { value: calm ? 9 : 0 }, uTime: { value: 0 }, uHover: { value: -9 }, uSel: { value: -9 }, uFlag: { value: -9 }, uScanX: { value: -99 }, uScan: { value: 0 },
    uExplode: { value: 0 }, uPx: { value: 1000 }, uFade: { value: 1 }, uGlow: { value: 1 }, uBelow: { value: .12 }, uDim: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const cloud = new THREE.Points(geo, mat);

  // AOI vonalkamera: külön pontfelhő, a pásztázással együtt mozog
  const head = new THREE.Group();
  {
    const t = TPL.AoiHead, hp = [], hc = [], hs = [];
    for (let k = 0; k < t.role.length; k++) {
      hp.push(t.pos[k * 3], t.pos[k * 3 + 1], t.pos[k * 3 + 2]);
      col.set(ROLE[t.role[k]] || '#5f7cff'); const kk = t.role[k] === 'Lens' ? 1.3 : .75; hc.push(col.r * kk, col.g * kk, col.b * kk); hs.push(t.role[k] === 'Lens' ? .16 : .12);
    }
    const g = new THREE.BufferGeometry(), n = hp.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    g.setAttribute('aStart', new THREE.Float32BufferAttribute(hp, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(hc, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(-4), 1));
    g.setAttribute('aDelay', new THREE.Float32BufferAttribute(new Array(n).fill(0), 1));
    g.setAttribute('aLift', new THREE.Float32BufferAttribute(new Array(n).fill(0), 1));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(hs, 1));
    const hu = { ...THREE.UniformsUtils.clone(uniforms), uT: { value: 9 } };
    head.add(new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: hu, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    head.userData.u = hu;
    // fényfüggöny a kamera alatt: függőleges sík a Z tengely mentén, lefelé halványul
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(58, 9.5), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uA; varying vec2 vUv; void main(){ float edge = smoothstep(0., .05, vUv.x) * smoothstep(1., .95, vUv.x); gl_FragColor = vec4(vec3(.3,.85,1.) * (pow(vUv.y, 1.8) * .5 + .12) * edge * uA, 1.); }',
    }));
    sheet.rotation.y = Math.PI / 2; sheet.position.y = -4.75;
    head.add(sheet); head.userData.sheet = sheet;
    head.position.set(minX - 8, 9.5, 0);
  }

  // ---------- jelenet ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x040810, 1);
  const scene = new THREE.Scene(); scene.add(cloud, head);
  const camera = new THREE.PerspectiveCamera(36, 1, .5, 600);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: .07, minDistance: 6, maxDistance: 220, autoRotate: !calm, autoRotateSpeed: 1.1, enabled: false, zoomSpeed: .9 });
  let fitDist = 90, portrait = false;
  function size() {
    const w = ov.clientWidth, h = ov.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w / h < .8 ? 52 : 36; camera.updateProjectionMatrix();
    uniforms.uPx.value = head.userData.u.uPx.value = h * renderer.getPixelRatio() * .5 / Math.tan(camera.fov * Math.PI / 360);
    const hf = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
    portrait = w / h < .8;
    fitDist = portrait ? Math.max(31 / Math.tan(hf), 42 / Math.tan(camera.fov * Math.PI / 360)) * 1.08
      : Math.max(44 / Math.tan(hf), 34 / Math.tan(camera.fov * Math.PI / 360)) * .95;
  }
  const ro = new ResizeObserver(size); ro.observe(ov); size();
  const home = () => { const az = portrait ? 1.45 : .5, el = portrait ? .78 : .62; return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(fitDist); };
  camera.position.set(0, fitDist * 1.25, fitDist * .9); controls.target.set(0, 0, 0); camera.lookAt(0, 0, 0);

  // ---------- állapot és animációk ----------
  let tween = null;   // { from:{p,t}, to:{p,t}, t0, dur }
  const fly = (pos, tgt, dur = 900) => { tween = { fp: camera.position.clone(), ft: controls.target.clone(), tp: pos, tt: tgt, t0: performance.now(), dur: calm ? 1 : dur }; };
  fly(home(), new THREE.Vector3(), calm ? 1 : 3400);
  const flagged = (() => { const cand = PARTS.map((p, i) => [p, i]).filter(([p]) => p.kind === 'R' || p.kind === 'C'); return cand.length ? cand[Math.floor(R() * cand.length)][1] : -1; })();
  let scanState = 'idle', scan0 = 0, explodeTo = 0, sel = -1, hover = -1, revealed = false;
  const scanBar = $('.a3-scan'), scanTxt = $('.a3-scan span'), scanFill = $('.a3-scan em'), res = $('.a3-res');
  const SCAN_MS = 4600;
  function startScan() {
    if (scanState === 'run') return;
    res.hidden = true; uniforms.uFlag.value = -9;
    if (calm) { finishScan(); return; }
    scanState = 'run'; scan0 = performance.now(); scanBar.hidden = false; chime?.([520, 780], .05, 'sine', .02);
  }
  function finishScan() {
    scanState = 'done'; scanBar.hidden = true; uniforms.uScan.value = 0; head.userData.sheet.material.uniforms.uA.value = 0;
    uniforms.uFlag.value = flagged;
    const ok = PARTS.length - (flagged >= 0 ? 1 : 0);
    res.innerHTML = `<b>Vizsgálat kész</b><span>${ok} alkatrész rendben${flagged >= 0 ? ', 1 hamis riasztás' : ''}.</span>${flagged >= 0 ? '<button data-k="show">Mutasd</button>' : ''}`;
    res.hidden = false; chime?.([880, 1320], .06, 'sine', .025);
  }
  let built = false;

  // ---------- kijelölés ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); plane.constant = -(.5 + uniforms.uExplode.value * 4.2);
    if (!ray.ray.intersectPlane(plane, hit)) return -1;
    const sx = hit.x * U + CX, sy = hit.z * U + CY; let best = -1, ba = 1e9;
    PARTS.forEach((p, i) => { if (sx >= p.x && sx <= p.x + p.w && sy >= p.y && sy <= p.y + p.h && p.w * p.h < ba) { ba = p.w * p.h; best = i; } });
    return best;
  }
  const tip = $('.a3-tip'), card = $('.a3-card');
  function showCard(i) {
    sel = i; uniforms.uSel.value = i;
    if (i < 0) { card.hidden = true; return; }
    const p = PARTS[i], isF = i === flagged && scanState === 'done';
    const mmX = ((p.x + p.w / 2 - 150) * .225).toFixed(1).replace('.', ','), mmY = ((560 - p.y - p.h / 2) * .225).toFixed(1).replace('.', ',');
    card.innerHTML = `<button class="a3-cx" aria-label="Bezárás">✕</button>
      <span class="a3-kind" style="--k:${TINT[p.kind] || '#9d82ff'}">${esc(p.label || KIND_HU[p.kind] || 'Alkatrész')}</span>
      <h3>${esc(p.ref)}</h3><p class="a3-val">${esc(p.val)}</p>
      <dl><dt>Pozíció</dt><dd>X ${mmX} mm, Y ${mmY} mm</dd>
        ${p.polar ? '<dt>Polaritás</dt><dd>Ellenőrizve, jó irányban</dd>' : ''}
        <dt>AOI</dt><dd class="${isF ? 'warn' : 'ok'}">${isF ? 'Hamis riasztás' : scanState === 'done' ? 'Rendben' : 'Még nem vizsgált'}</dd></dl>
      ${isF ? '<p class="a3-note">A kamera hiányt jelzett, pedig az alkatrész a helyén van. Csak a forrasz csillog túl szépen. Klasszikus péntek délutáni riasztás.</p>' : ''}
      ${PARTS[i].ref.startsWith('J3') || PARTS[i].ref.startsWith('J4') ? '' : '<button class="a3-mention">Megemlítés a chatben</button>'}`;
    card.hidden = false;
    if (isF && !revealed) { revealed = true; unlock?.('falsecall'); }
    const [wx, wz] = p.cw, tgt = new THREE.Vector3(wx, uniforms.uExplode.value * 4 + .6, wz);
    const dir = camera.position.clone().sub(controls.target).normalize();
    const d = Math.min(30, Math.max(9, Math.max(p.w, p.h) / U * 3.2));
    fly(tgt.clone().add(dir.multiplyScalar(d)), tgt, 850);
    controls.autoRotate = false; $('[data-k="spin"]').setAttribute('aria-pressed', 'false');
  }
  card.addEventListener('click', e => {
    if (e.target.closest('.a3-cx')) { showCard(-1); return; }
    if (e.target.closest('.a3-mention')) { const ref = PARTS[sel].ref; close(); mention?.(ref); }
  });
  res.addEventListener('click', e => { if (e.target.closest('[data-k="show"]')) { res.hidden = true; showCard(flagged); } });

  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointermove', e => {
    if (!built || e.pointerType === 'touch') return;
    const i = pick(e); hover = i; uniforms.uHover.value = i;
    canvas.style.cursor = i >= 0 ? 'pointer' : 'grab';
    if (i < 0 || down) { tip.hidden = true; return; }
    tip.hidden = false; tip.innerHTML = `<b>${esc(PARTS[i].ref)}</b>${esc(PARTS[i].val)}`;
    tip.style.transform = `translate(${e.clientX + 14}px,${e.clientY + 14}px)`;
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; uniforms.uHover.value = -9; });
  canvas.addEventListener('pointerup', e => {
    if (!down || !built) { down = null; return; }
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
    if (moved > 6) return;
    const i = pick(e); if (i >= 0) { showCard(i); chime?.([1200], .03, 'sine', .015); } else if (sel >= 0) showCard(-1);
  });
  controls.addEventListener('start', () => { if (controls.autoRotate) { controls.autoRotate = false; $('[data-k="spin"]').setAttribute('aria-pressed', 'false'); } });

  const toggleExplode = () => { explodeTo = explodeTo ? 0 : 1; $('[data-k="explode"]').setAttribute('aria-pressed', String(!!explodeTo)); };
  const toggleSpin = () => { controls.autoRotate = !controls.autoRotate; $('[data-k="spin"]').setAttribute('aria-pressed', String(controls.autoRotate)); };
  $('.a3-bar').addEventListener('click', e => {
    const k = e.target.closest('button')?.dataset.k; if (!built) return;
    if (k === 'scan') startScan(); if (k === 'explode') toggleExplode(); if (k === 'spin') toggleSpin();
  });
  $('.a3-x').addEventListener('click', () => close());
  const onKey = e => {
    if (e.target.closest?.('input,textarea,select')) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); sel >= 0 ? showCard(-1) : close(); }
    else if (!built) return;
    else if (e.key === ' ') { e.preventDefault(); startScan(); }
    else if (e.key === 'e' || e.key === 'E') toggleExplode();
    else if (e.key === 'r' || e.key === 'R') toggleSpin();
  };
  addEventListener('keydown', onKey, true);

  // ---------- rajzolás ----------
  $('.a3-load').remove();
  scanTxt.textContent = '';
  ctxInfo();
  function ctxInfo() { ov.dataset.points = N; ov.dataset.parts = PARTS.length; }
  let raf = 0, last = performance.now(), t0 = last, closing = 0;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, .05); last = now;
    uniforms.uTime.value = head.userData.u.uTime.value = (now - t0) / 1000;
    if (!calm && uniforms.uT.value < 9) uniforms.uT.value += dt / 3.1;
    if (!built && uniforms.uT.value > 1.12) { built = true; controls.enabled = true; uniforms.uT.value = 9; setTimeout(() => ov.isConnected && scanState === 'idle' && startScan(), 450); }
    if (calm && !built) { built = true; controls.enabled = true; finishScan(); }
    uniforms.uDim.value += ((sel >= 0 ? 1 : 0) - uniforms.uDim.value) * Math.min(1, dt * 5);
    const ex = uniforms.uExplode.value; uniforms.uExplode.value = ex + (explodeTo - ex) * Math.min(1, dt * (calm ? 99 : 3.2));
    if (tween) {
      const k = Math.min(1, (now - tween.t0) / tween.dur), e = ease(k);
      camera.position.lerpVectors(tween.fp, tween.tp, e); controls.target.lerpVectors(tween.ft, tween.tt, e);
      if (k >= 1) tween = null;
      camera.lookAt(controls.target);
      if (controls.enabled) controls.update(dt);
    } else if (controls.enabled) controls.update(dt);
    uniforms.uBelow.value = .1 + .9 * Math.min(1, Math.max(0, (2 - camera.position.y) / 8));
    // pásztázás
    if (scanState === 'run') {
      const k = Math.min(1, (now - scan0) / SCAN_MS), x = minX - 6 + (span + 12) * k;
      uniforms.uScanX.value = x; uniforms.uScan.value = Math.min(1, k * 12, (1 - k) * 12 + .0);
      head.position.x = x; head.position.y = 9.5 + uniforms.uExplode.value * 4.5;
      head.userData.sheet.material.uniforms.uA.value = uniforms.uScan.value;
      const n = PARTS.reduce((a, p) => a + (p.cw[0] < x ? 1 : 0), 0);
      scanTxt.textContent = `Vizsgálat: ${n} / ${PARTS.length} alkatrész`; scanFill.style.width = (k * 100).toFixed(1) + '%';
      if (k >= 1) finishScan();
    } else if (scanState !== 'run') {
      head.position.x += ((minX - 9) - head.position.x) * Math.min(1, dt * 2);
      head.position.y = 9.5 + uniforms.uExplode.value * 4.5;
    }
    if (closing) {
      const k = Math.min(1, (now - closing) / 380);
      uniforms.uFade.value = head.userData.u.uFade.value = 1 - k;
      if (k >= 1) { dispose(); return; }
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function close() {
    if (closing) return; closing = performance.now(); ov.classList.remove('in'); ov.classList.add('out');
    if (calm) dispose();
  }
  function dispose() {
    cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('keydown', onKey, true);
    controls.dispose(); geo.dispose(); mat.dispose();
    head.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    renderer.dispose(); ov.remove(); open = false;
  }
}

function css() {
  if (document.getElementById('aoi3d-css')) return;
  const st = document.createElement('style'); st.id = 'aoi3d-css';
  st.textContent = `
  .aoi3d{position:fixed;inset:0;z-index:150;background:#040810;color:#dbe9ff;font:400 13px/1.45 "IBM Plex Sans",Arial,sans-serif;opacity:0;transition:opacity .45s}
  .aoi3d.in{opacity:1}.aoi3d.out{opacity:0;transition-duration:.38s}
  .aoi3d canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none}
  .aoi3d canvas:active{cursor:grabbing}
  .aoi3d button{font:inherit;color:inherit;cursor:pointer}
  .a3-load{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:14px;font:600 13px "Chakra Petch",sans-serif;letter-spacing:.06em;color:#7fd8ff}
  .a3-load i{width:46px;height:46px;border-radius:50%;border:2px solid #16314f;border-top-color:#3be8ff;animation:a3spin .9s linear infinite}
  @keyframes a3spin{to{transform:rotate(1turn)}}
  .a3-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;gap:18px;padding:18px 20px;pointer-events:none}
  .a3-top>*{pointer-events:auto}
  .a3-id b{display:block;font:700 26px/1 "Chakra Petch",sans-serif;letter-spacing:.02em;color:#fff;text-shadow:0 0 18px rgba(59,232,255,.55)}
  .a3-id span{display:block;margin-top:6px;color:#7f9cc2;font-size:12.5px}
  .a3-id em{font-style:normal;color:#3be8ff;margin-left:6px}
  .a3-scan{margin:4px auto 0;width:min(380px,40vw);text-align:center;font:600 12.5px "Chakra Petch",sans-serif;letter-spacing:.04em;color:#9feaff}
  .a3-scan i{display:block;height:3px;border-radius:3px;background:#13243c;overflow:hidden;margin-bottom:7px}
  .a3-scan em{display:block;height:100%;width:0;background:linear-gradient(90deg,#1e88ff,#3be8ff);box-shadow:0 0 12px #3be8ff}
  .a3-x{margin-left:auto;width:40px;height:40px;border-radius:50%;border:1px solid #20385a;background:rgba(8,16,30,.7);font-size:15px;backdrop-filter:blur(6px);transition:background .2s,border-color .2s}
  .a3-x:hover{background:#12243e;border-color:#3be8ff}
  .a3-tip{position:fixed;left:0;top:0;pointer-events:none;padding:6px 10px;border-radius:6px;background:rgba(6,14,28,.9);border:1px solid #1f3d63;font-size:12px;white-space:nowrap}
  .a3-tip b{font-family:"Chakra Petch",sans-serif;color:#3be8ff;margin-right:8px}
  .a3-card{position:absolute;right:20px;top:84px;width:280px;padding:18px 18px 16px;border-radius:14px;background:rgba(7,14,28,.86);border:1px solid #1d3658;
    box-shadow:0 30px 60px -20px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.05);backdrop-filter:blur(10px);animation:a3in .35s cubic-bezier(.2,.9,.3,1.1)}
  @keyframes a3in{from{opacity:0;transform:translateY(10px) scale(.97)}}
  .a3-cx{position:absolute;right:10px;top:10px;width:28px;height:28px;border:0;border-radius:50%;background:transparent;color:#7f9cc2}
  .a3-cx:hover{background:#12243e;color:#fff}
  .a3-kind{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:#9fb6d6}
  .a3-kind::before{content:"";width:9px;height:9px;border-radius:50%;background:var(--k);box-shadow:0 0 10px var(--k)}
  .a3-card h3{margin:8px 0 2px;font:700 30px/1 "Chakra Petch",sans-serif;color:#fff}
  .a3-val{margin:0 0 12px;color:#c3d6f2;font-size:14px}
  .a3-card dl{display:grid;grid-template-columns:auto 1fr;gap:5px 12px;margin:0;font-size:12.5px}
  .a3-card dt{color:#7088aa}.a3-card dd{margin:0;color:#dbe9ff}
  .a3-card dd.ok{color:#3cf0a0}.a3-card dd.warn{color:#ffb347}
  .a3-note{margin:12px 0 0;padding:10px 12px;border-radius:8px;background:rgba(255,160,60,.1);border:1px solid rgba(255,170,70,.3);color:#ffd9a8;font-size:12.5px}
  .a3-mention{margin-top:14px;width:100%;padding:9px;border-radius:8px;border:1px solid #23507e;background:#0d2240;transition:background .2s}
  .a3-mention:hover{background:#143059}
  .a3-res{position:absolute;left:50%;top:22px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:10px 12px 10px 16px;border-radius:999px;
    background:rgba(7,14,28,.88);border:1px solid #1d3658;backdrop-filter:blur(8px);animation:a3in .4s cubic-bezier(.2,.9,.3,1.1);white-space:nowrap}
  .a3-res b{font:700 13px "Chakra Petch",sans-serif;color:#3cf0a0;letter-spacing:.03em}
  .a3-res span{color:#c3d6f2}
  .a3-res button{padding:6px 12px;border-radius:999px;border:0;background:#ffb347;color:#2a1405;font-weight:600}
  .a3-bar{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:7px;border-radius:14px;
    background:rgba(7,14,28,.8);border:1px solid #1a3152;backdrop-filter:blur(10px);max-width:calc(100vw - 24px)}
  .a3-bar button{padding:9px 14px;border-radius:9px;border:1px solid transparent;background:transparent;color:#b9cbe6;font-weight:500;white-space:nowrap;transition:background .2s,color .2s}
  .a3-bar button:hover{background:#10223b;color:#fff}
  .a3-bar button[data-k="scan"]{background:linear-gradient(135deg,#1e88ff,#2fd3ff);color:#03101f;font-weight:600}
  .a3-bar button[aria-pressed="true"]{border-color:#2a6aa6;color:#3be8ff;background:#0c2038}
  .a3-hint{padding:0 10px 0 6px;color:#5f7898;font-size:12px;white-space:nowrap}
  .aoi3d button:focus-visible{outline:2px solid #3be8ff;outline-offset:2px}
  @media (max-width:760px){
    .a3-top{padding:12px 12px}.a3-id b{font-size:21px}.a3-scan{position:absolute;left:12px;right:12px;top:64px;width:auto}
    .a3-hint{display:none}.a3-bar{bottom:12px;gap:4px}.a3-bar button{padding:9px 11px;font-size:12.5px}
    .a3-card{left:12px;right:12px;top:auto;bottom:74px;width:auto}
    .a3-res{top:64px;white-space:normal;flex-wrap:wrap;justify-content:center;border-radius:14px;width:calc(100vw - 24px);text-align:center}
  }
  @media (prefers-reduced-motion:reduce){.aoi3d,.a3-card,.a3-res{transition:none;animation:none}}`;
  document.head.appendChild(st);
}
