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
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1c22);
scene.fog = new THREE.Fog(0x9aa0aa, 22, 62);
const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment(); scene.environment = pmrem.fromScene(room, .04).texture; room.dispose();
scene.environmentIntensity = .6;
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .08, 120);
// utófeldolgozás: ragyogás (bloom) a lámpákon, neonon, effekteken — telefonon kikapcsolva
const composer = touch ? null : new EffectComposer(renderer);
if (composer) {
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .38, .5, 1.15));
  composer.addPass(new OutputPass());
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); composer?.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x6a6458, .85));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.7);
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
const perks = { triple: myAv.feet === 'rocket' || myAv.back === 'wings_dragon', glide: myAv.back?.startsWith('wings'), fly: myAv.back === 'jetpack' };
$('#perks').innerHTML = [perks.fly && '🚀 Jetpack: ugrások után <kbd>Space</kbd> nyomva = repülés', perks.glide && '🪽 Szárny: levegőben <kbd>Space</kbd> nyomva = siklás', perks.triple && '⚡ Tripla ugrás']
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

// ---------------------------------------------------------------- vezérlés (bemenet)
const SPAWN = new THREE.Vector3(6.5, 0, -9);
const pos = SPAWN.clone(), vel = new THREE.Vector3();
let yaw = -Math.PI * .6, camYaw = Math.PI * .5 - .35, camPitch = .25, camDist = 4.2;
const keys = new Set();
let emote = null, sitting = false, chatOpen = false, runToggle = false;
let jumpBuf = 0, dashReq = false, crouchTouch = false;
player.root.rotation.y = yaw;

