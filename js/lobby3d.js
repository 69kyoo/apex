// =====================================================================
//  APEX UDVAR 3D — low-poly, pixeles „indie” változat.
//  Ugyanaz a világ és ugyanaz a csatorna, mint a 2D-s udvaron:
//  a 2D-s és a 3D-s játékosok látják egymást.
// =====================================================================
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { W, H, BUILDINGS, TREES, LAMPS, KIOSK, BOARD, SPAWN, SOLIDS, VT, initialVehicles, buildGround, rng, clamp, lerp, angLerp, esc, wrap } from './lobby.js';

const S = 0.1;                       // 2D egység → 3D egység
const TAU = Math.PI * 2;
const HEIGHT = { office: 16, canteen: 7, factory: 13, warehouse: 10, kiosk: 3.5, guard: 3.5 };
const PALETTE = { skin: 0xe8b98a, pants: 0x2d3748, glass: 0x24323f, tire: 0x1a1a1a };
const mats = new Map();
const lam = (color, extra = {}) => {
  const k = color + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
  return mats.get(k);
};
const box = (w, h, d, color, extra) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color, extra)); m.castShadow = true; m.receiveShadow = true; return m; };
const nearest = t => { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; };

// ---------------------------------------------------------------- MODELLEK
function facade(w, h, kind, seed, front) {
  const r = rng(seed), px = 8, cw = Math.max(16, Math.round(w * px)), ch = Math.max(16, Math.round(h * px));
  const c = document.createElement('canvas'), e = document.createElement('canvas');
  c.width = e.width = cw; c.height = e.height = ch;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  const base = { office: '#c9ced3', canteen: '#d8b48c', factory: '#9fb0a6', warehouse: '#b9a585', kiosk: '#f2e6d0', guard: '#c2c9cf' }[kind];
  g.fillStyle = base; g.fillRect(0, 0, cw, ch); ge.fillStyle = '#000'; ge.fillRect(0, 0, cw, ch);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, cw, px * .6);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, ch - px * .5, cw, px * .5);
  if (kind === 'warehouse' && front) {
    for (let x = 3; x < w - 6; x += 11) {
      g.fillStyle = '#5b5f63'; g.fillRect(x * px, ch - 7 * px, 7 * px, 7 * px);
      g.fillStyle = 'rgba(255,255,255,.12)'; for (let y = 0; y < 7; y += .7) g.fillRect(x * px, ch - (7 - y) * px, 7 * px, 2);
      g.fillStyle = '#e0b020'; g.fillRect(x * px, ch - 7.4 * px, 7 * px, .4 * px);
    }
    return [nearest(new THREE.CanvasTexture(c)), nearest(new THREE.CanvasTexture(e))];
  }
  const floor = kind === 'factory' ? 6 : kind === 'warehouse' ? 5 : 3, ww = kind === 'office' ? 1.6 : 1.4, step = kind === 'office' ? 2.2 : 3;
  for (let y = 1.2; y < h - 1.4; y += floor) for (let x = 1; x < w - 1.6; x += step) {
    const wy = ch - (y + 1.3) * px;
    g.fillStyle = '#2b3d4f'; g.fillRect(x * px, wy, ww * px, 1.3 * px);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x * px, wy, ww * px * .35, 1.3 * px);
    if (r() < .5) { ge.fillStyle = r() < .7 ? '#ffd27a' : '#bfe3ff'; ge.fillRect(x * px, wy, ww * px, 1.3 * px); }
  }
  if (front && (kind === 'office' || kind === 'canteen' || kind === 'guard')) {
    const dx = w / 2 - 1; g.fillStyle = '#3a2a1e'; g.fillRect(dx * px, ch - 2.4 * px, 2 * px, 2.4 * px);
    ge.fillStyle = '#7a5a30'; ge.fillRect(dx * px, ch - 2.4 * px, 2 * px, 2.4 * px);
  }
  return [nearest(new THREE.CanvasTexture(c)), nearest(new THREE.CanvasTexture(e))];
}
function labelTex(text, w, h, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d'); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.min(c.height * .6, 900 / Math.max(3, text.length))}px "Chakra Petch", sans-serif`; g.fillText(text, 256, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildBuilding(b, i, windowMats) {
  const w = b.w * S, d = b.h * S, h = HEIGHT[b.kind], grp = new THREE.Group();
  const [fT, fE] = facade(w, h, b.kind, i * 7 + 1, true), [bT, bE] = facade(w, h, b.kind, i * 7 + 2, false), [sT, sE] = facade(d, h, b.kind, i * 7 + 3, false);
  const mk = (map, emissiveMap) => { const m = new THREE.MeshLambertMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0 }); windowMats.push(m); return m; };
  const roof = new THREE.MeshLambertMaterial({ color: b.roof });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mk(sT, sE), mk(sT, sE), roof, roof, mk(fT, fE), mk(bT, bE)]);
  body.position.y = h / 2; body.castShadow = body.receiveShadow = true; grp.add(body);
  const rim = box(w + .4, .5, d + .4, new THREE.Color(b.roof).multiplyScalar(.7).getHex()); rim.position.y = h + .25; grp.add(rim);
  const top = box(w - .4, .2, d - .4, b.roof); top.position.y = h + .4; grp.add(top);
  if (b.kind === 'factory') {
    for (let x = -w / 2 + 4; x < w / 2 - 3; x += 7) {
      const st = box(.4, 3.2, d - 4, 0x8fb3c4); st.position.set(x, h + 1.6, 0); st.rotation.z = .55; grp.add(st);
      const bk = box(.3, 2.4, d - 4, 0x55655c); bk.position.set(x + 1.1, h + 1.2, 0); grp.add(bk);
    }
    for (const [cx, cz] of [[w / 2 - 6, -d / 2 + 6], [w / 2 - 12, -d / 2 + 6]]) {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.3, 12, 8), lam(0x8a6d5a)); ch.position.set(cx, h + 6, cz); ch.castShadow = true; grp.add(ch);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, .8, 8), lam(0xd9534f)); band.position.set(cx, h + 10.5, cz); grp.add(band);
      grp.userData.chimneys = (grp.userData.chimneys || []).concat([[b.x * S + w / 2 + cx, h + 12.2, b.y * S + d / 2 + cz]]);
    }
  } else if (b.kind === 'office') {
    const ac = box(4, 1.6, 3, 0x9aa3a8); ac.position.set(w / 2 - 4, h + 1.2, d / 2 - 4); grp.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .2, 6), lam(0x444b50)); fan.position.set(w / 2 - 4, h + 2.1, d / 2 - 4); grp.add(fan); grp.userData.fan = fan;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 6, 4), lam(0x666666)); ant.position.set(-w / 2 + 3, h + 3.4, -d / 2 + 3); grp.add(ant);
    const tip = box(.4, .4, .4, 0xff3030, { emissive: 0xff2020, emissiveIntensity: 1 }); tip.position.set(-w / 2 + 3, h + 6.5, -d / 2 + 3); grp.add(tip); grp.userData.blink = tip;
  } else if (b.kind === 'kiosk') {
    const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d');
    for (let x = 0; x < 64; x += 8) { g.fillStyle = x / 8 % 2 ? '#ffffff' : '#c0392b'; g.fillRect(x, 0, 8, 8); }
    const aw = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, .2, 2.2), new THREE.MeshLambertMaterial({ map: nearest(new THREE.CanvasTexture(c)) }));
    aw.position.set(0, h - .4, d / 2 + .9); aw.rotation.x = .35; aw.castShadow = true; grp.add(aw);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.9, .6, 1.4, 8), lam(0xffffff)); cup.position.set(0, h + 1.2, 0); grp.add(cup);
    const cof = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .1, 8), lam(0x5a3420)); cof.position.set(0, h + 1.9, 0); grp.add(cof);
  }
  if (w > 6) {
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 2, b.name.length * 4.5), Math.min(d - 2, 6)), new THREE.MeshBasicMaterial({ map: labelTex(b.name, 512, 120, 'rgba(255,255,255,.55)'), transparent: true, depthWrite: false }));
    lbl.rotation.x = -Math.PI / 2; lbl.position.set(0, h + .52, 0); grp.add(lbl);
  }
  grp.position.set(b.x * S + w / 2, 0, b.y * S + d / 2);
  return grp;
}
function buildPerson(color, hat) {
  const g = new THREE.Group(), legs = [], arms = [];
  for (const z of [-.24, .24]) { const l = box(.34, .9, .32, PALETTE.pants); l.geometry.translate(0, -.45, 0); l.position.set(0, .9, z); g.add(l); legs.push(l); }
  const body = box(.55, .9, .9, new THREE.Color(color).getHex()); body.position.y = 1.35; g.add(body);
  const vest = box(.57, .14, .92, 0xf2f2f2); vest.position.y = 1.4; g.add(vest);
  for (const z of [-.56, .56]) { const a = box(.26, .8, .24, new THREE.Color(color).getHex()); a.geometry.translate(0, -.36, 0); a.position.set(0, 1.75, z); g.add(a); arms.push(a); }
  const head = box(.6, .6, .6, PALETTE.skin); head.position.y = 2.12; g.add(head);
  const eye = box(.05, .1, .1, 0x1d2327); for (const z of [-.14, .14]) { const e = eye.clone(); e.position.set(.31, 2.18, z); g.add(e); }
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(.38, .42, .26, 8), lam(new THREE.Color(hat).getHex())); helm.position.y = 2.53; helm.castShadow = true; g.add(helm);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .06, 8), lam(new THREE.Color(hat).getHex())); brim.position.set(.08, 2.42, 0); g.add(brim);
  g.userData = { legs, arms };
  return g;
}
function buildVehicle(type, color) {
  const T = VT[type], L = T.L * S, Wd = T.Wd * S, g = new THREE.Group(), col = new THREE.Color(color || '#888').getHex();
  const wheel = (x, z, r = .38) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .3, 8), lam(PALETTE.tire)); m.rotation.x = Math.PI / 2; m.position.set(x, r, z); m.castShadow = true; g.add(m); };
  const lights = (x, y, z) => {
    for (const s of [-1, 1]) {
      const hl = box(.08, .18, .32, 0xfff2c0, { emissive: 0xfff2c0, emissiveIntensity: .8 }); hl.position.set(x, y, s * z); g.add(hl);
      const tl = box(.08, .18, .32, 0x8b1a1a, { emissive: 0xff2020, emissiveIntensity: .4 }); tl.position.set(-x, y, s * z); g.add(tl);
    }
  };
  if (type === 'forklift') {
    const b = box(L * .7, .9, Wd, col); b.position.set(-L * .12, .75, 0); g.add(b);
    const cw = box(L * .22, 1.1, Wd, 0x3a3a3a); cw.position.set(-L * .4, .85, 0); g.add(cw);
    for (const z of [-Wd / 2 + .1, Wd / 2 - .1]) for (const x of [-L * .35, L * .1]) { const p = box(.1, 1.4, .1, 0x222222); p.position.set(x, 2, z); g.add(p); }
    const rf = box(L * .55, .1, Wd, 0x222222); rf.position.set(-L * .12, 2.7, 0); g.add(rf);
    const mast = box(.16, 3, Wd * .8, 0x444444); mast.position.set(L * .3, 1.6, 0); g.add(mast);
    for (const z of [-.35, .35]) { const f = box(1.4, .08, .14, 0x9aa0a6); f.position.set(L * .3 + .7, .3, z); g.add(f); }
    const seat = box(.4, .4, .5, 0x222222); seat.position.set(-L * .15, 1.4, 0); g.add(seat);
    wheel(-L * .3, Wd / 2, .32); wheel(-L * .3, -Wd / 2, .32); wheel(L * .18, Wd / 2, .38); wheel(L * .18, -Wd / 2, .38);
    return g;
  }
  if (type === 'cart') {
    const b = box(L, .5, Wd, col); b.position.y = .55; g.add(b);
    const seat = box(L * .3, .5, Wd * .9, 0x2f9c58); seat.position.set(-L * .05, 1, 0); g.add(seat);
    for (const x of [-L * .35, L * .2]) for (const z of [-Wd / 2 + .1, Wd / 2 - .1]) { const p = box(.08, 1.5, .08, 0xdddddd); p.position.set(x, 1.5, z); g.add(p); }
    const rf = box(L * .75, .1, Wd, 0xffffff); rf.position.set(-L * .07, 2.25, 0); g.add(rf);
    wheel(-L * .32, Wd / 2, .3); wheel(-L * .32, -Wd / 2, .3); wheel(L * .32, Wd / 2, .3); wheel(L * .32, -Wd / 2, .3);
    lights(L / 2, .6, Wd * .3);
    return g;
  }
  const van = type === 'van';
  const b = box(L, .8, Wd, col); b.position.y = .7; g.add(b);
  const cab = van ? box(L * .78, 1.3, Wd * .96, col) : box(L * .5, .65, Wd * .86, col);
  cab.position.set(van ? -L * .1 : -L * .06, van ? 1.75 : 1.42, 0); g.add(cab);
  const ws = box(.1, van ? .8 : .55, Wd * .78, PALETTE.glass); ws.position.set(van ? L * .29 : L * .19, van ? 1.75 : 1.42, 0); ws.rotation.z = van ? 0 : .35; g.add(ws);
  const sw = box(van ? L * .16 : L * .4, van ? .6 : .45, Wd * .88, PALETTE.glass); sw.position.set(van ? L * .2 : -L * .06, van ? 1.85 : 1.42, 0); g.add(sw);
  if (van) { const st = box(L * .6, .3, Wd * .97, 0x3a9d5d); st.position.set(-L * .16, 1.4, 0); g.add(st); }
  wheel(-L * .3, Wd / 2); wheel(-L * .3, -Wd / 2); wheel(L * .3, Wd / 2); wheel(L * .3, -Wd / 2);
  lights(L / 2 + .01, .8, Wd * .33);
  return g;
}

