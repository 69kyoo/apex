// =====================================================================
//  APEX CSARNOK — közös 3D „hangout" tér (hangout.html)
//  A pálya Blenderben készült egy valódi gyártócsarnok fotója alapján
//  (assets/models/hall.glb, forrás: tools/blender/hall.py), zárt tér.
//  Irányítás GTA-stílusban: WASD + egér (pointer lock), Shift futás,
//  Space ugrás; telefonon joystick. Többjátékos: Supabase Realtime
//  (jelenlét + 10/s helyzetüzenet). A többiek kinézetét a szerver adja
//  (av3d_get), nem az üzenet — így senki nem hamisíthat meg nem vett tárgyat.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { api, huError } from '../backend.js';
import { buildAvatar, loadAvatarLib } from './rig.js';
import { EMOTES, ITEMS, normAv } from './catalog.js';

const $ = s => document.querySelector(s);
const HALL = 'assets/models/hall.glb?v=1';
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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1c22);
scene.fog = new THREE.Fog(0xc9ccd2, 30, 70);
const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment(); scene.environment = pmrem.fromScene(room, .04).texture; room.dispose();
scene.environmentIntensity = .45;
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .08, 120);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a80, 1.35));
const sun = new THREE.DirectionalLight(0xfff6e8, 1.6);
sun.castShadow = true; sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -.0006;
scene.add(sun, sun.target);
// tánctér-fények
const party = [0xff3cac, 0x2de0c8, 0x8f7bff].map(c => { const l = new THREE.PointLight(c, 0, 9, 1.6); l.position.set(11, 3.2, -1); scene.add(l); return l; });

// ---------------------------------------------------------------- textúrák (vásznon rajzolva)
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.userData = { c, g, draw }; return t;
}
// pöttyös epoxi padló, mint a fotón
const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#dcd9d2'; g.fillRect(0, 0, w, h);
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
const gltf = await new GLTFLoader().loadAsync(HALL, e => e.total && bar(.1 + .55 * e.loaded / e.total));
bar(.7);
scene.add(gltf.scene);
gltf.scene.updateMatrixWorld(true);
const hide = [];
gltf.scene.traverse(o => {
  if (!o.isMesh) return;
  const n = o.name, mn = o.material?.name || '';
  if (n.startsWith('COL_') || o.parent?.name?.startsWith('COL_')) { COL.push(new THREE.Box3().setFromObject(o)); hide.push(o); return; }
  o.receiveShadow = true;
  if (mn === 'Floor') { o.material = o.material.clone(); o.material.map = floorTex; o.material.color.set(0xffffff); o.material.roughness = .55; o.material.needsUpdate = true; }
  if (mn === 'Label_oven') { o.material = new THREE.MeshStandardMaterial({ map: ovenTex, roughness: .6 }); }
  if (mn === 'Label_sheet') { o.material = new THREE.MeshStandardMaterial({ map: sheetTex, roughness: .9 }); }
  if (mn === 'Screen') { o.material = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }); }
  if (mn === 'Dance') { o.material = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); dance.push(o); }
});
hide.forEach(o => o.parent.remove(o));
bar(.8);

// ---------------------------------------------------------------- saját avatar
const myInfo = (await api.rpc('av3d_get', { p_ids: [me.id] }).catch(() => []))[0];
const myAv = normAv(myInfo?.av);
const player = await buildAvatar(myAv);
scene.add(player.root); player.petToWorld(scene);
bar(.95);
const perks = { double: myAv.feet === 'rocket' || myAv.back === 'wings_dragon', glide: myAv.back?.startsWith('wings'), fly: myAv.back === 'jetpack' };
$('#perks').innerHTML = [perks.fly && '🚀 Jetpack: <kbd>Space</kbd> nyomva tartva repülsz', perks.glide && '🪽 Szárny: levegőben <kbd>Space</kbd> = siklás', perks.double && '⚡ Dupla ugrás']
  .filter(Boolean).join('<br>');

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
  s.renderOrder = 10; const k = .0042; s.scale.set(w * k, h * k, 1); s.center.set(.5, 0);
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
function say(ent, text) {
  if (ent.bubble) ent.root.remove(ent.bubble);
  ent.bubble = label(text, { bubble: true }); ent.bubble.position.y = 2.55; ent.root.add(ent.bubble); ent.bubbleT = 6 + text.length * .04;
  logLine(`<b>${esc(ent.name)}:</b> ${esc(text)}`);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function logLine(html, sys = false) {
  const d = document.createElement('div'); d.innerHTML = html; if (sys) d.className = 'sys'; $('#log').append(d);
  while ($('#log').children.length > 7) $('#log').firstChild.remove();
  setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 1000); }, 14000);
}
const meName = me.display_name || me.username;
const self = { root: player.root, rig: player, name: meName };
setTag(self, meName, me.color || '#fff', !!(me.is_owner || me.username === 'R'));