addEventListener('keydown', e => {
  if (chatOpen) return;
  if (e.code === 'KeyT' || e.code === 'Enter') { e.preventDefault(); openChat(); return; }
  if (e.code === 'KeyH') { $('#help').classList.toggle('min'); return; }
  const em = EMOTES.find(x => x[3] === e.key); if (em) { doEmote(em[0]); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'AltLeft', 'AltRight', 'ControlLeft', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) jumpBuf = .15;
  if (e.code === 'KeyQ' && !e.repeat) dashReq = true;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => { if (e.button === 2) dashReq = true; });

// egér: pointer lock (kattintásra), különben húzással forgat
function lockPointer() { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* beágyazott nézetben nem engedélyezett: marad a húzás */ } }
canvas.addEventListener('click', () => { if (!touch && !chatOpen && document.pointerLockElement !== canvas) lockPointer(); });
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('hg-locked', document.pointerLockElement === canvas));
let drag = null;
canvas.addEventListener('pointerdown', e => { if (touch && e.pointerType === 'touch' && e.clientX < innerWidth * .45) return; if (e.button === 2) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
let lookDX = 0;            // a levegőben a forgás mértéke kell a légi irányításhoz
addEventListener('pointermove', e => {
  if (document.pointerLockElement === canvas) { look(e.movementX, e.movementY, .0022); return; }
  if (drag && drag.id === e.pointerId) { look(e.clientX - drag.x, e.clientY - drag.y, touch ? .006 : .005); drag.x = e.clientX; drag.y = e.clientY; }
});
function look(dx, dy, k) { camYaw -= dx * k; lookDX += dx * k; camPitch = Math.max(-.45, Math.min(1.2, camPitch + dy * k)); }
canvas.addEventListener('wheel', e => { camDist = Math.max(1.8, Math.min(9, camDist * (e.deltaY > 0 ? 1.1 : .9))); e.preventDefault(); }, { passive: false });

// telefonos joystick + gombok
const stick = { x: 0, y: 0, id: null };
$('#stick').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('#stick').setPointerCapture(e.pointerId); moveStick(e); });
$('#stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
$('#stick').addEventListener('pointerup', () => { stick.id = null; stick.x = stick.y = 0; $('#stick i').style.transform = ''; });
function moveStick(e) {
  const r = $('#stick').getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = Math.min(1, Math.hypot(dx, dy) / 50), a = Math.atan2(dy, dx);
  stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m; $('#stick i').style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
}
$('#hgJump').addEventListener('pointerdown', e => { e.preventDefault(); jumpBuf = .15; keys.add('Space'); });
$('#hgJump').addEventListener('pointerup', () => keys.delete('Space'));
$('#hgRun').addEventListener('click', () => { runToggle = !runToggle; $('#hgRun').style.background = runToggle ? 'rgba(45,224,200,.5)' : ''; });
$('#hgDash').addEventListener('pointerdown', e => { e.preventDefault(); dashReq = true; });
$('#hgSlide').addEventListener('pointerdown', e => { e.preventDefault(); crouchTouch = true; });
$('#hgSlide').addEventListener('pointerup', () => { crouchTouch = false; });
$('#hgChatBtn').addEventListener('click', openChat);

// emote-ok
$('#emotes').innerHTML = EMOTES.map(([id, ic, n, k]) => `<button type="button" data-e="${id}" title="${n} (${k})">${ic}<kbd>${k}</kbd></button>`).join('');
$('#emotes').addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) doEmote(b.dataset.e); });
function doEmote(id) {
  if (id === 'sit') { sitting = !sitting; emote = null; }
  else if (id === 'punch') { player.once('Punch_Cross', { speed: 1.2 }); net.send({ t: 'fx', a: 'Punch_Cross' }); return; }
  else { emote = emote === id ? null : id; sitting = false; player.state.emoteT = 0; }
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
const pushV = new THREE.Vector3();
function pushOut(p) {
  const x0 = p.x, z0 = p.z;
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
  return pushV.set(p.x - x0, 0, p.z - z0);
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
    ent.st = { s: Math.min(1.3, +m.s || 0), a: !!m.a, g: !!m.g, h: !!m.h, sit: !!m.sit, sl: !!m.sl, c: !!m.c, f: !!m.f, e: typeof m.e === 'string' ? m.e : null };
    if (!ent.placed) { ent.root.position.copy(ent.target); ent.placed = true; }
  }
  if (m.t === 'say' && typeof m.m === 'string') say(ent, m.m.slice(0, 140));
  if (m.t === 'emo' && typeof m.e === 'string') { ent.rig.state.emoteT = 0; }
  if (m.t === 'fx' && ['Roll', 'Sword_Dash', 'NinjaJump_Start', 'ClimbUp_1m', 'Punch_Cross'].includes(m.a)) ent.rig.once(m.a, { speed: m.a === 'ClimbUp_1m' ? 1.75 : 1.6 });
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
  ['Ládákon fel a kemence tetejére!', 'Q: dash · C: csúszás', 'T: chat', 'Szárnnyal siklani is lehet 🪽'].forEach((l, i) => g.fillText(l, 584, 246 + i * 50));
  const k = (t * 120) % (w + 600);
  g.fillStyle = '#ffc53d'; g.font = '700 28px "Chakra Petch", sans-serif'; g.fillText('★ Új a boltban: Sárkányszárny, Pénzeső, Lézerkard — avatar.html ★', w - k, 530);
  screenTex.needsUpdate = true;
}

// ---------------------------------------------------------------- fő ciklus
const lerpAng = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); };
function tickBubble(ent, dt) { if (ent.bubble && (ent.bubbleT -= dt) <= 0) { ent.root.remove(ent.bubble); ent.bubble = null; } }
let lastSend = 0, lastScreen = 0;
window.__hg = { pos, vel };   // hibakereséshez
const speedBox = $('#speedo'), speedEl = $('#speedo b'), comboEl = $('#combo'), cdBox = $('#dashCd'), cdBar = $('#dashCd i'), linesEl = $('#lines');
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3();

