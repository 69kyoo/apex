// =====================================================================
//  APEX CSARNOK — közös 3D „hangout" tér (hangout.html)
//  A pálya Blenderben készült egy valódi gyártócsarnok fotója alapján
//  (assets/models/hall.glb, forrás: tools/blender/hall.py), zárt tér.
//  Irányítás: belső nézet, CS:GO-szerű mozgás (Source-fizika: bunnyhop,
//  strafe, guggolás, séta); V: külső nézet. Többjátékos: Supabase Realtime
//  (jelenlét + 10/s helyzetüzenet). A többiek kinézetét a szerver adja
//  (av3d_get), nem az üzenet — így senki nem hamisíthat meg nem vett tárgyat.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setupHallFX } from './hallfx.js';
import { api, huError } from '../backend.js';
import { buildAvatar, loadAvatarLib } from './rig.js';
import { EMOTES, ITEMS, ACTION_NAMES, RARITY_COLOR, normAv } from './catalog.js';
import { cfg, onCfg, keyName, drawCross, openSettings, closeSettings, settingsOpen, QUALITY_PRESET } from './settings.js?v=2';
import { setupArena, weaponPreview, ARENA } from './weapons.js?v=8';
import { WEAPON_ITEMS } from './arsenal.js';

const $ = s => document.querySelector(s);
const HALL = 'assets/models/hall.glb?v=4';   // meshopt-tömörített (tools/blender/hall_bake.py)
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('hg-touch');

if (!(await api.session())) { location.replace('index.html'); throw new Error('nincs belépve'); }
const me = await api.me();
const bar = p => { $('#loadBar').style.width = Math.round(p * 100) + '%'; };
bar(.08);

// ---------------------------------------------------------------- renderer, jelenet
const canvas = $('#world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touch ? 1.5 : 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1c22);
scene.fog = new THREE.Fog(0x9aa0aa, 22, 62);
const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment(); scene.environment = pmrem.fromScene(room, .04).texture; room.dispose();
scene.environmentIntensity = .6;
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .08, 120);
let hallFx = null;     // látvány (hallfx.js): betöltés után
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); hallFx?.resize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// a csarnok fényét a besütött fénytérkép adja; ezek a lámpák a szereplőket világítják
// és a szereplők árnyékát vetik a padlóra
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x4a4640, .45));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.15);
sun.castShadow = true; sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -.0006;
scene.add(sun, sun.target);
// tánctér-fények
const party = [0xff3cac, 0x2de0c8, 0x8f7bff].map(c => { const l = new THREE.PointLight(c, 0, 9, 1.6); l.position.set(11, 3.2, -1); scene.add(l); return l; });
scene.fog = new THREE.Fog(0x7d7a78, 24, 72);

// ---------------------------------------------------------------- textúrák (vásznon rajzolva)
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.userData = { c, g, draw }; return t;
}
// pöttyös epoxi padló, mint a fotón
const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#c9c6be'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = ['#2c2c30', '#5a5a60', '#9b9ba2', '#f4f2ec', '#7a7166', '#3d4b5c'][i % 6];
    g.globalAlpha = .35 + Math.random() * .6; const s = 1 + Math.random() * 3.2; g.fillRect(Math.random() * w, Math.random() * h, s, s * (.6 + Math.random() * .8));
  }
  g.globalAlpha = .05; g.strokeStyle = '#000'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); g.globalAlpha = 1;
}, true);
const ovenTex = canvasTex(512, 134, (g, w, h) => {
  g.fillStyle = '#2c3036'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5fb7ff'; g.beginPath(); g.moveTo(14, 92); g.lineTo(44, 34); g.lineTo(64, 34); g.lineTo(34, 92); g.fill();
  g.font = '700 44px "Chakra Petch", sans-serif'; g.fillStyle = '#8fd0ff'; g.fillText('apex', 74, 62);
  g.font = '600 38px "Chakra Petch", sans-serif'; g.fillStyle = '#5fb7ff'; g.fillText('FLOW® 3/45', 74, 112);
});
const sheetTex = canvasTex(256, 330, (g, w, h) => {
  g.fillStyle = '#f5f5f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#222'; g.font = 'bold 15px sans-serif'; g.fillText('APEX FLOW 3/45 – Karbantartás', 12, 24);
  g.strokeStyle = '#333'; g.lineWidth = 1;
  for (let i = 0; i < 12; i++) { g.strokeRect(12, 38 + i * 22, w - 24, 22); g.beginPath(); g.moveTo(80, 38 + i * 22); g.lineTo(80, 60 + i * 22); g.stroke(); }
  g.fillStyle = '#f2c200'; g.fillRect(84, 105, 150, 20); g.fillStyle = '#d33'; g.fillRect(84, 150, 90, 14);
});
const screenTex = canvasTex(1024, 552, () => {});

// ---------------------------------------------------------------- pálya betöltése
const COL = [];                       // ütközők: THREE.Box3 (világkoordináta)
const dance = [];
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(HALL, e => e.total && bar(.1 + .55 * e.loaded / e.total));
bar(.7);
scene.add(gltf.scene);
gltf.scene.updateMatrixWorld(true);
const hide = [];
gltf.scene.traverse(o => {
  if (!o.isMesh) return;
  const n = o.name, mn = o.material?.name || '';
  if (n.startsWith('COL_') || o.parent?.name?.startsWith('COL_')) { COL.push(new THREE.Box3().setFromObject(o)); hide.push(o); return; }
  o.receiveShadow = true;
  if (mn === 'Floor') { o.material = o.material.clone(); o.material.map = floorTex; o.material.color.set(0xffffff); o.material.roughness = .3; o.material.metalness = 0; o.material.needsUpdate = true; }
  if (mn === 'Label_oven') { o.material = new THREE.MeshStandardMaterial({ map: ovenTex, roughness: .6 }); }
  if (mn === 'Label_sheet') { o.material = new THREE.MeshStandardMaterial({ map: sheetTex, roughness: .9 }); }
  if (mn === 'Screen') { o.material = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }); }
  if (mn === 'Dance') { o.material = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); dance.push(o); }
});
hide.forEach(o => o.parent.remove(o));
hallFx = await setupHallFX({ scene, renderer, camera, hall: gltf.scene, touch });
bar(.8);

// ---------------------------------------------------------------- saját avatar
const myInfo = (await api.rpc('av3d_get', { p_ids: [me.id] }).catch(() => []))[0];
const myAv = normAv(myInfo?.av);
const player = await buildAvatar(myAv);
scene.add(player.root); player.petToWorld(scene);
bar(.95);