// ---------------------------------------------------------------- JÁTÉK
let G = null;

export function openLobby3D({ api, me, toast, unlock, chime, onSwitch }) {
  if (G) return;
  const root = document.createElement('div');
  root.className = 'lob l3';
  root.innerHTML = `
    <canvas class="lob-c l3-c"></canvas>
    <div class="l3-tags" id="l3Tags"></div>
    <div class="lob-hud">
      <div class="lob-title"><b>APEX</b> UDVAR <em>3D</em> <span id="lobOn">1 bent</span></div>
      <ul class="lob-list" id="lobList"></ul>
    </div>
    <button class="lob-x" id="lobX">Vissza a munkához (Esc)</button>
    <button class="lob-sw" id="lobSw" title="Váltás 2D nézetre">🗺️ 2D</button>
    <div class="lob-help" id="lobHelp">
      <b>Irányítás</b>
      <span><kbd>W</kbd><kbd>S</kbd> előre/hátra · <kbd>A</kbd><kbd>D</kbd> fordulás</span>
      <span><kbd>E</kbd> beszállás / kiszállás / használat</span>
      <span><kbd>Space</kbd> kézifék · <kbd>H</kbd> duda</span>
      <span><kbd>T</kbd> vagy <kbd>Enter</kbd> beszéd · <kbd>1</kbd>–<kbd>4</kbd> emoji</span>
      <span>egér húzás / görgő: kamera · <kbd>C</kbd> közel/távol</span>
      <span><kbd>N</kbd> éjjel/nappal · <kbd>P</kbd> pixel · <kbd>M</kbd> hang</span>
      <small>F1 / ? elrejti ezt</small>
    </div>
    <div class="lob-prompt" id="lobPrompt" hidden></div>
    <div class="lob-speed" id="lobSpeed" hidden></div>
    <canvas class="lob-mini" id="lobMini" width="220" height="152"></canvas>
    <form class="lob-chat" id="lobChat" hidden><input maxlength="90" placeholder="Mondj valamit… (Enter)" autocomplete="off"></form>
    <div class="lob-touch" id="lobTouch"><div class="stick"><i></i></div><div class="btns"><button data-k="e">E</button><button data-k="h">📯</button><button data-k="t">💬</button></div></div>`;
  document.body.appendChild(root);
  document.body.classList.add('lob-open');
  const $ = s => root.querySelector(s);
  const cv = $('.l3-c'), tagsEl = $('#l3Tags');

  // ---------- renderer / jelenet ----------
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, .5, 600);
  const fog = new THREE.Fog(0x9fd3e6, 70, 230); scene.fog = fog;
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x4a7436, 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
  sun.shadow.bias = -.002; scene.add(sun, sun.target);
  let pix = innerWidth < 700 ? 2 : 3, cw = 0, ch = 0;
  function resize() {
    cw = innerWidth; ch = innerHeight;
    renderer.setSize(Math.ceil(cw / pix), Math.ceil(ch / pix), false);
    camera.aspect = cw / ch; camera.updateProjectionMatrix();
  }
  resize(); addEventListener('resize', resize);

  // talaj: a 2D-s udvar térképe textúrának
  const groundCanvas = buildGround(true);
  const gtex = new THREE.CanvasTexture(groundCanvas); gtex.colorSpace = THREE.SRGBColorSpace; gtex.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), new THREE.MeshLambertMaterial({ map: gtex }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(W * S / 2, 0, H * S / 2); ground.receiveShadow = true; scene.add(ground);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), lam(0x3f6a2e)); outside.rotation.x = -Math.PI / 2; outside.position.set(W * S / 2, -.05, H * S / 2); scene.add(outside);

  // épületek
  const windowMats = [], chimneys = [], fans = [], blinks = [];
  BUILDINGS.forEach((b, i) => { const m = buildBuilding(b, i, windowMats); scene.add(m); if (m.userData.chimneys) chimneys.push(...m.userData.chimneys); if (m.userData.fan) fans.push(m.userData.fan); if (m.userData.blink) blinks.push(m.userData.blink); });

  // fák (példányosítva)
  const dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.35, .5, 2.6, 6), lam(0x6b4a2f), TREES.length);
  const leaves1 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lam(0xffffff), TREES.length);
  const leaves2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lam(0xffffff), TREES.length);
  const tr = rng(11), greens = [0x3b7033, 0x4b8a3e, 0x5aa04a, 0x2f5d2a];
  TREES.forEach((t, i) => {
    const x = t.x * S, z = t.y * S, r = t.r * S;
    dummy.position.set(x, 1.3, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.4, z); dummy.rotation.set(tr(), tr() * 3, tr()); dummy.scale.setScalar(r * 1.25); dummy.updateMatrix(); leaves1.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x + .3, 5, z - .2); dummy.scale.setScalar(r * .85); dummy.updateMatrix(); leaves2.setMatrixAt(i, dummy.matrix);
    leaves1.setColorAt(i, new THREE.Color(greens[i % 4])); leaves2.setColorAt(i, new THREE.Color(greens[(i + 1) % 4]));
  });
  for (const m of [trunks, leaves1, leaves2]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }

  // lámpák
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .16, 6, 5), lam(0x2b2f33), LAMPS.length);
  const lampMat = new THREE.MeshLambertMaterial({ color: 0xffe9a8, emissive: 0xffd27a, emissiveIntensity: 0 });
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, .25, .5), lampMat, LAMPS.length);
  LAMPS.forEach((l, i) => {
    dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    dummy.position.set(l.x * S, 3, l.y * S); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(l.x * S, 6, l.y * S); dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
  });
  poles.castShadow = true; scene.add(poles, heads);
  const lampLights = Array.from({ length: 6 }, () => { const p = new THREE.PointLight(0xffc878, 0, 26, 1); scene.add(p); return p; });

  // kerítés
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.3, 2, .3), lam(0x2b2f33), 200);
  let pn = 0;
  for (let x = 0; x <= W * S && pn < 200; x += 6) for (const z of [.4, H * S - .4]) { dummy.position.set(x, 1, z); dummy.updateMatrix(); posts.setMatrixAt(pn++, dummy.matrix); }
  for (let z = 6; z < H * S && pn < 200; z += 6) for (const x of [.4, W * S - .4]) { dummy.position.set(x, 1, z); dummy.updateMatrix(); posts.setMatrixAt(pn++, dummy.matrix); }
  posts.count = pn; scene.add(posts);
  for (const [x, z, w, d] of [[W * S / 2, .4, W * S, .08], [W * S / 2, H * S - .4, W * S, .08], [.4, H * S / 2, .08, H * S], [W * S - .4, H * S / 2, .08, H * S]])
    for (const y of [.8, 1.7]) { const r = box(w, .08, d, 0x6b7277); r.position.set(x, y, z); r.castShadow = false; scene.add(r); }

  // napernyők, sorompó, hirdetőtábla
  for (const [x, y, col] of [[2200, 1000, 0xe74c3c], [2290, 1000, 0xf1c40f], [2380, 1000, 0x27ae60], [2200, 1250, 0x2e86de]]) {
    const pole = box(.12, 2.6, .12, 0xdddddd); pole.position.set(x * S, 1.3, y * S); scene.add(pole);
    const um = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1, 8), lam(col)); um.position.set(x * S, 2.9, y * S); um.castShadow = true; scene.add(um);
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, .08, 8), lam(0xffffff)); tb.position.set(x * S, .9, y * S); scene.add(tb);
  }
  const barrier = box(.2, .2, 6, 0xd32f2f); barrier.position.set(245.4, 1.2, 87); scene.add(barrier);
  const bpost = box(.4, 1.4, .4, 0x333333); bpost.position.set(245.4, .7, 90.2); scene.add(bpost);
  const board = new THREE.Group();
  const bb = box(3, 2, .2, 0x5b3a1e); bb.position.y = 2; board.add(bb);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshLambertMaterial({ map: labelTex('HÍREK', 260, 160, '#3a2a1e') })); paper.position.set(0, 2, .11); paper.material.color.set(0xf4ead2); board.add(paper);
  for (const x of [-1.2, 1.2]) { const l = box(.15, 1.2, .15, 0x5b3a1e); l.position.set(x, .6, 0); board.add(l); }
  board.position.set(BOARD.x * S, 0, BOARD.y * S); scene.add(board);

  // gumicsík-pool
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const skidGeo = new THREE.PlaneGeometry(1, .28); skidGeo.rotateX(-Math.PI / 2);
  const SKN = 900, skids = new THREE.InstancedMesh(skidGeo, skidMat, SKN); skids.count = 0; scene.add(skids);
  let skidI = 0;
  function addSkid(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1); if (len < .01) return;
    dummy.position.set((x1 + x2) / 2, .03, (z1 + z2) / 2); dummy.rotation.set(0, -Math.atan2(z2 - z1, x2 - x1), 0); dummy.scale.set(len + .1, 1, 1); dummy.updateMatrix();
    skids.setMatrixAt(skidI, dummy.matrix); skidI = (skidI + 1) % SKN; skids.count = Math.max(skids.count, skidI || SKN); skids.instanceMatrix.needsUpdate = true;
  }

  // füst a kéményekből
  const smoke = Array.from({ length: 36 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xd8dde0, transparent: true, opacity: .7 })); m.userData.t = i / 36 * 4; m.userData.c = i % Math.max(1, chimneys.length); scene.add(m); return m; });

  // galambok
  const pigeons = Array.from({ length: 12 }, () => {
    const g = new THREE.Group(); const b = box(.5, .3, .3, 0x8a8f96); b.position.y = .25; g.add(b); const h = box(.2, .2, .2, 0x5b6b5f); h.position.set(.3, .45, 0); g.add(h);
    const wl = box(.3, .05, .5, 0x6d727a); wl.position.set(0, .35, .3); const wr = wl.clone(); wr.position.z = -.3; g.add(wl, wr);
    g.userData = { x: 820 + Math.random() * 260, y: 520 + Math.random() * 120, a: Math.random() * TAU, fly: 0, t: Math.random() * 3, wl, wr };
    scene.add(g); return g;
  });

  // járművek
  const vehicles = initialVehicles();
  for (const v of vehicles) { v.mesh = buildVehicle(v.type, v.color); scene.add(v.mesh); }
  const headlight = new THREE.SpotLight(0xfff2c0, 0, 45, .55, .6, 1); scene.add(headlight, headlight.target);

  // ---------- játékos ----------
  const hats = { 9: '#ff6b6b', 5: '#ffffff', 4: '#ffffff' };
  const P = { id: me.id, u: me.username, color: me.color || '#3a9d5d', hat: hats[me.rank] || '#f6c945',
    x: SPAWN.x + (Math.random() - .5) * 60, y: SPAWN.y + (Math.random() - .5) * 30, a: -Math.PI / 2, walk: 0, veh: null, knockUntil: 0, boostUntil: 0, sp: 0 };
  P.mesh = buildPerson(P.color, P.hat); scene.add(P.mesh);
  const remotes = new Map(), keys = new Set(), bonked = new Map();
  let night = isNight(), muted = false, raf, last = performance.now(), sendT = 0, lastSent = '', touchVec = null;
  let camYaw = P.a, orbit = 0, zoom = 1, far = false, drag = null;
  const cam = new THREE.Vector3(), camLook = new THREE.Vector3();
  function isNight() { const h = new Date().getHours(); return h >= 19 || h < 6; }

  // ---------- puha hangok ----------
  let ac;
  function beep(freqs, dur = .2, vol = .04) {
    if (muted) return;
    try {
      const a = (ac ||= new (window.AudioContext || window.webkitAudioContext)()); let t = a.currentTime;
      const v = Math.min(.025, vol * .4), d = Math.max(.12, dur);
      for (const f0 of freqs) {
        const o = a.createOscillator(), gg = a.createGain(); o.type = 'sine'; o.frequency.value = clamp(f0, 260, 900);
        gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + .03); gg.gain.exponentialRampToValueAtTime(.0001, t + d);
        o.connect(gg).connect(a.destination); o.start(t); o.stop(t + d + .02); t += d * .6;
      }
    } catch { }
  }
  const honk = (vol = .07) => beep([523, 659], .18, vol);

  // ---------- hálózat (ugyanaz, mint 2D-ben) ----------
  const net = api.lobby(me, {
    onState(s) {
      if (!s || s.id === me.id) return;
      let r = remotes.get(s.id);
      if (!r) { r = { ...s, rx: s.x, ry: s.y, ra: s.a, walk: 0 }; remotes.set(s.id, r); renderList(); }
      Object.assign(r, s, { seen: performance.now() });
    },
    onEvent(e) {
      if (!e || e.id === me.id) return;
      const r = remotes.get(e.id);
      if (e.k === 'hi') { toast(`🚶 <b>${esc(e.u)}</b> kijött az udvarra.`, 2600); beep([660, 880], .1); sendState(true); }
      if (e.k === 'bye') { dropRemote(e.id); }
      if (!r) return;
      if (e.k === 'say') { r.say = e.text; r.sayUntil = performance.now() + 6000; beep([700], .1, .03); }
      if (e.k === 'emo') { r.emo = e.e; r.emoUntil = performance.now() + 2000; }
      if (e.k === 'honk') { const d = Math.hypot(r.rx - P.x, r.ry - P.y); if (d < 900) honk(.07 * (1 - d / 900)); r.emo = '📯'; r.emoUntil = performance.now() + 900; }
      if (e.k === 'bonk' && e.to === me.id) { P.knockUntil = performance.now() + 2200; toast(`😵 <b>${esc(r.u)}</b> elgázolt egy ${esc(VT[r.veh]?.name || 'járművel')}! (semmi baj, csak csillagokat látsz)`, 3500); beep([330, 262], .2); }
    },
    onLeave(id) { dropRemote(id); },
  });
  function dropRemote(id) {
    const r = remotes.get(id); if (!r) return;
    if (r.pm) scene.remove(r.pm); if (r.vm) scene.remove(r.vm); r.tag?.remove();
    remotes.delete(id); renderList();
  }
  function state() {
    const v = P.veh;
    return { id: me.id, u: me.username, c: P.color, h: P.hat, x: Math.round(v ? v.x : P.x), y: Math.round(v ? v.y : P.y), a: +(v ? v.a : P.a).toFixed(2),
      veh: v ? v.type : null, vc: v ? v.color : null, s: Math.round(v ? Math.hypot(v.vx, v.vy) : P.moving ? 1 : 0), k: P.knockUntil > performance.now() ? 1 : 0, br: v?.brake ? 1 : 0, d3: 1 };
  }
  function sendState(force) {
    const s = state(), key = `${s.x},${s.y},${s.a},${s.veh},${s.k}`, now = performance.now();
    if (force || (key !== lastSent && now - sendT > 140) || now - sendT > 1500) { net.state(s); lastSent = key; sendT = now; }
  }
  net.event({ id: me.id, k: 'hi', u: me.username }); sendState(true);
  setTimeout(() => sendState(true), 600);
  const beat = setInterval(() => sendState(false), 1000);

  const bots = api.mode === 'demo' ? [
    { id: 'bot-bela', u: 'kovacs.bela', c: '#b7791f', h: '#ffffff', x: 1300, y: 1050, a: 0, veh: null },
    { id: 'bot-anna', u: 'szabo.anna', c: '#c05621', h: '#f6c945', x: 2250, y: 1300, a: 0, veh: null },
  ] : [];
  for (const b of bots) remotes.set(b.id, { ...b, rx: b.x, ry: b.y, ra: 0, seen: Infinity, bot: true, tx: 0, ty: 0, wait: 0 });
  const BOT_LINES = ['Ez 3D-ben is ugyanaz az udvar!', 'Kávé? ☕', 'Nézd, füstöl a kémény.', 'Ne parkolj a rakodóra! 😅', 'Pixeles vagy, tudtad?'];

  // ---------- irányítás ----------
  const chatForm = $('#lobChat'), chatIn = chatForm.querySelector('input');
  function onKey(e) {
    if (!G) return;
    e.stopPropagation();
    if (!chatForm.hidden) { if (e.key === 'Escape') { chatForm.hidden = true; chatIn.blur(); e.preventDefault(); } return; }
    const k = e.key.toLowerCase();
    if (e.type === 'keyup') { keys.delete(k); return; }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat && !['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' '].includes(k)) return;
    keys.add(k);
    if (k === 'escape') close();
    else if (k === 'e') interact();
    else if (k === 'h') doHonk();
    else if (k === 't' || k === 'enter') { e.preventDefault(); chatForm.hidden = false; chatIn.value = ''; setTimeout(() => chatIn.focus(), 0); }
    else if ('1234'.includes(k) && k.length === 1) { const em = ['👋', '😂', '❤️', '🔥'][+k - 1]; P.emo = em; P.emoUntil = performance.now() + 2000; net.event({ id: me.id, k: 'emo', e: em }); }
    else if (k === 'n') { night = !night; applyTime(); toast(night ? '🌙 Éjszakai műszak' : '☀️ Nappal', 1500); }
    else if (k === 'm') { muted = !muted; toast(muted ? '🔇 Hang kikapcsolva' : '🔊 Hang bekapcsolva', 1500); }
    else if (k === 'p') { pix = pix > 1 ? 1 : (innerWidth < 700 ? 2 : 3); resize(); toast(pix > 1 ? '👾 Pixeles mód' : '🖥️ Éles mód', 1500); }
    else if (k === 'c') { far = !far; }
    else if (k === 'f1' || k === '?') { e.preventDefault(); $('#lobHelp').classList.toggle('off'); }
  }
  function doHonk() { honk(); net.event({ id: me.id, k: 'honk' }); P.emo = '📯'; P.emoUntil = performance.now() + 900; }
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  const clearKeys = () => keys.clear(); addEventListener('blur', clearKeys);
  chatForm.addEventListener('submit', e => {
    e.preventDefault(); const t = chatIn.value.trim(); chatForm.hidden = true; chatIn.blur();
    if (!t) return; P.say = t; P.sayUntil = performance.now() + 6000; net.event({ id: me.id, k: 'say', text: t });
  });
  $('#lobX').onclick = close;
  $('#lobSw').onclick = () => { close(); setTimeout(() => onSwitch?.(), 420); };
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, o: orbit }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (drag) orbit = drag.o - (e.clientX - drag.x) * .006; });
  cv.addEventListener('pointerup', () => { drag = null; });
  cv.addEventListener('dblclick', () => { orbit = 0; });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * (e.deltaY > 0 ? 1.1 : .9), .5, 2.2); }, { passive: false });
  const touch = $('#lobTouch'), stick = touch.querySelector('.stick'), knob = stick.firstElementChild;
  if ('ontouchstart' in window) touch.classList.add('on');
  const moveStick = t => {
    const r = stick.getBoundingClientRect(), dx = t.clientX - r.left - r.width / 2, dy = t.clientY - r.top - r.height / 2, d = Math.min(1, Math.hypot(dx, dy) / 50) || 0, a = Math.atan2(dy, dx);
    touchVec = { x: Math.cos(a) * d, y: Math.sin(a) * d }; knob.style.transform = `translate(${touchVec.x * 34}px,${touchVec.y * 34}px)`;
  };
  stick.addEventListener('touchstart', e => { e.preventDefault(); moveStick(e.touches[0]); }, { passive: false });
  stick.addEventListener('touchmove', e => { e.preventDefault(); moveStick(e.touches[0]); }, { passive: false });
  stick.addEventListener('touchend', () => { touchVec = null; knob.style.transform = ''; });
  touch.querySelector('.btns').addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'e') interact(); if (k === 'h') doHonk(); if (k === 't') { chatForm.hidden = false; chatIn.focus(); }
  });

  // ---------- ütközés, interakció (2D egységekben) ----------
  function hit(x, y, r, self) {
    if (x < r + 6 || y < r + 6 || x > W - r - 6 || y > H - r - 6) return true;
    for (const s of SOLIDS) if (x + r > s.x && x - r < s.x + s.w && y + r > s.y && y - r < s.y + s.h) return true;
    for (const v of vehicles) if (v !== self && !v.taken && Math.hypot(v.x - x, v.y - y) < r + VT[v.type].L * .38) return true;
    return false;
  }
  function nearestVeh() { let best = null, bd = 50; for (const v of vehicles) { const d = Math.hypot(v.x - P.x, v.y - P.y); if (d < bd) { bd = d; best = v; } } return best; }
  function interact() {
    if (P.knockUntil > performance.now()) return;
    if (P.veh) {
      const v = P.veh, side = { x: -Math.sin(v.a), y: Math.cos(v.a) };
      v.taken = false;
      for (const s of [1, -1, 2, -2]) { const nx = v.x + side.x * s * (VT[v.type].Wd + 6), ny = v.y + side.y * s * (VT[v.type].Wd + 6); if (!hit(nx, ny, 9, v)) { P.x = nx; P.y = ny; break; } }
      v.driver = false; v.brake = false; v.vx = v.vy = 0; P.a = v.a; P.veh = null; P.mesh.visible = true; beep([392, 330], .1, .03); sendState(true); return;
    }
    if (Math.hypot(P.x - KIOSK.x, P.y - KIOSK.y) < 60) {
      P.boostUntil = performance.now() + 15000; P.emo = '☕'; P.emoUntil = performance.now() + 2000;
      net.event({ id: me.id, k: 'emo', e: '☕' }); chime([660, 880, 1100]); toast('☕ Dupla eszpresszó! 15 másodpercig gyorsabb vagy.', 3000); unlock?.('yard3d'); return;
    }
    if (Math.hypot(P.x - BOARD.x, P.y - BOARD.y) < 50) { toast('📋 <b>Hirdetőtábla:</b> Az udvar mostantól 3D-ben is nyitva. · A kémény füstje csak dekoráció. · Pixeles kollégákat is köszönteni kell.', 7000); return; }
    const v = nearestVeh();
    if (v) { P.veh = v; v.taken = true; v.driver = true; P.mesh.visible = false; beep([330, 392], .1, .03); unlock?.('yard3d'); sendState(true); }
  }
  function promptText() {
    if (P.veh) return `<kbd>E</kbd> kiszállás · <kbd>H</kbd> duda`;
    if (Math.hypot(P.x - KIOSK.x, P.y - KIOSK.y) < 60) return `<kbd>E</kbd> kávé ☕`;
    if (Math.hypot(P.x - BOARD.x, P.y - BOARD.y) < 50) return `<kbd>E</kbd> hirdetőtábla elolvasása`;
    const v = nearestVeh(); return v ? `<kbd>E</kbd> beszállás: ${VT[v.type].name}` : '';
  }

  // ---------- frissítés ----------
  function input() {
    let x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (touchVec) { x = touchVec.x; y = touchVec.y; }
    return { x, y, brake: keys.has(' ') };
  }
  function drive(v, inp, dt, boost) {
    const T = VT[v.type], f = { x: Math.cos(v.a), y: Math.sin(v.a) };
    let fwd = v.vx * f.x + v.vy * f.y, lat = -v.vx * f.y + v.vy * f.x;
    const thr = -inp.y, steer = inp.x;
    if (thr > 0) fwd += T.acc * boost * thr * dt;
    else if (thr < 0) fwd -= (fwd > 5 ? T.acc * 1.8 : T.acc * .7) * -thr * dt;
    else fwd *= 1 - 1.1 * dt;
    v.brake = thr < 0 && fwd > 5 || inp.brake;
    fwd = clamp(fwd, -T.max * .4, T.max * (boost > 1 ? 1.2 : 1));
    v.a += steer * T.turn * dt * clamp(fwd / 110, -1, 1);
    lat *= Math.max(0, 1 - (inp.brake ? 1.1 : T.grip) * dt);
    if (inp.brake) fwd *= 1 - 1.4 * dt;
    const n = { x: Math.cos(v.a), y: Math.sin(v.a) };
    v.vx = n.x * fwd - n.y * lat; v.vy = n.y * fwd + n.x * lat;
    const r = T.L * .4, nx = v.x + v.vx * dt, ny = v.y + v.vy * dt;
    if (!hit(nx, ny, r, v)) { v.x = nx; v.y = ny; }
    else {
      const sp = Math.hypot(v.vx, v.vy);
      if (!hit(nx, v.y, r, v)) { v.x = nx; v.vy *= -.3; } else if (!hit(v.x, ny, r, v)) { v.y = ny; v.vx *= -.3; } else { v.vx *= -.35; v.vy *= -.35; }
      if (sp > 90) shake = Math.min(1.2, sp / 250);
    }
    const rear = { x: v.x - n.x * T.L * .35, y: v.y - n.y * T.L * .35 }, side = { x: -n.y * T.Wd * .4, y: n.x * T.Wd * .4 };
    if (Math.abs(lat) > 55 || (inp.brake && Math.abs(fwd) > 70)) {
      if (v.lastRear) for (const s of [1, -1]) addSkid((v.lastRear.x + side.x * s) * S, (v.lastRear.y + side.y * s) * S, (rear.x + side.x * s) * S, (rear.y + side.y * s) * S);
      v.lastRear = rear;
    } else v.lastRear = null;
  }
  function botStep(b, dt, now) {
    if (b.wait > 0) { b.wait -= dt; b.s = 0; return; }
    if (!b.tx || Math.hypot(b.tx - b.x, b.ty - b.y) < 10) {
      let tries = 0; do { b.tx = 200 + Math.random() * (W - 400); b.ty = 600 + Math.random() * 1000; } while (hit(b.tx, b.ty, 12) && ++tries < 30);
      b.wait = 1 + Math.random() * 3;
      if (Math.random() < .35) { b.say = BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)]; b.sayUntil = now + 5000; }
      return;
    }
    const a = Math.atan2(b.ty - b.y, b.tx - b.x), dx = Math.cos(a) * 90 * dt, dy = Math.sin(a) * 90 * dt;
    if (!hit(b.x + dx, b.y, 9)) b.x += dx; else b.tx = 0;
    if (!hit(b.x, b.y + dy, 9)) b.y += dy; else b.tx = 0;
    b.a = a; b.s = 1;
  }
  let shake = 0;
  function update(dt, now) {
    const inp = input(), boost = P.boostUntil > now ? 1.45 : 1, knocked = P.knockUntil > now;
    if (P.veh) drive(P.veh, knocked ? { x: 0, y: 0, brake: true } : inp, dt, boost);
    else if (!knocked) {
      P.a += inp.x * 3.2 * dt;
      const fwd = -inp.y; P.moving = Math.abs(fwd) > .1;
      if (P.moving) {
        const sp = (fwd > 0 ? 150 : 90) * boost * fwd, dx = Math.cos(P.a) * sp * dt, dy = Math.sin(P.a) * sp * dt;
        if (!hit(P.x + dx, P.y, 9)) P.x += dx;
        if (!hit(P.x, P.y + dy, 9)) P.y += dy;
        P.walk += dt * 10 * boost * Math.sign(fwd);
      } else if (Math.abs(inp.x) > .1) P.walk += dt * 4;
    }
    for (const [id, r] of remotes) {
      if (r.bot) botStep(r, dt, now);
      if (!r.bot && now - r.seen > 6000) { dropRemote(id); continue; }
      const k = Math.min(1, dt * 9), dist = Math.hypot(r.x - r.rx, r.y - r.ry);
      if (dist > 400) { r.rx = r.x; r.ry = r.y; }
      r.rx = lerp(r.rx, r.x, k); r.ry = lerp(r.ry, r.y, k); r.ra = angLerp(r.ra, r.a, k);
      if (!r.veh && (dist > .5 || r.s)) r.walk = (r.walk || 0) + dt * 10;
      if (P.veh && !r.veh && Math.hypot(P.veh.vx, P.veh.vy) > 90 && Math.hypot(r.rx - P.veh.x, r.ry - P.veh.y) < VT[P.veh.type].L * .5 + 8 && (bonked.get(id) || 0) < now) {
        bonked.set(id, now + 2500); r.knockLocal = now + 2200; net.event({ id: me.id, k: 'bonk', to: id }); beep([330, 262], .15);
      }
    }
    for (const p of pigeons) {
      const b = p.userData, d = Math.hypot(b.x - P.x, b.y - P.y);
      if (!b.fly && d < 80) { b.fly = .001; b.a = Math.atan2(b.y - P.y, b.x - P.x) + (Math.random() - .5); }
      if (b.fly) { b.x += Math.cos(b.a) * 260 * dt; b.y += Math.sin(b.a) * 260 * dt; b.fly += dt; if (b.fly > 3.5) { b.fly = 0; b.x = 820 + Math.random() * 260; b.y = 520 + Math.random() * 120; } }
      else { b.t -= dt; if (b.t < 0) { b.t = 1 + Math.random() * 3; b.a = Math.random() * TAU; } if (b.t > 2) { b.x += Math.cos(b.a) * 12 * dt; b.y += Math.sin(b.a) * 12 * dt; } }
    }
    shake = Math.max(0, shake - dt * 3);
    sendState(false);
  }

  // ---------- jelenet frissítése ----------
  const remoteVehMeshes = new Map();
  function placePerson(m, x, y, a, walk, knock, t) {
    m.position.set(x * S, 0, y * S); m.rotation.set(0, -a + (knock ? t * 12 : 0), 0);
    const sw = Math.sin(walk || 0) * .7, { legs, arms } = m.userData;
    legs[0].rotation.z = sw; legs[1].rotation.z = -sw; arms[0].rotation.z = -sw * .8; arms[1].rotation.z = sw * .8;
    m.position.y = Math.abs(Math.sin(walk || 0)) * .08;
  }
  function placeVehicle(m, x, y, a, sp, t) { m.position.set(x * S, 0, y * S); m.rotation.set(0, -a, 0); m.rotation.z = clamp(sp / 4000, 0, .03) * Math.sin(t * 30); }
  function ensureRemote(r) {
    if (r.veh) {
      const key = r.veh + (r.vc || '');
      if (!r.vm || r.vmKey !== key) { if (r.vm) scene.remove(r.vm); r.vm = buildVehicle(r.veh, r.vc); r.vmKey = key; scene.add(r.vm); }
      if (r.pm) r.pm.visible = false; r.vm.visible = true;
    } else {
      if (!r.pm) { r.pm = buildPerson(r.c || '#888', r.h || '#f6c945'); scene.add(r.pm); }
      r.pm.visible = true; if (r.vm) r.vm.visible = false;
    }
    if (!r.tag) { r.tag = document.createElement('div'); r.tag.className = 'l3-tag'; r.tag.innerHTML = '<div class="b" hidden></div><span class="e"></span><i></i>'; tagsEl.appendChild(r.tag); }
  }
  P.tag = document.createElement('div'); P.tag.className = 'l3-tag me'; P.tag.innerHTML = '<div class="b" hidden></div><span class="e"></span><i></i>'; tagsEl.appendChild(P.tag);
  const v3 = new THREE.Vector3();
  function placeTag(el, x, y, z, name, say, sayUntil, emo, emoUntil, knock, now) {
    v3.set(x, y, z).project(camera);
    const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2 && camera.position.distanceTo(new THREE.Vector3(x, y, z)) < 160;
    el.style.display = vis ? '' : 'none'; if (!vis) return;
    el.style.transform = `translate(${(v3.x + 1) / 2 * cw}px,${(1 - v3.y) / 2 * ch}px) translate(-50%,-100%)`;
    const i = el.querySelector('i'); if (i.textContent !== name) i.textContent = name;
    const b = el.querySelector('.b'), sayOn = say && sayUntil > now;
    if (sayOn) { const txt = wrap(say, 26).slice(0, 3).join('\n'); if (b.textContent !== txt) b.textContent = txt; }
    b.hidden = !sayOn;
    const e = el.querySelector('.e'), em = knock ? '💫' : (emo && emoUntil > now ? emo : '');
    if (e.textContent !== em) e.textContent = em;
  }
  function applyTime() {
    const bg = night ? 0x0b1430 : 0x9fd3e6;
    scene.background = new THREE.Color(bg); fog.color.set(bg);
    hemi.intensity = night ? .35 : 1.6; hemi.color.set(night ? 0x6a7fb5 : 0xdff3ff);
    sun.intensity = night ? .35 : 2.4; sun.color.set(night ? 0x8fa6ff : 0xfff1d6);
    lampMat.emissiveIntensity = night ? 1.2 : 0;
    for (const m of windowMats) m.emissiveIntensity = night ? 1 : 0;
  }
  applyTime();
  const lampSorted = LAMPS.map(l => ({ x: l.x, y: l.y, d: 0 }));
  let lampT = 0;
  function sync(now, dt) {
    const t = now / 1000;
    for (const v of vehicles) placeVehicle(v.mesh, v.x, v.y, v.a, v === P.veh ? Math.hypot(v.vx, v.vy) : 0, t);
    const knocked = P.knockUntil > now;
    if (!P.veh) placePerson(P.mesh, P.x, P.y, P.a, P.walk, knocked, t);
    const px = P.veh ? P.veh.x : P.x, py = P.veh ? P.veh.y : P.y;
    placeTag(P.tag, px * S, P.veh ? 3.6 : 3.2, py * S, P.u, P.say, P.sayUntil, P.emo, P.emoUntil, knocked, now);
    for (const r of remotes.values()) {
      ensureRemote(r);
      const kn = r.k || r.knockLocal > now;
      if (r.veh) placeVehicle(r.vm, r.rx, r.ry, r.ra, r.s || 0, t); else placePerson(r.pm, r.rx, r.ry, r.ra, r.walk, kn, t);
      placeTag(r.tag, r.rx * S, r.veh ? 3.6 : 3.2, r.ry * S, r.u + (r.d3 || r.bot ? '' : ' 🗺️'), r.say, r.sayUntil, r.emo, r.emoUntil, kn, now);
    }
    for (const p of pigeons) {
      const b = p.userData; p.position.set(b.x * S, b.fly ? Math.min(14, b.fly * 6) : 0, b.y * S); p.rotation.y = -b.a;
      const fl = b.fly ? Math.sin(t * 40) * .9 : 0; b.wl.rotation.x = fl; b.wr.rotation.x = -fl;
    }
    for (const s of smoke) {
      const u = s.userData; u.t += dt; if (u.t > 4) u.t -= 4;
      const c = chimneys[u.c] || [0, -50, 0], k = u.t / 4;
      s.position.set(c[0] + Math.sin(u.t * 2 + u.c) * .5 + k * 6, c[1] + k * 12, c[2] + k * 2); s.scale.setScalar(.8 + k * 2.6); s.rotation.set(u.t, u.t * .7, 0); s.material.opacity = .65 * (1 - k);
    }
    for (const f of fans) f.rotation.y += dt * 8;
    for (const b of blinks) b.material.emissiveIntensity = Math.sin(t * 3) > 0 ? 1.5 : 0;
    // éjszakai lámpák: a 6 legközelebbi kap fényt
    lampT -= dt;
    if (lampT < 0) {
      lampT = .5;
      for (const l of lampSorted) l.d = Math.hypot(l.x - px, l.y - py);
      lampSorted.sort((a, b) => a.d - b.d);
      lampLights.forEach((L, i) => { const l = lampSorted[i]; L.position.set(l.x * S, 5.6, l.y * S); L.intensity = night ? 40 : 0; });
    }
    if (P.veh && night) {
      const v = P.veh; headlight.intensity = 120;
      headlight.position.set(v.x * S + Math.cos(v.a) * 2, 1, v.y * S + Math.sin(v.a) * 2);
      headlight.target.position.set(v.x * S + Math.cos(v.a) * 20, 0, v.y * S + Math.sin(v.a) * 20);
    } else headlight.intensity = 0;
    // kamera
    const heading = P.veh ? P.veh.a : P.a, sp = P.veh ? Math.hypot(P.veh.vx, P.veh.vy) : 0;
    camYaw = angLerp(camYaw, heading + orbit, Math.min(1, dt * (P.veh ? 2.5 : 3.5)));
    const dist = (P.veh ? 15 + sp / 40 : 10) * zoom * (far ? 1.9 : 1), hgt = (P.veh ? 7 : 5.5) * zoom * (far ? 2.2 : 1);
    const tx = px * S, tz = py * S, j = shake ? (Math.random() - .5) * shake : 0;
    cam.set(tx - Math.cos(camYaw) * dist + j, hgt + j, tz - Math.sin(camYaw) * dist);
    camera.position.lerp(cam, Math.min(1, dt * 6));
    camLook.set(tx + Math.cos(heading) * (P.veh ? 4 : 1.5), 1.6, tz + Math.sin(heading) * (P.veh ? 4 : 1.5));
    camera.lookAt(camLook);
    camera.fov = lerp(camera.fov, 55 + Math.min(18, sp / 20), Math.min(1, dt * 2)); camera.updateProjectionMatrix();
    sun.position.set(tx - 30, 60, tz - 20); sun.target.position.set(tx, 0, tz);
    // HUD
    const pr = promptText(), pe = $('#lobPrompt');
    if (pe.dataset.v !== pr) { pe.dataset.v = pr; pe.innerHTML = pr; pe.hidden = !pr; }
    const spd = $('#lobSpeed');
    if (P.veh) { spd.hidden = false; spd.textContent = `${Math.round(sp * .36)} km/h${P.boostUntil > now ? ' ☕' : ''}`; } else spd.hidden = true;
    drawMini(px, py, t);
  }
  const mini = $('#lobMini'), mg = mini.getContext('2d'), miniBg = document.createElement('canvas');
  miniBg.width = 220; miniBg.height = 152; { const g = miniBg.getContext('2d'); g.drawImage(groundCanvas, 0, 0, 220, 152); for (const b of BUILDINGS) { g.fillStyle = b.roof; g.fillRect(b.x * 220 / W, b.y * 220 / W, b.w * 220 / W, b.h * 220 / W); } }
  function drawMini(px, py, t) {
    const mk = 220 / W; mg.drawImage(miniBg, 0, 0);
    for (const r of remotes.values()) { mg.fillStyle = r.c || '#fff'; mg.beginPath(); mg.arc(r.rx * mk, r.ry * mk, 3.5, 0, TAU); mg.fill(); }
    mg.save(); mg.translate(px * mk, py * mk); mg.rotate(P.veh ? P.veh.a : P.a);
    mg.fillStyle = '#ffd27a'; mg.beginPath(); mg.moveTo(7, 0); mg.lineTo(-5, -5); mg.lineTo(-3, 0); mg.lineTo(-5, 5); mg.closePath(); mg.fill(); mg.restore();
  }
  function renderList() {
    const all = [{ u: me.username, c: P.color, me: true }, ...[...remotes.values()].map(r => ({ u: r.u + (r.d3 || r.bot ? '' : ' 🗺️'), c: r.c }))];
    $('#lobOn').textContent = `${all.length} bent`;
    $('#lobList').innerHTML = all.map(p => `<li><i style="background:${p.c || '#888'}"></i>${esc(p.u)}${p.me ? ' (te)' : ''}</li>`).join('');
  }
  renderList();

  camera.position.set(P.x * S - 10, 6, P.y * S);
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    update(dt, now); sync(now, dt); renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  toast('🧊 Üdv az <b>Apex udvar 3D</b>-ben! A 2D-s kollégákat is látod.', 3500);

  function close() {
    cancelAnimationFrame(raf); clearInterval(beat);
    try { net.event({ id: me.id, k: 'bye' }); } catch { }
    setTimeout(() => net.leave(), 150);
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true);
    removeEventListener('resize', resize); removeEventListener('blur', clearKeys);
    root.classList.add('out'); document.body.classList.remove('lob-open');
    setTimeout(() => {
      scene.traverse(o => { o.geometry?.dispose(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose(); x.emissiveMap?.dispose(); x.dispose(); }); });
      mats.clear(); renderer.dispose(); root.remove();
    }, 400);
    G = null;
  }
  G = { close };
}