// ---------------------------------------------------------------- mozgásfizika
// Source/Quake-szerű: talajon súrlódás + gyorsulás, levegőben légi irányítás
// (A/D + egérfordulás = gyorsulás → bunnyhop), csúszás, dash, dupla ugrás,
// falugrás, peremre felhúzódás, landolási gurulás.
const M = {
  grav: 24, jump: 8.2, djump: 7.8, walk: 2.6, jog: 5.4, sprint: 8.2, crouch: 2.4,
  gAccel: 11, airAccel: 90, airCap: 1.0, friction: 6.5, stop: 2.2, slideFric: .55, maxHs: 22,
  dash: 15, dashT: .17, dashCd: .85, wallKick: 7.2,
};
const P = { grounded: true, groundT: 0, coyote: 0, jumps: 0, maxJumps: perks.triple ? 3 : 2, slideT: 0, sliding: false, crouch: false,
  dashT: 0, dashCd: 0, airDash: 0, climbing: null, wallN: new THREE.Vector3(), wallT: 9, peakY: 0, flip: false, landT: 0, combo: 0, fovKick: 0, shake: 0 };
Object.assign(window.__hg || (window.__hg = {}), { P, cam: y => { camYaw = y; } });
let flying = false, gliding = false;
const wish = new THREE.Vector3(), tmp = new THREE.Vector3();

function accelerate(dir, wishSpeed, accel, dt, cap = Infinity) {
  const cur = vel.x * dir.x + vel.z * dir.z;
  const add = Math.min(wishSpeed, cap) - cur; if (add <= 0) return;
  const a = Math.min(accel * wishSpeed * dt, add);
  vel.x += dir.x * a; vel.z += dir.z * a;
}
function friction(f, dt) {
  const sp = Math.hypot(vel.x, vel.z); if (sp < .01) { vel.x = vel.z = 0; return; }
  const drop = Math.max(sp, M.stop) * f * dt, ns = Math.max(0, sp - drop) / sp;
  vel.x *= ns; vel.z *= ns;
}
// perem: előttünk lévő doboz, amelynek a teteje elérhető magasságban van és fölötte szabad a hely
function findLedge(dir) {
  const probe = tmp.set(pos.x + dir.x * (R + .25), 0, pos.z + dir.z * (R + .25));
  let best = null;
  for (const b of COL) {
    if (probe.x < b.min.x - .05 || probe.x > b.max.x + .05 || probe.z < b.min.z - .05 || probe.z > b.max.z + .05) continue;
    const top = b.max.y, rise = top - pos.y;
    if (rise < .55 || rise > 1.75) continue;
    const land = new THREE.Vector3(pos.x + dir.x * (R + .45), top, pos.z + dir.z * (R + .45));
    if (ceilingAt(land) < top + H) continue;
    if (groundAt(land.x, land.z, top + .01) < top - .05) continue;
    if (!best || top < best.y) best = land;
  }
  return best;
}