// ---------------------------------------------------------------- névtábla + buborék (sprite)
function label(text, { color = '#fff', owner = false, bubble = false } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = bubble ? '600 30px "Plus Jakarta Sans", sans-serif' : '800 30px "Outfit", sans-serif';
  g.font = font;
  const lines = bubble ? wrap(g, text, 420) : [(owner ? '👑 ' : '') + text];
  const w = Math.min(480, Math.max(...lines.map(l => g.measureText(l).width)) + 36), lh = 38, h = lines.length * lh + 22 + (bubble ? 14 : 0);
  c.width = w; c.height = h; g.font = font; g.textBaseline = 'middle';
  g.fillStyle = bubble ? 'rgba(255,255,255,.95)' : 'rgba(13,11,26,.62)';
  rr(g, 0, 0, w, h - (bubble ? 14 : 0), 18); g.fill();
  if (bubble) { g.beginPath(); g.moveTo(w / 2 - 12, h - 14); g.lineTo(w / 2, h); g.lineTo(w / 2 + 12, h - 14); g.fill(); }
  if (owner && !bubble) { g.strokeStyle = '#ffc53d'; g.lineWidth = 4; rr(g, 2, 2, w - 4, h - 4, 16); g.stroke(); }
  g.fillStyle = bubble ? '#1a1530' : owner ? '#ffd36b' : color;
  lines.forEach((l, i) => g.fillText(l, 18, 11 + lh / 2 + i * lh));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.renderOrder = 10; const k = bubble ? .0036 : .003; s.scale.set(w * k, h * k, 1); s.center.set(.5, 0);
  return s;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function wrap(g, text, max) {
  const out = []; let cur = '';
  for (const w of String(text).split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out.slice(0, 4);
}
function setTag(ent, name, color, owner) {
  if (ent.tag) ent.root.remove(ent.tag);
  ent.tag = label(name, { color, owner }); ent.tag.position.y = 2.25; ent.root.add(ent.tag);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');
const meName = me.display_name || me.username;
const self = { id: me.id, root: player.root, rig: player, name: meName, self: true };
setTag(self, meName, me.color || '#fff', !!(me.is_owner || me.username === 'R'));

// a saját test a „1-es rétegen" van: belső nézetben a kamera nem látja,
// de az árnyékát továbbra is veti (a napfény árnyék-kamerája látja)
const FP_LAYER = 1;
function selfLayer(o) { o.traverse(c => c.layers.set(FP_LAYER)); }
selfLayer(player.root);
sun.shadow.camera.layers.enable(FP_LAYER);

function say(ent, text) {
  if (ent.bubble) ent.root.remove(ent.bubble);
  ent.bubble = label(text, { bubble: true }); ent.bubble.position.y = 2.55; ent.root.add(ent.bubble); ent.bubbleT = 6 + text.length * .04;
  if (ent.self) selfLayer(ent.bubble);
  chatLine(ent.name, text, ent.self);
}

// ---------------------------------------------------------------- HUD: chat, hírfolyam, pénz
const chatLog = $('#chatLog');
function chatLine(name, text, mine = false) {
  const d = document.createElement('div'); d.className = 'm' + (mine ? ' me' : '');
  d.innerHTML = `<b>${esc(name)}</b><span>: ${esc(text)}</span>`;
  chatLog.append(d); while (chatLog.children.length > 60) chatLog.firstChild.remove();
  chatLog.scrollTop = chatLog.scrollHeight;
  setTimeout(() => d.classList.add('old'), 12000);
}
function sysLine(html) {
  const d = document.createElement('div'); d.className = 'm sys'; d.innerHTML = html; chatLog.append(d);
  chatLog.scrollTop = chatLog.scrollHeight; setTimeout(() => d.classList.add('old'), 12000);
}
// CS-szerű „kill-feed": jobb felül, színes keretes sorok
function feed(html, kind = '') {
  const li = document.createElement('li'); li.className = kind; li.innerHTML = html; $('#feed').prepend(li);
  while ($('#feed').children.length > 6) $('#feed').lastChild.remove();
  setTimeout(() => { li.classList.add('out'); setTimeout(() => li.remove(), 600); }, 7000);
}
let money = 0, moneyShown = 0, moneyRaf = 0;
function setMoney(v, silent) {
  v = Math.floor(v || 0); const diff = v - money; money = v;
  if (!silent && diff) {
    const d = document.createElement('div'); d.className = diff > 0 ? 'up' : 'down'; d.textContent = (diff > 0 ? '+' : '−') + fmt(Math.abs(diff));
    $('#moneyD').append(d); setTimeout(() => d.remove(), 2600);
    $('#money').classList.remove('bump'); void $('#money').offsetWidth; $('#money').classList.add('bump');
  }
  const from = moneyShown, t0 = performance.now(), dur = silent ? 0 : 900;
  cancelAnimationFrame(moneyRaf);
  const f = now => { const k = dur ? Math.min(1, (now - t0) / dur) : 1; moneyShown = Math.round(from + (v - from) * (1 - Math.pow(1 - k, 3))); $('#moneyV').textContent = fmt(moneyShown); if (k < 1) moneyRaf = requestAnimationFrame(f); };
  moneyRaf = requestAnimationFrame(f);
}
let inv = { items: [], balance: 0 };
const owned = new Set();           // megvett emote-ok és táncok (pl. 'emote:wave')
async function loadInv(silent) {
  try {
    inv = await api.rpc('inv_list');
    owned.clear(); for (const it of inv.items) if (it.slot === 'emote' || it.slot === 'dance') owned.add(it.item);
    setMoney(inv.balance, silent);
  } catch (err) { console.warn('inv', err); }
}
$('#hudName').textContent = meName;
$('#hudAv').textContent = myAv.hat === 'santa' ? '🎅' : myAv.hat === 'elf' ? '🧝' : myAv.hat === 'antlers' ? '🦌' : myAv.gender === 'f' ? '👩' : '👨';

// ---------------------------------------------------------------- karácsonyi díszlet: fenyőfa, ajándékok, hóesés
const flakeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); return t; })();
const TREE = new THREE.Vector3(2.2, 0, -10.6);
function buildTree() {
  const g = new THREE.Group(); g.position.copy(TREE);
  const green = new THREE.MeshStandardMaterial({ color: 0x1f7a44, roughness: .8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x145a31, roughness: .85 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, .5, 12), new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: .9 }));
  trunk.position.y = .25; g.add(trunk);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.34, .28, .36, 20), new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: .4, metalness: .1 }));
  pot.position.y = .18; g.add(pot);
  const lights = [];
  [[1.15, 1.1, .55], [.95, .95, 1.25], [.75, .85, 1.9], [.52, .7, 2.5], [.3, .55, 3.0]].forEach(([r, h, y], i) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18, 1), i % 2 ? dark : green); c.position.y = y; c.castShadow = true; g.add(c);
    const n = Math.round(r * 9);
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + i, rr = r * .82, yy = y - h * .32;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 8), new THREE.MeshStandardMaterial({ color: [0xff3355, 0xffc93c, 0x4fa3ff, 0xffffff, 0xb067ff][(k + i) % 5], metalness: .7, roughness: .15 }));
      ball.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr); g.add(ball);
    }
    for (let k = 0; k < n * 2; k++) {
      const a = k / (n * 2) * Math.PI * 2 + i * .7, rr = r * (.55 + .4 * ((k % 3) / 2)), yy = y - h * (.1 + .3 * ((k % 3) / 2));
      lights.push(new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr));
    }
  });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(.17, 0), new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }));
  star.position.y = 3.45; star.scale.y = 1.3; g.add(star);
  const sl = new THREE.PointLight(0xffd27a, 6, 6, 1.8); sl.position.y = 3.2; g.add(sl);
  const lg = new THREE.BufferGeometry().setFromPoints(lights);
  const col = new Float32Array(lights.length * 3); lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(lg, new THREE.PointsMaterial({ map: flakeTex, size: .16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  g.add(pts);
  // ajándékok a fa alatt
  [[.6, .3, .2, 0xe8344e, 0xffc93c], [-.55, .2, .26, 0x1fa463, 0xffffff], [.1, -.62, .22, 0x4fa3ff, 0xffc93c], [-.3, .6, .16, 0xffc93c, 0xc8102e], [.75, -.35, .14, 0xb067ff, 0xffffff]].forEach(([x, z, s, c1, c2], i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(s * 2, s * 1.6, s * 2), new THREE.MeshStandardMaterial({ color: c1, roughness: .45 }));
    b.position.set(x, s * .8, z); b.rotation.y = i * .7; b.castShadow = true; g.add(b);
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 2.04, s * 1.62, s * .3), new THREE.MeshStandardMaterial({ color: c2, roughness: .3, metalness: .3 }));
    r1.position.copy(b.position); r1.rotation.y = b.rotation.y; g.add(r1);
    const r2 = r1.clone(); r2.rotation.y += Math.PI / 2; g.add(r2);
  });
  scene.add(g);
  COL.push(new THREE.Box3(new THREE.Vector3(TREE.x - .45, 0, TREE.z - .45), new THREE.Vector3(TREE.x + .45, 3.4, TREE.z + .45)));
  return { tick(t) {
    for (let i = 0; i < lights.length; i++) {
      const on = .35 + .65 * Math.max(0, Math.sin(t * 2.2 + i * 1.7));
      const c = new THREE.Color().setHSL(((i * .137) % 1), 1, .55).multiplyScalar(on * 1.6); col.set([c.r, c.g, c.b], i * 3);
    }
    lg.attributes.color.needsUpdate = true; star.rotation.y = t * .8; sl.intensity = 5 + Math.sin(t * 3) * 1.5;
  } };
}
const tree = buildTree();
// halk hóesés a csarnokban (a kamera körül, mintha a tetőablakon szállingózna)
const SNOW_N = touch ? 260 : 600;
const SNOW_MAX = SNOW_N * 2; let snowCount = SNOW_N;
const snowGeo = new THREE.BufferGeometry(), snowArr = new Float32Array(SNOW_MAX * 3);
for (let i = 0; i < SNOW_MAX; i++) snowArr.set([(Math.random() - .5) * 24, Math.random() * 7.5, (Math.random() - .5) * 24], i * 3);
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowArr, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: flakeTex, size: .07, transparent: true, opacity: .8, depthWrite: false }));
snow.frustumCulled = false; scene.add(snow);
function tickSnow(dt, t) {
  for (let i = 0; i < snowCount; i++) {
    let x = snowArr[i * 3], y = snowArr[i * 3 + 1] - dt * (.45 + (i % 7) * .06), z = snowArr[i * 3 + 2];
    x += Math.sin(t * .7 + i) * dt * .15;
    if (y < 0) { y = 7.5; x = pos.x + (Math.random() - .5) * 24; z = pos.z + (Math.random() - .5) * 24; }
    if (Math.abs(x - pos.x) > 12) x = pos.x + (Math.random() - .5) * 24;
    if (Math.abs(z - pos.z) > 12) z = pos.z + (Math.random() - .5) * 24;
    snowArr[i * 3] = x; snowArr[i * 3 + 1] = y; snowArr[i * 3 + 2] = z;
  }
  snowGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- vezérlés (bemenet)
const SPAWN = new THREE.Vector3(6.5, 0, -9);
const pos = SPAWN.clone(), vel = new THREE.Vector3();
let yaw = -Math.PI * .6, camYaw = Math.PI * .5 - .35, camPitch = .05, camDist = 3.6;
let fp = localStorage.getItem('apex-hg-view') !== 'tp';      // belső nézet az alap
const keys = new Set();
let emote = null, sitting = false, chatOpen = false, walkToggle = false, duckTouch = false, uiOpen = false;
let jumpBuf = 0;
player.root.rotation.y = yaw;
const typing = () => chatOpen || uiOpen || settingsOpen();
const actOf = code => Object.keys(cfg.keys).find(a => cfg.keys[a] === code);
let arena = null;            // harcrendszer (weapons.js), a betöltés végén jön létre

function press(code, e) {
  const a = actOf(code), rep = e?.repeat;
  if (a === 'board') { e?.preventDefault(); if (!uiOpen) showBoard(true); return; }
  if (uiOpen) { if (code === 'Escape') closeTrade(true); return; }
  if (a === 'settings' && !rep) { openSet(); return; }
  if (a === 'chat' || code === 'Enter') { e?.preventDefault(); openChat(); return; }
  if (a === 'help') { $('#help').classList.toggle('min'); return; }
  if (a === 'view' && !rep) { setView(!fp); return; }
  if (a === 'use' && !rep) { useKey(); return; }
  if (a === 'wheel' && !rep) { openWheel(); return; }
  if (a && !rep && arena?.action(a, true)) { e?.preventDefault(); keys.add(code); return; }
  const em = e && EMOTES.find(x => x[3] === e.key); if (em && !arena?.inside) { doEmote(em[0]); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'AltLeft', 'AltRight', 'ControlLeft', 'Tab'].includes(code) || a) e?.preventDefault();
  if (a === 'jump' && !rep) jumpBuf = .05;
  keys.add(code);
}
function unpress(code) {
  keys.delete(code); const a = actOf(code);
  if (a === 'board') showBoard(false);
  if (a === 'wheel') closeWheel(true);
  if (a) arena?.release(a);
}
addEventListener('keydown', e => { if (chatOpen || settingsOpen()) return; press(e.code, e); });
addEventListener('keyup', e => unpress(e.code));
// egérgombok is köthetők (Mouse0 = bal, Mouse2 = jobb …), de csak befogott egérnél
canvas.addEventListener('mousedown', e => { if (document.pointerLockElement !== canvas || typing()) return; e.preventDefault(); press('Mouse' + e.button, e); });
addEventListener('mouseup', e => { if (keys.has('Mouse' + e.button)) unpress('Mouse' + e.button); });
addEventListener('blur', () => { keys.clear(); showBoard(false); closeWheel(false); arena?.release('fire'); });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// egér: pointer lock (kattintásra), különben húzással forgat
function lockPointer() { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* beágyazott nézetben nem engedélyezett: marad a húzás */ } }
canvas.addEventListener('click', () => { if (!touch && !typing() && document.pointerLockElement !== canvas) lockPointer(); });
$('#hgSet')?.addEventListener('click', () => openSet());
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('hg-locked', document.pointerLockElement === canvas));
let drag = null;
canvas.addEventListener('pointerdown', e => { if (touch && e.pointerType === 'touch' && e.clientX < innerWidth * .45) return; if (e.button === 2) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
let lookDX = 0, sway = 0;
// érzékenység: CS-skála (1,9 → 0,0019 rad/px); távcsőben a nagyítással arányosan lassabb
const sensK = () => cfg.sens / 1000 * (arena?.zoomFov() ? arena.zoomFov() / cfg.fov * cfg.zoomSens : 1);
addEventListener('pointermove', e => {
  if (wheel.open) { wheelMove(e.movementX, e.movementY, e); return; }
  if (document.pointerLockElement === canvas) { look(e.movementX, e.movementY * (cfg.invertY ? -1 : 1), sensK()); return; }
  if (drag && drag.id === e.pointerId) { look(e.clientX - drag.x, e.clientY - drag.y, touch ? .006 : .004); drag.x = e.clientX; drag.y = e.clientY; }
});
function look(dx, dy, k) {
  camYaw -= dx * k; lookDX += dx * k; sway += dx * k;
  camPitch = fp ? Math.max(-1.53, Math.min(1.53, camPitch + dy * k)) : Math.max(-.45, Math.min(1.2, camPitch + dy * k));
}
// görgő: belső nézetben UGRÁS (mint CS-ben), külső nézetben zoom
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (arena?.dead) return;
  if (fp && !emoteCam()) { jumpBuf = .05; return; }
  camDist = Math.max(1.8, Math.min(9, camDist * (e.deltaY > 0 ? 1.1 : .9)));
}, { passive: false });