// ---------------------------------------------------------------- vezérlés
const SPAWN = new THREE.Vector3(6.5, 0, -9);
const pos = SPAWN.clone(), vel = new THREE.Vector3();
let yaw = -Math.PI * .6, camYaw = Math.PI * .5 - .35, camPitch = .28, camDist = 4.4, grounded = true, jumps = 0;
const keys = new Set();
let emote = null, sitting = false, chatOpen = false, runToggle = false;
player.root.rotation.y = yaw;

addEventListener('keydown', e => {
  if (chatOpen) return;
  if (e.code === 'KeyT' || e.code === 'Enter') { e.preventDefault(); openChat(); return; }
  if (e.code === 'KeyH') { $('#help').classList.toggle('min'); return; }
  const em = EMOTES.find(x => x[3] === e.key); if (em) { doEmote(em[0]); return; }
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) jumpPressed = true;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let jumpPressed = false;

// egér: pointer lock (kattintásra), különben húzással forgat
function lockPointer() { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* beágyazott nézetben nem engedélyezett: marad a húzás */ } }
canvas.addEventListener('click', () => { if (!touch && !chatOpen && document.pointerLockElement !== canvas) lockPointer(); });
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('hg-locked', document.pointerLockElement === canvas));
let drag = null;
canvas.addEventListener('pointerdown', e => { if (touch && e.pointerType === 'touch' && e.clientX < innerWidth * .45) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
addEventListener('pointermove', e => {
  if (document.pointerLockElement === canvas) { look(e.movementX, e.movementY, .0024); return; }
  if (drag && drag.id === e.pointerId) { look(e.clientX - drag.x, e.clientY - drag.y, touch ? .006 : .005); drag.x = e.clientX; drag.y = e.clientY; }
});
function look(dx, dy, k) { camYaw -= dx * k; camPitch = Math.max(-.35, Math.min(1.2, camPitch + dy * k)); }
canvas.addEventListener('wheel', e => { camDist = Math.max(1.6, Math.min(9, camDist * (e.deltaY > 0 ? 1.1 : .9))); e.preventDefault(); }, { passive: false });

// telefonos joystick
const stick = { x: 0, y: 0, id: null };
$('#stick').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('#stick').setPointerCapture(e.pointerId); moveStick(e); });
$('#stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
$('#stick').addEventListener('pointerup', () => { stick.id = null; stick.x = stick.y = 0; $('#stick i').style.transform = ''; });
function moveStick(e) {
  const r = $('#stick').getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = Math.min(1, Math.hypot(dx, dy) / 50), a = Math.atan2(dy, dx);
  stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m; $('#stick i').style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
}
$('#hgJump').addEventListener('pointerdown', e => { e.preventDefault(); jumpPressed = true; keys.add('Space'); });
$('#hgJump').addEventListener('pointerup', () => keys.delete('Space'));
$('#hgRun').addEventListener('click', () => { runToggle = !runToggle; $('#hgRun').style.background = runToggle ? 'rgba(45,224,200,.5)' : ''; });
$('#hgChatBtn').addEventListener('click', openChat);

// emote-ok
$('#emotes').innerHTML = EMOTES.map(([id, ic, n, k]) => `<button type="button" data-e="${id}" title="${n} (${k})">${ic}<kbd>${k}</kbd></button>`).join('');
$('#emotes').addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) doEmote(b.dataset.e); });
function doEmote(id) {
  if (id === 'sit') { sitting = !sitting; emote = null; } else { emote = id; sitting = false; player.state.emoteT = 0; }
  net.send({ t: 'emo', e: id });
}