function step(dt) {
  const now = performance.now();
  // ---- bemenet → irány a kamerához képest
  let ix = 0, iz = 0;
  if (!chatOpen) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  }
  if (stick.id !== null) { ix = stick.x; iz = -stick.y; }
  const mag = Math.min(1, Math.hypot(ix, iz));
  const fwd = tmp.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)).clone();
  wish.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(new THREE.Vector3(-fwd.z, 0, fwd.x), ix);
  if (wish.lengthSq() > 0) wish.normalize();
  const sprintKey = keys.has('ShiftLeft') || keys.has('ShiftRight') || runToggle || (stick.id !== null && mag > .92);
  const walkKey = keys.has('AltLeft') || keys.has('AltRight') || (stick.id !== null && mag < .45);
  const crouchKey = keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight') || crouchTouch;
  const spaceHeld = keys.has('Space');
  jumpBuf = Math.max(0, jumpBuf - dt); P.dashCd = Math.max(0, P.dashCd - dt); P.wallT += dt; P.landT = Math.max(0, P.landT - dt);
  if (mag > .05 || jumpBuf > 0) { sitting = false; emote = null; }
  const hs0 = Math.hypot(vel.x, vel.z);

  // ---- felhúzódás folyamatban: minden más szünetel
  if (P.climbing) {
    const c = P.climbing; c.t += dt; const k = Math.min(1, c.t / c.dur);
    const e = k < .55 ? (k / .55) : 1, f = k < .45 ? 0 : (k - .45) / .55;
    pos.set(c.from.x + (c.to.x - c.from.x) * f, c.from.y + (c.to.y - c.from.y) * Math.min(1, e * 1.05), c.from.z + (c.to.z - c.from.z) * f);
    vel.set(0, 0, 0);
    if (k >= 1) { P.climbing = null; P.grounded = true; P.jumps = 0; P.flip = false; }
  } else {
    // ---- dash
    if (dashReq && P.dashCd <= 0 && (P.grounded || P.airDash < 1)) {
      const d = wish.lengthSq() > 0 ? wish.clone() : new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const sp = Math.min(M.maxHs, Math.max(M.dash, hs0 + 4));
      vel.x = d.x * sp; vel.z = d.z * sp; vel.y = P.grounded ? 0 : Math.max(vel.y, 1.2);
      P.dashT = M.dashT; P.dashCd = M.dashCd; if (!P.grounded) P.airDash++;
      P.fovKick = 9; P.shake = .15; yaw = Math.atan2(d.x, d.z); P.sliding = false; P.slideT = 0;
      player.once(P.grounded ? 'Roll' : 'Sword_Dash', { speed: P.grounded ? 1.7 : 1.4 });
      burst(pos, 0x8fe8ff, 18); net.send({ t: 'fx', a: P.grounded ? 'Roll' : 'Sword_Dash' });
    }
    dashReq = false;

    // ---- csúszás / guggolás
    if (crouchKey && P.grounded && !P.sliding && hs0 > 4.6 && P.slideT <= 0) {
      P.sliding = true; P.slideT = 1.1;
      const d = tmp.set(vel.x, 0, vel.z).normalize(); const boost = Math.min(M.maxHs, hs0 + 3.2);
      vel.x = d.x * boost; vel.z = d.z * boost; P.fovKick = Math.max(P.fovKick, 5); burst(pos, 0xffd27a, 10);
      player.once('Slide_Start', { speed: 1.6 }).then(() => {});
    }
    if (P.sliding) {
      P.slideT -= dt;
      if (!P.grounded) P.sliding = false;
      else if (hs0 < 2.6 || P.slideT <= 0 || (!crouchKey && P.slideT < .75)) { P.sliding = false; P.slideT = -.25; }
    } else if (P.slideT < 0) P.slideT = Math.min(0, P.slideT + dt);
    P.crouch = crouchKey && P.grounded && !P.sliding;

    // ---- ugrás: talajról (coyote), levegőből (dupla), falról
    if (P.grounded) P.coyote = .12; else P.coyote = Math.max(0, P.coyote - dt);
    // nyomva tartott Space: landoláskor azonnal újra ugrik (auto-bunnyhop)
    if (spaceHeld && P.grounded && P.groundT < .05 && P.wasAirHop) jumpBuf = Math.max(jumpBuf, .01);
    P.wasAirHop = false;
    if (jumpBuf > 0) {
      // perem közelében előre nyomva: felhúzódás
      const ahead = wish.lengthSq() > 0 ? wish : null;
      const ledge = !P.grounded && ahead ? findLedge(ahead) : null;
      if (ledge) {
        P.climbing = { from: pos.clone(), to: ledge, t: 0, dur: .62 }; jumpBuf = 0;
        yaw = Math.atan2(ahead.x, ahead.z); player.once('ClimbUp_1m', { speed: 1.75 }); net.send({ t: 'fx', a: 'ClimbUp_1m' });
      } else if (P.coyote > 0) {
        const slideHop = P.sliding;
        vel.y = M.jump + (slideHop ? .6 : 0);
        if (slideHop) { const d = tmp.set(vel.x, 0, vel.z).normalize(); const s = Math.min(M.maxHs, hs0 + 1.2); vel.x = d.x * s; vel.z = d.z * s; }
        // bunnyhop: ha a landolás pillanatában ugrasz, nem fékez a talaj
        if (P.groundT < .1 && hs0 > M.jog) { P.combo++; } else P.combo = 0;
        P.grounded = false; P.coyote = 0; P.jumps = 1; P.sliding = false; jumpBuf = 0;
        player.once('Jump_Start', { speed: 2.2, fade: .05 });
      } else if (P.wallT < .14) {
        // falugrás: elrugaszkodás a fal normálisa mentén, ugrások visszatöltve
        vel.x = P.wallN.x * M.wallKick + wish.x * 2.5; vel.z = P.wallN.z * M.wallKick + wish.z * 2.5; vel.y = M.jump * .95;
        P.jumps = 1; P.airDash = 0; P.wallT = 9; jumpBuf = 0; yaw = Math.atan2(vel.x, vel.z); P.fovKick = 5;
        burst(pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xffffff, 12); player.once('Jump_Start', { speed: 2.2, fade: .05 });
      } else if (P.jumps < P.maxJumps) {
        P.jumps++; vel.y = M.djump; jumpBuf = 0; P.flip = true;
        if (wish.lengthSq() > 0) { const s = Math.max(hs0, M.jog); vel.x = wish.x * s; vel.z = wish.z * s; }
        burst(pos, perks.triple ? 0xff9a3c : 0xbfb4ff, 14);
        player.once('NinjaJump_Start', { speed: 1.8, fade: .05 }); net.send({ t: 'fx', a: 'NinjaJump_Start' });
      }
    }

    // ---- vízszintes mozgás
    const target = P.crouch ? M.crouch : walkKey ? M.walk : sprintKey ? M.sprint : M.jog;
    if (P.dashT > 0) { P.dashT -= dt; vel.y = Math.max(vel.y, P.grounded ? 0 : -1); }
    else if (P.grounded) {
      if (P.sliding) { friction(M.slideFric, dt); accelerate(wish, 1.5, 4, dt); }
      else {
        if (P.groundT > .09 || jumpBuf <= 0) friction(M.friction, dt);
        accelerate(wish, target * mag, M.gAccel, dt);
      }
    } else {
      // légi irányítás: kis „wishspeed"-plafon, nagy gyorsulás → strafe-gyorsulás
      accelerate(wish, target * mag, M.airAccel, dt, M.airCap);
    }
    const hsN = Math.hypot(vel.x, vel.z);
    if (hsN > M.maxHs) { vel.x *= M.maxHs / hsN; vel.z *= M.maxHs / hsN; }

    // ---- jetpack, siklás, gravitáció
    flying = perks.fly && spaceHeld && !P.grounded && vel.y < 6 && P.jumps >= P.maxJumps;
    if (perks.fly && spaceHeld && P.grounded && P.groundT > .3) { vel.y = 4; P.grounded = false; }
    if (flying) vel.y += (4.4 - vel.y) * Math.min(1, dt * 3.5);
    gliding = perks.glide && spaceHeld && !P.grounded && vel.y < 0 && !flying;
    if (P.dashT <= 0) vel.y -= M.grav * dt;
    if (gliding) { vel.y = Math.max(vel.y, -1.4); accelerate(wish, M.sprint * 1.2, 6, dt); }

    // ---- mozgatás + ütközés
    pos.x += vel.x * dt; pos.z += vel.z * dt;
    const push = pushOut(pos);
    if (push.lengthSq() > 1e-6) {
      const n = push.normalize();
      const into = vel.x * n.x + vel.z * n.z; if (into < 0) { vel.x -= n.x * into; vel.z -= n.z * into; }
      if (!P.grounded) { P.wallN.copy(n); P.wallT = 0; }
      // levegőben falnak futva, előre nyomva: automatikus felhúzódás
      if (!P.grounded && wish.lengthSq() > 0 && wish.dot(n) < -.6 && vel.y < 2.5) {
        const ledge = findLedge(wish);
        if (ledge) { P.climbing = { from: pos.clone(), to: ledge, t: 0, dur: .62 }; yaw = Math.atan2(wish.x, wish.z); player.once('ClimbUp_1m', { speed: 1.75 }); net.send({ t: 'fx', a: 'ClimbUp_1m' }); }
      }
    }
    pos.y += vel.y * dt;
    const ceil = ceilingAt(pos); if (pos.y + H > ceil) { pos.y = ceil - H; vel.y = Math.min(0, vel.y); }
    if (pos.y > 7.4 - H + 1.6) { pos.y = 7.4 - H + 1.6; vel.y = Math.min(0, vel.y); }
    const g = groundAt(pos.x, pos.z, pos.y);
    const wasAir = !P.grounded;
    if (pos.y <= g + .001 && vel.y <= 0) {
      const impact = -vel.y;
      pos.y = g; vel.y = 0; P.grounded = true;
      if (wasAir) {
        P.wasAirHop = true;
        P.groundT = 0; P.jumps = 0; P.airDash = 0; P.flip = false;
        const fall = P.peakY - pos.y;
        if (impact > 13 && Math.hypot(vel.x, vel.z) > 3) { player.once('Roll', { speed: 1.6 }); P.shake = .25; }
        else if (impact > 9) { player.once('Jump_Land', { speed: 1.8, fade: .05 }); P.shake = Math.min(.3, impact * .015); }
        if (fall > 1.2) burst(pos, 0xd8d2c4, 10);
      }
    } else if (pos.y > g + .05) P.grounded = false;
    else if (P.grounded) pos.y = g;     // lépcsőzés lefelé
    if (P.grounded) P.groundT += dt; else P.peakY = Math.max(P.peakY, pos.y);
    if (P.grounded) P.peakY = pos.y;
    if (pos.y < -6) { pos.copy(SPAWN); vel.set(0, 0, 0); }
  }

  // ---- irány: mozgás / csúszás / sebesség felé
  const hs = Math.hypot(vel.x, vel.z);
  if (!P.climbing && P.dashT <= 0) {
    if (P.sliding || (!P.grounded && hs > 3)) yaw = lerpAng(yaw, Math.atan2(vel.x, vel.z), dt * 10);
    else if (mag > .05) yaw = lerpAng(yaw, Math.atan2(wish.x, wish.z), dt * 13);
  }

  // ---- avatar állapot
  player.root.position.copy(pos); player.root.rotation.y = yaw;
  const S = player.state;
  S.speed = P.grounded ? Math.min(1.25, hs / M.sprint) : hs / M.sprint;
  S.air = !P.grounded && !P.climbing; S.vy = vel.y; S.glide = gliding; S.hover = flying; S.sit = sitting && P.grounded;
  S.slide = P.sliding; S.crouch = P.crouch; S.flip = P.flip && !gliding && !flying;
  if (emote && S.emote !== emote) { S.emote = emote; S.emoteT = 0; } if (!emote) S.emote = null;
  S.height = 0;
  player.update(dt, pos);
  tickBubble(self, dt);

  // ---- HUD: sebesség, bunnyhop-kombó, dash-töltés, sebességcsíkok
  const kmh = Math.round(hs * 3.6);
  speedEl.textContent = kmh; speedBox.classList.toggle('fast', hs > M.jog + .5); speedBox.classList.toggle('hot', hs > 11); speedBox.classList.toggle('insane', hs > 15);
  comboEl.textContent = P.combo >= 2 ? `🐰 BHOP ×${P.combo}` : P.sliding ? 'CSÚSZÁS' : '';
  if (P.grounded && P.groundT > .25) P.combo = 0;
  cdBox.classList.toggle('on', P.dashCd > 0); cdBar.style.width = `${(1 - P.dashCd / M.dashCd) * 100}%`;
  linesEl.style.opacity = Math.max(0, Math.min(.9, (hs - 9) / 8)).toFixed(2);

  // ---- kamera (harmadik személy, ütközik a falakkal, sebességgel nő a látószög)
  P.fovKick = Math.max(0, P.fovKick - dt * 22); P.shake = Math.max(0, P.shake - dt);
  const fov = 62 + Math.max(0, Math.min(16, (hs - 6) * 1.5)) + P.fovKick;
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
  const eye = P.sliding ? 1.0 : P.crouch ? 1.15 : 1.55;
  camTarget.set(pos.x, pos.y + eye, pos.z);
  camWant.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch)).multiplyScalar(camDist).add(camTarget);
  const d = camClip(camTarget, camWant);
  camWant.sub(camTarget).setLength(d).add(camTarget);
  camWant.y = Math.min(camWant.y, 8.1);
  camera.position.lerp(camWant, Math.min(1, dt * 16));
  if (P.shake > 0) camera.position.add(new THREE.Vector3((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(P.shake * .25));
  camera.lookAt(camTarget);
  sun.position.set(pos.x + 6, 14, pos.z + 4); sun.target.position.set(pos.x, 0, pos.z);
  lookDX = 0;

  // ---- társak interpolálása
  for (const [id, ent] of peers) {
    if (now - ent.last > 15000) { dropPeer(id); continue; }
    ent.root.position.lerp(ent.target, Math.min(1, dt * 12));
    ent.root.rotation.y = lerpAng(ent.root.rotation.y, ent.yaw, dt * 12);
    const s = ent.rig.state, st = ent.st;
    s.speed = st.s || 0; s.air = st.a; s.glide = st.g; s.hover = st.h; s.sit = st.sit; s.slide = st.sl; s.crouch = st.c; s.flip = st.f;
    if (st.e !== s.emote) { s.emote = st.e; s.emoteT = 0; }
    ent.rig.update(dt, ent.root.position); tickBubble(ent, dt);
  }
  tickBots(dt);
  tickBursts(dt);

  // ---- küldés ~12/s mozgás közben, 1/s állva
  const moving = hs > .05 || !P.grounded || P.climbing;
  if (now - lastSend > (moving ? 80 : 1000)) {
    lastSend = now;
    net.send({ t: 'st', p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], r: +yaw.toFixed(2), s: +S.speed.toFixed(2), a: S.air, g: gliding, h: flying,
      sit: S.sit, sl: S.slide, c: S.crouch, f: S.flip, e: S.emote });
  }
}