function setView(first) {
  fp = first; localStorage.setItem('apex-hg-view', fp ? 'fp' : 'tp');
  camPitch = fp ? Math.max(-1.2, Math.min(1.2, camPitch)) : Math.max(-.2, Math.min(.9, camPitch + .15));
  feed(fp ? '👁 Belső nézet' : '🎥 Külső nézet', 'sys');
}
const emoteCam = () => !!(emote || sitting);   // mozdulat közben kívülről látod magad

// telefonos joystick + gombok
const stick = { x: 0, y: 0, id: null };
$('#stick').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('#stick').setPointerCapture(e.pointerId); moveStick(e); });
$('#stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
$('#stick').addEventListener('pointerup', () => { stick.id = null; stick.x = stick.y = 0; $('#stick i').style.transform = ''; });
function moveStick(e) {
  const r = $('#stick').getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = Math.min(1, Math.hypot(dx, dy) / 50), a = Math.atan2(dy, dx);
  stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m; $('#stick i').style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
}
$('#hgJump').addEventListener('pointerdown', e => { e.preventDefault(); jumpBuf = .08; });
$('#hgDuck').addEventListener('pointerdown', e => { e.preventDefault(); duckTouch = true; });
$('#hgDuck').addEventListener('pointerup', () => { duckTouch = false; });
$('#hgWalk').addEventListener('click', () => { walkToggle = !walkToggle; $('#hgWalk').classList.toggle('on', walkToggle); });
$('#hgUse').addEventListener('click', useKey);
$('#hgEmo').addEventListener('click', () => wheel.open ? closeWheel(false) : openWheel(true));
$('#hgChatBtn').addEventListener('click', openChat);
$('#hgView').addEventListener('click', () => setView(!fp));

// ---------------------------------------------------------------- mozdulatok + emote-kerék
const DANCE_ITEMS = () => [...owned].map(id => ({ id: id.split(':')[1], ic: ITEMS[id]?.icon || '💃', n: ACTION_NAMES[id] || id }));
function doEmote(id) {
  if (id === 'sit') { sitting = !sitting; emote = null; }
  else if (id === 'punch') { player.once('Punch_Cross', { speed: 1.2 }); net.send({ t: 'fx', a: 'Punch_Cross' }); return; }
  else { emote = emote === id ? null : id; sitting = false; player.state.emoteT = 0; }
  net.send({ t: 'emo', e: id });
  if (emote) $('#hudState').textContent = 'Mozdulat';
}
const wheel = { open: false, items: [], sel: -1, vx: 0, vy: 0 };
function openWheel(touchMode) {
  if (typing()) return;
  wheel.items = [...EMOTES.map(([id, ic, n]) => ({ id, ic, n })), ...DANCE_ITEMS()];
  wheel.open = true; wheel.sel = -1; wheel.vx = wheel.vy = 0; wheel.touch = !!touchMode;
  const N = wheel.items.length, R = N > 12 ? 168 : 140;
  $('#wheelRing').innerHTML = wheel.items.map((it, i) => {
    const a = i / N * Math.PI * 2 - Math.PI / 2;
    return `<button type="button" data-i="${i}" style="left:calc(50% + ${Math.cos(a) * R}px);top:calc(50% + ${Math.sin(a) * R}px)"><span>${it.ic}</span><small>${esc(it.n)}</small></button>`;
  }).join('');
  $('#wheel').hidden = false; $('#wheelMid').textContent = 'Válassz!';
}
function wheelMove(dx, dy, e) {
  if (document.pointerLockElement === canvas) { wheel.vx = Math.max(-120, Math.min(120, wheel.vx + dx)); wheel.vy = Math.max(-120, Math.min(120, wheel.vy + dy)); }
  else { wheel.vx = e.clientX - innerWidth / 2; wheel.vy = e.clientY - innerHeight / 2; }
  if (Math.hypot(wheel.vx, wheel.vy) < 30) { setSel(-1); return; }
  const N = wheel.items.length; let a = Math.atan2(wheel.vy, wheel.vx) + Math.PI / 2; a = (a + Math.PI * 2) % (Math.PI * 2);
  setSel(Math.round(a / (Math.PI * 2) * N) % N);
}
function setSel(i) {
  if (i === wheel.sel) return; wheel.sel = i;
  $('#wheelRing').querySelectorAll('button').forEach((b, k) => b.classList.toggle('sel', k === i));
  $('#wheelMid').textContent = i >= 0 ? wheel.items[i].n : 'Válassz!';
}
function closeWheel(pick) {
  if (!wheel.open) return; wheel.open = false; $('#wheel').hidden = true;
  if (pick && wheel.sel >= 0) doEmote(wheel.items[wheel.sel].id);
}
$('#wheelRing').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; wheel.sel = +b.dataset.i; closeWheel(true); });

// ---------------------------------------------------------------- chat
function openChat() {
  if (uiOpen) return;
  chatOpen = true; keys.clear(); document.exitPointerLock?.(); closeWheel(false);
  $('#chatBox').classList.add('open'); $('#chat').hidden = false; $('#chatIn').value = ''; $('#chatIn').focus();
  chatLog.scrollTop = chatLog.scrollHeight;
}
$('#chatIn').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closeChat(); } });
$('#chat').addEventListener('submit', e => {
  e.preventDefault(); const t = $('#chatIn').value.trim().slice(0, 140);
  if (t) { say(self, t); net.send({ t: 'say', m: t }); }
  closeChat();
});
function closeChat() { chatOpen = false; $('#chat').hidden = true; $('#chatIn').blur(); $('#chatBox').classList.remove('open'); if (!touch) lockPointer(); }

// ---------------------------------------------------------------- játékoslista (Tab)
function showBoard(on) {
  $('#board').hidden = !on; if (!on) return;
  const all = [{ name: meName, me: true, ent: self, av: myAv }, ...[...peers.values()].map(p => ({ name: p.name, ent: p, av: p.av })), ...bots.map(b => ({ name: b.name, ent: b, av: b.av }))];
  const st = ent => { const s = ent.rig.state; return s.emote ? '🕺 mozdulat' : s.sit ? '🪑 ül' : s.air ? '🦘 ugrik' : s.speed > .1 ? '🏃 mozog' : '🧍 áll'; };
  const wear = av => ['hat', 'face', 'neck', 'back', 'hand', 'feet', 'aura', 'pet'].map(k => av?.[k] && ITEMS[`${k}:${av[k]}`]?.icon).filter(Boolean).join(' ') || '—';
  $('#boardBody').innerHTML = all.map(p => `<tr class="${p.me ? 'me' : ''}"><td>${p.me ? '⭐ ' : ''}${esc(p.name)}</td><td>${st(p.ent)}</td><td>${wear(p.av)}</td></tr>`).join('');
}