// chat
function openChat() {
  chatOpen = true; keys.clear(); document.exitPointerLock?.();
  $('#chat').hidden = false; $('#chatIn').value = ''; $('#chatIn').focus();
}
$('#chatIn').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closeChat(); } });
$('#chat').addEventListener('submit', e => {
  e.preventDefault(); const t = $('#chatIn').value.trim().slice(0, 140);
  if (t) { say(self, t); net.send({ t: 'say', m: t }); }
  closeChat();
});
function closeChat() { chatOpen = false; $('#chat').hidden = true; $('#chatIn').blur(); }

// ---------------------------------------------------------------- ütközés
const R = .3, H = 1.75, STEP = .42;
function groundAt(x, z, y) {
  let g = -50;
  for (const b of COL) {
    if (x + R * .6 < b.min.x || x - R * .6 > b.max.x || z + R * .6 < b.min.z || z - R * .6 > b.max.z) continue;
    if (b.max.y <= y + STEP && b.max.y > g) g = b.max.y;
  }
  return g;
}
function pushOut(p) {
  for (const b of COL) {
    if (b.max.y <= p.y + STEP || b.min.y >= p.y + H) continue;           // alattunk (rá lehet lépni) vagy fölöttünk
    const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= R * R) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; }
    else {                                                              // középpont a dobozban: a legközelebbi oldalra
      const o = [p.x - b.min.x, b.max.x - p.x, p.z - b.min.z, b.max.z - p.z], m = Math.min(...o), i = o.indexOf(m);
      if (i === 0) p.x = b.min.x - R; if (i === 1) p.x = b.max.x + R; if (i === 2) p.z = b.min.z - R; if (i === 3) p.z = b.max.z + R;
    }
  }
}
function ceilingAt(p) {
  let c = Infinity;
  for (const b of COL) {
    if (p.x + R * .6 < b.min.x || p.x - R * .6 > b.max.x || p.z + R * .6 < b.min.z || p.z - R * .6 > b.max.z) continue;
    if (b.min.y >= p.y + H - .05 && b.min.y < c) c = b.min.y;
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
  if (id === me.id || peers.has(id) || profiles.get(id) === 'loading') return;
  profiles.set(id, 'loading');
  try {
    const [p] = await api.rpc('av3d_get', { p_ids: [id] });
    if (!p) { profiles.delete(id); return; }
    profiles.set(id, p);
    const rig = await buildAvatar(p.av);
    const ent = { id, rig, root: rig.root, name: p.display_name || p.username, target: new THREE.Vector3(9, 0, -6), yaw: 0, last: performance.now(), st: {} };
    rig.root.position.copy(ent.target); scene.add(rig.root); rig.petToWorld(scene);
    setTag(ent, ent.name, p.color || '#fff', p.owner);
    peers.set(id, ent);
    logLine(`👋 <b>${esc(ent.name)}</b> belépett a csarnokba`, true);
    updateOnline();
  } catch (err) { profiles.delete(id); console.warn('peer', err); }
}
function dropPeer(id) {
  const ent = peers.get(id); if (!ent) return;
  ent.rig.dispose(); peers.delete(id); profiles.delete(id);
  logLine(`🚪 <b>${esc(ent.name)}</b> kiment`, true); updateOnline();
}
function updateOnline() { $('#online b').textContent = 1 + peers.size + bots.length; }
function onMsg(m) {
  if (!m?.id || m.id === me.id) return;
  if (!peers.has(m.id)) { ensurePeer(m.id); if (m.t !== 'st') return; }
  const ent = peers.get(m.id); if (!ent) return;
  ent.last = performance.now();
  if (m.t === 'st' && Array.isArray(m.p)) {
    ent.target.set(+m.p[0] || 0, +m.p[1] || 0, +m.p[2] || 0); ent.yaw = +m.r || 0;
    ent.st = { s: Math.min(1.2, +m.s || 0), a: !!m.a, g: !!m.g, h: !!m.h, sit: !!m.sit, e: typeof m.e === 'string' ? m.e : null };
    if (!ent.placed) { ent.root.position.copy(ent.target); ent.placed = true; }
  }
  if (m.t === 'say' && typeof m.m === 'string') say(ent, m.m.slice(0, 140));
  if (m.t === 'emo' && typeof m.e === 'string') { ent.rig.state.emoteT = 0; }
  if (m.t === 'hi') lastSend = 0;      // új érkező: azonnal küldjük az állapotunkat
}

// ---------------------------------------------------------------- demó: kollégák sétálnak
const bots = [];
async function spawnBots() {
  const plan = [
    { id: 'u-bela', name: 'kovacs.bela', av: { gender: 'm', hair: 'buzz', hairColor: '#3b2a20', facial: 'mustache', hat: 'viking', back: 'cape' }, path: [[-8, -2.6], [-1, -2.6], [4, -4], [4, 4]] },
    { id: 'u-anna', name: 'szabo.anna', av: { gender: 'f', hair: 'bob', hairColor: '#b5512b', face: 'shades', aura: 'sparkle', pet: 'duck' }, path: [[10, -1], [12, 1], [10, 3], [12, -2]], dance: true },
    { id: 'u-tomi', name: 'nagy.tamas', av: { gender: 'm', hair: 'curly', hairColor: '#1c1a1a', skin: '#9a6040', back: 'jetpack', hand: 'iron' }, path: [[14, -10], [6, -12.5], [-6, -12.5], [-16, -13]] },
  ];
  const lines = ['Ki hozta a sütit? 🍪', 'A 91-es megint füstöl 😅', 'Táncolunk? 🕺', 'Ez a csarnok nagyon jól néz ki!', 'Láttátok az új szárnyakat?', 'Kávé? ☕'];
  for (const b of plan) {
    const rig = await buildAvatar(normAv(b.av));
    const ent = { id: b.id, rig, root: rig.root, name: b.name, path: b.path.map(([x, z]) => new THREE.Vector3(x, 0, z)), i: 0, wait: Math.random() * 3, dance: b.dance };
    ent.root.position.copy(ent.path[0]); scene.add(ent.root); rig.petToWorld(scene); setTag(ent, b.name, '#fff', false);
    ent.talk = () => say(ent, lines[Math.floor(Math.random() * lines.length)]);
    bots.push(ent);
  }
  updateOnlineBots();
}
function updateOnlineBots() { $('#online b').textContent = 1 + peers.size + bots.length; }
function tickBots(dt) {
  for (const b of bots) {
    const S = b.rig.state;
    if (b.wait > 0) { b.wait -= dt; S.speed = 0; if (b.dance && !S.emote) { S.emote = 'dance'; S.emoteT = 0; } if (Math.random() < dt * .03) b.talk(); }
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

// ---------------------------------------------------------------- képernyő a pihenőben
function drawScreen(t) {
  const { g } = screenTex.userData, w = 1024, h = 552;
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#1b1440'); grd.addColorStop(1, '#0b2a3a'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2de0c8'; g.font = '900 64px "Outfit", sans-serif'; g.fillText('APEX CSARNOK', 48, 96);
  g.fillStyle = '#ffc53d'; g.font = '700 44px "Chakra Petch", sans-serif';
  g.fillText(new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), w - 270, 92);
  g.fillStyle = '#efeaff'; g.font = '700 34px "Plus Jakarta Sans", sans-serif'; g.fillText('Most itt vannak:', 48, 170);
  const names = [meName, ...[...peers.values()].map(p => p.name), ...bots.map(b => b.name)].slice(0, 7);
  g.font = '600 32px "Plus Jakarta Sans", sans-serif';
  names.forEach((n, i) => { g.fillStyle = i === 0 ? '#8f7bff' : '#c9c2ff'; g.fillText('• ' + n, 64, 222 + i * 44); });
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(560, 140, 416, 340);
  g.fillStyle = '#ff6bd6'; g.font = '800 30px "Outfit", sans-serif'; g.fillText('🕺 Tánctér nyitva!', 584, 192);
  g.fillStyle = '#efeaff'; g.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ['Ládákon fel a kemence tetejére!', '1–6: mozdulatok', 'T: chat', 'Szárnnyal siklani is lehet 🪽'].forEach((l, i) => g.fillText(l, 584, 246 + i * 50));
  const k = (t * 120) % (w + 600);
  g.fillStyle = '#ffc53d'; g.font = '700 28px "Chakra Petch", sans-serif'; g.fillText('★ Új a boltban: Sárkányszárny, Pénzeső, Lézerkard — avatar.html ★', w - k, 530);
  screenTex.needsUpdate = true;
}

// ---------------------------------------------------------------- fő ciklus
const lerpAng = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); };
function tickBubble(ent, dt) { if (ent.bubble && (ent.bubbleT -= dt) <= 0) { ent.root.remove(ent.bubble); ent.bubble = null; } }
let lastSend = 0, lastScreen = 0, flying = false, gliding = false;
window.__hg = { pos, vel };   // hibakereséshez
const clock = new THREE.Clock();
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), mv = new THREE.Vector3(), camTarget = new THREE.Vector3(), camWant = new THREE.Vector3();