// ---- részecske-löket (dash, dupla ugrás, landolás)
const bursts = [];
function burst(at, color, n) {
  const geo = new THREE.BufferGeometry(); const arr = new Float32Array(n * 3); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: .12, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);
  const v = Array.from({ length: n }, () => new THREE.Vector3((Math.random() - .5) * 5, Math.random() * 3, (Math.random() - .5) * 5));
  for (let i = 0; i < n; i++) arr.set([at.x, at.y + .2 + Math.random() * .5, at.z], i * 3);
  bursts.push({ pts, v, t: 0 });
}
function tickBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt; const a = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.v.length; k++) { b.v[k].y -= 6 * dt; a.setXYZ(k, a.getX(k) + b.v[k].x * dt, a.getY(k) + b.v[k].y * dt, a.getZ(k) + b.v[k].z * dt); }
    a.needsUpdate = true; b.pts.material.opacity = Math.max(0, .9 - b.t * 1.6);
    if (b.t > .6) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
}

function frame() {
  const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;
  step(dt);
  // tánctér + partifények
  dance.forEach((o, i) => { const v = Math.sin(t * 3 + i * 1.7) > .2; o.material.color.setHSL(((i * .13 + t * .15) % 1), .9, v ? .6 : .18); });
  party.forEach((l, i) => { l.intensity = 14; l.position.set(11 + Math.cos(t * 1.3 + i * 2.1) * 2.2, 2.6, -1 + Math.sin(t * 1.1 + i * 2.1) * 2.2); });
  if (t - lastScreen > 1) { lastScreen = t; drawScreen(t); }
  if (composer) composer.render(); else renderer.render(scene, camera);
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
  logLine('🏭 Üdv a csarnokban! <b>Q</b> dash · <b>C</b> csúszás · dupla ugrás · <b>T</b> chat · <b>H</b> súgó', true);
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