// ---------------------------------------------------------------- ütközés
const R = .3, STEP = .42, H_STAND = 1.78, H_DUCK = 1.22, DUCK_LIFT = .46;
let H = H_STAND;
function groundAt(x, z, y, extra = 0) {
  let g = -50;
  for (const b of COL) {
    if (x + R * .6 < b.min.x || x - R * .6 > b.max.x || z + R * .6 < b.min.z || z - R * .6 > b.max.z) continue;
    if (b.max.y <= y + STEP + extra && b.max.y > g) g = b.max.y;
  }
  return g;
}
const pushV = new THREE.Vector3();
function pushOut(p, extra = 0) {
  const x0 = p.x, z0 = p.z;
  for (const b of COL) {
    if (b.max.y <= p.y + STEP + extra || b.min.y >= p.y + H) continue;           // alattunk (rá lehet lépni) vagy fölöttünk
    const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= R * R) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; }
    else {
      const o = [p.x - b.min.x, b.max.x - p.x, p.z - b.min.z, b.max.z - p.z], m = Math.min(...o), i = o.indexOf(m);
      if (i === 0) p.x = b.min.x - R; if (i === 1) p.x = b.max.x + R; if (i === 2) p.z = b.min.z - R; if (i === 3) p.z = b.max.z + R;
    }
  }
  return pushV.set(p.x - x0, 0, p.z - z0);
}
function ceilingAt(p, h = H) {
  let c = Infinity;
  for (const b of COL) {
    if (p.x + R * .6 < b.min.x || p.x - R * .6 > b.max.x || p.z + R * .6 < b.min.z || p.z - R * .6 > b.max.z) continue;
    if (b.min.y >= p.y + .3 && b.min.y < c) c = b.min.y;
  }
  return c;
}
const ray = new THREE.Ray(), hitV = new THREE.Vector3();
function camClip(from, to) {
  const dir = to.clone().sub(from), len = dir.length(); dir.normalize(); ray.set(from, dir);
  let best = len;
  for (const b of COL) { if (ray.intersectBox(b, hitV)) { const d = hitV.distanceTo(from); if (d < best && d > .05) best = d; } }
  return Math.max(.3, best - .25);
}

// ---------------------------------------------------------------- hálózat
const peers = new Map();       // id -> { rig, root, name, target, yaw, last, ... }
const profiles = new Map();
let net = { send() {} };
async function ensurePeer(id) {
  if (id === me.id || peers.has(id) || profiles.get(id) === 'loading' || bots.some(b => b.id === id)) return;
  profiles.set(id, 'loading');
  try {
    const [p] = await api.rpc('av3d_get', { p_ids: [id] });
    if (!p) { profiles.delete(id); return; }
    profiles.set(id, p);
    const rig = await buildAvatar(p.av);
    const ent = { id, rig, root: rig.root, name: p.display_name || p.username, av: normAv(p.av), target: new THREE.Vector3(9, 0, -6), yaw: 0, last: performance.now(), st: {} };
    rig.root.position.copy(ent.target); scene.add(rig.root); rig.petToWorld(scene);
    setTag(ent, ent.name, p.color || '#fff', p.owner);
    peers.set(id, ent);
    feed(`👋 <b>${esc(ent.name)}</b> belépett`, 'join');
    updateOnline();
  } catch (err) { profiles.delete(id); console.warn('peer', err); }
}
function dropPeer(id) {
  const ent = peers.get(id); if (!ent) return;
  ent.rig.dispose(); peers.delete(id); profiles.delete(id);
  feed(`🚪 <b>${esc(ent.name)}</b> kiment`, 'leave'); updateOnline();
}
function updateOnline() { $('#online b').textContent = 1 + peers.size + bots.length; }
function nameOf(id) { return id === me.id ? meName : peers.get(id)?.name || bots.find(b => b.id === id)?.name || 'valaki'; }
function onMsg(m) {
  if (!m?.id || m.id === me.id) return;
  if (m.t === 'trade' && m.to === me.id) { onTradeNudge(m); return; }
  if (m.t === 'traded') { feed(`🤝 <b>${esc(nameOf(m.id))}</b> ⇄ <b>${esc(nameOf(m.with))}</b> cseréltek`, 'trade'); return; }
  if (!peers.has(m.id)) { ensurePeer(m.id); if (m.t !== 'st') return; }
  const ent = peers.get(m.id); if (!ent) return;
  ent.last = performance.now();
  if (arena?.onMsg(m, ent)) return;
  if (m.t === 'st' && Array.isArray(m.p)) {
    ent.target.set(+m.p[0] || 0, +m.p[1] || 0, +m.p[2] || 0); ent.yaw = +m.r || 0;
    ent.st = { s: Math.min(1.3, +m.s || 0), a: !!m.a, sit: !!m.sit, c: !!m.c, e: typeof m.e === 'string' ? m.e.slice(0, 20) : null };
    if (!ent.placed) { ent.root.position.copy(ent.target); ent.placed = true; }
    const w = ['knife', 'pistol', 'awp'].includes(m.w) ? m.w : null;
    if (w !== (ent.wslot ?? null)) { ent.wslot = w; arena?.holdTP(ent.rig, w, ent.av?.[w]); }
  }
  if (m.t === 'say' && typeof m.m === 'string') say(ent, m.m.slice(0, 140));
  if (m.t === 'emo' && typeof m.e === 'string') { ent.rig.state.emoteT = 0; }
  if (m.t === 'fx' && ['Punch_Cross'].includes(m.a)) ent.rig.once(m.a, { speed: 1.6 });
  if (m.t === 'bhop' && +m.n >= 5) feed(`🐰 <b>${esc(ent.name)}</b> bunnyhop ×${+m.n}`, 'bhop');
  if (m.t === 'hi') lastSend = 0;
}

// ---------------------------------------------------------------- demó: kollégák (valódi demó-felhasználók, lehet velük cserélni)
const bots = [];
async function spawnBots() {
  const plan = [
    { id: 'u-bela', name: 'kovacs.bela', av: { gender: 'm', hair: 'buzz', hairColor: '#3b2a20', facial: 'beard', hat: 'santa', neck: 'scarf', back: 'giftsack' }, path: [[-8, -2.6], [-1, -2.6], [4, -4], [4, 4]] },
    { id: 'u-anna', name: 'szabo.anna', av: { gender: 'f', hair: 'long', hairColor: '#b5512b', hat: 'elf', face: 'shades', aura: 'snow', pet: 'snowman' }, path: [[10, -1], [12, 1], [10, 3], [12, -2]], dance: true },
    { id: 'u-tomi', name: 'nagy.tamas', av: { gender: 'm', hair: 'short', hairColor: '#1c1a1a', skin: '#9a6040', hat: 'antlers', hand: 'candycane', aura: 'hearts' }, path: [[14, -10], [6, -12.5], [-6, -12.5], [-16, -13]] },
  ];
  const lines = ['Boldog karácsonyt! 🎄', 'Ki hozta a bejglit? 🍰', 'Valaki cserél sapkát? 🎅', 'Ma bejött az Upgrader! 🎁', 'Táncolunk? 🕺', 'Ez a fa gyönyörű ✨', 'Forralt bor? 🍷'];
  for (const b of plan) {
    const av = normAv(b.av), rig = await buildAvatar(av);
    const ent = { id: b.id, rig, root: rig.root, name: b.name, av, path: b.path.map(([x, z]) => new THREE.Vector3(x, 0, z)), i: 0, wait: Math.random() * 3, dance: b.dance };
    ent.root.position.copy(ent.path[0]); scene.add(ent.root); rig.petToWorld(scene); setTag(ent, b.name, '#fff', false);
    ent.talk = () => say(ent, lines[Math.floor(Math.random() * lines.length)]);
    bots.push(ent);
  }
  updateOnline();
}
function tickBots(dt) {
  for (const b of bots) {
    const S = b.rig.state;
    const near = trade.with === b.id;          // cserénél megáll és feléd fordul
    if (near) { S.speed = 0; S.emote = null; const d = pos.clone().sub(b.root.position); b.root.rotation.y = lerpAng(b.root.rotation.y, Math.atan2(d.x, d.z), dt * 6); }
    else if (b.wait > 0) { b.wait -= dt; S.speed = 0; if (b.dance && !S.emote) { S.emote = 'jingle'; S.emoteT = 0; } if (Math.random() < dt * .03) b.talk(); }
    else {
      S.emote = null;
      const tgt = b.path[b.i], d = tgt.clone().sub(b.root.position); d.y = 0;
      if (d.length() < .2) { b.i = (b.i + 1) % b.path.length; b.wait = 1 + Math.random() * (b.dance ? 8 : 4); }
      else { d.setLength(Math.min(d.length(), dt * 1.7)); b.root.position.add(d); const want = Math.atan2(d.x, d.z); b.root.rotation.y = lerpAng(b.root.rotation.y, want, dt * 8); S.speed = .45; }
    }
    b.rig.update(dt, b.root.position);
    tickBubble(b, dt);
  }
}