function step(dt) {
  // bemenet → mozgásirány a kamerához képest
  let ix = 0, iz = 0;
  if (!chatOpen) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  }
  if (stick.id !== null) { ix = stick.x; iz = -stick.y; }
  const mag = Math.min(1, Math.hypot(ix, iz));
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || runToggle || (stick.id !== null && mag > .92);
  fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)); right.set(-fwd.z, 0, fwd.x);
  mv.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix);
  if (mv.lengthSq() > 0) mv.normalize();
  const speed = (run ? 6.4 : 2.9) * mag * (gliding ? 1.5 : 1);
  if (mag > .05) { sitting = false; emote = null; }
  const acc = grounded ? 14 : 4;
  vel.x += (mv.x * speed - vel.x) * Math.min(1, dt * acc);
  vel.z += (mv.z * speed - vel.z) * Math.min(1, dt * acc);
  if (mag > .05) yaw = lerpAng(yaw, Math.atan2(mv.x, mv.z), dt * 12);

  // ugrás, dupla ugrás, jetpack, siklás
  const spaceHeld = keys.has('Space');
  if (jumpPressed) {
    if (grounded) { vel.y = 7.2; grounded = false; jumps = 1; sitting = false; emote = null; }
    else if (perks.double && jumps < 2) { vel.y = 7.6; jumps = 2; }
  }
  jumpPressed = false;
  flying = perks.fly && spaceHeld && !grounded && vel.y < 6;
  if (perks.fly && spaceHeld && grounded) { vel.y = 4; grounded = false; }
  if (flying) vel.y += (4.2 - vel.y) * Math.min(1, dt * 3.5);
  gliding = perks.glide && spaceHeld && !grounded && vel.y < 0 && !flying;
  vel.y -= 22 * dt;
  if (gliding) vel.y = Math.max(vel.y, -1.3);

  // mozgatás + ütközés
  pos.x += vel.x * dt; pos.z += vel.z * dt; pushOut(pos);
  pos.y += vel.y * dt;
  const ceil = ceilingAt(pos); if (pos.y + H > ceil) { pos.y = ceil - H; vel.y = Math.min(0, vel.y); }
  if (pos.y > 7.4 - H + 1.6) { pos.y = 7.4 - H + 1.6; vel.y = Math.min(0, vel.y); }
  const g = groundAt(pos.x, pos.z, pos.y);
  if (pos.y <= g + .001 && vel.y <= 0) { pos.y = g; vel.y = 0; if (!grounded) { jumps = 0; } grounded = true; }
  else if (pos.y > g + .05) grounded = false;
  else if (grounded) pos.y = g;     // lépcsőzés lefelé
  if (pos.y < -6) { pos.copy(SPAWN); vel.set(0, 0, 0); }

  // avatar állapot
  player.root.position.copy(pos); player.root.rotation.y = yaw;
  const S = player.state, hs = Math.hypot(vel.x, vel.z);
  S.speed = grounded ? Math.min(1.15, hs / 6.4 * (hs > 3.2 ? 1.1 : .9)) : hs / 6.4;
  if (grounded && hs > .2 && hs < 3.3) S.speed = Math.min(.5, hs / 5.8);
  S.air = !grounded; S.vy = vel.y; S.glide = gliding; S.hover = flying; S.sit = sitting && grounded;
  if (emote && S.emote !== emote) { S.emote = emote; S.emoteT = 0; } if (!emote) S.emote = null;
  if (emote && S.emoteT > 6 && emote !== 'dance') emote = null;
  S.height = 0;
  player.update(dt, pos);
  tickBubble(self, dt);

  // kamera (harmadik személy, ütközik a falakkal)
  camTarget.set(pos.x, pos.y + 1.55, pos.z);
  camWant.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch)).multiplyScalar(camDist).add(camTarget);
  const d = camClip(camTarget, camWant);
  camWant.sub(camTarget).setLength(d).add(camTarget);
  camWant.y = Math.min(camWant.y, 8.1);
  camera.position.lerp(camWant, Math.min(1, dt * 14));
  camera.lookAt(camTarget);
  sun.position.set(pos.x + 6, 14, pos.z + 4); sun.target.position.set(pos.x, 0, pos.z);

  // társak interpolálása
  const now = performance.now();
  for (const [id, ent] of peers) {
    if (now - ent.last > 15000) { dropPeer(id); continue; }
    ent.root.position.lerp(ent.target, Math.min(1, dt * 10));
    ent.root.rotation.y = lerpAng(ent.root.rotation.y, ent.yaw, dt * 10);
    const s = ent.rig.state, st = ent.st;
    s.speed = st.s || 0; s.air = st.a; s.glide = st.g; s.hover = st.h; s.sit = st.sit;
    if (st.e !== s.emote) { s.emote = st.e; s.emoteT = 0; }
    ent.rig.update(dt, ent.root.position); tickBubble(ent, dt);
  }
  tickBots(dt);

  // küldés ~10/s mozgás közben, 1/s állva
  const moving = hs > .05 || !grounded;
  if (now - lastSend > (moving ? 100 : 1000)) {
    lastSend = now;
    net.send({ t: 'st', p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], r: +yaw.toFixed(2), s: +S.speed.toFixed(2), a: !grounded, g: gliding, h: flying, sit: S.sit, e: S.emote });
  }
}