// ---------------------------------------------------------------- CSERE
// A szerver a döntő (031: trade_*). A másik félnek realtime „bökés" megy,
// hogy azonnal frissítsen; biztonsági tartalékként 1,2 mp-enként lekérdezünk.
const trade = { id: null, with: null, t: null, mine: new Set(), coins: 0, poll: 0, push: 0, invite: null };
function nearest() {
  let best = null, bd = 2.6;
  const fwd = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  for (const e of [...peers.values(), ...bots]) {
    const d = e.root.position.clone().sub(pos); d.y = 0; const L = d.length();
    if (L < bd && (L < 1.1 || d.normalize().dot(fwd) > .35)) { bd = L; best = e; }
  }
  return best;
}
let promptFor = null;
function updatePrompt() {
  if (typing() || wheel.open) { $('#prompt').hidden = true; return; }
  if (trade.invite) {
    $('#prompt').hidden = false; $('#prompt').className = 'hud-prompt invite';
    $('#prompt').innerHTML = `<span class="gift">🎁</span><b>${esc(trade.invite.name)}</b> cserélne veled <kbd>E</kbd> megnyitás`;
    return;
  }
  const n = nearest(); promptFor = n;
  $('#prompt').hidden = !n;
  if (n) { $('#prompt').className = 'hud-prompt'; $('#prompt').innerHTML = `<kbd>E</kbd> Csere: <b>${esc(n.name)}</b>`; }
}
function useKey() {
  if (typing()) return;
  if (trade.invite) { const inv1 = trade.invite; trade.invite = null; openTrade(inv1.from, inv1.name); return; }
  if (promptFor) openTrade(promptFor.id, promptFor.name);
}
function onTradeNudge(m) {
  if (trade.id && m.tid === trade.id) { pollTrade(); return; }
  if (!trade.id && m.op === 'open') {
    trade.invite = { from: m.id, name: nameOf(m.id), tid: m.tid };
    feed(`🎁 <b>${esc(nameOf(m.id))}</b> cserét ajánlott — nyomd meg az <b>E</b>-t`, 'trade');
    beep(880, .12); setTimeout(() => { if (trade.invite?.tid === m.tid) trade.invite = null; }, 30000);
  }
}
async function openTrade(withId, name) {
  try {
    const t = await api.rpc('trade_open', { p_with: withId });
    trade.id = t.id; trade.with = withId; trade.t = null; trade.mine.clear(); trade.coins = 0;
    uiOpen = true; keys.clear(); document.exitPointerLock?.(); closeWheel(false);
    $('#trWith').textContent = '· ' + name; $('#trThemName').textContent = name; $('#trCoins').value = 0;
    $('#trade').hidden = false; $('#trade').classList.remove('done');
    await loadInv(true); renderTrade(t);
    net.send({ t: 'trade', to: withId, tid: t.id, op: 'open' });
    clearInterval(trade.poll); trade.poll = setInterval(pollTrade, 1200);
    beep(660, .08);
  } catch (err) { feed('⚠️ ' + esc(huError(err)), 'err'); }
}
async function pollTrade() {
  if (!trade.id) return;
  try { const t = await api.rpc('trade_get', { p_id: trade.id }); renderTrade(t); } catch { /* hálózati hiba: a következő kör újrapróbálja */ }
}
function itemChip(it, cls = '') {
  return `<div class="tr-it ${cls}" data-id="${it.id}" style="--rc:${RARITY_COLOR[it.rarity] || '#999'}" title="${esc(it.name)}"><span>${ITEMS[it.item]?.icon || '🎁'}</span><small>${esc(it.name)}</small><em>${fmt(it.value)}</em></div>`;
}
function renderTrade(t) {
  const prev = trade.t; trade.t = t;
  const side = t.a === me.id ? 'a' : 'b', other = side === 'a' ? 'b' : 'a';
  if (t.status === 'done') { tradeDone(t, side, other); return; }
  if (t.status === 'cancelled') { closeTrade(false); feed('❌ A csere megszakadt', 'err'); return; }
  const theirs = t[other + '_items'];
  $('#trTheirs').innerHTML = theirs.length ? theirs.map(i => itemChip(i)).join('') : '<p class="tr-wait">' + (t[other + '_coins'] ? 'Csak coint ad.' : 'Várunk az ajánlatára…') + '</p>';
  $('#trTheirCoins').textContent = fmt(t[other + '_coins']);
  const mineSrv = new Set(t[side + '_items'].map(i => i.id));
  if (!trade.dirty) { trade.mine = mineSrv; if (document.activeElement !== $('#trCoins')) $('#trCoins').value = t[side + '_coins']; }
  $('#trMine').innerHTML = inv.items.filter(i => trade.mine.has(i.id)).map(i => itemChip(i)).join('') || '<p class="tr-wait">Kattints lent a tárgyaidra.</p>';
  $('#trInv').innerHTML = inv.items.length ? inv.items.map(i => itemChip(i, (trade.mine.has(i.id) ? 'on' : '') + (i.tradable === false ? ' lock' : ''))).join('') : '<p class="tr-wait">Üres a leltárad — szerezz tárgyat az Upgraderben vagy a napi ajándékból!</p>';
  $('#trOkA').classList.toggle('on', !!t[side + '_ok']); $('#trOkB').classList.toggle('on', !!t[other + '_ok']);
  const acc = $('#trAccept'); acc.disabled = !!t[side + '_ok'] || trade.dirty;
  acc.textContent = t[side + '_ok'] ? (t[other + '_ok'] ? 'Kész!' : 'Várunk rá…') : 'Elfogadom';
  if (prev && prev.ver !== t.ver && !trade.dirty) { $('#trade .tr-box').classList.remove('flash'); void $('#trade .tr-box').offsetWidth; $('#trade .tr-box').classList.add('flash'); beep(520, .06); }
  $('#trNote').textContent = t[other + '_ok'] && !t[side + '_ok'] ? '✅ Ő már elfogadta — nézd át, és fogadd el te is!' : 'Ha bármelyikőtök változtat, mindkét elfogadás törlődik.';
}
function pushOffer() {
  trade.dirty = true; $('#trAccept').disabled = true;
  clearTimeout(trade.push);
  trade.push = setTimeout(async () => {
    try {
      const t = await api.rpc('trade_offer', { p_id: trade.id, p_coins: Math.max(0, Math.floor(+$('#trCoins').value || 0)), p_items: [...trade.mine] });
      trade.dirty = false; renderTrade(t); net.send({ t: 'trade', to: trade.with, tid: trade.id });
    } catch (err) { trade.dirty = false; feed('⚠️ ' + esc(huError(err)), 'err'); pollTrade(); }
  }, 350);
}
$('#trInv').addEventListener('click', e => {
  const el = e.target.closest('[data-id]'); if (!el || el.classList.contains('lock')) return; const id = +el.dataset.id;
  if (trade.mine.has(id)) trade.mine.delete(id); else { if (trade.mine.size >= 12) return; trade.mine.add(id); }
  beep(1200, .03); pushOffer(); renderTrade(trade.t);
});
$('#trMine').addEventListener('click', e => { const el = e.target.closest('[data-id]'); if (!el) return; trade.mine.delete(+el.dataset.id); pushOffer(); renderTrade(trade.t); });
$('#trCoins').addEventListener('input', pushOffer);
$('#trAccept').addEventListener('click', async () => {
  try { const t = await api.rpc('trade_accept', { p_id: trade.id, p_ver: trade.t.ver }); renderTrade(t); net.send({ t: 'trade', to: trade.with, tid: trade.id }); }
  catch (err) { feed('⚠️ ' + esc(huError(err)), 'err'); pollTrade(); }
});
$('#trCancel').addEventListener('click', () => closeTrade(true));
$('#trClose').addEventListener('click', () => closeTrade(true));
function closeTrade(cancel) {
  if (cancel && trade.id && trade.t?.status === 'open') { api.rpc('trade_cancel', { p_id: trade.id }).catch(() => {}); net.send({ t: 'trade', to: trade.with, tid: trade.id }); }
  clearInterval(trade.poll); trade.id = null; trade.with = null; trade.dirty = false; uiOpen = false;
  $('#trade').hidden = true; if (!touch) lockPointer();
}
async function tradeDone(t, side, other) {
  if (trade.finished === t.id) return; trade.finished = t.id;
  clearInterval(trade.poll);
  const got = t[other + '_items'], coins = t[other + '_coins'];
  $('#trade').classList.add('done');
  $('#trNote').innerHTML = `🎉 <b>Sikeres csere!</b> Kaptál: ${got.map(i => (ITEMS[i.item]?.icon || '🎁') + ' ' + esc(i.name)).join(', ') || '—'}${coins ? ` + ${fmt(coins)} coin` : ''}`;
  $('#trAccept').textContent = 'Kész!'; $('#trAccept').disabled = true;
  feed(`🤝 <b>${esc(meName)}</b> ⇄ <b>${esc(nameOf(trade.with))}</b> csere kész`, 'trade me');
  net.send({ t: 'traded', with: trade.with }); net.send({ t: 'trade', to: trade.with, tid: t.id });
  hitFx('#3ef0c8'); beep(784, .1); setTimeout(() => beep(1046, .14), 110);
  await loadInv(false);
  setTimeout(() => closeTrade(false), 2600);
}
// tartalék: bejövő csere-ajánlatok lekérdezése (ha a realtime bökés elveszne)
setInterval(async () => {
  if (trade.id || trade.invite || !netOn) return;
  try { const r = await api.rpc('trade_incoming'); if (r?.length) { const x = r[0]; trade.invite = { from: x.from, name: x.name, tid: x.id }; feed(`🎁 <b>${esc(x.name)}</b> cserét ajánlott — <b>E</b>`, 'trade'); } } catch { /* csendben */ }
}, 6000);

// ---------------------------------------------------------------- apró hangok + képernyő-villanás
let actx = null;
function beep(f, d) {
  try { actx ||= new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.05, actx.currentTime); g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + d); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch { /* nincs hang */ }
}
function hitFx(color) { const h = $('#hit'); h.style.setProperty('--c', color); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }

// ---------------------------------------------------------------- képernyő a pihenőben
function drawScreen(t) {
  const { g } = screenTex.userData, w = 1024, h = 552;
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#3a0f1f'); grd.addColorStop(1, '#0c3322'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffe27a'; g.font = '900 64px "Outfit", sans-serif'; g.fillText('🎄 APEX CSARNOK', 48, 96);
  g.fillStyle = '#ffc53d'; g.font = '700 44px "Chakra Petch", sans-serif';
  g.fillText(new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), w - 270, 92);
  g.fillStyle = '#fff3e6'; g.font = '700 34px "Plus Jakarta Sans", sans-serif'; g.fillText('Most itt vannak:', 48, 170);
  const names = [meName, ...[...peers.values()].map(p => p.name), ...bots.map(b => b.name)].slice(0, 7);
  g.font = '600 32px "Plus Jakarta Sans", sans-serif';
  names.forEach((n, i) => { g.fillStyle = i === 0 ? '#7dffcf' : '#ffd9e0'; g.fillText('• ' + n, 64, 222 + i * 44); });
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(560, 140, 416, 340);
  g.fillStyle = '#ff6b8a'; g.font = '800 30px "Outfit", sans-serif'; g.fillText('🎁 Karácsonyi Upgrader!', 584, 192);
  g.fillStyle = '#fff3e6'; g.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ['E: csere a kollégákkal', 'B: emote-kerék, táncok', 'Görgő: bunnyhop 🐰', 'Mikulássapka csak ajándékból!'].forEach((l, i) => g.fillText(l, 584, 246 + i * 50));
  const k = (t * 120) % (w + 700);
  g.fillStyle = '#ffc53d'; g.font = '700 28px "Chakra Petch", sans-serif'; g.fillText('★ Boldog karácsonyt! · Új: Északi fény aura, Csengő-tánc, Hóember kísérő — csak az Upgraderben! ★', w - k, 530);
  screenTex.needsUpdate = true;
}

// ---------------------------------------------------------------- radar (CS-stílus, a nézési irány felfelé)
const radar = $('#radar').getContext('2d');
const walls = COL.filter(b => b.max.y - b.min.y > .5 && b.max.y > .6);
function drawRadar() {
  const W = 200, c = W / 2, s = 6.2;        // 6,2 pixel / méter
  radar.clearRect(0, 0, W, W);
  radar.save(); radar.beginPath(); radar.arc(c, c, c - 2, 0, Math.PI * 2); radar.clip();
  radar.fillStyle = 'rgba(12,20,16,.72)'; radar.fillRect(0, 0, W, W);
  const ry = cfg.radarRotate ? camYaw : Math.PI;
  radar.translate(c, c); radar.rotate(ry); radar.translate(-pos.x * s, -pos.z * s);
  radar.fillStyle = 'rgba(232,52,78,.16)'; radar.strokeStyle = 'rgba(255,90,110,.75)'; radar.lineWidth = 2;
  radar.fillRect(ARENA.x0 * s, ARENA.z0 * s, (ARENA.x1 - ARENA.x0) * s, (ARENA.z1 - ARENA.z0) * s); radar.strokeRect(ARENA.x0 * s, ARENA.z0 * s, (ARENA.x1 - ARENA.x0) * s, (ARENA.z1 - ARENA.z0) * s);
  radar.fillStyle = 'rgba(190,230,210,.28)'; radar.strokeStyle = 'rgba(220,255,240,.45)'; radar.lineWidth = 1;
  for (const b of walls) { if (Math.abs(b.min.x - pos.x) > 30 && Math.abs(b.max.x - pos.x) > 30) continue; radar.fillRect(b.min.x * s, b.min.z * s, (b.max.x - b.min.x) * s, (b.max.z - b.min.z) * s); }
  // fenyőfa
  radar.fillStyle = '#3ef08a'; radar.font = '14px sans-serif'; radar.textAlign = 'center'; radar.textBaseline = 'middle';
  radar.save(); radar.translate(TREE.x * s, TREE.z * s); radar.rotate(-ry); radar.fillText('🎄', 0, 0); radar.restore();
  const dot = (p, col, big) => { radar.beginPath(); radar.arc(p.x * s, p.z * s, big ? 5 : 4, 0, Math.PI * 2); radar.fillStyle = col; radar.fill(); radar.strokeStyle = 'rgba(0,0,0,.6)'; radar.lineWidth = 1.5; radar.stroke(); };
  for (const p of peers.values()) dot(p.root.position, '#4fc3ff');
  for (const b of bots) dot(b.root.position, trade.with === b.id ? '#3ef0c8' : '#ffc93c');
  if (arena && !arena.bot.dead && arena.bot.ent && arena.inside) dot(arena.bot.pos, '#ff4f6d');
  radar.restore();
  // én: nyíl középen
  radar.save(); radar.translate(c, c); if (!cfg.radarRotate) radar.rotate(Math.PI - camYaw); radar.fillStyle = '#fff'; radar.beginPath(); radar.moveTo(0, -8); radar.lineTo(6, 6); radar.lineTo(0, 3); radar.lineTo(-6, 6); radar.closePath(); radar.fill();
  radar.strokeStyle = 'rgba(255,255,255,.18)'; radar.beginPath(); radar.moveTo(0, 0); radar.lineTo(-60, -90); radar.moveTo(0, 0); radar.lineTo(60, -90); radar.stroke(); radar.restore();
  radar.strokeStyle = 'rgba(255,201,60,.65)'; radar.lineWidth = 3; radar.beginPath(); radar.arc(c, c, c - 2, 0, Math.PI * 2); radar.stroke();
  $('.hud-radar .n').style.transform = `translate(-50%,-50%) rotate(${ry}rad) translateY(-86px) rotate(${-ry}rad)`;
}

// ---------------------------------------------------------------- fő ciklus
const lerpAng = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); };
function tickBubble(ent, dt) { if (ent.bubble && (ent.bubbleT -= dt) <= 0) { ent.root.remove(ent.bubble); ent.bubble = null; } }
let lastSend = 0, lastScreen = 0, netOn = false;
const velBox = $('#vel'), velEl = $('#vel b'), comboEl = $('#combo'), crossEl = $('#cross');
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3(), lookAtV = new THREE.Vector3();

// ---------------------------------------------------------------- mozgásfizika: CS:GO (Source)
// 1 egység = 2,54 cm. sv_maxspeed 250 → 6,35 m/s; séta (Shift) 52%; guggolás 34%;
// sv_accelerate 5,5; sv_friction 5,2; sv_stopspeed 80; sv_airaccelerate 12, a levegőben
// a „kívánt sebesség" 30 egységre (0,76 m/s) korlátozva → csak strafe-fel lehet gyorsulni.
// Ugrás 301,99 egység/s, gravitáció 800 egység/s². Landoláskor, ha azonnal ugrasz,
// abban a tickben nincs súrlódás → bunnyhop. Nincs dupla ugrás, dash, falugrás.
// Finomhangolás: kicsit gyorsabb elindulás (6), lágyabb megállás (súrlódás 4,8, stop 75),
// a levegőben a strafe-gyorsulás változatlan (bunnyhop ugyanúgy működik).
// Simítás: a 128 tickes állapotok között a képkocka interpolál (nincs „rezgés" 60/144 Hz-en),
// a landolás rugós szemmagasság-süllyedés, lépcsőn a kamera finoman követ.
const U = .0254;
const M = { run: 250 * U, walk: 250 * .52 * U, duck: 250 * .34 * U, accel: 6, airAccel: 12, airCap: 30 * U, friction: 4.8, stop: 75 * U, jump: 301.99 * U, grav: 800 * U, maxV: 3500 * U };
const TICK = 1 / 128;
const P = { grounded: true, groundT: 1, duck: 0, ducking: false, combo: 0, landPunch: 0, landVel: 0, stepOff: 0, bob: 0, peakY: 0 };
const rpos = new THREE.Vector3().copy(pos), ppos = new THREE.Vector3().copy(pos);   // megjelenítési (interpolált) helyzet
window.__hg = { pos, vel, scene, renderer, P, M, cam: (y, p) => { camYaw = y; if (p !== undefined) camPitch = p; }, view: v => setView(v), COL, get arena() { return arena; } };
const wish = new THREE.Vector3(), side = new THREE.Vector3();

function accelerate(dir, wishSpeed, accel, dt) {
  const cur = vel.x * dir.x + vel.z * dir.z, add = wishSpeed - cur; if (add <= 0) return;
  const a = Math.min(accel * wishSpeed * dt, add); vel.x += dir.x * a; vel.z += dir.z * a;
}
function airAccelerate(dir, wishSpeed, dt) {
  const capped = Math.min(wishSpeed, M.airCap), cur = vel.x * dir.x + vel.z * dir.z, add = capped - cur; if (add <= 0) return;
  const a = Math.min(M.airAccel * wishSpeed * dt, add); vel.x += dir.x * a; vel.z += dir.z * a;
}
function friction(dt) {
  const sp = Math.hypot(vel.x, vel.z); if (sp < .1 * U * 10) { vel.x = vel.z = 0; return; }
  const drop = Math.max(sp, M.stop) * M.friction * dt, ns = Math.max(0, sp - drop) / sp;
  vel.x *= ns; vel.z *= ns;
}