function frame() {
  const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;
  step(dt);
  // tánctér + partifények
  dance.forEach((o, i) => { const v = Math.sin(t * 3 + i * 1.7) > .2; o.material.color.setHSL(((i * .13 + t * .15) % 1), .9, v ? .6 : .18); });
  party.forEach((l, i) => { l.intensity = 14; l.position.set(11 + Math.cos(t * 1.3 + i * 2.1) * 2.2, 2.6, -1 + Math.sin(t * 1.1 + i * 2.1) * 2.2); });
  if (t - lastScreen > 1) { lastScreen = t; drawScreen(t); }
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- indulás
drawScreen(0);
bar(1);
$('#loadTxt').textContent = touch ? 'Bal oldalt joystick, jobb oldalt húzva nézel körbe.' : 'Kattints a képre, és egérrel nézel körbe!';
$('#start').hidden = false;
renderer.setAnimationLoop(frame);
$('#start').addEventListener('click', async () => {
  $('#load').classList.add('done');
  if (!touch) lockPointer();
  logLine('🏭 Üdv a csarnokban! <b>T</b>: chat, <b>1–6</b>: mozdulatok.', true);
  setTimeout(() => $('#help').classList.add('min'), 20000);
  try {
    net = api.hangout(me, {
      onPeers: ids => { ids.forEach(id => id !== me.id && ensurePeer(id)); for (const id of peers.keys()) if (!ids.includes(id)) dropPeer(id); },
      onMsg,
    });
    net.send({ t: 'hi' });
  } catch (err) { logLine('⚠️ ' + esc(huError(err)), true); }
  if (api.mode === 'demo') spawnBots();
}, { once: true });
addEventListener('beforeunload', () => net.leave?.());