let acc = 0;
function physics(dt, wishDir, wishSpeed, duckKey) {
  jumpBuf = Math.max(0, jumpBuf - dt);
  // guggolás: talajon a test összemegy; a levegőben a lábak felhúzódnak (crouch-jump)
  if (duckKey) P.ducking = true;
  else if (P.ducking) {   // felállás csak ha van hely fölöttünk
    if (ceilingAt(pos) >= pos.y + H_STAND) P.ducking = false;
  }
  H = P.ducking ? H_DUCK : H_STAND;
  const duckAir = P.ducking && !P.grounded ? DUCK_LIFT : 0;

  let jumped = false;
  if (P.grounded && jumpBuf > 0 && ceilingAt(pos) > pos.y + H + .2) {
    vel.y = M.jump; P.grounded = false; jumpBuf = 0; jumped = true;
    const hs = Math.hypot(vel.x, vel.z);
    if (P.groundT < .03 && hs > M.run * .9) { P.combo++; if (P.combo >= 2) { comboPop(); } } else P.combo = 0;
    player.once('Jump_Start', { speed: 2.4, fade: .05 });
    P.landVel *= .3;   // bunnyhopnál a landolási süllyedés szinte eltűnik
  }
  if (P.grounded) {
    if (!jumped) friction(dt);
    accelerate(wishDir, wishSpeed, M.accel, dt);
  } else airAccelerate(wishDir, wishSpeed, dt);
  const hs = Math.hypot(vel.x, vel.z); if (hs > M.maxV) { vel.x *= M.maxV / hs; vel.z *= M.maxV / hs; }

  if (!P.grounded) vel.y -= M.grav * dt;
  pos.x += vel.x * dt; pos.z += vel.z * dt;
  const push = pushOut(pos, duckAir);
  if (push.lengthSq() > 1e-8) { const n = push.normalize(); const into = vel.x * n.x + vel.z * n.z; if (into < 0) { vel.x -= n.x * into; vel.z -= n.z * into; } }
  pos.y += vel.y * dt;
  const ceil = ceilingAt(pos); if (pos.y + H > ceil) { pos.y = ceil - H; vel.y = Math.min(0, vel.y); }
  const g = groundAt(pos.x, pos.z, pos.y, duckAir);
  const wasAir = !P.grounded;
  if (pos.y <= g + .001 && vel.y <= 0) {
    const impact = -vel.y;
    pos.y = g; vel.y = 0; P.grounded = true;
    if (wasAir) {
      P.groundT = 0;
      if (impact > 8.5) player.once('Jump_Land', { speed: 2, fade: .05 });
      P.landVel += Math.min(1.6, impact * .14);   // rugós szemmagasság-süllyedés (lásd step)
    }
  } else if (pos.y > g + .05) P.grounded = false;
  else if (P.grounded) { const dy = g - pos.y; if (Math.abs(dy) < STEP + .05) P.stepOff -= dy; pos.y = g; }
  if (P.grounded) P.groundT += dt;
  if (P.grounded && P.groundT > .25 && P.combo) { if (P.combo >= 5) net.send({ t: 'bhop', n: P.combo }); if (P.combo >= 5) feed(`🐰 <b>${esc(meName)}</b> bunnyhop ×${P.combo}`, 'bhop me'); P.combo = 0; }
  if (pos.y < -6) { pos.copy(SPAWN); vel.set(0, 0, 0); }
}
function comboPop() { comboEl.textContent = `🐰 ×${P.combo}`; comboEl.classList.remove('pop'); void comboEl.offsetWidth; comboEl.classList.add('pop'); }

function step(dt) {
  const now = performance.now();
  // ---- bemenet → irány a nézéshez képest
  let ix = 0, iz = 0;
  const K = cfg.keys, dead = !!arena?.dead;
  if (!typing() && !dead) {
    if (keys.has(K.fwd) || keys.has('ArrowUp')) iz += 1;
    if (keys.has(K.back) || keys.has('ArrowDown')) iz -= 1;
    if (keys.has(K.left) || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has(K.right) || keys.has('ArrowRight')) ix += 1;
  }
  if (dead) jumpBuf = 0;
  if (stick.id !== null) { ix = stick.x; iz = -stick.y; }
  const mag = Math.min(1, Math.hypot(ix, iz));
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  wish.set(fx * iz - fz * ix, 0, fz * iz + fx * ix);
  if (wish.lengthSq() > 0) wish.normalize();
  const walkKey = !typing() && (keys.has(K.walk) || keys.has('ShiftRight')) || walkToggle || (stick.id !== null && mag < .45);
  const duckKey = !typing() && (keys.has(K.duck) || keys.has('ControlRight') || (K.duck === 'ControlLeft' && keys.has('KeyC'))) || duckTouch || (dead && P.grounded);
  if (mag > .05 || jumpBuf > 0) { if (sitting || emote) { sitting = false; emote = null; } }
  const speedCap = (P.ducking ? M.duck : walkKey ? M.walk : M.run) * (arena ? arena.speedMul() : 1);

  // ---- fizika fix 128 Hz-en (mint egy 128 tickes CS-szerver)
  acc = Math.min(acc + dt, .1);
  while (acc >= TICK) { ppos.copy(pos); physics(TICK, wish, speedCap * mag, duckKey); acc -= TICK; }
  if (ppos.distanceToSquared(pos) > 1) ppos.copy(pos);   // teleport (újraéledés): nincs átúszás
  rpos.lerpVectors(ppos, pos, acc / TICK);
  const hs = Math.hypot(vel.x, vel.z);

  // ---- test iránya: belső nézetben mindig a nézés iránya
  const lookYaw = Math.atan2(fx, fz);
  if (fp && !emoteCam()) yaw = lookYaw;
  else if (mag > .05) yaw = lerpAng(yaw, Math.atan2(wish.x, wish.z), dt * 12);
  else if (!emoteCam() && hs < .1) yaw = lerpAng(yaw, lookYaw, dt * 2);

  // ---- avatar állapot
  player.root.position.copy(rpos); player.root.rotation.y = yaw;
  const S = player.state;
  S.speed = P.grounded ? Math.min(1.25, hs / 8.2) : hs / 8.2;
  S.air = !P.grounded; S.vy = vel.y; S.glide = false; S.hover = false; S.sit = sitting && P.grounded; S.slide = false; S.flip = false;
  S.crouch = P.ducking && P.grounded;
  if (emote && S.emote !== emote) { S.emote = emote; S.emoteT = 0; } if (!emote) S.emote = null;
  S.height = 0;
  player.update(dt, pos);
  tickBubble(self, dt);

  // ---- HUD: sebesség (u/s), célkereszt-szórás, állapot
  const ups = Math.round(hs / U);
  velEl.textContent = ups; velBox.classList.toggle('fast', ups > 255); velBox.classList.toggle('hot', ups > 320); velBox.classList.toggle('insane', ups > 420);
  if (!P.combo) comboEl.textContent = '';
  // célkereszt: fegyverrel a valódi szórás, anélkül a mozgás nyitja (dinamikus stílusnál)
  const xs = cfg.xh.style === 'static' ? 0 : arena?.slot && arena.slot !== 'knife' ? arena.spreadPx() : (Math.min(26, hs * 2.2) + (P.grounded ? 0 : 10) + (P.ducking ? -2 : 0)) * (cfg.xh.style === 'dynamic' || cfg.xh.style === 'classic' ? 1 : cfg.xh.follow ? .5 : 0);
  drawCross(crossEl, cfg.xh, Math.max(0, xs));
  $('#hudState').textContent = dead ? '💀 Kiestél' : arena?.inside ? `⚔️ Aréna · ${Math.max(0, Math.round(arena.state.hp))} HP` : emote ? 'Mozdulat' : sitting ? 'Ülsz' : !P.grounded ? (P.combo >= 2 ? `Bunnyhop ×${P.combo}` : 'Levegőben') : P.ducking ? 'Guggolsz' : hs > 4 ? 'Futsz' : hs > .3 ? 'Sétálsz' : 'Állsz';
  document.body.classList.toggle('hud-fp', fp && !emoteCam() && !dead);

  // ---- kamera
  // landolás: kritikusan csillapított rugó (lefelé süllyed, puhán visszajön)
  { const k = 130, c = 2 * Math.sqrt(k) * .85; P.landVel += (-k * P.landPunch - c * P.landVel) * dt; P.landPunch = Math.max(-.01, P.landPunch + P.landVel * dt); }
  P.stepOff *= Math.exp(-dt * 14); if (Math.abs(P.stepOff) < 1e-4) P.stepOff = 0;
  P.duck += ((P.ducking ? 1 : 0) - P.duck) * Math.min(1, dt * 14);
  const eye = 1.64 - (1.64 - 1.17) * P.duck;
  const tp = !fp || emoteCam();
  camera.layers[tp || dead ? 'enable' : 'disable'](FP_LAYER);   // halálkor a saját ragdollt is látod
  if (self.tag) self.tag.visible = false;     // a saját nevedet nem kell látnod (GTA-ban sem)
  const fov = arena?.zoomFov() && !tp ? arena.zoomFov() : cfg.fov + (tp ? -8 : 0);
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, arena?.zoomFov() ? 1 : dt * 8); camera.updateProjectionMatrix(); }
  arena?.tick(dt, { yaw: camYaw, pitch: camPitch, fp: !tp });
  if (dead && arena.deathCam(camera, pos)) { /* halál-kamera */ }
  else if (!tp) {
    // belső nézet: szemmagasság, landoláskor enyhe „view punch"
    P.bob += hs * dt * (P.grounded ? 1 : 0);
    const ey = rpos.y + eye - P.landPunch + P.stepOff + Math.sin(P.bob * 1.7) * Math.min(.012, hs * .002);
    camera.position.set(rpos.x, ey, rpos.z);
    const cp = Math.cos(camPitch);
    lookAtV.set(rpos.x + fx * cp, ey - Math.sin(camPitch), rpos.z + fz * cp);
    camera.lookAt(lookAtV);
    camera.rotateZ(Math.max(-.02, Math.min(.02, -sway * .4)));
    if (arena?.state.kick) camera.rotateX(arena.state.kick * (arena.slot === 'awp' ? .035 : .018));
  } else {
    const pitch = Math.max(-.45, Math.min(1.2, fp ? camPitch * .6 + .15 : camPitch));
    camTarget.set(rpos.x, rpos.y + 1.5 - .4 * P.duck + P.stepOff - P.landPunch * .5, rpos.z);
    camWant.set(Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(camYaw) * Math.cos(pitch)).multiplyScalar(camDist).add(camTarget);
    const d = camClip(camTarget, camWant);
    camWant.sub(camTarget).setLength(d).add(camTarget);
    camWant.y = Math.min(camWant.y, 8.1);
    camera.position.lerp(camWant, Math.min(1, dt * 14));
    camera.lookAt(camTarget);
  }
  sway *= Math.max(0, 1 - dt * 10);
  sun.position.set(pos.x + 6, 14, pos.z + 4); sun.target.position.set(pos.x, 0, pos.z);
  lookDX = 0;

  // ---- társak interpolálása
  for (const [id, ent] of peers) {
    if (now - ent.last > 15000) { dropPeer(id); continue; }
    ent.root.position.lerp(ent.target, Math.min(1, dt * 12));
    ent.root.rotation.y = lerpAng(ent.root.rotation.y, ent.yaw, dt * 12);
    const s = ent.rig.state, st = ent.st;
    s.speed = st.s || 0; s.air = st.a; s.sit = st.sit; s.crouch = st.c;
    if (st.e !== s.emote) { s.emote = st.e; s.emoteT = 0; }
    ent.rig.update(dt, ent.root.position); tickBubble(ent, dt);
  }
  tickBots(dt);
  updatePrompt();

  // ---- küldés ~12/s mozgás közben, 1/s állva
  const moving = hs > .05 || !P.grounded;
  if (now - lastSend > (moving ? 80 : 1000)) {
    lastSend = now;
    net.send({ t: 'st', p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], r: +yaw.toFixed(2), s: +S.speed.toFixed(2), a: S.air, sit: S.sit, c: S.crouch, e: S.emote, w: arena?.slot || '' });
  }
}

let radarT = 0;
function frame() {
  const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;
  step(dt);
  // tánctér + partifények
  dance.forEach((o, i) => { const v = Math.sin(t * 3 + i * 1.7) > .2; o.material.color.setHSL(((i * .13 + t * .15) % 1), .9, v ? .6 : .18); });
  party.forEach((l, i) => { l.intensity = 14; l.position.set(11 + Math.cos(t * 1.3 + i * 2.1) * 2.2, 2.6, -1 + Math.sin(t * 1.1 + i * 2.1) * 2.2); });
  tree.tick(t); tickSnow(dt, t); snow.visible = snowCount > 0 && !arena?.dead;
  if (t - lastScreen > 1) { lastScreen = t; drawScreen(t); }
  if ((radarT += dt) > 1 / 30) { radarT = 0; drawRadar(); }
  hallFx.update(dt, t, Math.hypot(vel.x, vel.z));
  arena?.poseHeld();
  if (hallFx.render && cfg.post) hallFx.render(); else renderer.render(scene, camera);
  arena?.render();
  if (cfg.fpsShow) { fpsN++; if (t - fpsT >= .5) { $('#fps').textContent = Math.round(fpsN / (t - fpsT)) + ' FPS'; fpsN = 0; fpsT = t; } }
}
let fpsN = 0, fpsT = 0;

// ---------------------------------------------------------------- beállítások alkalmazása
const SHADOW = { off: 0, low: 1024, high: 2048, ultra: 4096 };
function applyCfg(c, changed) {
  const all = !changed || changed === '*';
  if (all || ['scale', 'quality'].includes(changed)) { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touch ? 1.5 : 1.75) * c.scale / 100); renderer.setSize(innerWidth, innerHeight, false); hallFx?.resize(innerWidth, innerHeight); }
  if (all || ['shadows', 'quality'].includes(changed)) {
    const sz = SHADOW[c.shadows] ?? 2048; renderer.shadowMap.enabled = sz > 0; sun.castShadow = sz > 0;
    if (sz && sun.shadow.mapSize.x !== (touch ? Math.min(sz, 1024) : sz)) { sun.shadow.mapSize.set(touch ? Math.min(sz, 1024) : sz, touch ? Math.min(sz, 1024) : sz); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.needsUpdate = true; }); } });
  }
  if (all || ['snow', 'quality'].includes(changed)) { snowCount = Math.round(SNOW_N * c.snow / 100); snowGeo.setDrawRange(0, snowCount); snow.visible = snowCount > 0; }
  const b = document.body.style;
  b.setProperty('--hud-k', c.hudScale / 100); b.setProperty('--hud-c', c.hudColor); b.setProperty('--hud-a', c.hudAlpha / 100); b.setProperty('--radar-k', c.radarScale / 100);
  document.body.classList.toggle('hud-noradar', !c.radar); document.body.classList.toggle('hud-nospeedo', !c.speedo);
  document.body.classList.toggle('hud-nofeed', !c.killfeed); $('#fps').hidden = !c.fpsShow;
  renderHelp();
}
function renderHelp() {
  const K = cfg.keys, k = a => `<kbd>${esc(keyName(K[a]))}</kbd>`;
  $('#help').innerHTML = `<h3>🎄 Irányítás</h3>
  <p>${k('fwd')}${k('left')}${k('back')}${k('right')} mozgás · ${k('walk')} séta · ${k('duck')} guggolás</p>
  <p>${k('jump')} vagy <b>görgő</b> ugrás · ugrás közben guggolj: <b>magasabbra érsz</b></p>
  <p><b>Bunnyhop:</b> landoláskor azonnal ugorj újra, levegőben csak oldalra + egérfordulás = gyorsulás</p>
  <p>${k('view')} nézet · ${k('wheel')} emote-kerék · <kbd>1</kbd>–<kbd>7</kbd> gyors mozdulatok (az arénán kívül)</p>
  <p>${k('use')} csere · ${k('chat')} chat · ${k('board')} játékosok · ${k('settings')} <b>beállítások</b></p>
  <p>⚔️ <b>ARÉNA</b> (hátul jobbra): ${k('awp')} AWP · ${k('pistol')} pisztoly · ${k('knife')} kés · ${k('fire')} lövés · ${k('alt')} távcső · ${k('reload')} újratöltés · ${k('inspect')} vizsgálat</p>
  <p>🖱️ Kattints a képre: egérrel nézel (<kbd>Esc</kbd> elenged) · <button type="button" class="hud-btn" data-intro>📖 Bemutató</button></p>`;
}
$('#help').addEventListener('click', e => { if (e.target.closest('[data-intro]')) { if (document.pointerLockElement) document.exitPointerLock?.(); window.apexIntro?.(); } });
// fegyver-loadout a beállításokban (a skint a szerver menti: av3d_save)
function openSet() {
  if (document.pointerLockElement) document.exitPointerLock?.();
  keys.clear(); arena?.release('fire');
  const items = inv.items.map(r => r.item_id || r.item || r).filter(id => /^(knife|pistol|awp):/.test(id));
  const uniq = [...new Set(items)].map(id => { const w = WEAPON_ITEMS.find(x => x.id === id); return w && { slot: w.slot, key: id.split(':')[1], name: w.name, color: RARITY_COLOR[w.rarity] }; }).filter(Boolean);
  openSettings({
    loadout: {
      items: uniq, equipped: { knife: myAv.knife || null, pistol: myAv.pistol || null, awp: myAv.awp || null },
      save: async (slot, key) => { const saved = normAv(await api.rpc('av3d_save', { p_av: { ...myAv, [slot]: key } })); Object.assign(myAv, saved); myAv[slot] = saved[slot] ?? key; arena?.select(arena.slot); },
    },
    preview: (slot, key, cv) => weaponPreview(slot, key, cv),
    onClose: () => { if (!touch && $('#load').classList.contains('done')) lockPointer(); },
  });
}
onCfg(applyCfg);
arena = setupArena({
  scene, camera, renderer, COL, pos, vel, P, me, meName, net: { send: m => net.send(m) }, feed, peers,
  buildAvatar, normAv, getAv: () => myAv, selfRig: player, hitFx, tag: (ent, name, col) => setTag(ent, name, col, false),
  respawn: (p) => { pos.copy(p); vel.set(0, 0, 0); const cx = (ARENA.x0 + ARENA.x1) / 2 - p.x, cz = (ARENA.z0 + ARENA.z1) / 2 - p.z; camYaw = Math.atan2(-cx, -cz); camPitch = 0; },
});

// ---------------------------------------------------------------- indulás
drawScreen(0);
bar(1);
$('#loadTxt').textContent = touch ? 'Bal oldalt joystick, jobb oldalt húzva nézel körbe.' : 'Kattints a képre, és egérrel nézel körbe!';
$('#start').hidden = false;
renderer.setAnimationLoop(frame);
loadInv(true);
$('#start').addEventListener('click', async () => {
  $('#load').classList.add('done');
  if (!touch) lockPointer();
  sysLine(`🎄 Üdv a karácsonyi csarnokban! <b>${esc(keyName(cfg.keys.settings))}</b> beállítások · <b>E</b> csere · <b>B</b> emote-kerék · hátul jobbra: ⚔️ <b>ARÉNA</b>`);
  feed('🎄 Boldog karácsonyt!', 'sys');
  setTimeout(() => $('#help').classList.add('min'), 25000);
  try {
    net = api.hangout(me, {
      onPeers: ids => { ids.forEach(id => id !== me.id && ensurePeer(id)); for (const id of peers.keys()) if (!ids.includes(id)) dropPeer(id); },
      onMsg,
    });
    net.send({ t: 'hi' }); netOn = true;
  } catch (err) { sysLine('⚠️ ' + esc(huError(err))); }
  if (api.mode === 'demo') spawnBots();
}, { once: true });
addEventListener('beforeunload', () => { net.leave?.(); if (trade.id && trade.t?.status === 'open') api.rpc('trade_cancel', { p_id: trade.id }).catch(() => {}); });
