// =====================================================================
//  APEX UDVAR 3D — low-poly, pixeles többjátékos udvar fegyverekkel.
//  Ugyanaz a világ és csatorna, mint a 2D-s udvaron (a 2D-sek is látják
//  a 3D-s játékosokat), de itt egeres TPS-irányítás és lövöldözés van.
// =====================================================================
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { createViewmodel } from './viewmodel3d.js';
import { W, H, BUILDINGS, TREES, LAMPS, KIOSK, BOARD, SPAWN, SOLIDS, VT, initialVehicles, buildGround, rng, clamp, lerp, angLerp, esc, wrap } from './lobby.js';

const S = 0.1;                       // 2D egység → 3D egység (méter)
const TAU = Math.PI * 2;
const GRAV = 26;
const HEIGHT = { office: 16, canteen: 7, factory: 13, warehouse: 10, kiosk: 3.5, guard: 3.5 };
const PALETTE = { skin: 0xe8b98a, pants: 0x2d3748, glass: 0x24323f, tire: 0x1a1a1a };

// ---------------------------------------------------------------- FEGYVEREK
const WEAPONS = [
  { id: 'wrench',  name: 'Csavarkulcs', icon: '🔧', melee: true, dmg: 34, rate: .42, range: 2.9 },
  { id: 'pistol',  name: 'Pisztoly',    icon: '🔫', dmg: 22, rate: .26, mag: 12, reload: 1.1, spread: .012, inf: true, kick: .012, snd: 1300 },
  { id: 'smg',     name: 'Gépfegyver',  icon: '⚡', dmg: 12, rate: .085, mag: 32, reload: 1.6, spread: .028, auto: true, start: 64, kick: .006, snd: 1600 },
  { id: 'shotgun', name: 'Sörétes',     icon: '💥', dmg: 11, pellets: 8, rate: .8, mag: 6, reload: 2, spread: .075, start: 12, kick: .05, snd: 700 },
  { id: 'rocket',  name: 'Rakétavető',  icon: '🚀', dmg: 95, radius: 7, rate: 1.1, mag: 1, reload: 1.5, spread: 0, rocket: true, start: 4, kick: .06, snd: 420 },
];
const WI = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));

// fedezékek, hordók, felvehető tárgyak, újraéledési pontok (2D egységben)
const COVER = [
  { x: 2190, y: 1300, w: 130, h: 50, h3: 5.2, color: 0xc0392b, kind: 'container' },
  { x: 2190, y: 1372, w: 130, h: 50, h3: 5.2, color: 0x2e86de, kind: 'container' },
  { x: 2360, y: 1305, w: 50, h: 130, h3: 5.2, color: 0x27ae60, kind: 'container' },
  { x: 2450, y: 1305, w: 50, h: 130, h3: 5.2, color: 0xe67e22, kind: 'container' },
  { x: 250, y: 585, w: 40, h: 40, h3: 3, color: 0xa0753f, kind: 'crate' },
  { x: 300, y: 600, w: 28, h: 28, h3: 2, color: 0xb88a4c, kind: 'crate' },
  { x: 590, y: 582, w: 40, h: 40, h3: 3, color: 0xa0753f, kind: 'crate' },
  { x: 640, y: 600, w: 28, h: 28, h3: 2, color: 0xb88a4c, kind: 'crate' },
  { x: 1600, y: 1480, w: 60, h: 40, h3: 1.6, color: 0x9c7a4a, kind: 'pallet' },
  { x: 1980, y: 1480, w: 60, h: 40, h3: 2.4, color: 0x9c7a4a, kind: 'pallet' },
  { x: 2440, y: 520, w: 80, h: 80, h3: 1, color: 0x6b7277, kind: 'tower' },
];
const BARREL_SPOTS = [[1460, 705], [1520, 712], [2330, 700], [700, 645], [2160, 1460], [1340, 1110], [880, 1640]];
const PICKUP_SPOTS = [
  ['smg', 950, 655], ['smg', 2300, 1475], ['shotgun', 500, 950], ['shotgun', 1700, 705],
  ['rocket', 2500, 1650], ['rocket', 100, 300], ['health', 1330, 1160], ['health', 800, 1300], ['health', 1110, 565], ['health', 2300, 960],
];
const SPAWNS = [[1230, 980], [600, 830], [1900, 830], [1230, 300], [1230, 1500], [700, 1300], [2300, 960], [1800, 1560], [400, 960], [2100, 830]];

// ---------------------------------------------------------------- SEGÉDEK
// nem indexelt geometriák összefűzése (pozíció, normális, uv) — statikus világ egyetlen pufferbe
function mergeGeometries(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const hasCol = list.every(g => g.attributes.color), col = hasCol ? new Float32Array(n * 3) : null;
  let o = 0;
  for (const g of list) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); if (col) col.set(g.attributes.color.array, o * 3); o += c; }
  const out = new THREE.BufferGeometry();
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
const mats = new Map();
const lam = (color, extra = {}) => {
  const k = color + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
  return mats.get(k);
};
const box = (w, h, d, color, extra) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color, extra)); m.castShadow = true; m.receiveShadow = true; return m; };
const nearest = t => { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; };

function rayBox(o, d, b, maxT) {
  let t0 = 0, t1 = maxT;
  for (const [oo, dd, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return Infinity; continue; }
    let a = (lo - oo) / dd, c = (hi - oo) / dd; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
  }
  return t0;
}
function rayCyl(o, d, cx, cz, r, y0, y1, maxT) {
  const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return Infinity;
  const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  const sq = Math.sqrt(disc);
  for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
    if (t < 0 || t > maxT) continue;
    const y = o.y + d.y * t; if (y >= y0 && y <= y1) return t;
  }
  return Infinity;
}

// ---------------------------------------------------------------- MODELLEK
function facade(w, h, kind, seed, front) {
  const r = rng(seed), px = 8, cw = Math.max(16, Math.round(w * px)), ch = Math.max(16, Math.round(h * px));
  const c = document.createElement('canvas'), e = document.createElement('canvas');
  c.width = e.width = cw; c.height = e.height = ch;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  const base = { office: '#c9ced3', canteen: '#d8b48c', factory: '#9fb0a6', warehouse: '#b9a585', kiosk: '#f2e6d0', guard: '#c2c9cf' }[kind];
  g.fillStyle = base; g.fillRect(0, 0, cw, ch); ge.fillStyle = '#000'; ge.fillRect(0, 0, cw, ch);
  for (let i = 0; i < cw * ch / 40; i++) { g.fillStyle = `rgba(0,0,0,${r() * .05})`; g.fillRect(r() * cw, r() * ch, 2, 2); }
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, cw, px * .6);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, ch - px * .5, cw, px * .5);
  if (kind === 'warehouse' && front) {
    for (let x = 3; x < w - 6; x += 11) {
      g.fillStyle = '#5b5f63'; g.fillRect(x * px, ch - 7 * px, 7 * px, 7 * px);
      g.fillStyle = 'rgba(255,255,255,.12)'; for (let y = 0; y < 7; y += .7) g.fillRect(x * px, ch - (7 - y) * px, 7 * px, 2);
      g.fillStyle = '#e0b020'; g.fillRect(x * px, ch - 7.4 * px, 7 * px, .4 * px);
      ge.fillStyle = '#4a3a10'; ge.fillRect(x * px, ch - 7.4 * px, 7 * px, .4 * px);
    }
    return [nearest(new THREE.CanvasTexture(c)), nearest(new THREE.CanvasTexture(e))];
  }
  const floor = kind === 'factory' ? 6 : kind === 'warehouse' ? 5 : 3, ww = kind === 'office' ? 1.6 : 1.4, step = kind === 'office' ? 2.2 : 3;
  for (let y = 1.2; y < h - 1.4; y += floor) for (let x = 1; x < w - 1.6; x += step) {
    const wy = ch - (y + 1.3) * px;
    g.fillStyle = '#2b3d4f'; g.fillRect(x * px, wy, ww * px, 1.3 * px);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x * px, wy, ww * px * .35, 1.3 * px);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x * px - 1, wy + 1.3 * px, ww * px + 2, 2);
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
    const tip = new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .4), new THREE.MeshLambertMaterial({ color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 1 })); tip.position.set(-w / 2 + 3, h + 6.5, -d / 2 + 3); grp.add(tip); grp.userData.blink = tip;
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
function gunModel(id) {
  const g = new THREE.Group();
  const add = (w, h, d, c, x, y, z, rz = 0) => { const m = box(w, h, d, c); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = false; g.add(m); return m; };
  if (id === 'wrench') { add(.75, .1, .1, 0x9aa0a6, .3, 0, 0); add(.14, .34, .12, 0x9aa0a6, .7, .06, 0); add(.14, .1, .12, 0x9aa0a6, .62, .2, 0); add(.3, .14, .14, 0xc0392b, 0, 0, 0); }
  else if (id === 'pistol') { add(.5, .15, .1, 0x2b2b2b, .15, .06, 0); add(.13, .28, .1, 0x1a1a1a, -.02, -.1, 0, .25); }
  else if (id === 'smg') { add(.8, .18, .12, 0x2b2b2b, .25, .06, 0); add(.12, .34, .09, 0x1a1a1a, .3, -.18, 0); add(.3, .06, .06, 0x111111, .78, .08, 0); add(.12, .25, .1, 0x1a1a1a, 0, -.12, 0, .3); }
  else if (id === 'shotgun') { add(1.2, .1, .1, 0x333333, .45, .08, 0); add(.5, .17, .12, 0x7a4a24, -.25, 0, 0, -.15); add(.32, .13, .15, 0x5a3a1a, .45, -.04, 0); }
  else if (id === 'rocket') {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, 1.5, 8), lam(0x4f6b3a)); t.rotation.z = Math.PI / 2; t.position.set(.25, .2, 0); g.add(t);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.15, .35, 8), lam(0xc0392b)); tip.rotation.z = -Math.PI / 2; tip.position.set(1.15, .2, 0); g.add(tip);
    add(.12, .25, .1, 0x222222, 0, -.05, 0);
  }
  return g;
}
function buildPerson(color, hat) {
  const g = new THREE.Group(), legs = [], arms = [];
  const body3 = new THREE.Group(); g.add(body3);
  for (const z of [-.24, .24]) { const l = box(.34, .9, .32, PALETTE.pants); l.geometry.translate(0, -.45, 0); l.position.set(0, .9, z); g.add(l); legs.push(l); }
  const col = new THREE.Color(color).getHex();
  const body = box(.55, .9, .9, col); body.position.y = 1.35; body3.add(body);
  const vest = box(.57, .14, .92, 0xf2f2f2); vest.position.y = 1.4; body3.add(vest);
  for (const z of [-.56, .56]) { const a = box(.26, .8, .24, col); a.geometry.translate(0, -.36, 0); a.position.set(0, 1.75, z); body3.add(a); arms.push(a); }
  const head = new THREE.Group(); head.position.y = 2.12; body3.add(head);
  head.add(box(.6, .6, .6, PALETTE.skin));
  for (const z of [-.14, .14]) { const e = box(.05, .1, .1, 0x1d2327); e.position.set(.31, .06, z); head.add(e); }
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(.38, .42, .26, 8), lam(new THREE.Color(hat).getHex())); helm.position.y = .41; helm.castShadow = true; head.add(helm);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .06, 8), lam(new THREE.Color(hat).getHex())); brim.position.set(.08, .3, 0); head.add(brim);
  const holder = new THREE.Group(); holder.position.set(0, -.74, 0); holder.rotation.z = -Math.PI / 2; arms[1].add(holder);
  g.userData = { legs, arms, holder, head, body3, gun: null, gunId: '' };
  return g;
}
function setGun(person, id) {
  const u = person.userData; id = id || '';
  if (u.gunId === id) return;
  if (u.gun) u.holder.remove(u.gun);
  u.gun = id ? gunModel(id) : null; u.gunId = id; if (u.gun) u.holder.add(u.gun);
}
// egy csoport közvetlen gyerek-hálóinak összevonása anyagonként (a csoport saját terében)
function mergeChildren(g) {
  const buckets = new Map();
  for (const c of g.children) {
    if (!c.isMesh || c.children.length || Array.isArray(c.material)) continue;
    const k = c.material.uuid + (c.castShadow ? 'c' : '');
    if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(c);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map(c => { c.updateMatrix(); const q = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()); for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); return q.applyMatrix4(c.matrix); });
    const m = new THREE.Mesh(mergeGeometries(geos), list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
    for (const q of geos) q.dispose();
    for (const c of list) { g.remove(c); c.geometry.dispose(); }
    g.add(m);
  }
}
// kerék: abroncs + küllő egyetlen hálóban, csúcsszínekkel (1 rajzolási hívás keréknként)
const wheelGeos = new Map();
let wheelMat = null;
function wheelGeo(r) {
  if (wheelGeos.has(r)) return wheelGeos.get(r);
  const paint = (g, hex) => { g = g.toNonIndexed(); const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const tire = paint(new THREE.CylinderGeometry(r, r, .3, 8), PALETTE.tire), spoke = paint(new THREE.BoxGeometry(r * 1.5, .32, .12), 0x9aa0a6);
  const g = mergeGeometries([tire, spoke]); tire.dispose(); spoke.dispose(); wheelGeos.set(r, g); return g;
}
function buildVehicle(type, color, wreck) {
  const T = VT[type], L = T.L * S, Wd = T.Wd * S, g = new THREE.Group(), col = new THREE.Color(wreck ? '#2a2623' : color || '#888').getHex(), wheels = [];
  const tailMat = new THREE.MeshLambertMaterial({ color: 0x8b1a1a, emissive: 0xff2020, emissiveIntensity: wreck ? 0 : .3 });
  const wheel = (x, z, r = .38, front = false) => {
    const piv = new THREE.Group(); piv.position.set(x, r, z);
    wheelMat ||= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const m = new THREE.Mesh(wheelGeo(r), wheelMat); m.rotation.x = Math.PI / 2; m.castShadow = true;
    piv.add(m); g.add(piv); wheels.push({ piv, m, front, r });
  };
  const lights = (x, y, z) => {
    for (const s of [-1, 1]) {
      const hl = box(.08, .18, .32, 0xfff2c0, { emissive: 0xfff2c0, emissiveIntensity: wreck ? 0 : .8 }); hl.position.set(x, y, s * z); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(.08, .18, .32), tailMat); tl.position.set(-x, y, s * z); g.add(tl);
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
    wheel(-L * .3, Wd / 2, .32, true); wheel(-L * .3, -Wd / 2, .32, true); wheel(L * .18, Wd / 2, .38); wheel(L * .18, -Wd / 2, .38);
  } else if (type === 'cart') {
    const b = box(L, .5, Wd, col); b.position.y = .55; g.add(b);
    const seat = box(L * .3, .5, Wd * .9, 0x2f9c58); seat.position.set(-L * .05, 1, 0); g.add(seat);
    for (const x of [-L * .35, L * .2]) for (const z of [-Wd / 2 + .1, Wd / 2 - .1]) { const p = box(.08, 1.5, .08, 0xdddddd); p.position.set(x, 1.5, z); g.add(p); }
    const rf = box(L * .75, .1, Wd, wreck ? col : 0xffffff); rf.position.set(-L * .07, 2.25, 0); g.add(rf);
    wheel(-L * .32, Wd / 2, .3); wheel(-L * .32, -Wd / 2, .3); wheel(L * .32, Wd / 2, .3, true); wheel(L * .32, -Wd / 2, .3, true);
    lights(L / 2, .6, Wd * .3);
  } else {
    const van = type === 'van';
    const b = box(L, .8, Wd, col); b.position.y = .7; g.add(b);
    const cab = van ? box(L * .78, 1.3, Wd * .96, col) : box(L * .5, .65, Wd * .86, col);
    cab.position.set(van ? -L * .1 : -L * .06, van ? 1.75 : 1.42, 0); g.add(cab);
    const ws = box(.1, van ? .8 : .55, Wd * .78, PALETTE.glass); ws.position.set(van ? L * .29 : L * .19, van ? 1.75 : 1.42, 0); ws.rotation.z = van ? 0 : .35; g.add(ws);
    const sw = box(van ? L * .16 : L * .4, van ? .6 : .45, Wd * .88, PALETTE.glass); sw.position.set(van ? L * .2 : -L * .06, van ? 1.85 : 1.42, 0); g.add(sw);
    if (van && !wreck) { const st = box(L * .6, .3, Wd * .97, 0x3a9d5d); st.position.set(-L * .16, 1.4, 0); g.add(st); }
    const bump = box(.14, .25, Wd * .9, 0x333333); bump.position.set(L / 2, .45, 0); g.add(bump);
    const bump2 = bump.clone(); bump2.position.x = -L / 2; g.add(bump2);
    wheel(-L * .3, Wd / 2); wheel(-L * .3, -Wd / 2); wheel(L * .3, Wd / 2, .38, true); wheel(L * .3, -Wd / 2, .38, true);
    lights(L / 2 + .01, .8, Wd * .33);
  }
  mergeChildren(g);
  g.userData = { wheels, tailMat, spin: 0 };
  return g;
}

// ---------------------------------------------------------------- JÁTÉK
let G = null;

export function openLobby3D({ api, me, toast, unlock, chime, onSwitch }) {
  if (G) return;
  const isTouch = 'ontouchstart' in window && matchMedia('(pointer: coarse)').matches;
  const root = document.createElement('div');
  root.className = 'lob l3' + (isTouch ? ' touch' : '');
  root.innerHTML = `
    <canvas class="lob-c l3-c"></canvas><div class="l3-vgn"></div>
    <div class="l3-tags" id="l3Tags"></div>
    <div class="l3-vig" id="l3Vig"></div>
    <div class="l3-cross" id="l3Cross"><i></i><i></i><i></i><i></i><b id="l3Hit"></b></div>
    <div class="lob-hud">
      <div class="lob-title"><b>APEX</b> UDVAR <em>3D</em> <span id="lobOn">1 bent</span></div>
      <ul class="lob-list" id="lobList"></ul>
    </div>
    <div class="l3-feed" id="l3Feed"></div>
    <button class="lob-x" id="lobX">Vissza a munkához</button>
    <button class="lob-sw" id="lobSw" title="Váltás 2D nézetre">🗺️ 2D</button>
    <div class="lob-help" id="lobHelp">
      <b>Irányítás</b>
      <span><kbd>WASD</kbd> mozgás · <kbd>Shift</kbd> futás · <kbd>Space</kbd> ugrás · <kbd>C</kbd> guggolás / csúszás</span>
      <span>🏃 futás közben <kbd>C</kbd>: <b>csúszás</b> · <kbd>Space</kbd> nyomva tartva: <b>bunnyhop</b> (levegőben A/D + egér: gyorsulsz)</span>
      <span>🧱 falnál ugorj és tartsd a <kbd>W</kbd>-t: <b>falfutás</b> · közben <kbd>Space</kbd>: <b>falugrás</b></span>
      <span>🖱️ egér: nézelődés · <b>bal gomb</b> lövés · <b>jobb gomb</b> célzás</span>
      <span><kbd>1</kbd>–<kbd>5</kbd> / görgő: fegyvercsere · <kbd>R</kbd> újratöltés</span>
      <span><kbd>E</kbd> beszállás / kiszállás / kávé · autóban <kbd>Space</kbd> kézifék, <kbd>H</kbd> duda</span>
      <span><kbd>Q</kbd> kitérés (dash) · <kbd>G</kbd> 🤖 Túlóra mód (robothullámok) · <kbd>K</kbd> hó be/ki</span>
      <span><kbd>T</kbd> beszéd · <kbd>6</kbd>–<kbd>9</kbd> emoji · <kbd>Tab</kbd> eredmények</span>
      <span><kbd>F</kbd> fegyver nézegetése · <kbd>O</kbd> beállítások · <kbd>F3</kbd> FPS-mérő</span>
      <span><kbd>V</kbd> váll csere · <kbd>B</kbd> nézet (belső / váll / távoli) · <kbd>N</kbd> éjjel · <kbd>P</kbd> pixel · <kbd>M</kbd> hang</span>
      <span><kbd>[</kbd> <kbd>]</kbd> egérérzékenység · <kbd>Esc</kbd> egér elengedése, még egyszer: kilépés</span>
      ${(me.rank || 0) >= 9 ? '<span>🛠️ <kbd>F8</kbd> admin csalásmenü</span>' : ''}
      <small>F1 / ? elrejti ezt</small>
    </div>
    <div class="l3-lock" id="l3Lock">🖱️ Kattints a játékba az egér befogásához</div>
    <div class="l3-hpw"><b id="l3HpTxt">100</b><div class="l3-hp"><i id="l3HpBar"></i></div><small id="l3Kd"></small></div>
    <div class="l3-slots" id="l3Slots"></div>
    <div class="l3-dead" id="l3Dead" hidden></div>
    <div class="l3-score" id="l3Score" hidden></div>
    <div class="l3-cheat" id="l3Cheat" hidden></div>
    <div class="l3-banner" id="l3Banner"></div>
    <div class="l3-ot" id="l3Ot" hidden></div>
    <div class="l3-intro" id="l3Intro"><div><b>APEX</b> UDVAR <em>3D</em></div><small>❄️ téli műszak · kattints a kezdéshez</small></div>
    <div class="l3-chon" id="l3ChOn" hidden>🛠️ ADMIN</div>
    <div class="l3-perf" id="l3Perf" hidden></div>
    <div class="l3-ammo" id="l3Ammo"></div>
    <button class="l3-gear" id="l3Gear" title="Beállítások (O)">⚙</button>
    <div class="l3-set" id="l3Set" hidden></div>
    <div class="lob-prompt" id="lobPrompt" hidden></div>
    <div class="lob-speed" id="lobSpeed" hidden></div>
    <canvas class="lob-mini" id="lobMini" width="220" height="152"></canvas>
    <form class="lob-chat" id="lobChat" hidden><input maxlength="90" placeholder="Mondj valamit… (Enter)" autocomplete="off"></form>
    <div class="lob-touch l3-touch" id="lobTouch"><div class="stick"><i></i></div><div class="btns">
      <button data-k="fire" class="big">🔫</button><button data-k="jump">⤒</button><button data-k="slide">⤓</button><button data-k="e">E</button><button data-k="next">⇄</button><button data-k="reload">R</button><button data-k="t">💬</button></div></div>`;
  document.body.appendChild(root);
  document.body.classList.add('lob-open');
  const $ = s => root.querySelector(s);
  const cv = $('.l3-c'), tagsEl = $('#l3Tags');

  // ---------- renderer / jelenet ----------
  // ---------- grafikai beállítások (Alacsony / Közepes / Magas) ----------
  const GFX_PRESETS = {
    low:    { name: 'Alacsony', scale: .6,  shadow: 0, shadowMap: 1024, particles: .45, view: 230, snow: 450,  wind: false, dust: false, aa: false },
    medium: { name: 'Közepes',  scale: .8,  shadow: 1, shadowMap: 1024, particles: .8,  view: 330, snow: 1000, wind: true,  dust: true,  aa: true },
    high:   { name: 'Magas',    scale: 1,   shadow: 2, shadowMap: 2048, particles: 1,   view: 460, snow: 1600, wind: true,  dust: true,  aa: true },
  };
  const loadSet = () => { try { return JSON.parse(localStorage.getItem('apex3d-set') || '{}'); } catch { return {}; } };
  const SET = Object.assign({ q: 'medium', adaptive: true, fov: 78, cam: 'fps', perf: false, retro: false }, loadSet());
  const saveSet = () => { try { localStorage.setItem('apex3d-set', JSON.stringify(SET)); } catch { } };
  let GFX = GFX_PRESETS[SET.q] || GFX_PRESETS.medium;
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: GFX.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = GFX.shadow === 2 ? THREE.PCFShadowMap : THREE.BasicShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, .1, 1800);
  const fog = new THREE.Fog(0x9fd3e6, 90, 330); scene.fog = fog;
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x4a7436, 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 220 });
  sun.shadow.bias = -.0015; sun.shadow.normalBias = .02; scene.add(sun, sun.target);
  sun.shadow.camera.layers.enable(1);           // a belső nézetben rejtett saját test árnyéka megmarad
  let vm = null, fpsOn = false;
  let dynScale = 1, cw = 0, ch = 0, renderScale = 1;
  function resize() {
    cw = innerWidth; ch = innerHeight;
    renderScale = SET.retro ? 1 / 3 : GFX.scale * dynScale;
    renderer.setSize(Math.max(160, Math.ceil(cw * renderScale)), Math.max(120, Math.ceil(ch * renderScale)), false);
    cv.classList.toggle('retro', !!SET.retro);
    camera.aspect = cw / ch; camera.updateProjectionMatrix();
    vm?.resize(cw / ch);
  }
  resize(); addEventListener('resize', resize);

  // égbolt (színátmenetes kupola) + felhők + távoli dombok és városszél
  const skyGeo = new THREE.SphereGeometry(800, 16, 10);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1; scene.add(sky);
  function paintSky(top, mid, bottom) {
    const pos = skyGeo.attributes.position, colA = skyGeo.attributes.color, a = new THREE.Color(top), b = new THREE.Color(mid), c = new THREE.Color(bottom), t = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 800; if (y > 0) t.copy(b).lerp(a, Math.pow(y, .6)); else t.copy(b).lerp(c, Math.min(1, -y * 4)); colA.setXYZ(i, t.r, t.g, t.b); }
    colA.needsUpdate = true;
  }
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: false });
  const clouds = [], cr = rng(5);
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 3 + Math.floor(cr() * 3); k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + cr() * 4, 0), cloudMat); m.position.set(k * 5 - 6, cr() * 2, cr() * 4 - 2); m.scale.y = .6; g.add(m); }
    mergeChildren(g); g.position.set(-150 + cr() * 560, 75 + cr() * 25, -150 + cr() * 480); scene.add(g); clouds.push(g);
  }
  const sunDisk = new THREE.Mesh(new THREE.CircleGeometry(30, 24), new THREE.MeshBasicMaterial({ color: 0xfff1c8, fog: false, depthWrite: false, toneMapped: false }));
  const sunHalo = new THREE.Mesh(new THREE.CircleGeometry(70, 24), new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false, depthWrite: false, transparent: true, opacity: .18, toneMapped: false }));
  sunDisk.renderOrder = sunHalo.renderOrder = -1; scene.add(sunHalo, sunDisk);
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) { const a = Math.random() * TAU, y = .08 + Math.random() * .92, r = Math.sqrt(1 - y * y); starPos.set([Math.cos(a) * r * 700, y * 700, Math.sin(a) * r * 700], i * 3); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: .9 }));
  stars.renderOrder = -1; scene.add(stars);
  const SNOW_N = 1600, snowPos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) snowPos.set([(Math.random() - .5) * 90, Math.random() * 40, (Math.random() - .5) * 90], i * 3);
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: .9, depthWrite: false }));
  let snowing = [10, 11, 0, 1].includes(new Date().getMonth()); snow.visible = snowing; snow.frustumCulled = false; scene.add(snow);
  let snowInit = false;
  const STATIC_START = scene.children.length;
  const hillR = rng(21);
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * TAU, d = 230 + hillR() * 90, s = 30 + hillR() * 50;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), lam([0x4a7a3a, 0x3f6a2e, 0x5b8a46][i % 3]));
    m.position.set(W * S / 2 + Math.cos(a) * d, -s * .45, H * S / 2 + Math.sin(a) * d); m.scale.y = .55; m.rotation.y = hillR() * 3; scene.add(m);
  }
  for (let i = 0; i < 22; i++) {
    const a = -.4 + i / 22 * 1.6, d = 175 + hillR() * 30, h = 15 + hillR() * 35;
    const m = box(10 + hillR() * 12, h, 10 + hillR() * 12, [0x8592a0, 0x9aa5b1, 0x76838f][i % 3]); m.castShadow = false;
    m.position.set(W * S / 2 + Math.cos(a - Math.PI / 2) * d * 1.3, h / 2, H * S / 2 + Math.sin(a - Math.PI / 2) * d); scene.add(m);
  }

  // talaj: a 2D-s udvar térképe textúrának
  const groundCanvas = buildGround(true);
  const gctx = groundCanvas.getContext('2d');
  const gtex = new THREE.CanvasTexture(groundCanvas); gtex.colorSpace = THREE.SRGBColorSpace; gtex.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), new THREE.MeshLambertMaterial({ map: gtex }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(W * S / 2, 0, H * S / 2); ground.receiveShadow = true; scene.add(ground);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), lam(0x3f6a2e)); outside.rotation.x = -Math.PI / 2; outside.position.set(W * S / 2, -.05, H * S / 2); outside.receiveShadow = true; scene.add(outside);

  // épületek
  const windowMats = [], chimneys = [], fans = [], blinks = [];
  const snowCapMat = new THREE.MeshLambertMaterial({ color: 0xf4f8ff });
  const snowCaps = BUILDINGS.map(b => { const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w * S - .5, b.h * S - .5), snowCapMat); m.rotation.x = -Math.PI / 2; m.position.set((b.x + b.w / 2) * S, HEIGHT[b.kind] + .51, (b.y + b.h / 2) * S); m.receiveShadow = true; scene.add(m); return m; });
  BUILDINGS.forEach((b, i) => { const m = buildBuilding(b, i, windowMats); scene.add(m); if (m.userData.chimneys) chimneys.push(...m.userData.chimneys); if (m.userData.fan) fans.push(m.userData.fan); if (m.userData.blink) blinks.push(m.userData.blink); });

  // fedezékek: konténerek, ládák, raklapok, víztorony
  for (const c of COVER) {
    const x = (c.x + c.w / 2) * S, z = (c.y + c.h / 2) * S, w = c.w * S, d = c.h * S;
    if (c.kind === 'tower') {
      for (const [lx, lz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.25, .35, 16, 5), lam(0x5d656b)); l.position.set(x + lx, 8, z + lz); l.castShadow = true; scene.add(l); }
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 6, 10), lam(0xd9dde0)); tank.position.set(x, 19, z); tank.castShadow = true; scene.add(tank);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(5.05, 5.05, 1.2, 10), lam(0x3a9d5d)); stripe.position.set(x, 19.4, z); scene.add(stripe);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.4, 2.6, 10), lam(0x8a959c)); roof.position.set(x, 23.3, z); roof.castShadow = true; scene.add(roof);
      continue;
    }
    const m = box(w, c.h3, d, c.color); m.position.set(x, c.h3 / 2, z); scene.add(m);
    if (c.kind === 'container') {
      const ribs = Math.floor(Math.max(w, d) / 1.2), rc = new THREE.Color(c.color).multiplyScalar(.75).getHex();
      for (let i = 1; i < ribs; i++) { const r = box(w > d ? .12 : w + .1, c.h3 - .3, w > d ? d + .1 : .12, rc); r.castShadow = false; if (w > d) r.position.set(x - w / 2 + i * w / ribs, c.h3 / 2, z); else r.position.set(x, c.h3 / 2, z - d / 2 + i * d / ribs); scene.add(r); }
      const lid = box(w + .15, .15, d + .15, new THREE.Color(c.color).multiplyScalar(.8).getHex()); lid.position.set(x, c.h3, z); scene.add(lid);
    } else if (c.kind === 'crate') {
      const fr = box(w + .05, .16, d + .05, 0x7a5a30); fr.position.set(x, c.h3 - .1, z); scene.add(fr);
      const fr2 = fr.clone(); fr2.position.y = .1; scene.add(fr2);
    } else if (c.kind === 'pallet') {
      for (let y = .4; y < c.h3; y += .8) { const s = box(w + .05, .12, d + .05, 0x7a5a30); s.position.set(x, y, z); scene.add(s); }
    }
  }
  const SOLIDS3 = [...SOLIDS, ...COVER.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h }))];
  // falfutásra alkalmas falak (épületek + konténerek/ládák), magassággal (méter)
  const WALLS = [...BUILDINGS.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h, h3: HEIGHT[b.kind] || 8 })), ...COVER.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, h3: c.h3 }))];
  const WORLD_BOXES = [
    ...BUILDINGS.map(b => ({ x0: b.x * S, x1: (b.x + b.w) * S, y0: 0, y1: HEIGHT[b.kind] + .5, z0: b.y * S, z1: (b.y + b.h) * S })),
    ...COVER.filter(c => c.kind !== 'tower').map(c => ({ x0: c.x * S, x1: (c.x + c.w) * S, y0: 0, y1: c.h3, z0: c.y * S, z1: (c.y + c.h) * S })),
    ...COVER.filter(c => c.kind === 'tower').map(c => ({ x0: c.x * S + 1, x1: (c.x + c.w) * S - 1, y0: 16, y1: 24.5, z0: c.y * S + 1, z1: (c.y + c.h) * S - 1 })),
  ];

  // szél: a lombok és fűcsomók csúcsai finoman ringanak (csak a csúcsárnyalóban, CPU-költség nélkül)
  const windU = { value: 0 }, windOn = { value: 1 };
  function windMat(color, amp) {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: true });
    m.onBeforeCompile = sh => {
      sh.uniforms.uWindT = windU; sh.uniforms.uWindOn = windOn;
      sh.vertexShader = 'uniform float uWindT; uniform float uWindOn;' + String.fromCharCode(10) + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 wp = instanceMatrix[3].xz;
        #else
          vec2 wp = vec2(0.0);
        #endif
        float wk = max(0.0, position.y + 0.5) * ${amp.toFixed(3)} * uWindOn;
        transformed.x += sin(uWindT * 1.6 + wp.x * 0.35 + wp.y * 0.21) * wk;
        transformed.z += cos(uWindT * 1.2 + wp.x * 0.17 + wp.y * 0.31) * wk * 0.6;`);
    };
    return m;
  }
  // fák (példányosítva)
  const dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.35, .5, 2.6, 6), lam(0x6b4a2f), TREES.length);
  const leafMat = windMat(0xffffff, .07);
  const leaves1 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), leafMat, TREES.length);
  const leaves2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), leafMat, TREES.length);
  const tr = rng(11), greens = [0x3b7033, 0x4b8a3e, 0x5aa04a, 0x2f5d2a];
  TREES.forEach((t, i) => {
    const x = t.x * S, z = t.y * S, r = t.r * S;
    dummy.position.set(x, 1.3, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.4, z); dummy.rotation.set(tr(), tr() * 3, tr()); dummy.scale.setScalar(r * 1.25); dummy.updateMatrix(); leaves1.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x + .3, 5, z - .2); dummy.scale.setScalar(r * .85); dummy.updateMatrix(); leaves2.setMatrixAt(i, dummy.matrix);
    leaves1.setColorAt(i, new THREE.Color(greens[i % 4])); leaves2.setColorAt(i, new THREE.Color(greens[(i + 1) % 4]));
  });
  for (const m of [trunks, leaves1, leaves2]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  // fűcsomók csak a füvön
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(.25, .7, 4), windMat(0x5f9a45, .22), 600);
  {
    const img = gctx.getImageData(0, 0, W, H).data, r = rng(77); let n = 0;
    for (let i = 0; i < 4000 && n < 600; i++) {
      const x = Math.floor(r() * W), y = Math.floor(r() * H), o = (y * W + x) * 4;
      if (img[o + 1] > img[o] + 20 && img[o + 1] > img[o + 2] + 20) { dummy.position.set(x * S, .3, y * S); dummy.rotation.set(0, r() * 3, (r() - .5) * .4); dummy.scale.setScalar(.6 + r() * .8); dummy.updateMatrix(); tufts.setMatrixAt(n++, dummy.matrix); }
    }
    tufts.count = n;
  }
  scene.add(tufts);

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
  dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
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

  // ---------- statikus geometria összevonása (anyagonként egy rajzolási hívás) ----------
  {
    const skip = new Set([...fans, ...blinks, ...snowCaps]);
    const roots = scene.children.slice(STATIC_START).filter(o => !o.isLight && !o.isPoints && !o.isInstancedMesh && !snowCaps.includes(o));
    scene.updateMatrixWorld(true);
    const buckets = new Map(), victims = [];
    for (const r of roots) r.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || skip.has(o) || !o.visible) return;
      if (!o.geometry.attributes.uv || !o.geometry.attributes.normal) return;
      const key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      g.clearGroups(); g.applyMatrix4(o.matrixWorld);
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, list: [] });
      buckets.get(key).list.push(g); victims.push(o);
    });
    for (const b of buckets.values()) {
      if (b.list.length < 2) { b.list[0].dispose(); b.list.length = 0; continue; }
      const merged = mergeGeometries(b.list); if (!merged) continue;
      const m = new THREE.Mesh(merged, b.mat); m.castShadow = b.cast; m.receiveShadow = b.recv; m.matrixAutoUpdate = false; scene.add(m);
      for (const g of b.list) g.dispose();
      b.merged = true;
    }
    for (const o of victims) {
      const key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
      const b = buckets.get(key); if (!b?.merged) continue;
      o.parent.remove(o); o.geometry.dispose();
    }
  }

  // ---------- részecskék, nyomjelzők ----------
  const pGeo = new THREE.BoxGeometry(1, 1, 1);
  const parts = Array.from({ length: 260 }, () => { const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return { m, life: 0 }; });
  let pi = 0;
  function spawn(o) {
    if (!o.keep && GFX.particles < 1 && Math.random() > GFX.particles) return;
    const p = parts[pi]; pi = (pi + 1) % parts.length;
    Object.assign(p, { life: o.life || .6, max: o.life || .6, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, grow: o.grow || 0, grav: o.grav || 0, drag: o.drag ?? 1.5, size: o.size || .3, op: o.op ?? 1 });
    p.m.visible = true; p.m.position.set(o.x, o.y, o.z); p.m.scale.setScalar(p.size); p.m.material.color.set(o.color ?? 0xffffff); p.m.material.opacity = p.op;
    p.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
  function stepParts(dt) {
    for (const p of parts) {
      if (p.life <= 0) continue;
      p.life -= dt; if (p.life <= 0) { p.m.visible = false; continue; }
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.grav * dt;
      p.m.position.x += p.vx * dt; p.m.position.y = Math.max(.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
      p.size += p.grow * dt; p.m.scale.setScalar(Math.max(.01, p.size));
      p.m.material.opacity = p.op * Math.min(1, p.life / p.max * 1.6);
    }
  }
  const tracers = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return { m, life: 0 }; });
  let ti = 0;
  function tracer(a, b, color = 0xffe08a) {
    const t = tracers[ti]; ti = (ti + 1) % tracers.length;
    const len = a.distanceTo(b); if (len < .1) return;
    t.m.position.copy(a).lerp(b, .5); t.m.lookAt(b); t.m.scale.set(.06, .06, len); t.m.material.color.set(color); t.m.material.opacity = .9; t.m.visible = true; t.life = .07;
  }
  const flash = new THREE.PointLight(0xffc060, 0, 14, 1.5); scene.add(flash);
  const boomLight = new THREE.PointLight(0xff8a30, 0, 40, 1.2); scene.add(boomLight);
  function sparks(p, color = 0xffd27a, n = 5) { for (let i = 0; i < n; i++) spawn({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - .5) * 8, vy: Math.random() * 6, vz: (Math.random() - .5) * 8, grav: 18, life: .3, size: .12, color }); spawn({ x: p.x, y: p.y, z: p.z, vy: .8, life: .5, size: .35, grow: 1.2, color: 0xbfbfbf, op: .6 }); }
  function muzzle(p) { if (!fpsOn) spawn({ x: p.x, y: p.y, z: p.z, life: .05, size: .45, color: 0xfff1a0, drag: 0, keep: true }); else spawn({ x: p.x, y: p.y + .05, z: p.z, vy: .9, life: .7, size: .12, grow: .7, color: 0xcfcfcf, op: .35, drag: 2 }); flash.position.copy(p); flash.intensity = 25; }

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
  const smoke = Array.from({ length: 36 }, (_, i) => { const m = new THREE.Mesh(pGeo, new THREE.MeshLambertMaterial({ color: 0xd8dde0, transparent: true, opacity: .7 })); m.userData.t = i / 36 * 4; m.userData.c = i % Math.max(1, chimneys.length); scene.add(m); return m; });

  // galambok
  const pigeons = Array.from({ length: 12 }, () => {
    const g = new THREE.Group(); const b = box(.5, .3, .3, 0x8a8f96); b.position.y = .25; g.add(b); const h = box(.2, .2, .2, 0x5b6b5f); h.position.set(.3, .45, 0); g.add(h);
    const wl = box(.3, .05, .5, 0x6d727a); wl.position.set(0, .35, .3); const wr = wl.clone(); wr.position.z = -.3; g.add(wl, wr);
    g.userData = { x: 820 + Math.random() * 260, y: 520 + Math.random() * 120, a: Math.random() * TAU, fly: 0, t: Math.random() * 3, wl, wr };
    scene.add(g); return g;
  });

  // ---------- ütközés (2D egységekben) ----------
  const vehicles = initialVehicles();
  const barrels = [], props = [];
  function hit(x, y, r, self) {
    if (x < r + 6 || y < r + 6 || x > W - r - 6 || y > H - r - 6) return true;
    for (const s of SOLIDS3) if (x + r > s.x && x - r < s.x + s.w && y + r > s.y && y - r < s.y + s.h) return true;
    for (const b of barrels) if (b.alive && Math.hypot(b.x - x, b.y - y) < r + 9) return true;
    for (const c of props) if (Math.hypot(c.x - x, c.y - y) < r + c.r) return true;
    for (const v of vehicles) if (v !== self && !v.taken && Math.hypot(v.x - x, v.y - y) < r + VT[v.type].L * .38) return true;
    return false;
  }
  function freeSpot(x, y, r = 14) {
    for (let k = 0; k < 80; k++) { const a = k * 2.4, d = k * 6; const nx = x + Math.cos(a) * d, ny = y + Math.sin(a) * d; if (!hit(nx, ny, r)) return [nx, ny]; }
    return [x, y];
  }

  // járművek
  for (const v of vehicles) { v.mesh = buildVehicle(v.type, v.color); scene.add(v.mesh); v.hp = 100; v.z = 0; v.vz = 0; v.home = { x: v.x, y: v.y, a: v.a }; }
  const headlight = new THREE.SpotLight(0xfff2c0, 0, 45, .55, .6, 1); scene.add(headlight, headlight.target);

  // robbanó hordók
  for (const [bx, by] of BARREL_SPOTS) {
    const [x, y] = freeSpot(bx, by, 12);
    const m = new THREE.Group();
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 1.5, 10), lam(0xc0392b)); c.position.y = .75; c.castShadow = true; m.add(c);
    for (const yy of [.35, 1.15]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.58, .58, .1, 10), lam(0x8a2a20)); r.position.y = yy; m.add(r); }
    const s = box(.05, .4, .4, 0xf1c40f); s.position.set(.56, .8, 0); s.castShadow = false; m.add(s);
    m.position.set(x * S, 0, y * S); scene.add(m);
    barrels.push({ x, y, hp: 20, alive: true, m, t: 0 });
  }

  // karácsonyfa ajándékokkal és villogó díszekkel
  const ornaments = [];
  {
    const [tx, ty] = freeSpot(SPAWN.x + 120, SPAWN.y - 80, 34), xt = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.5, .6, 1.6, 6), lam(0x5a3a1e)); trunk.position.y = .8; trunk.castShadow = true; xt.add(trunk);
    for (let i = 0; i < 4; i++) {
      const R = 3.4 - i * .75, y0 = 2.4 + i * 1.7;
      const c = new THREE.Mesh(new THREE.ConeGeometry(R, 2.8, 9), lam(i % 2 ? 0x1f6b3a : 0x247a42)); c.position.y = y0; c.castShadow = true; xt.add(c);
      const sc = new THREE.Mesh(new THREE.ConeGeometry(R * .55, .5, 9), lam(0xf4f8ff)); sc.position.y = y0 + .9; xt.add(sc);
      for (let k = 0; k < 10 - i * 2; k++) {
        const f = .1 + Math.random() * .65, a = Math.random() * TAU, rr = R * (1 - f) + .08, col = [0xff3b3b, 0xffd23f, 0x3bb3ff, 0xffffff, 0xff7ad9][Math.floor(Math.random() * 5)];
        const o = new THREE.Mesh(new THREE.IcosahedronGeometry(.17, 0), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
        o.position.set(Math.cos(a) * rr, y0 - 1.4 + f * 2.8, Math.sin(a) * rr); xt.add(o); ornaments.push({ o, base: new THREE.Color(col), ph: Math.random() * TAU });
      }
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.6), new THREE.MeshBasicMaterial({ color: 0xffe066, toneMapped: false })); star.position.y = 8.9; xt.add(star); ornaments.push({ o: star, base: new THREE.Color(0xffe066), ph: 0, star: true });
    for (const [gx, gz, gc] of [[1.6, .8, 0xc0392b], [-1.4, 1.2, 0x2e86de], [.3, -1.7, 0x8e44ad], [-1.2, -1, 0x27ae60]]) {
      const gb = box(.9, .7, .9, gc); gb.position.set(gx, .35, gz); xt.add(gb);
      const rb1 = box(.95, .72, .16, 0xffd23f), rb2 = box(.16, .72, .95, 0xffd23f); rb1.castShadow = rb2.castShadow = false; rb1.position.copy(gb.position); rb2.position.copy(gb.position); xt.add(rb1, rb2);
    }
    const tl = new THREE.PointLight(0xffb060, 25, 16, 1.5); tl.position.y = 5; xt.add(tl);
    xt.position.set(tx * S, 0, ty * S); scene.add(xt); props.push({ x: tx, y: ty, r: 30 });
  }

  // felvehető tárgyak
  const pickups = PICKUP_SPOTS.map(([kind, px, py]) => {
    const [x, y] = freeSpot(px, py, 12), g = new THREE.Group();
    if (kind === 'health') {
      g.add(box(.9, .6, .7, 0xffffff));
      const c1 = box(.92, .16, .4, 0xe74c3c), c2 = box(.92, .4, .16, 0xe74c3c); c1.castShadow = c2.castShadow = false; g.add(c1, c2);
    } else { const gm = gunModel(kind); gm.scale.setScalar(1.6); gm.position.x = -.6; g.add(gm); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .07, 4, 16), new THREE.MeshBasicMaterial({ color: kind === 'health' ? 0x7dff9a : 0xffd27a }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -1; g.add(ring);
    g.position.set(x * S, 1.3, y * S); scene.add(g);
    return { kind, x, y, g, ring, ready: true, t: 0 };
  });

  // rakéták
  const rockets = [];
  function spawnRocket(o, d, mine, owner) {
    const m = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .8, 6), lam(0x4f6b3a)); body.rotation.x = Math.PI / 2; m.add(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.12, .3, 6), lam(0xc0392b)); tip.rotation.x = Math.PI / 2; tip.position.z = .55; m.add(tip);
    m.position.copy(o); scene.add(m);
    rockets.push({ m, pos: o.clone(), vel: d.clone().normalize().multiplyScalar(48), mine, owner, life: 4, age: 0 });
  }

  // ---------- játékos ----------
  const hats = { 9: '#ff6b6b', 5: '#ffffff', 4: '#ffffff' };
  const freshAmmo = () => Object.fromEntries(WEAPONS.map(w => [w.id, { has: w.id === 'wrench' || w.id === 'pistol', mag: w.mag || 0, res: w.inf ? Infinity : 0 }]));
  const [sx0, sy0] = freeSpot(SPAWN.x + (Math.random() - .5) * 60, SPAWN.y + (Math.random() - .5) * 30, 12);
  const P = {
    id: me.id, u: me.username, color: me.color || '#3a9d5d', hat: hats[me.rank] || '#f6c945',
    x: sx0, y: sy0, z: 0, vz: 0, kvx: 0, kvy: 0, a: -Math.PI / 2, walk: 0, veh: null, boostUntil: 0,
    hp: 100, dead: false, respawnAt: 0, invUntil: 0, kl: 0, dt: 0, w: 1, aimT: 0, swing: 0,
    ammo: freshAmmo(), cool: 0, reloadUntil: 0, bloom: 0, onGround: true, moving: false,
    vx: 0, vy: 0, sliding: false, slideUntil: 0, slideCd: 0, crouchWas: false, jumpWas: false, landAt: 0, hops: 0,
    wr: null, wrUntil: 0, wrLast: null, wrLastT: 0, crouch: false,
  };
  P.mesh = buildPerson(P.color, P.hat); scene.add(P.mesh);
  // belső nézetes fegyver; a hangeseményeit itt szólaltatjuk meg (halkan, változatosan)
  const VM_SND = { magOut: [1300, .05, .012], magIn: [1800, .06, .016], rack: [2300, .07, .017], shell: [1600, .045, .012], pump: [950, .09, .02], load: [700, .12, .018], click: [2600, .03, .01], cloth: [480, .2, .008], tap: [1200, .04, .012], whoosh: [620, .17, .011], catch: [1000, .05, .014], equip: [1100, .06, .011] };
  vm = createViewmodel({ gunModel, armColor: P.color, sound: ev => { const a = VM_SND[ev]; if (a && fpsOn) puff(a[0] * (.92 + Math.random() * .16), a[1], a[2]); } });
  vm.setWeapon(WEAPONS[P.w].id, true); vm.resize(cw / ch);
  const remotes = new Map(), keys = new Set();
  let night = isNight(), muted = false, raf, last = performance.now(), sendT = 0, lastSent = '', touchVec = null;
  let yaw = P.a, pitch = -.12, sens = +(localStorage.getItem('apex3d-sens') || 1), firing = false, aiming = false, locked = false, unlockT = 0, lastMouse = 0;
  let camLow = 0, camRoll = 0, camKick = 0, camLandY = 0, camLandV = 0, lookDX = 0, lookDY = 0, lastLandSeen = 0, stepPh = 0, bodyLayer = 0;
  let shoulder = 1, shake = 0, hitFlash = 0, vig = 0, scoreOpen = false;
  let intro = 3.6, timeScale = 1, slowUntil = 0, streak = 0, streakT = 0, ot = null;
  const robots = [];
  function banner(txt, sub = '') {
    const b = $('#l3Banner'); b.innerHTML = `${txt}${sub ? `<small>${sub}</small>` : ''}`;
    b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
  }
  function onMyKill() {
    const now = performance.now(); streak = now - streakT < 4500 ? streak + 1 : 1; streakT = now; slowUntil = now + 280;
    const txt = ['', '', 'DUPLA KIÜTÉS!', 'TRIPLA KIÜTÉS!', 'MEGÁLLÍTHATATLAN!', 'ISTENI MŰSZAK!'][Math.min(5, streak)];
    if (txt) { banner(txt, `${streak} kiütés sorozatban`); beep([523, 659, 784], .1, .04); }
  }
  const pendingShots = [], pendingHits = [];
  // ---------- ADMIN CSALÁSOK (csak rank 9) ----------
  const isAdmin = (me.rank || 0) >= 9;
  const CHEATS = [
    ['aim', 'Aimbot', 'célzáskor/lövéskor ráfordul a legközelebbi fejre'],
    ['trigger', 'Triggerbot', 'magától lő, ha valaki a célkeresztben van'],
    ['esp', 'Falonátlátás (ESP)', 'mindenkit látsz kerettel, távolsággal, életerővel'],
    ['god', 'Halhatatlanság', 'nem sebződsz'],
    ['ammo', 'Végtelen lőszer', 'minden fegyver, nincs újratöltés'],
    ['rapid', 'Gyorstüzelés', '3× gyorsabb lövés'],
    ['oneshot', 'Egylövéses', '10× sebzés'],
    ['boom', 'Robbanó lövedék', 'minden golyó kis robbanás'],
    ['speed', 'Gyorsaság', '1,8× gyorsabb futás és autó'],
    ['moon', 'Holdugrás', 'hatalmas ugrás, lassú esés'],
  ];
  const CH = Object.fromEntries(CHEATS.map(c => [c[0], false]));
  let cheatOpen = false;
  function renderCheat() {
    const el = $('#l3Cheat'); el.hidden = !cheatOpen;
    $('#l3ChOn').hidden = !isAdmin || !Object.values(CH).some(Boolean);
    if (!cheatOpen) return;
    el.innerHTML = `<h3>🛠️ Admin csalások <small>F8</small></h3>${CHEATS.map(([k, n, d], i) => `<button data-ch="${k}" class="${CH[k] ? 'on' : ''}"><kbd>${i === 9 ? 0 : i + 1}</kbd><b>${n}</b><small>${d}</small><i>${CH[k] ? 'BE' : 'KI'}</i></button>`).join('')}<div class="row"><button data-ch="all">Mind be</button><button data-ch="none">Mind ki</button></div><small class="tip">Menü nyitva: a számokkal is kapcsolhatsz. Csak adminok látják.</small>`;
  }
  function toggleCheat(k) {
    if (k === 'all' || k === 'none') { for (const c of CHEATS) CH[c[0]] = k === 'all'; }
    else CH[k] = !CH[k];
    if (CH.ammo) for (const w of WEAPONS) { const a = P.ammo[w.id]; a.has = true; if (w.mag) a.mag = w.mag; }
    if (CH.god) P.hp = 100;
    beep([CH[k] === false ? 440 : 660], .08, .02); renderCheat(); renderSlots();
  }
  const camPos = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  function isNight() { const h = new Date().getHours(); return h >= 19 || h < 6; }

  // ---------- puha hangok ----------
  let ac, noiseBuf;
  const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
  function beep(freqs, dur = .2, vol = .04) {
    if (muted) return;
    try {
      const a = audio(); let t = a.currentTime;
      const v = Math.min(.025, vol * .4), d = Math.max(.12, dur);
      for (const f0 of freqs) {
        const o = a.createOscillator(), gg = a.createGain(); o.type = 'sine'; o.frequency.value = clamp(f0, 260, 900);
        gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + .03); gg.gain.exponentialRampToValueAtTime(.0001, t + d);
        o.connect(gg).connect(a.destination); o.start(t); o.stop(t + d + .02); t += d * .6;
      }
    } catch { }
  }
  // halk, tompa „puff” — nincs éles csattanás
  function puff(freq = 1200, dur = .12, vol = .03) {
    if (muted || vol < .002) return;
    try {
      const a = audio();
      if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
      g.gain.setValueAtTime(Math.min(.035, vol), t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      s.connect(f).connect(g).connect(a.destination); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
    } catch { }
  }
  const honk = (vol = .07) => beep([523, 659], .18, vol);
  // környezeti zaj: nagyon halk, lassan hullámzó szél (egyetlen forrás, szűrt zaj)
  let amb = null;
  function ambience() {
    try {
      const a = audio(); if (a.state === 'suspended') a.resume();
      if (!amb) {
        if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
        src.buffer = noiseBuf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = .4; g.gain.value = 0;
        lfo.frequency.value = .07; lg.gain.value = 140; lfo.connect(lg).connect(f.frequency);
        src.connect(f).connect(g).connect(a.destination); src.start(); lfo.start();
        amb = { src, g, lfo };
      }
      amb.g.gain.setTargetAtTime(muted ? 0 : night ? .006 : .009, a.currentTime, .8);
    } catch { }
  }
  const distVol = (x3, z3, base) => base * Math.max(0, 1 - Math.hypot(x3 - P.x * S, z3 - P.y * S) / 120);

  // ---------- hálózat ----------
  const net = api.lobby(me, {
    onState(s) {
      if (!s || s.id === me.id) return;
      let r = remotes.get(s.id);
      if (!r) { r = { ...s, rx: s.x, ry: s.y, rz: s.z || 0, ra: s.a, walk: 0 }; remotes.set(s.id, r); renderList(); }
      if (s.sh) for (const sh of s.sh) remoteShot(r, sh);
      if (s.hits) for (const h of s.hits) if (h.to === me.id) takeDamage(h.dmg, s.id, h.w, h.kx || 0, h.ky || 0, s.u);
      delete s.sh; delete s.hits;
      const wasDead = r.dead;
      Object.assign(r, s, { seen: performance.now() });
      if (wasDead && !r.dead) { r.rx = r.x; r.ry = r.y; }
      if (!wasDead && r.dead) r.deadAt = performance.now();
      if (scoreOpen) renderScore();
    },
    onEvent(e) {
      if (!e || e.id === me.id) return;
      const r = remotes.get(e.id);
      if (e.k === 'hi') { toast(`🚶 <b>${esc(e.u)}</b> kijött az udvarra.`, 2600); beep([660, 880], .1); sendState(true); }
      if (e.k === 'bye') dropRemote(e.id);
      if (e.k === 'down') {
        addFeed(e.bu || '?', e.u || '?', e.w);
        if (e.by === me.id) { P.kl++; onMyKill(); renderHp(); toast(`🎯 Kiütötted: <b>${esc(e.u)}</b>`, 1800); beep([660, 880], .12, .05); unlock?.('yard3d'); }
        if (r) { if (!r.dead) r.deadAt = performance.now(); r.dead = 1; }
      }
      if (!r) return;
      if (e.k === 'say') { r.say = e.text; r.sayUntil = performance.now() + 6000; beep([700], .1, .03); }
      if (e.k === 'emo') { r.emo = e.e; r.emoUntil = performance.now() + 2000; }
      if (e.k === 'honk') { const d = Math.hypot(r.rx - P.x, r.ry - P.y); if (d < 900) honk(.07 * (1 - d / 900)); r.emo = '📯'; r.emoUntil = performance.now() + 900; }
      if (e.k === 'bonk' && e.to === me.id) takeDamage(25, e.id, 'car', 0, 0, r.u);
    },
    onLeave(id) { dropRemote(id); },
  });
  function dropRemote(id) {
    const r = remotes.get(id); if (!r || r.bot) return;
    if (r.pm) scene.remove(r.pm); if (r.vm) scene.remove(r.vm); r.tag?._box?.remove(); r.tag?.remove();
    remotes.delete(id); renderList();
  }
  function state() {
    const v = P.veh;
    return {
      id: me.id, u: me.username, c: P.color, h: P.hat, x: Math.round(v ? v.x : P.x), y: Math.round(v ? v.y : P.y), z: +P.z.toFixed(1), a: +(v ? v.a : P.a).toFixed(2),
      veh: v ? v.type : null, vc: v ? v.color : null, s: Math.round(v ? Math.hypot(v.vx, v.vy) : P.moving ? 1 : 0), k: 0, br: v?.brake ? 1 : 0, d3: 1,
      p: +pitch.toFixed(2), w: P.w, ai: P.aimT > performance.now() || aiming ? 1 : 0, hp: Math.max(0, Math.round(P.hp)), dead: P.dead ? 1 : 0, kl: P.kl, dt: P.dt,
      mv: v ? 0 : P.sliding ? 1 : P.wr ? (P.wrSide > 0 ? 3 : 2) : P.crouch ? 4 : 0,
    };
  }
  function sendState(force) {
    const s = state(), key = `${s.x},${s.y},${s.z},${s.a},${s.veh},${s.p},${s.w},${s.ai},${s.hp},${s.dead},${s.mv}`, now = performance.now();
    const pend = pendingShots.length || pendingHits.length;
    if (force || (pend && now - sendT > 110) || (key !== lastSent && now - sendT > 125) || now - sendT > 1500) {
      if (pendingShots.length) s.sh = pendingShots.splice(0, 12);
      if (pendingHits.length) {
        const m = new Map();
        for (const h of pendingHits.splice(0)) { const o = m.get(h.to); if (o) { o.dmg += h.dmg; o.kx += h.kx; o.ky += h.ky; } else m.set(h.to, { ...h }); }
        s.hits = [...m.values()].map(h => ({ ...h, dmg: Math.round(h.dmg), kx: Math.round(h.kx), ky: Math.round(h.ky) }));
      }
      net.state(s); lastSent = key; sendT = now;
    }
  }
  net.event({ id: me.id, k: 'hi', u: me.username }); sendState(true);
  setTimeout(() => sendState(true), 600);
  const beat = setInterval(() => sendState(false), 1000);

  // demóban két „kolléga”, akik vissza is lőnek (gyengén)
  const bots = api.mode === 'demo' ? [
    { id: 'bot-bela', u: 'kovacs.bela', c: '#b7791f', h: '#ffffff', x: 1300, y: 1050 },
    { id: 'bot-anna', u: 'szabo.anna', c: '#c05621', h: '#f6c945', x: 2250, y: 1300 },
  ] : [];
  for (const b of bots) remotes.set(b.id, { ...b, a: 0, z: 0, rz: 0, rx: b.x, ry: b.y, ra: 0, seen: Infinity, bot: true, d3: 1, hp: 100, dead: 0, kl: 0, dt: 0, w: 1, tx: 0, ty: 0, wait: 0, shootT: 3 + Math.random() * 3 });
  const BOT_LINES = ['Fedezékbe! 😅', 'Kávé? ☕', 'Nem ér hátulról!', 'Ne parkolj a rakodóra!', 'Ki dobta el a csavarkulcsot?'];

  // ---------- irányítás ----------
  const chatForm = $('#lobChat'), chatIn = chatForm.querySelector('input');
  function onKey(e) {
    if (!G) return;
    if (intro > .4 && e.type === 'keydown' && e.key !== 'F8') intro = .4;
    e.stopPropagation();
    if (!chatForm.hidden) { if (e.key === 'Escape') { chatForm.hidden = true; chatIn.blur(); e.preventDefault(); } return; }
    const k = e.key.toLowerCase();
    if (k === 'tab') { e.preventDefault(); scoreOpen = e.type === 'keydown'; renderScore(); return; }
    if (e.type === 'keyup') { keys.delete(k); return; }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat && !['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' ', 'shift', 'c'].includes(k)) return;
    keys.add(k);
    if (k === 'f8' && isAdmin) { e.preventDefault(); cheatOpen = !cheatOpen; if (cheatOpen && locked) document.exitPointerLock(); renderCheat(); return; }
    if (cheatOpen && /^[0-9]$/.test(k)) { toggleCheat(CHEATS[(+k + 9) % 10][0]); return; }
    if (cheatOpen && k === 'escape') { cheatOpen = false; renderCheat(); return; }
    if (setOpen && k === 'escape') { toggleSettings(false); return; }
    if (k === 'escape') { if (locked) document.exitPointerLock(); else if (performance.now() - unlockT > 400) close(); }
    else if (k === 'e') interact();
    else if (k === 'h' && P.veh) doHonk();
    else if (k === 'r') reload();
    else if (k === 't' || k === 'enter') { e.preventDefault(); if (locked) document.exitPointerLock(); chatForm.hidden = false; chatIn.value = ''; setTimeout(() => chatIn.focus(), 0); }
    else if ('12345'.includes(k) && k.length === 1) selectWeapon(+k - 1);
    else if ('6789'.includes(k) && k.length === 1) { const em = ['👋', '😂', '❤️', '🔥'][+k - 6]; P.emo = em; P.emoUntil = performance.now() + 2000; net.event({ id: me.id, k: 'emo', e: em }); }
    else if (k === 'n') { night = !night; applyTime(); toast(night ? '🌙 Éjszakai műszak' : '☀️ Nappal', 1500); }
    else if (k === 'm') { muted = !muted; if (amb) ambience(); toast(muted ? '🔇 Hang kikapcsolva' : '🔊 Hang bekapcsolva', 1500); }
    else if (k === 'p') { SET.retro = !SET.retro; saveSet(); resize(); toast(SET.retro ? '👾 Retró pixeles mód' : '🖥️ Éles mód', 1500); }
    else if (k === 'b') { SET.cam = SET.cam === 'fps' ? 'tps' : SET.cam === 'tps' ? 'far' : 'fps'; saveSet(); toast({ fps: '👁️ Belső nézet', tps: '🎥 Váll fölötti nézet', far: '🎥 Távoli nézet' }[SET.cam], 1300); }
    else if (k === 'f') inspect();
    else if (k === 'o') toggleSettings();
    else if (k === 'f3') { e.preventDefault(); SET.perf = !SET.perf; saveSet(); $('#l3Perf').hidden = !SET.perf; }
    else if (k === 'q') dash();
    else if (k === 'g') startOvertime();
    else if (k === 'k') { snowing = !snowing; snow.visible = snowing; for (const c of snowCaps) c.visible = snowing; toast(snowing ? '❄️ Havazik' : '☀️ Elállt a hó', 1400); }
    else if (k === 'v') shoulder = -shoulder;
    else if (k === '[' || k === ']') { sens = clamp(+(sens * (k === ']' ? 1.15 : 1 / 1.15)).toFixed(2), .2, 4); localStorage.setItem('apex3d-sens', sens); toast(`🖱️ Érzékenység: ${sens}`, 1200); }
    else if (k === 'f1' || k === '?') { e.preventDefault(); $('#lobHelp').classList.toggle('off'); }
  }
  // ---------- beállítások menü ----------
  let setOpen = false; const aaAtStart = GFX.aa;
  function toggleSettings(v = !setOpen) {
    setOpen = v; $('#l3Set').hidden = !v; root.classList.toggle('l3-paused', v);
    if (v && locked) document.exitPointerLock();
    if (v) renderSettings();
  }
  function renderSettings() {
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, t]) => `<button data-${key}="${v}" class="${SET[key === 'q' ? 'q' : 'cam'] === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const tog = (k, t, on) => `<label class="tog"><span>${t}</span><button data-t="${k}" class="${on ? 'on' : ''}" aria-pressed="${on}"><i></i></button></label>`;
    $('#l3Set').innerHTML = `<div class="box">
      <h3>Beállítások <small>szünet</small></h3>
      <section><h4>Grafika</h4>${seg('q', [['low', 'Alacsony'], ['medium', 'Közepes'], ['high', 'Magas']])}
        <p class="hint">${{ low: 'Gyengébb gépekre: árnyék nélkül, kisebb felbontással.', medium: 'Kiegyensúlyozott: a legtöbb asztali gépen 60 FPS.', high: 'Élesebb kép, lágyabb árnyékok, messzebb látás.' }[SET.q]}${GFX.aa !== aaAtStart ? ' Az élsimítás a következő megnyitáskor változik.' : ''}</p>
        ${tog('adaptive', 'Adaptív felbontás (a 60 FPS megtartásáért)', SET.adaptive)}
        ${tog('retro', 'Retró pixeles mód', SET.retro)}
        ${tog('perf', 'FPS-mérő (F3)', SET.perf)}</section>
      <section><h4>Nézet</h4>${seg('cam', [['fps', 'Belső'], ['tps', 'Váll fölött'], ['far', 'Távoli']])}
        <label class="rng"><span>Látószög <b>${SET.fov}°</b></span><input type="range" min="65" max="100" step="1" value="${SET.fov}" data-r="fov"></label>
        <label class="rng"><span>Egérérzékenység <b>${sens.toFixed(2)}</b></span><input type="range" min="0.2" max="4" step="0.05" value="${sens}" data-r="sens"></label></section>
      <section><h4>Hang</h4>${tog('sound', 'Hangok', !muted)}</section>
      <button class="go" data-go="1">Vissza a játékba</button></div>`;
  }
  $('#l3Gear').onclick = () => toggleSettings();
  $('#l3Set').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) { if (e.target === $('#l3Set')) toggleSettings(false); return; }
    beep([700], .05, .008);
    if (b.dataset.q) { SET.q = b.dataset.q; saveSet(); applyGfx(); }
    else if (b.dataset.cam) { SET.cam = b.dataset.cam; saveSet(); }
    else if (b.dataset.t === 'sound') { muted = !muted; if (amb) ambience(); }
    else if (b.dataset.t) { SET[b.dataset.t] = !SET[b.dataset.t]; saveSet(); if (b.dataset.t === 'retro' || b.dataset.t === 'adaptive') { dynScale = 1; resize(); } $('#l3Perf').hidden = !SET.perf; }
    else if (b.dataset.go) { toggleSettings(false); cv.requestPointerLock?.(); return; }
    renderSettings();
  });
  $('#l3Set').addEventListener('input', e => {
    const r = e.target.dataset.r; if (!r) return;
    if (r === 'fov') SET.fov = +e.target.value; else { sens = +e.target.value; localStorage.setItem('apex3d-sens', sens); }
    saveSet(); e.target.previousElementSibling.querySelector('b').textContent = r === 'fov' ? SET.fov + '°' : sens.toFixed(2);
  });
  $('#l3Perf').hidden = !SET.perf;
  function doHonk() { honk(); net.event({ id: me.id, k: 'honk' }); P.emo = '📯'; P.emoUntil = performance.now() + 900; }
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  const clearKeys = () => { keys.clear(); firing = false; aiming = false; }; addEventListener('blur', clearKeys);
  chatForm.addEventListener('submit', e => {
    e.preventDefault(); const t = chatIn.value.trim(); chatForm.hidden = true; chatIn.blur();
    if (!t) return; P.say = t; P.sayUntil = performance.now() + 6000; net.event({ id: me.id, k: 'say', text: t });
  });
  $('#lobX').onclick = close;
  $('#l3Cheat').addEventListener('click', e => { const k = e.target.closest('[data-ch]')?.dataset.ch; if (k) toggleCheat(k); });
  $('#lobSw').onclick = () => { close(); setTimeout(() => onSwitch?.(), 420); };

  // egér: befogás, nézelődés, lövés, célzás
  const onLockChange = () => { const was = locked; locked = document.pointerLockElement === cv; if (was && !locked) unlockT = performance.now(); if (!locked) { firing = false; aiming = false; } $('#l3Lock').hidden = locked || isTouch || setOpen;
    if (was && !locked && chatForm.hidden && !cheatOpen && !setOpen && G) toggleSettings(true); };
  document.addEventListener('pointerlockchange', onLockChange);
  let drag = null;
  cv.addEventListener('mousedown', e => {
    if (intro > .4) intro = .4;
    ambience();
    if (isTouch) return;
    if (!locked) { cv.requestPointerLock?.(); drag = { x: e.clientX, y: e.clientY }; return; }
    if (e.button === 0) firing = true;
    if (e.button === 2) aiming = true;
  });
  const onMouseUp = e => { if (e.button === 0) firing = false; if (e.button === 2) aiming = false; drag = null; };
  const onMouseMove = e => {
    let dx = 0, dy = 0;
    if (locked) { dx = e.movementX; dy = e.movementY; }
    else if (drag) { dx = e.clientX - drag.x; dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; }
    else return;
    const z = aiming ? .55 : 1;
    lookDX += dx; lookDY += dy;
    yaw += dx * .0024 * sens * z; pitch = clamp(pitch - dy * .0024 * sens * z, -1.1, .9); lastMouse = performance.now();
  };
  document.addEventListener('mouseup', onMouseUp); document.addEventListener('mousemove', onMouseMove);
  root.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  $('#l3Lock').onclick = () => cv.requestPointerLock?.();

  // érintés: bal bot mozgás, jobb fél nézés, gombok
  const touch = $('#lobTouch'), stick = touch.querySelector('.stick'), knob = stick.firstElementChild;
  if (isTouch) { touch.classList.add('on'); $('#l3Lock').hidden = true; }
  const moveStick = t => {
    const r = stick.getBoundingClientRect(), dx = t.clientX - r.left - r.width / 2, dy = t.clientY - r.top - r.height / 2, d = Math.min(1, Math.hypot(dx, dy) / 50) || 0, a = Math.atan2(dy, dx);
    touchVec = { x: Math.cos(a) * d, y: Math.sin(a) * d }; knob.style.transform = `translate(${touchVec.x * 34}px,${touchVec.y * 34}px)`;
  };
  stick.addEventListener('touchstart', e => { e.preventDefault(); moveStick(e.targetTouches[0]); }, { passive: false });
  stick.addEventListener('touchmove', e => { e.preventDefault(); moveStick(e.targetTouches[0]); }, { passive: false });
  stick.addEventListener('touchend', () => { touchVec = null; knob.style.transform = ''; });
  let look = null;
  cv.addEventListener('touchstart', e => { const t = e.changedTouches[0]; if (t.clientX > innerWidth * .4) look = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: true });
  cv.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (look && t.identifier === look.id) { yaw += (t.clientX - look.x) * .005; pitch = clamp(pitch - (t.clientY - look.y) * .005, -1.1, .9); look.x = t.clientX; look.y = t.clientY; lastMouse = performance.now(); } }, { passive: true });
  cv.addEventListener('touchend', () => { look = null; });
  const btns = touch.querySelector('.btns');
  btns.addEventListener('touchstart', e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; e.preventDefault();
    if (k === 'fire') firing = true; if (k === 'jump') keys.add(' '); if (k === 'slide') keys.add('c'); if (k === 'e') interact(); if (k === 'next') cycleWeapon(1); if (k === 'reload') reload();
    if (k === 't') { chatForm.hidden = false; chatIn.focus(); }
  }, { passive: false });
  btns.addEventListener('touchend', e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k === 'fire') firing = false; if (k === 'jump') keys.delete(' '); if (k === 'slide') keys.delete('c'); });

  // ---------- fegyverek ----------
  function selectWeapon(i) {
    if (!P.ammo[WEAPONS[i].id].has || P.w === i) return;
    P.w = i; P.reloadUntil = 0; P.cool = Math.max(P.cool, .25); if (!fpsOn) beep([440], .08, .02); vm.setWeapon(WEAPONS[i].id); renderSlots();
  }
  function cycleWeapon(dir) {
    for (let k = 1; k <= WEAPONS.length; k++) { const i = ((P.w + dir * k) % WEAPONS.length + WEAPONS.length) % WEAPONS.length; if (P.ammo[WEAPONS[i].id].has) { selectWeapon(i); return; } }
  }
  function reload() {
    const w = WEAPONS[P.w], a = P.ammo[w.id];
    if (w.melee || P.reloadUntil || a.mag >= w.mag || a.res <= 0) return;
    P.reloadUntil = performance.now() + w.reload * 1000; if (!fpsOn) beep([330, 392], .1, .02); vm.reload(w.reload); renderSlots();
  }
  function inspect() {
    if (P.dead || P.veh || P.reloadUntil || !fpsOn) return;
    vm.inspect();
  }
  function muzzlePos() {
    if (fpsOn) {
      // belső nézetben a lövés a szemmagasságból indul (a fegyver jobb-alsó részéhez közel)
      const f = camForward(), r = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
      return camera.position.clone().addScaledVector(f, .55).addScaledVector(r, .16).add(new THREE.Vector3(0, -.13, 0));
    }
    const f = { x: Math.cos(P.a), z: Math.sin(P.a) }, r = { x: -f.z, z: f.x };
    return new THREE.Vector3(P.x * S + f.x * 1.1 + r.x * .45, P.z + 1.72, P.y * S + f.z * 1.1 + r.z * .45);
  }
  function camForward() { return new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)); }
  function targets() {
    const out = [];
    for (const r of remotes.values()) {
      if (!r.d3 || r.dead) continue;
      if (r.veh) out.push({ id: r.id, r: 1.6, x: r.rx * S, z: r.ry * S, y0: 0, y1: 2.4, ref: r, veh: true });
      else out.push({ id: r.id, r: .6, x: r.rx * S, z: r.ry * S, y0: r.rz || 0, y1: (r.rz || 0) + 2.75, ref: r });
    }
    for (const rb of robots) { const big = rb.kind === 'big'; out.push({ id: rb.id, r: big ? .95 : .65, x: rb.x * S, z: rb.y * S, y0: big ? 1.1 : 0, y1: big ? 4.3 : 2.9, ref: rb, robot: true }); }
    return out;
  }
  function castRay(o, d, maxT, skipId) {
    let best = { t: maxT, type: 'none' };
    if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < best.t) best = { t, type: 'ground' }; }
    for (const b of WORLD_BOXES) { const t = rayBox(o, d, b, best.t); if (t < best.t) best = { t, type: 'world' }; }
    for (const b of barrels) if (b.alive) { const t = rayCyl(o, d, b.x * S, b.y * S, .6, 0, 1.5, best.t); if (t < best.t) best = { t, type: 'barrel', ref: b }; }
    for (const v of vehicles) if (v !== P.veh) { const t = rayCyl(o, d, v.x * S, v.y * S, VT[v.type].L * S * .42, v.z, v.z + 1.8, best.t); if (t < best.t) best = { t, type: 'veh', ref: v }; }
    for (const tg of targets()) if (tg.id !== skipId) { const t = rayCyl(o, d, tg.x, tg.z, tg.r, tg.y0, tg.y1, best.t); if (t < best.t) best = { t, type: 'player', ref: tg }; }
    best.point = o.clone().addScaledVector(d, best.t);
    return best;
  }
  function damageTarget(tg, dmg, w, from, point) {
    let d = dmg * (CH.oneshot ? 10 : 1), crit = false;
    if (!tg.veh && point && point.y > tg.y0 + 2.15 && w !== 'rocket' && w !== 'barrel') { d *= 1.5; crit = true; }
    if (tg.veh) d *= .5;
    hitMarker(crit);
    const kx = tg.x - from.x, kz = tg.z - from.z, kl = Math.hypot(kx, kz) || 1, push = w === 'rocket' || w === 'barrel' ? 220 : w === 'shotgun' ? 25 : 8;
    dmgNumber(point || new THREE.Vector3(tg.x, tg.y1, tg.z), Math.round(d), crit);
    const r = tg.ref;
    if (r.bot) botDamage(r, d, w, kx / kl * push, kz / kl * push);
    else if (tg.robot) robotDamage(r, d, w, kx / kl * push, kz / kl * push);
    else pendingHits.push({ to: r.id, dmg: d, w, kx: kx / kl * push, ky: kz / kl * push });
  }
  function dash() {
    const now = performance.now(); if (P.dead || P.veh || (P.dashT || 0) > now) return;
    const inp = input(); let f = inp.f, s = inp.s; if (!f && !s) f = 1;
    const fx = Math.cos(yaw), fy = Math.sin(yaw), l = Math.hypot(f, s);
    P.kvx += (fx * f - fy * s) / l * 430; P.kvy += (fy * f + fx * s) / l * 430; P.dashT = now + 1000; P.invUntil = Math.max(P.invUntil, now + 180);
    puff(800, .14, .02); shake = Math.max(shake, .25);
    for (let i = 0; i < 10; i++) spawn({ x: P.x * S, y: .3 + Math.random() * 1.6, z: P.y * S, vx: (Math.random() - .5) * 3, vy: .6, vz: (Math.random() - .5) * 3, life: .5, size: .35, grow: 1, color: 0xdfe6ee, op: .6 });
  }
  // ===== TÚLÓRA: helyi robothullámok (csak nálad látszanak) =====
  function buildRobot(kind) {
    const g = new THREE.Group(), legs = [], arms = [];
    const col = kind === 'gun' ? 0x56657a : kind === 'big' ? 0x8a5a3a : 0x9aa3ab, dark = 0x2b3038;
    for (const z of [-.25, .25]) { const l = box(.3, .9, .3, dark); l.geometry.translate(0, -.45, 0); l.position.set(0, .9, z); g.add(l); legs.push(l); }
    const body = box(.7, 1, .95, col); body.position.y = 1.4; g.add(body);
    const plate = box(.72, .3, .5, 0xf2c230); plate.position.y = 1.5; g.add(plate);
    for (const z of [-.6, .6]) { const a = box(.25, .85, .25, col); a.geometry.translate(0, -.38, 0); a.position.set(0, 1.8, z); g.add(a); arms.push(a); }
    if (kind === 'gun') { const gn = box(.7, .16, .16, 0x111111); gn.position.set(.35, -.75, 0); arms[1].add(gn); }
    const head = box(.6, .5, .6, col); head.position.y = 2.15; g.add(head);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(.06, .12, .46), eyeMat); visor.position.set(.31, 2.18, 0); g.add(visor);
    const ant = box(.05, .45, .05, dark); ant.position.set(0, 2.6, 0); g.add(ant);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, .14), eyeMat); tip.position.set(0, 2.85, 0); g.add(tip);
    g.userData = { legs, arms, eyeMat, sc: kind === 'big' ? 1.5 : 1 };
    return g;
  }
  function renderOt() {
    const el = $('#l3Ot'); el.hidden = !ot; if (!ot) return;
    el.innerHTML = `🤖 TÚLÓRA · <b>${ot.wave}.</b> hullám · ${robots.length} robot · <b>${ot.kills}</b> kiütve <small>G: kilépés</small>`;
  }
  function startOvertime() {
    if (ot) { endOvertime('Lefújtad a túlórát.'); return; }
    if (P.dead) return;
    ot = { wave: 0, kills: 0, next: performance.now() + 2200 };
    for (const w of WEAPONS) { const a = P.ammo[w.id]; if (!a.has && w.id !== 'rocket') { a.has = true; a.mag = w.mag || 0; a.res = w.start || 0; } }
    P.hp = 100; renderSlots();
    banner('🤖 TÚLÓRA', 'Robotok törtek ki a gyárból! Bírd ki minél tovább.'); renderOt();
  }
  function endOvertime(msg) {
    if (!ot) return;
    for (const rb of robots) scene.remove(rb.m); robots.length = 0;
    banner('TÚLÓRA VÉGE', `${msg} · ${ot.wave}. hullám · ${ot.kills} robot`);
    const best = +(localStorage.getItem('apex3d-ot') || 0); if (ot.kills > best) localStorage.setItem('apex3d-ot', ot.kills);
    const kills = ot.kills; ot = null; renderOt();
    if (kills > best) toast(`🏆 Új túlóra-rekord: <b>${kills}</b> robot!`, 3500);
  }
  function spawnWave() {
    ot.wave++; const n = 2 + ot.wave * 2;
    for (let i = 0; i < n; i++) {
      let sx, sy, tries = 0;
      do { [sx, sy] = SPAWNS[Math.floor(Math.random() * SPAWNS.length)]; sx += (Math.random() - .5) * 140; sy += (Math.random() - .5) * 140; }
      while ((Math.hypot(sx - P.x, sy - P.y) < 380 || hit(sx, sy, 12)) && ++tries < 60);
      const kind = ot.wave >= 3 && i % 5 === 4 ? 'big' : i % 3 === 2 ? 'gun' : 'melee';
      const hp = (kind === 'big' ? 170 : kind === 'gun' ? 40 : 45) + ot.wave * 8, m = buildRobot(kind);
      m.position.set(sx * S, 0, sy * S); m.scale.setScalar(.01); scene.add(m);
      robots.push({ id: 'rb' + Math.random().toString(36).slice(2), kind, x: sx, y: sy, a: 0, hp, max: hp, m, walk: 0, atk: 1.5 + Math.random() * 1.5, hitT: 0, born: performance.now(), punch: 0 });
      for (let k = 0; k < 8; k++) spawn({ x: sx * S, y: Math.random() * 3, z: sy * S, vx: (Math.random() - .5) * 4, vy: 2, vz: (Math.random() - .5) * 4, life: .6, size: .2, color: 0x7fd8ff });
    }
    banner(`${ot.wave}. HULLÁM`, `${n} robot közeledik`); beep([392, 523], .12, .04); renderOt();
  }
  function robotStep(rb, dt, now) {
    const dx = P.x - rb.x, dy = P.y - rb.y, d = Math.hypot(dx, dy) || 1;
    rb.a = angLerp(rb.a, Math.atan2(dy, dx), Math.min(1, dt * 6)); rb.punch = Math.max(0, rb.punch - dt);
    if (now - rb.born < 600) return;
    const spd = (rb.kind === 'big' ? 55 : rb.kind === 'gun' ? 65 : 92) + ot.wave * 4, keep = rb.kind === 'gun' ? 170 : rb.kind === 'big' ? 30 : 22;
    if (!P.dead && d > keep) {
      const ux = dx / d, uy = dy / d, mx = ux * spd * dt, my = uy * spd * dt; let moved = false;
      if (!hit(rb.x + mx, rb.y, 10)) { rb.x += mx; moved = true; }
      if (!hit(rb.x, rb.y + my, 10)) { rb.y += my; moved = true; }
      if (!moved) { const s2 = rb.side || (rb.side = Math.random() < .5 ? 1 : -1), px = -uy * spd * dt * s2, py = ux * spd * dt * s2; if (!hit(rb.x + px, rb.y + py, 10)) { rb.x += px; rb.y += py; } else rb.side = -s2; }
      rb.walk += dt * 10;
    }
    for (const o of robots) if (o !== rb) { const ox = rb.x - o.x, oy = rb.y - o.y, od = Math.hypot(ox, oy); if (od > 0 && od < 16) { const nx = rb.x + ox / od * (16 - od) * .5, ny = rb.y + oy / od * (16 - od) * .5; if (!hit(nx, ny, 10)) { rb.x = nx; rb.y = ny; } } }
    rb.atk -= dt;
    if (P.dead || P.veh || rb.atk > 0) return;
    if (rb.kind !== 'gun') {
      if (d < (rb.kind === 'big' ? 42 : 30) && P.z < 2) {
        rb.atk = rb.kind === 'big' ? 1.7 : 1; rb.punch = .25; const big = rb.kind === 'big';
        takeDamage(big ? 22 : 9, rb.id, 'robot', dx / d * (big ? 320 : 90), dy / d * (big ? 320 : 90), '🤖 robot'); puff(300, .1, .02); if (big) shake = Math.max(shake, .6);
      }
    } else if (d < 330) {
      rb.atk = 1.8 + Math.random() * 1.2;
      const o = new THREE.Vector3(rb.x * S + Math.cos(rb.a) * .8, 1.25, rb.y * S + Math.sin(rb.a) * .8), tgt = new THREE.Vector3(P.x * S, P.z + 1.4, P.y * S), dv = tgt.clone().sub(o), len = dv.length(); dv.normalize();
      for (const wb of WORLD_BOXES) if (rayBox(o, dv, wb, len) < len) return;
      const miss = Math.random() > .4, e = miss ? tgt.clone().add(new THREE.Vector3((Math.random() - .5) * 3, Math.random() * 2, (Math.random() - .5) * 3)) : tgt;
      muzzle(o); tracer(o, e, 0xff4a4a); puff(1100, .1, distVol(o.x, o.z, .02));
      if (!miss) takeDamage(6, rb.id, 'robot', 0, 0, '🤖 robot');
    }
  }
  function robotDamage(rb, d, w, kx = 0, ky = 0) {
    if (rb.hp <= 0) return;
    rb.hp -= d; rb.hitT = performance.now() + 120; rb.x += kx * .03; rb.y += ky * .03;
    if (rb.hp > 0) return;
    const p = new THREE.Vector3(rb.x * S, 1.4, rb.y * S);
    boomLight.position.copy(p); boomLight.intensity = 60;
    for (let i = 0; i < 18; i++) spawn({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - .5) * 12, vy: Math.random() * 9, vz: (Math.random() - .5) * 12, grav: 20, drag: .4, life: .9, size: .18 + Math.random() * .2, color: [0x9aa3ab, 0xf2c230, 0xff2a2a, 0x2b3038][i % 4] });
    for (let i = 0; i < 6; i++) spawn({ x: p.x, y: p.y, z: p.z, vy: 2, vx: (Math.random() - .5) * 2, vz: (Math.random() - .5) * 2, life: 1.2, size: .8, grow: 1.6, color: 0x555555, op: .6 });
    puff(350, .3, .03);
    scene.remove(rb.m); robots.splice(robots.indexOf(rb), 1);
    ot.kills++; onMyKill(); addFeed(me.username, '🤖 robot', w);
    const rw = WEAPONS[P.w], ra = P.ammo[rw.id];
    if (Math.random() < .3 && !rw.melee && ra.res !== Infinity) { ra.res += rw.mag; toast(`📦 Lőszer: +${rw.mag}`, 1000); renderSlots(); }
    else if (Math.random() < .2 && P.hp < 100) { P.hp = Math.min(100, P.hp + 20); renderHp(); toast('🔧 +20 életerő', 1000); }
    if (!robots.length) { ot.next = performance.now() + 4500; banner('HULLÁM TELJESÍTVE ✔', 'A következő 4 mp múlva…'); P.hp = Math.min(100, P.hp + 25); renderHp(); }
    renderOt();
  }
  function visibleHead(tg) {
    const o = camera.position, h = new THREE.Vector3(tg.x, tg.veh ? 1.6 : tg.y0 + 2.3, tg.z), d = h.clone().sub(o), len = d.length(); d.normalize();
    for (const b of WORLD_BOXES) if (rayBox(o, d, b, len) < len - .5) return null;
    return { h, d, len };
  }
  function aimAssist(dt) {
    const f = camForward(); let best = null, bs = .55;
    for (const tg of targets()) { const v = visibleHead(tg); if (!v || v.len > 220) continue; const sc = 1 - v.d.dot(f); if (sc < bs) { bs = sc; best = v; } }
    if (!best) return;
    const ty = Math.atan2(best.d.z, best.d.x), tp = Math.asin(clamp(best.d.y, -1, 1));
    yaw = angLerp(yaw, ty, Math.min(1, dt * 25)); pitch = lerp(pitch, tp, Math.min(1, dt * 25));
  }
  function triggerCheck() {
    if (P.veh || P.dead || WEAPONS[P.w].melee) return false;
    const h = castRay(camera.position.clone(), camForward(), 220, null);
    return h.type === 'player';
  }
  function fire(now) {
    const w = WEAPONS[P.w], a = P.ammo[w.id];
    if (P.cool > 0 || P.reloadUntil || P.veh || P.dead) return;
    if (!w.melee && a.mag <= 0) { if (a.res > 0) reload(); else { P.cool = .3; beep([300], .06, .02); if (!w.auto) firing = false; } return; }
    P.cool = w.rate * (CH.rapid ? .33 : 1); P.aimT = now + 1200; P.a = yaw;
    if (w.melee) { P.swing = .3; vm.swing(); setTimeout(meleeHit, 110); puff(500, .1, .02); if (!w.auto) firing = false; return; }
    if (!CH.ammo) a.mag--; renderSlots();
    const cf = camForward(), aimHit = castRay(camera.position.clone(), cf, 300, null);
    const mz = muzzlePos(); P.recoil = 1;
    const mzVis = fpsOn ? vm.muzzleWorld(camera, new THREE.Vector3()) : mz; muzzle(mzVis); vm.fire(1); camKick += w.kick * (aiming ? 6 : 10);
    if (!w.rocket) { const rx = -Math.sin(P.a), rz = Math.cos(P.a); for (let i = 0; i < (w.pellets ? 1 : 1); i++) spawn({ x: mz.x - Math.cos(P.a) * .6, y: mz.y, z: mz.z - Math.sin(P.a) * .6, vx: rx * 3 + (Math.random() - .5), vy: 3 + Math.random() * 2, vz: rz * 3 + (Math.random() - .5), grav: 22, drag: .3, life: 1.1, size: .09, color: w.pellets ? 0xc0392b : 0xd9a63a }); }
    shake = Math.max(shake, w.kick * 8); pitch = clamp(pitch + w.kick * (aiming ? .5 : 1), -1.1, .9);
    puff(w.snd, w.rocket ? .3 : .12, .03);
    const base = aimHit.point.clone().sub(mz).normalize();
    const spr = w.spread * (aiming ? .45 : 1) * (1 + P.bloom) * (P.onGround ? 1 : 2) * (P.moving ? 1.4 : 1);
    P.bloom = Math.min(2, P.bloom + (w.auto ? .25 : .5));
    if (w.rocket) {
      spawnRocket(mz, base, true, me.id);
      pendingShots.push({ w: 'rocket', o: [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1)], d: [+base.x.toFixed(3), +base.y.toFixed(3), +base.z.toFixed(3)] });
      firing = false; if (a.mag <= 0) setTimeout(reload, 300); return;
    }
    for (let i = 0; i < (w.pellets || 1); i++) {
      const d = base.clone().add(new THREE.Vector3((Math.random() - .5) * 2 * spr, (Math.random() - .5) * 2 * spr, (Math.random() - .5) * 2 * spr)).normalize();
      const h = castRay(mz, d, 250, null);
      tracer(mzVis, h.point); if (h.type !== 'none') sparks(h.point, h.type === 'player' ? 0xff5050 : 0xffd27a, h.type === 'player' ? 3 : 4);
      if (h.type === 'player') damageTarget(h.ref, w.dmg, w.id, mz, h.point);
      else if (h.type === 'barrel') damageBarrel(h.ref, w.dmg, true);
      else if (h.type === 'veh') damageVehicle(h.ref, w.dmg * .3, true);
      if (CH.boom && h.type !== 'none' && i < 2) explode(h.point, 3.5, 40, true);
      if (pendingShots.length < 12) pendingShots.push({ w: w.id, o: [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1)], e: [+h.point.x.toFixed(1), +h.point.y.toFixed(1), +h.point.z.toFixed(1)] });
    }
    if (!w.auto) firing = false;
    if (a.mag <= 0 && a.res > 0) setTimeout(reload, 250);
  }
  function meleeHit() {
    const f = { x: Math.cos(P.a), z: Math.sin(P.a) }, me3 = new THREE.Vector3(P.x * S, P.z + 1.5, P.y * S);
    for (const tg of targets()) {
      const dx = tg.x - me3.x, dz = tg.z - me3.z, d = Math.hypot(dx, dz);
      if (d < 2.9 && (dx * f.x + dz * f.z) / (d || 1) > .45 && Math.abs((tg.y0 + 1) - me3.y) < 2) {
        const p = new THREE.Vector3(tg.x, tg.y0 + 1.6, tg.z); damageTarget(tg, WEAPONS[0].dmg, 'wrench', me3, p); sparks(p, 0xff5050, 4); puff(300, .12, .03); return;
      }
    }
    for (const b of barrels) if (b.alive && Math.hypot(b.x - P.x, b.y - P.y) < 32) { damageBarrel(b, 10, true); return; }
    for (const v of vehicles) if (Math.hypot(v.x - P.x, v.y - P.y) < VT[v.type].L * .5 + 20) { damageVehicle(v, 5, true); sparks(new THREE.Vector3(v.x * S, 1, v.y * S)); puff(400, .1, .02); return; }
  }
  function remoteShot(r, sh) {
    const o = new THREE.Vector3(...sh.o), vol = distVol(o.x, o.z, .025);
    r.aimLocal = performance.now() + 800;
    if (sh.w === 'rocket') { spawnRocket(o, new THREE.Vector3(...sh.d), false, r.id); puff(420, .3, vol); muzzle(o); return; }
    const e = new THREE.Vector3(...sh.e); muzzle(o); tracer(o, e); sparks(e, 0xffd27a, 3);
    puff(WEAPONS[WI[sh.w]]?.snd || 1200, .1, vol);
  }
  function explode(p, radius, dmg, mine, w = 'rocket') {
    boomLight.position.set(p.x, p.y + 1.5, p.z); boomLight.intensity = 120;
    for (let i = 0; i < 22; i++) spawn({ x: p.x, y: p.y + .5, z: p.z, vx: (Math.random() - .5) * 18, vy: Math.random() * 10, vz: (Math.random() - .5) * 18, grav: 8, drag: 3, life: .45 + Math.random() * .3, size: .6 + Math.random() * .6, grow: -.6, color: [0xffd27a, 0xff8a30, 0xff5a20][i % 3] });
    for (let i = 0; i < 12; i++) spawn({ x: p.x + (Math.random() - .5) * 2, y: p.y + .5, z: p.z + (Math.random() - .5) * 2, vx: (Math.random() - .5) * 4, vy: 3 + Math.random() * 4, vz: (Math.random() - .5) * 4, life: 1.4 + Math.random(), size: 1, grow: 2.2, color: 0x555555, op: .7, drag: 1 });
    for (let i = 0; i < 8; i++) spawn({ x: p.x, y: p.y + .3, z: p.z, vx: (Math.random() - .5) * 16, vy: 6 + Math.random() * 8, vz: (Math.random() - .5) * 16, grav: 24, drag: .2, life: 1.2, size: .2, color: 0x333333 });
    const d = Math.hypot(p.x - P.x * S, p.z - P.y * S);
    shake = Math.max(shake, Math.max(0, 1.6 - d / 30));
    puff(260, .7, distVol(p.x, p.z, .045));
    for (const b of barrels) if (b.alive && Math.hypot(b.x * S - p.x, b.y * S - p.z) < radius) setTimeout(() => damageBarrel(b, 99, mine), 90);
    for (const v of vehicles) {
      const vd = Math.hypot(v.x * S - p.x, v.y * S - p.z); if (vd > radius + 1) continue;
      const k = 1 - vd / (radius + 1);
      if (v !== P.veh) { v.vx += (v.x * S - p.x) / (vd || 1) * 300 * k; v.vy += (v.y * S - p.z) / (vd || 1) * 300 * k; v.vz = 6 * k; }
      damageVehicle(v, 70 * k, mine);
    }
    if (!mine) return;
    for (const tg of targets()) {
      const td = Math.hypot(tg.x - p.x, tg.z - p.z, (tg.y0 + 1) - p.y); if (td > radius) continue;
      damageTarget(tg, dmg * (1 - td / radius * .7), w, p, new THREE.Vector3(tg.x, tg.y1, tg.z));
    }
    const sd = Math.hypot(P.x * S - p.x, P.y * S - p.z, P.z + 1 - p.y);
    if (sd < radius && !P.dead) {
      const k = 1 - sd / radius, dx = P.x * S - p.x, dz = P.y * S - p.z, l = Math.hypot(dx, dz) || 1;
      P.kvx += dx / l * 260 * k; P.kvy += dz / l * 260 * k; P.vz = Math.max(P.vz, 11 * k); P.onGround = false;
      takeDamage(dmg * .5 * k, me.id, w, 0, 0, me.username);
    }
  }
  function damageBarrel(b, dmg, mine) {
    if (!b.alive) return; b.hp -= dmg; sparks(new THREE.Vector3(b.x * S, 1, b.y * S), 0xffd27a, 3);
    if (b.hp <= 0) { b.alive = false; b.m.visible = false; b.t = 30; explode(new THREE.Vector3(b.x * S, .8, b.y * S), 7.5, 75, mine, 'barrel'); }
  }
  function damageVehicle(v, dmg, mine) {
    if (v.wreck) return; v.hp -= dmg;
    if (v.hp <= 0) {
      v.wreck = true; v.wreckT = 25; scene.remove(v.mesh); v.mesh = buildVehicle(v.type, v.color, true); scene.add(v.mesh);
      if (P.veh === v) { exitVehicle(); takeDamage(55, me.id, 'car', 0, 0, me.username); }
      setTimeout(() => explode(new THREE.Vector3(v.x * S, 1, v.y * S), 6, 60, mine, 'rocket'), 50);
    }
  }
  function takeDamage(dmg, by, w, kx, ky, byName) {
    if (P.dead || P.invUntil > performance.now() || dmg <= 0 || CH.god) return;
    P.hp -= dmg; vig = Math.min(1, vig + dmg / 40); P.kvx += kx; P.kvy += ky;
    beep([300], .1, .03);
    if (P.hp <= 0) die(by, w, byName);
    renderHp();
  }
  function die(by, w, byName) {
    P.dead = true; P.deadAt = performance.now(); streak = 0; if (ot) setTimeout(() => ot && endOvertime('Kiütöttek!'), 700); P.hp = 0; P.dt++; P.respawnAt = performance.now() + 3500; firing = false;
    if (P.veh) exitVehicle();
    const bu = by === me.id ? me.username : byName || remotes.get(by)?.u || '?';
    addFeed(bu, me.username, w);
    net.event({ id: me.id, k: 'down', u: me.username, by, bu, w });
    const rb = remotes.get(by); if (rb?.bot) rb.kl++;
    sendState(true);
  }
  function respawn() {
    const [sx, sy] = SPAWNS[Math.floor(Math.random() * SPAWNS.length)], [x, y] = freeSpot(sx, sy, 12);
    Object.assign(P, { x, y, z: 0, vz: 0, kvx: 0, kvy: 0, vx: 0, vy: 0, sliding: false, wr: null, hops: 0, crouch: false, hp: 100, dead: false, invUntil: performance.now() + 2000, w: 1, reloadUntil: 0, cool: 0, ammo: freshAmmo(), onGround: true });
    renderSlots(); sendState(true);
  }
  function botDamage(b, d, w, kx = 0, ky = 0) {
    if (b.dead) return; b.hp -= d; b.hitT = performance.now() + 150; b.x += kx * .05; b.y += ky * .05;
    if (b.hp <= 0) { b.dead = 1; b.deadAt = performance.now(); onMyKill(); b.hp = 0; b.dt++; P.kl++; renderHp(); b.respawnAt = performance.now() + 4000; addFeed(me.username, b.u, w); toast(`🎯 Kiütötted: <b>${esc(b.u)}</b>`, 1800); beep([660, 880], .12, .05); unlock?.('yard3d'); }
  }

  // ---------- interakció ----------
  function nearestVeh() { let best = null, bd = 55; for (const v of vehicles) { if (v.wreck) continue; const d = Math.hypot(v.x - P.x, v.y - P.y); if (d < bd) { bd = d; best = v; } } return best; }
  function exitVehicle() {
    const v = P.veh; if (!v) return;
    const side = { x: -Math.sin(v.a), y: Math.cos(v.a) };
    v.taken = false;
    for (const s of [-1, 1, -2, 2]) { const nx = v.x + side.x * s * (VT[v.type].Wd + 8), ny = v.y + side.y * s * (VT[v.type].Wd + 8); if (!hit(nx, ny, 9, v)) { P.x = nx; P.y = ny; break; } }
    v.driver = false; v.brake = false; P.a = v.a; P.veh = null; P.mesh.visible = true; beep([392, 330], .1, .03); sendState(true);
  }
  function interact() {
    if (P.dead) return;
    if (P.veh) { exitVehicle(); return; }
    if (Math.hypot(P.x - KIOSK.x, P.y - KIOSK.y) < 60) {
      P.boostUntil = performance.now() + 15000; P.hp = Math.min(100, P.hp + 15); renderHp(); P.emo = '☕'; P.emoUntil = performance.now() + 2000;
      net.event({ id: me.id, k: 'emo', e: '☕' }); chime([660, 880, 1100]); toast('☕ Dupla eszpresszó! +15 életerő és 15 másodpercig gyorsabb vagy.', 3000); return;
    }
    if (Math.hypot(P.x - BOARD.x, P.y - BOARD.y) < 50) { toast('📋 <b>Hirdetőtábla:</b> A piros hordók robbanékonyak. · A csavarkulcs is fegyver. · Kiütés után 3 mp múlva újra munkába állsz.', 7000); return; }
    const v = nearestVeh();
    if (v) { Object.assign(P, { vx: 0, vy: 0, z: 0, vz: 0, onGround: true, sliding: false, wr: null, hops: 0, crouch: false }); P.veh = v; v.taken = true; v.driver = true; P.mesh.visible = false; firing = false; aiming = false; beep([330, 392], .1, .03); sendState(true); }
  }
  function promptText() {
    if (P.dead) return '';
    if (P.veh) return `<kbd>E</kbd> kiszállás · <kbd>H</kbd> duda · <kbd>Space</kbd> kézifék`;
    if (Math.hypot(P.x - KIOSK.x, P.y - KIOSK.y) < 60) return `<kbd>E</kbd> kávé ☕ (+15 életerő)`;
    if (Math.hypot(P.x - BOARD.x, P.y - BOARD.y) < 50) return `<kbd>E</kbd> hirdetőtábla elolvasása`;
    const v = nearestVeh(); return v ? `<kbd>E</kbd> beszállás: ${VT[v.type].name}` : '';
  }

  // ---------- frissítés ----------
  function input() {
    let s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    if (touchVec) { s = touchVec.x; f = -touchVec.y; }
    return { f, s, sprint: keys.has('shift'), jump: keys.has(' '), crouch: keys.has('c') };
  }
  function drive(v, inp, dt, boost) {
    const T = VT[v.type], fv = { x: Math.cos(v.a), y: Math.sin(v.a) };
    let fwd = v.vx * fv.x + v.vy * fv.y, lat = -v.vx * fv.y + v.vy * fv.x;
    const thr = inp.f;
    if (thr > 0) fwd += T.acc * boost * thr * dt;
    else if (thr < 0) fwd -= (fwd > 5 ? T.acc * 1.8 : T.acc * .7) * -thr * dt;
    else fwd *= 1 - 1.1 * dt;
    v.brake = thr < 0 && fwd > 5 || inp.brake;
    fwd = clamp(fwd, -T.max * .4, T.max * (boost > 1 ? 1.2 : 1));
    v.steer = lerp(v.steer || 0, inp.s, Math.min(1, dt * 8));
    v.a += v.steer * T.turn * dt * clamp(fwd / 110, -1, 1);
    lat *= Math.max(0, 1 - (inp.brake ? 1.1 : T.grip) * dt);
    if (inp.brake) fwd *= 1 - 1.4 * dt;
    const n = { x: Math.cos(v.a), y: Math.sin(v.a) };
    v.vx = n.x * fwd - n.y * lat; v.vy = n.y * fwd + n.x * lat;
    const r = T.L * .4, nx = v.x + v.vx * dt, ny = v.y + v.vy * dt;
    if (!hit(nx, ny, r, v)) { v.x = nx; v.y = ny; }
    else {
      const sp = Math.hypot(v.vx, v.vy);
      if (!hit(nx, v.y, r, v)) { v.x = nx; v.vy *= -.3; } else if (!hit(v.x, ny, r, v)) { v.y = ny; v.vx *= -.3; } else { v.vx *= -.35; v.vy *= -.35; }
      if (sp > 90 && v === P.veh) { shake = Math.min(1.2, sp / 250); puff(300, .15, .02); if (sp > 220) damageVehicle(v, sp / 25, true); }
    }
    const rear = { x: v.x - n.x * T.L * .35, y: v.y - n.y * T.L * .35 }, side = { x: -n.y * T.Wd * .4, y: n.x * T.Wd * .4 };
    if (Math.abs(lat) > 55 || (inp.brake && Math.abs(fwd) > 70)) {
      if (v.lastRear) for (const s of [1, -1]) addSkid((v.lastRear.x + side.x * s) * S, (v.lastRear.y + side.y * s) * S, (rear.x + side.x * s) * S, (rear.y + side.y * s) * S);
      v.lastRear = rear;
      if (Math.random() < .5) spawn({ x: rear.x * S, y: .3, z: rear.y * S, vy: 1, life: .8, size: .5, grow: 1.8, color: 0xdddddd, op: .5 });
    } else v.lastRear = null;
  }
  function botStep(b, dt, now) {
    if (b.dead) { if (now > b.respawnAt) { const [sx, sy] = SPAWNS[Math.floor(Math.random() * SPAWNS.length)]; [b.x, b.y] = freeSpot(sx, sy, 12); b.rx = b.x; b.ry = b.y; b.hp = 100; b.dead = 0; } return; }
    b.shootT -= dt;
    const dme = Math.hypot(P.x - b.x, P.y - b.y);
    if (!P.dead && !P.veh && dme < 320 && b.shootT < 0) {
      b.shootT = 1.4 + Math.random() * 1.6;
      const o = new THREE.Vector3(b.x * S, 1.7, b.y * S), tgt = new THREE.Vector3(P.x * S, P.z + 1.4, P.y * S), d = tgt.clone().sub(o), len = d.length(); d.normalize();
      let blocked = false; for (const wb of WORLD_BOXES) if (rayBox(o, d, wb, len) < len) { blocked = true; break; }
      if (!blocked) {
        b.a = Math.atan2(P.y - b.y, P.x - b.x); b.aimLocal = now + 900; b.wait = .6;
        const miss = Math.random() > .3, e = miss ? tgt.clone().add(new THREE.Vector3((Math.random() - .5) * 3, Math.random() * 2, (Math.random() - .5) * 3)) : tgt;
        muzzle(o); tracer(o, e); puff(1300, .1, distVol(o.x, o.z, .025));
        if (!miss) takeDamage(7, b.id, 'pistol', 0, 0, b.u);
      }
    }
    if (b.wait > 0) { b.wait -= dt; b.s = 0; return; }
    if (!b.tx || Math.hypot(b.tx - b.x, b.ty - b.y) < 10) {
      let tries = 0; do { b.tx = 200 + Math.random() * (W - 400); b.ty = 600 + Math.random() * 1000; } while (hit(b.tx, b.ty, 12) && ++tries < 30);
      b.wait = .5 + Math.random() * 2;
      if (Math.random() < .3) { b.say = BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)]; b.sayUntil = now + 4000; }
      return;
    }
    const a = Math.atan2(b.ty - b.y, b.tx - b.x), dx = Math.cos(a) * 100 * dt, dy = Math.sin(a) * 100 * dt;
    if (!hit(b.x + dx, b.y, 9)) b.x += dx; else b.tx = 0;
    if (!hit(b.x, b.y + dy, 9)) b.y += dy; else b.tx = 0;
    b.a = a; b.s = 1;
  }
  // ===== MOZGÁS: lendület, csúszás, bunnyhop, falfutás, falugrás =====
  // Quake-szerű gyorsulás: a sebességet nem felülírjuk, hanem a kívánt irányba toljuk.
  function accelerate(wx, wy, wishSpeed, accel, dt, cap = Infinity) {
    const cur = P.vx * wx + P.vy * wy, add = Math.min(wishSpeed, cap) - cur;
    if (add <= 0) return;
    const a = Math.min(accel * wishSpeed * dt, add); P.vx += wx * a; P.vy += wy * a;
  }
  function friction(f, dt) {
    const sp = Math.hypot(P.vx, P.vy); if (sp < .5) { P.vx = P.vy = 0; return; }
    const drop = Math.max(sp, 60) * f * dt, k = Math.max(0, sp - drop) / sp; P.vx *= k; P.vy *= k;
  }
  // a legközelebbi elég magas fal a játékos mellett → a fal normálisa (a faltól kifelé)
  function wallNear(x, y, minH) {
    let best = null, bd = 9 + 7;
    for (const s of WALLS) {
      if (s.h3 < minH) continue;
      const cx = clamp(x, s.x, s.x + s.w), cy = clamp(y, s.y, s.y + s.h), d = Math.hypot(x - cx, y - cy);
      if (d > 0 && d < bd) { bd = d; best = { nx: (x - cx) / d, ny: (y - cy) / d }; }
    }
    return best;
  }
  function endWallrun(now) { if (P.wr) { P.wrLast = P.wr; P.wrLastT = now; } P.wr = null; }
  function moveOnFoot(inp, len, aimingNow, boost, dt, now) {
    const cheat = CH.speed ? 1.8 : 1;
    // lökések (dash, robbanás, találat) a sebességbe kerülnek
    P.vx += P.kvx; P.vy += P.kvy; P.kvx = P.kvy = 0;
    let wx = 0, wy = 0;
    if (P.moving) {
      const fx = Math.cos(yaw), fy = Math.sin(yaw), k = 1 / (len || 1);
      wx = (fx * inp.f - fy * inp.s) * k; wy = (fy * inp.f + fx * inp.s) * k;
    }
    const jumpPress = inp.jump && !P.jumpWas, crouchPress = inp.crouch && !P.crouchWas;
    P.jumpWas = inp.jump; P.crouchWas = inp.crouch;
    let hs = Math.hypot(P.vx, P.vy);
    P.crouch = inp.crouch && P.onGround && !P.sliding;
    const wish = (P.crouch ? 60 : inp.sprint && !aiming && inp.f > 0 ? 190 : aiming ? 80 : 120) * boost * cheat;
    const jumpV = CH.moon ? 24 : 9.5;

    // --- csúszás indítása: futás közben C, vagy földet érve nyomva tartott C ---
    const justLanded = P.onGround && (P.landFresh || now - P.landAt < 80);
    if (P.onGround && !P.sliding && inp.crouch && (crouchPress || justLanded) && hs > 140 && now > P.slideCd) {
      const nsp = Math.min(hs + 75, Math.max(hs, 330 * cheat));
      P.vx *= nsp / hs; P.vy *= nsp / hs; hs = nsp;
      P.sliding = true; P.slideUntil = now + 950; P.crouch = false;
      puff(260, .32, .022); shake = Math.max(shake, .12);
    }

    if (P.onGround) {
      if (inp.jump) {
        // --- ugrás / bunnyhop: aki rögtön földet éréskor újra ugrik, nem veszít a lendületéből ---
        const chain = (P.landFresh || now - P.landAt < 140) && hs > 150;
        P.hops = chain ? P.hops + 1 : 0;
        if (chain) { const nsp = Math.min(hs * 1.045, Math.max(hs, 380 * cheat)); P.vx *= nsp / hs; P.vy *= nsp / hs; }
        if (P.sliding) { P.sliding = false; P.slideCd = now + 450; }
        P.vz = jumpV; P.onGround = false; puff(chain ? 560 + Math.min(P.hops, 8) * 40 : 500, .08, .012);
      } else if (P.sliding) {
        friction(.75, dt); accelerate(wx, wy, 40, 4, dt);
        hs = Math.hypot(P.vx, P.vy);
        if (Math.random() < .5) spawn({ x: P.x * S, y: .15, z: P.y * S, vx: -P.vx * S * .2, vy: .8, vz: -P.vy * S * .2, life: .5, size: .3, grow: 1, color: 0xd8d0bc, op: .55 });
        if (!inp.crouch || hs < 70 || now > P.slideUntil) { P.sliding = false; P.slideCd = now + 450; }
      } else {
        friction(8, dt); accelerate(wx, wy, wish, 11, dt);
        if (now - P.landAt > 300) P.hops = 0;
      }
    } else if (P.wr) {
      // --- falfutás ---
      const n = wallNear(P.x, P.y, P.z + .8);
      const tx = -P.wr.ny, ty = P.wr.nx, along = P.vx * tx + P.vy * ty;
      if (jumpPress) {
        // falugrás: elrugaszkodás a faltól, a lendület megmarad
        const w0 = P.wr;
        P.vx += w0.nx * 230 + wx * 40; P.vy += w0.ny * 230 + wy * 40;
        P.vz = jumpV * 1.02; endWallrun(now); puff(720, .1, .02); shake = Math.max(shake, .15);
        for (let i = 0; i < 8; i++) spawn({ x: (P.x - w0.nx * 9) * S, y: P.z + 1, z: (P.y - w0.ny * 9) * S, vx: (Math.random() - .5) * 3, vy: 1, vz: (Math.random() - .5) * 3, life: .4, size: .25, grow: .8, color: 0xdfe6ee, op: .6 });
      } else if (!n || n.nx * P.wr.nx + n.ny * P.wr.ny < .9 || inp.f <= 0 || Math.abs(along) < 90 || now > P.wrUntil) {
        endWallrun(now);
      } else {
        // a falra merőleges sebességet elvesszük, a fal mentén tartjuk a tempót
        const dir = Math.sign(along), sp = Math.max(Math.abs(along), 200 * cheat);
        P.vx = tx * dir * sp - P.wr.nx * 20; P.vy = ty * dir * sp - P.wr.ny * 20;
        if (!aimingNow) P.a = angLerp(P.a, Math.atan2(ty * dir, tx * dir), Math.min(1, dt * 12));
        P.vz = Math.max(P.vz - GRAV * .14 * dt, -1.5);
        if (P.vz > 0) P.vz *= Math.max(0, 1 - 3 * dt);
        if (Math.random() < .3) spawn({ x: (P.x - P.wr.nx * 9) * S, y: P.z + .4, z: (P.y - P.wr.ny * 9) * S, vy: .5, life: .4, size: .2, grow: .6, color: 0xdfe6ee, op: .5 });
      }
    } else {
      // --- levegő: kis irányítás, A/D + egérrel gyorsítható (strafe-jump) ---
      accelerate(wx, wy, wish, 10, dt, 24);
      // --- falfutás indítása ---
      const n = P.z > .5 && inp.f > 0 && hs > 120 ? wallNear(P.x, P.y, P.z + 1.2) : null;
      if (n) {
        const into = (P.vx * n.nx + P.vy * n.ny) / hs;
        const same = P.wrLast && now - P.wrLastT < 900 && n.nx * P.wrLast.nx + n.ny * P.wrLast.ny > .9;
        const tang = Math.abs(-P.vx * n.ny + P.vy * n.nx);
        if (into < .3 && tang > 110 && !same) {
          P.wr = n; P.wrUntil = now + 1600; P.vz = Math.max(P.vz, 2.5);
          const right = { x: -Math.sin(yaw), y: Math.cos(yaw) };
          P.wrSide = -(n.nx * right.x + n.ny * right.y) > 0 ? 1 : -1;
          puff(640, .1, .016);
        }
      }
    }

    P.landFresh = false;
    // vízszintes mozgás és ütközés
    const dx = P.vx * dt, dy = P.vy * dt;
    if (!hit(P.x + dx, P.y, 9)) P.x += dx; else P.vx = 0;
    if (!hit(P.x, P.y + dy, 9)) P.y += dy; else P.vy = 0;
    hs = Math.hypot(P.vx, P.vy);
    // függőleges mozgás
    if (!P.onGround) {
      if (!P.wr) P.vz -= GRAV * (CH.moon ? .35 : 1) * dt;
      P.z += P.vz * dt;
      if (P.z <= 0) {
        P.landV = -P.vz; P.z = 0; P.vz = 0; P.onGround = true; P.landAt = now; P.landFresh = true; endWallrun(now); P.wrLast = null;
        if (!inp.jump && !inp.crouch && hs > 230) puff(300, .08, .012);
      }
    }
    // animáció, irány
    if (P.moving || hs > 20) P.walk += dt * (P.sliding ? 0 : P.wr ? 16 : inp.sprint ? 14 : 10) * boost;
    if (P.moving && !aimingNow && !P.wr && !P.sliding) P.a = angLerp(P.a, Math.atan2(wy, wx), Math.min(1, dt * 12));
    if (aimingNow) P.a = angLerp(P.a, yaw, Math.min(1, dt * 20));
    if (P.onGround && !P.sliding && inp.sprint && P.moving && Math.random() < .15) spawn({ x: P.x * S, y: .2, z: P.y * S, vy: .6, life: .5, size: .25, grow: .8, color: 0xc8c0a8, op: .5 });
  }
  function update(dt, now) {
    const inp = input(), boost = P.boostUntil > now ? 1.4 : 1;
    P.recoil = Math.max(0, (P.recoil || 0) - dt * 7);
    P.cool = Math.max(0, P.cool - dt); P.bloom = Math.max(0, P.bloom - dt * 2.5); P.swing = Math.max(0, P.swing - dt);
    if (P.reloadUntil && now > P.reloadUntil) {
      const w = WEAPONS[P.w], a = P.ammo[w.id], take = Math.min(w.mag - a.mag, a.res);
      a.mag += take; if (a.res !== Infinity) a.res -= take; P.reloadUntil = 0; renderSlots();
    }
    if (P.dead) { if (now > P.respawnAt) respawn(); }
    else if (P.veh) drive(P.veh, { f: inp.f, s: inp.s, brake: inp.jump }, dt, boost * (CH.speed ? 1.8 : 1));
    else {
      const len = Math.hypot(inp.f, inp.s);
      P.moving = len > .1;
      const aimingNow = aiming || P.aimT > now;
      moveOnFoot(inp, len, aimingNow, boost, dt, now);
      if (CH.aim && (aiming || firing)) aimAssist(dt);
      if (CH.trigger && chatForm.hidden && !cheatOpen && triggerCheck()) fire(now);
      if (firing && chatForm.hidden) fire(now);
    }
    // parkoló járművek (lökés után gurulnak), roncsok
    for (const v of vehicles) {
      if (v !== P.veh && Math.hypot(v.vx, v.vy) > 2) drive(v, { f: 0, s: 0, brake: true }, dt, 1);
      if (v.vz || v.z > 0) { v.vz -= GRAV * dt; v.z = Math.max(0, v.z + v.vz * dt); if (v.z === 0) v.vz = 0; }
      if (v.wreck) {
        v.wreckT -= dt; if (Math.random() < .25) spawn({ x: v.x * S, y: 1.5, z: v.y * S, vx: .5, vy: 2, life: 1.6, size: .8, grow: 1.5, color: 0x333333, op: .6, drag: .5 });
        if (v.wreckT <= 0 && !v.taken && Math.hypot(v.home.x - P.x, v.home.y - P.y) > 40) { v.wreck = false; v.hp = 100; Object.assign(v, v.home, { vx: 0, vy: 0, z: 0, vz: 0 }); scene.remove(v.mesh); v.mesh = buildVehicle(v.type, v.color); scene.add(v.mesh); }
      } else if (v.hp < 40 && Math.random() < .12) spawn({ x: v.x * S, y: 1.4, z: v.y * S, vy: 1.5, life: 1.2, size: .5, grow: 1, color: 0x777777, op: .5 });
    }
    for (const b of barrels) if (!b.alive) { b.t -= dt; if (b.t <= 0 && Math.hypot(b.x - P.x, b.y - P.y) > 30) { b.alive = true; b.hp = 20; b.m.visible = true; } }
    // felvehető tárgyak
    for (const p of pickups) {
      if (!p.ready) { p.t -= dt; if (p.t <= 0) { p.ready = true; p.g.visible = true; } continue; }
      if (P.dead || P.veh || Math.hypot(p.x - P.x, p.y - P.y) > 32) continue;
      if (p.kind === 'health') { if (P.hp >= 100) continue; P.hp = Math.min(100, P.hp + 50); renderHp(); toast('➕ Elsősegély: +50 életerő', 1500); }
      else {
        const w = WEAPONS[WI[p.kind]], a = P.ammo[p.kind], first = !a.has;
        a.has = true; if (first) { a.mag = w.mag; a.res = w.start - w.mag; selectWeapon(WI[p.kind]); } else a.res += w.start;
        toast(`${w.icon} ${first ? 'Felvetted' : 'Lőszer'}: <b>${w.name}</b>`, 1500); renderSlots();
      }
      beep([523, 784], .12, .04); p.ready = false; p.g.visible = false; p.t = p.kind === 'rocket' ? 30 : 20;
    }
    // rakéták
    if (ot) { if (!robots.length && now > ot.next && !P.dead) spawnWave(); for (const rb of [...robots]) robotStep(rb, dt, now); }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const rk = rockets[i]; rk.age += dt; rk.life -= dt;
      const step = rk.vel.length() * dt, dir = rk.vel.clone().normalize();
      const h = castRay(rk.pos, dir, step, rk.owner);
      if (h.type !== 'none' || rk.life <= 0) { explode(h.type !== 'none' ? h.point : rk.pos, 7, 95, rk.mine); scene.remove(rk.m); rockets.splice(i, 1); continue; }
      rk.pos.addScaledVector(dir, step); rk.m.position.copy(rk.pos); rk.m.lookAt(tmpV.copy(rk.pos).add(dir));
      spawn({ x: rk.pos.x, y: rk.pos.y, z: rk.pos.z, life: .6, size: .35, grow: 1.4, color: 0xcccccc, op: .6, drag: 2 });
      if (Math.random() < .6) spawn({ x: rk.pos.x, y: rk.pos.y, z: rk.pos.z, life: .1, size: .3, color: 0xffa040 });
    }
    // távoli játékosok
    for (const [id, r] of remotes) {
      if (r.bot) botStep(r, dt, now);
      if (!r.bot && now - r.seen > 6000) { dropRemote(id); continue; }
      const k = Math.min(1, dt * 10), dist = Math.hypot(r.x - r.rx, r.y - r.ry);
      if (dist > 400) { r.rx = r.x; r.ry = r.y; }
      r.rx = lerp(r.rx, r.x, k); r.ry = lerp(r.ry, r.y, k); r.rz = lerp(r.rz || 0, r.z || 0, k); r.ra = angLerp(r.ra, r.a, k);
      if (!r.veh && (dist > .5 || r.s)) r.walk = (r.walk || 0) + dt * 10;
      // elgázolás: 3D-seknek sebzés, 2D-seknek csak csillagok
      if (P.veh && !r.veh && !r.dead && Math.hypot(P.veh.vx, P.veh.vy) > 90 && Math.hypot(r.rx - P.veh.x, r.ry - P.veh.y) < VT[P.veh.type].L * .5 + 8 && (r.bonkT || 0) < now) {
        r.bonkT = now + 1500; puff(300, .15, .03);
        const sp = Math.hypot(P.veh.vx, P.veh.vy);
        if (r.bot) botDamage(r, sp / 5, 'car');
        else if (r.d3) pendingHits.push({ to: id, dmg: sp / 5, w: 'car', kx: P.veh.vx * .6, ky: P.veh.vy * .6 });
        else net.event({ id: me.id, k: 'bonk', to: id });
      }
    }
    // galambok
    for (const p of pigeons) {
      const b = p.userData, d = Math.hypot(b.x - P.x, b.y - P.y);
      if (!b.fly && d < 80) { b.fly = .001; b.a = Math.atan2(b.y - P.y, b.x - P.x) + (Math.random() - .5); }
      if (b.fly) { b.x += Math.cos(b.a) * 260 * dt; b.y += Math.sin(b.a) * 260 * dt; b.fly += dt; if (b.fly > 3.5) { b.fly = 0; b.x = 820 + Math.random() * 260; b.y = 520 + Math.random() * 120; } }
      else { b.t -= dt; if (b.t < 0) { b.t = 1 + Math.random() * 3; b.a = Math.random() * TAU; } if (b.t > 2) { b.x += Math.cos(b.a) * 12 * dt; b.y += Math.sin(b.a) * 12 * dt; } }
    }
    for (const t of tracers) if (t.life > 0) { t.life -= dt; t.m.material.opacity = Math.max(0, t.life / .07); if (t.life <= 0) t.m.visible = false; }
    flash.intensity = Math.max(0, flash.intensity - dt * 400); boomLight.intensity = Math.max(0, boomLight.intensity - dt * 300);
    stepParts(dt);
    shake = Math.max(0, shake - dt * 3); vig = Math.max(0, vig - dt * .8); hitFlash = Math.max(0, hitFlash - dt);
    sendState(false);
  }

  // ---------- jelenet frissítése ----------
  function placePerson(m, x, y, z, a, walk, t, o = {}) {
    const u = m.userData;
    m.position.set(x * S, z, y * S); m.rotation.order = 'YXZ';
    // mozgási póz: 1 csúszás, 2/3 falfutás (bal/jobb fal), 4 guggolás
    u.mvLean = lerp(u.mvLean || 0, o.mv === 1 ? .95 : 0, .25);
    u.mvRoll = lerp(u.mvRoll || 0, o.mv === 3 ? .38 : o.mv === 2 ? -.38 : 0, .2);
    u.mvLow = lerp(u.mvLow || 0, o.mv === 4 ? 1 : 0, .25);
    m.rotation.set(u.mvRoll, -a, u.mvLean);
    m.scale.y = 1 - u.mvLow * .28;
    if (o.dead) {
      const k = clamp((t * 1000 - (o.deadAt || 0)) / 450, 0, 1), e = 1 - (1 - k) * (1 - k);
      m.rotation.z = Math.PI / 2 * .95 * e; m.position.y = z * (1 - e) + Math.sin(k * Math.PI) * .9 + .35 * e; m.visible = true; return;
    }
    const run = o.mv === 2 || o.mv === 3, air = o.air && !run;
    const sw = Math.sin(walk || 0) * (air ? .2 : .7);
    u.legs[0].rotation.z = air ? .5 : sw; u.legs[1].rotation.z = air ? -.3 : -sw;
    if (o.mv === 1) { u.legs[0].rotation.z = 1.25; u.legs[1].rotation.z = .85; }
    m.position.y = z + (air || o.mv === 1 ? 0 : Math.abs(Math.sin(walk || 0)) * .08) + u.mvLean * .12;
    const gunId = o.w >= 0 ? WEAPONS[o.w]?.id : ''; setGun(m, gunId);
    const p = o.pitch || 0;
    if (!gunId) { u.arms[0].rotation.set(0, 0, -sw * .8); u.arms[1].rotation.set(0, 0, sw * .8); }
    else if (gunId === 'wrench') {
      u.arms[0].rotation.set(0, 0, -sw * .8);
      u.arms[1].rotation.set(0, 0, o.swing > 0 ? (Math.PI * .9 - (.3 - o.swing) * 10) : (o.aim ? 1.3 : sw * .8 + .2));
    } else if (o.aim) {
      u.arms[1].rotation.set(0, 0, Math.PI / 2 + p);
      u.arms[0].rotation.set(-.55, 0, Math.PI / 2 + p - .05);
    } else { u.arms[1].rotation.set(0, 0, .8); u.arms[0].rotation.set(-.4, 0, .5 - sw * .2); }
    if (o.recoil) { u.arms[1].rotation.z += o.recoil * .35; u.arms[0].rotation.z += o.recoil * .25; }
    u.head.rotation.z = o.aim ? p * .6 : 0;
    u.body3.rotation.z = o.aim ? p * .15 : 0;
    // állva légzés, súlyáthelyezés, körbenézés; mozgás közben enyhe előredőlés
    u.seed ??= Math.random() * 6;
    const movingNow = Math.abs((walk || 0) - (u.lastWalk ?? walk ?? 0)) > 1e-4; u.lastWalk = walk || 0;
    u.moveK = lerp(u.moveK || 0, movingNow ? 1 : 0, .12);
    const idleK = (1 - u.moveK) * (o.air ? 0 : 1);
    u.body3.position.y = Math.sin(t * 1.8 + u.seed) * .018 * idleK;
    u.body3.rotation.x = Math.sin(t * .45 + u.seed) * .035 * idleK;
    if (!o.aim) u.head.rotation.y = Math.sin(t * .37 + u.seed) * .3 * idleK;
    u.body3.rotation.z -= .1 * u.moveK * (o.mv === 1 ? 0 : 1);
    if (!gunId && idleK > .5) { u.arms[0].rotation.x = Math.sin(t * 1.1 + u.seed) * .05; u.arms[1].rotation.x = -Math.sin(t * 1.1 + u.seed) * .05; }
    m.visible = !(o.blink && Math.floor(t * 10) % 2);
  }
  function placeVehicle(m, x, y, z, a, sp, steer, dt) {
    m.position.set(x * S, z || 0, y * S); m.rotation.set(0, -a, 0);
    const u = m.userData; u.spin = (u.spin || 0) + sp * S * dt / .38;
    for (const w of u.wheels) { w.m.rotation.set(Math.PI / 2, -u.spin, 0); if (w.front) w.piv.rotation.y = -(steer || 0) * .45; }
  }
  function ensureRemote(r) {
    if (r.veh) {
      const key = r.veh + (r.vc || '');
      if (!r.vm || r.vmKey !== key) { if (r.vm) scene.remove(r.vm); r.vm = buildVehicle(r.veh, r.vc); r.vmKey = key; scene.add(r.vm); }
      if (r.pm) r.pm.visible = false; r.vm.visible = true;
    } else {
      if (!r.pm) { r.pm = buildPerson(r.c || '#888', r.h || '#f6c945'); scene.add(r.pm); }
      r.pm.visible = true; if (r.vm) r.vm.visible = false;
    }
    if (!r.tag) { r.tag = document.createElement('div'); r.tag.className = 'l3-tag'; r.tag.innerHTML = '<div class="b" hidden></div><span class="e"></span><i></i><u><s></s></u>'; tagsEl.appendChild(r.tag); }
  }
  P.tag = document.createElement('div'); P.tag.className = 'l3-tag me'; P.tag.innerHTML = '<div class="b" hidden></div><span class="e"></span><i></i>'; tagsEl.appendChild(P.tag);
  const v3 = new THREE.Vector3();
  function project(x, y, z) {
    v3.set(x, y, z).project(camera);
    if (v3.z > 1 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.2) return null;
    return { x: (v3.x + 1) / 2 * cw, y: (1 - v3.y) / 2 * ch, d: camera.position.distanceTo(tmpV2.set(x, y, z)) };
  }
  function placeTag(el, x, y, z, o, now) {
    const pr = project(x, y, z), vis = pr && (pr.d < 140 || (CH.esp && o.esp));
    el.style.display = vis ? '' : 'none'; if (!vis) { if (el._box) el._box.style.display = 'none'; return; }
    el.style.transform = `translate(${pr.x}px,${pr.y}px) translate(-50%,-100%) scale(${clamp(20 / pr.d, .7, 1.05)})`;
    el.classList.toggle('esp', !!(CH.esp && o.esp));
    if (o.esp) {
      let bx = el._box; if (!bx) { bx = el._box = document.createElement('div'); bx.className = 'l3-espbox'; tagsEl.appendChild(bx); }
      const foot = CH.esp && !o.dead ? project(x, y - (o.veh ? 3.6 : 3.2), z) : null;
      bx.style.display = foot ? '' : 'none';
      if (foot) { const hgt = Math.max(8, foot.y - pr.y), wd = hgt * (o.veh ? 1.3 : .45); bx.style.cssText = `left:${pr.x - wd / 2}px;top:${pr.y}px;width:${wd}px;height:${hgt}px`; bx.dataset.d = Math.round(pr.d) + ' m'; }
    }
    const i = el.querySelector('i'); if (i.textContent !== o.name) i.textContent = o.name;
    const b = el.querySelector('.b'), sayOn = o.say && o.sayUntil > now;
    if (sayOn) { const txt = wrap(o.say, 26).slice(0, 3).join('\n'); if (b.textContent !== txt) b.textContent = txt; }
    b.hidden = !sayOn;
    const e = el.querySelector('.e'), em = o.dead ? '💫' : (o.emo && o.emoUntil > now ? o.emo : '');
    if (e.textContent !== em) e.textContent = em;
    const hp = el.querySelector('u');
    if (hp) { hp.style.display = o.hp == null || o.dead ? 'none' : ''; if (o.hp != null) { const s = hp.firstChild; s.style.width = clamp(o.hp, 0, 100) + '%'; s.style.background = o.hp > 60 ? '#5be37d' : o.hp > 30 ? '#f2c230' : '#ff5a4f'; } }
  }
  const nums = [];
  function dmgNumber(p, n, crit) {
    const el = document.createElement('div'); el.className = 'l3-num' + (crit ? ' crit' : ''); el.textContent = n; tagsEl.appendChild(el);
    nums.push({ el, p: p.clone(), t: 0, dx: (Math.random() - .5) * 30 });
  }
  function hitMarker(crit) { hitFlash = .18; $('#l3Hit').className = crit ? 'crit' : ''; beep([crit ? 880 : 660], .05, .015); }
  function applyTime() {
    if (night) paintSky(0x050a1f, 0x13234a, 0x0b1430); else paintSky(0x4f9fe0, 0xbfe6f5, 0x9fd3e6);
    fog.color.set(night ? 0x0f1b3a : 0xb4def0);
    hemi.intensity = night ? .35 : 1.5; hemi.color.set(night ? 0x6a7fb5 : 0xdff3ff);
    sun.intensity = night ? .35 : 2.5; sun.color.set(night ? 0x8fa6ff : 0xfff1d6);
    lampMat.emissiveIntensity = night ? 1.2 : 0;
    for (const m of windowMats) m.emissiveIntensity = night ? 1 : 0;
    cloudMat.color.set(night ? 0x2a3555 : 0xffffff);
    stars.visible = night; sunDisk.material.color.set(night ? 0xdfe8ff : 0xfff1c8); sunDisk.scale.setScalar(night ? .55 : 1);
    sunHalo.material.color.set(night ? 0x8fa6ff : 0xffe2a0); sunHalo.material.opacity = night ? .1 : .18;
    snowCapMat.color.set(night ? 0xb8c4e6 : 0xf4f8ff);
    vm?.setLight(night);
  }
  applyTime();
  // lebegő porszemek a játékos körül (nappal, nagyon kevés, egy rajzolási hívás)
  const DUST_N = 140, dustPos = new Float32Array(DUST_N * 3);
  for (let i = 0; i < DUST_N; i++) dustPos.set([(Math.random() - .5) * 40, Math.random() * 8, (Math.random() - .5) * 40], i * 3);
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff4d8, size: .07, transparent: true, opacity: .5, depthWrite: false }));
  dust.frustumCulled = false; scene.add(dust);
  // a választott minőség alkalmazása (futás közben is)
  function applyGfx(first) {
    GFX = GFX_PRESETS[SET.q] || GFX_PRESETS.medium;
    dynScale = 1;
    const wantShadow = GFX.shadow > 0, type = GFX.shadow === 2 ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    const changed = sun.castShadow !== wantShadow || renderer.shadowMap.type !== type || sun.shadow.mapSize.x !== GFX.shadowMap;
    sun.castShadow = wantShadow; renderer.shadowMap.type = type;
    if (sun.shadow.mapSize.x !== GFX.shadowMap) { sun.shadow.mapSize.set(GFX.shadowMap, GFX.shadowMap); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    if (changed && !first) scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    fog.far = GFX.view; fog.near = GFX.view * .28;
    camera.far = Math.max(600, GFX.view * 2.2); camera.updateProjectionMatrix();
    const skyK = Math.min(1, camera.far * .9 / 800); sky.scale.setScalar(skyK); stars.scale.setScalar(skyK); skyFar = 650 * skyK;
    snowGeo.setDrawRange(0, GFX.snow);
    windOn.value = GFX.wind ? 1 : 0; dust.visible = GFX.dust && !night;
    resize();
  }
  let skyFar = 650;
  applyGfx(true);
  const lampSorted = LAMPS.map(l => ({ x: l.x, y: l.y, d: 0 }));
  let lampT = 0, slotTick = -1;
  function sync(now, dt) {
    const t = now / 1000;
    for (const v of vehicles) {
      const sp = Math.hypot(v.vx, v.vy), fwdSign = Math.sign(v.vx * Math.cos(v.a) + v.vy * Math.sin(v.a)) || 1;
      placeVehicle(v.mesh, v.x, v.y, v.z, v.a, sp * fwdSign, v === P.veh ? v.steer : 0, dt);
      v.mesh.userData.tailMat.emissiveIntensity = v.wreck ? 0 : v.brake ? 1.6 : .3;
    }
    if (!P.veh) placePerson(P.mesh, P.x, P.y, P.z, P.a, P.walk, t, { w: P.w, aim: aiming || P.aimT > now, pitch, swing: P.swing, air: !P.onGround, dead: P.dead, deadAt: P.deadAt, recoil: P.recoil, blink: P.invUntil > now, mv: state().mv });
    fpsOn = SET.cam === 'fps' && !P.veh && !P.dead;
    // belső nézetben a saját test az 1-es rétegre kerül: a kamera nem látja, de árnyékot vet
    const wantLayer = fpsOn ? 1 : 0;
    if (wantLayer !== bodyLayer || fpsOn) { P.mesh.traverse(o => o.layers.set(wantLayer)); bodyLayer = wantLayer; }
    P.tag.style.display = fpsOn ? 'none' : '';
    root.classList.toggle('fps', fpsOn);
    const px = P.veh ? P.veh.x : P.x, py = P.veh ? P.veh.y : P.y;
    placeTag(P.tag, px * S, (P.veh ? 3.6 : 3.2) + P.z, py * S, { name: P.u, say: P.say, sayUntil: P.sayUntil, emo: P.emo, emoUntil: P.emoUntil, dead: P.dead }, now);
    for (const r of remotes.values()) {
      ensureRemote(r);
      if (r.veh) placeVehicle(r.vm, r.rx, r.ry, 0, r.ra, r.s || 0, 0, dt);
      else placePerson(r.pm, r.rx, r.ry, r.rz || 0, r.ra, r.walk, t, { w: r.d3 ? r.w ?? 1 : -1, aim: r.ai || r.aimLocal > now, pitch: r.p || 0, air: (r.rz || 0) > .2, dead: !!r.dead, deadAt: r.deadAt, mv: r.mv || 0 });
      if (r.hitT > now && r.pm) r.pm.position.y += .12;
      placeTag(r.tag, r.rx * S, (r.veh ? 3.6 : 3.2) + (r.rz || 0), r.ry * S, { name: r.u + (r.d3 ? '' : ' 🗺️'), say: r.say, sayUntil: r.sayUntil, emo: r.emo, emoUntil: r.emoUntil, dead: !!r.dead, hp: r.d3 ? r.hp ?? 100 : null, esp: true, veh: !!r.veh }, now);
    }
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i]; n.t += dt; const pr = project(n.p.x, n.p.y + n.t * 1.5, n.p.z);
      if (!pr || n.t > .8) { n.el.remove(); nums.splice(i, 1); continue; }
      n.el.style.transform = `translate(${pr.x + n.dx * n.t}px,${pr.y}px) translate(-50%,-50%)`; n.el.style.opacity = 1 - n.t / .8;
    }
    for (const p of pigeons) {
      const b = p.userData; p.position.set(b.x * S, b.fly ? Math.min(14, b.fly * 6) : 0, b.y * S); p.rotation.y = -b.a;
      const fl = b.fly ? Math.sin(t * 40) * .9 : 0; b.wl.rotation.x = fl; b.wr.rotation.x = -fl;
    }
    for (const p of pickups) if (p.ready) { p.g.rotation.y = t * 1.6; p.g.position.y = 1.3 + Math.sin(t * 2.5 + p.x) * .2; }
    for (const s of smoke) {
      const u = s.userData; u.t += dt; if (u.t > 4) u.t -= 4;
      const c = chimneys[u.c] || [0, -50, 0], k = u.t / 4;
      s.position.set(c[0] + Math.sin(u.t * 2 + u.c) * .5 + k * 6, c[1] + k * 12, c[2] + k * 2); s.scale.setScalar(.8 + k * 2.6); s.rotation.set(u.t, u.t * .7, 0); s.material.opacity = .65 * (1 - k);
    }
    for (const rb of robots) {
      const m = rb.m, u = m.userData, k = Math.min(1, (now - rb.born) / 500);
      m.position.set(rb.x * S, rb.hitT > now ? .12 : 0, rb.y * S); m.rotation.set(0, -rb.a, 0); m.scale.setScalar(u.sc * (k < 1 ? 1 - Math.pow(1 - k, 3) : 1));
      const sw = Math.sin(rb.walk) * .6; u.legs[0].rotation.z = sw; u.legs[1].rotation.z = -sw;
      if (rb.kind === 'gun') { u.arms[1].rotation.z = Math.PI / 2; u.arms[0].rotation.z = 1.2; }
      else { u.arms[0].rotation.z = rb.punch > 0 ? Math.PI / 2 : 1 + sw * .3; u.arms[1].rotation.z = rb.punch > 0 ? Math.PI / 2 : 1 - sw * .3; }
      u.eyeMat.color.setHex(rb.hitT > now ? 0xffffff : 0xff2a2a);
    }
    for (const o of ornaments) { const b = o.star ? 1 + Math.sin(t * 4) * .25 : .45 + .55 * (Math.sin(t * 3 + o.ph) > 0 ? 1 : .3); o.o.material.color.copy(o.base).multiplyScalar(b); if (o.star) o.o.rotation.y = t; }
    if (snowing) {
      const pa = snowGeo.attributes.position, arr = pa.array, cx = px * S, cz = py * S;
      if (!snowInit) { for (let i = 0; i < SNOW_N; i++) { arr[i * 3] += cx; arr[i * 3 + 2] += cz; } snowInit = true; }
      for (let i = 0; i < SNOW_N; i++) {
        const j = i * 3; arr[j + 1] -= dt * (2.2 + (i % 7) * .35); arr[j] += Math.sin(t * .8 + i) * dt * .7 + dt * .4; arr[j + 2] += Math.cos(t * .6 + i * 1.3) * dt * .5;
        if (arr[j + 1] < 0) arr[j + 1] += 40;
        if (arr[j] - cx > 45) arr[j] -= 90; else if (arr[j] - cx < -45) arr[j] += 90;
        if (arr[j + 2] - cz > 45) arr[j + 2] -= 90; else if (arr[j + 2] - cz < -45) arr[j + 2] += 90;
      }
      pa.needsUpdate = true;
    }
    for (const c of clouds) { c.position.x += dt * 1.5; if (c.position.x > 420) c.position.x = -160; }
    for (const f of fans) f.rotation.y += dt * 8;
    for (const b of blinks) b.material.emissiveIntensity = Math.sin(t * 3) > 0 ? 1.5 : 0;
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
    // ---- kamera: váll fölötti nézet, falnál közelebb jön ----
    const sp = P.veh ? Math.hypot(P.veh.vx, P.veh.vy) : 0;
    if (P.veh && now - lastMouse > 1200) { yaw = angLerp(yaw, P.veh.a, Math.min(1, dt * 2.5)); pitch = lerp(pitch, -.22, Math.min(1, dt * 2)); }
    const aimNow = aiming && !P.veh && !P.dead;
    const dist = P.veh ? (11 + sp / 40) * (SET.cam === 'far' ? 1.6 : 1) : aimNow ? 3.2 : P.dead ? 9 : (SET.cam === 'far' ? 9 : 6.2);
    camLow = lerp(camLow, !P.veh && (P.sliding || P.crouch) ? 1 : 0, Math.min(1, dt * 12));
    camRoll = lerp(camRoll, !P.veh && P.wr ? -P.wrSide * .12 : 0, Math.min(1, dt * 8));
    const footSp = P.veh || P.dead ? 0 : Math.hypot(P.vx, P.vy);
    const head = new THREE.Vector3(px * S, (P.veh ? 2.6 : 2.35 - camLow * .95) + P.z, py * S);
    const f3 = camForward(), right = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const sh = P.veh || P.dead ? 0 : (aimNow ? 1 : 1.05) * shoulder;
    let want = head.clone().addScaledVector(right, sh).addScaledVector(f3, -dist);
    const back = want.clone().sub(head), bl = back.length(); back.normalize();
    let tHit = bl;
    for (const b of WORLD_BOXES) { const th = rayBox(head, back, b, tHit); if (th < tHit) tHit = th; }
    if (tHit < bl) want = head.clone().addScaledVector(back, Math.max(.4, tHit - .35));
    want.y = Math.max(.4, want.y);
    camPos.lerp(want, Math.min(1, dt * (P.veh ? 8 : 20)));
    if (camPos.distanceTo(want) > 12) camPos.copy(want);
    camera.position.copy(camPos);
    if (shake) camera.position.add(tmpV.set((Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3));
    camera.lookAt(tmpV.copy(camPos).add(f3));
    if (Math.abs(camRoll) > .002) camera.rotateZ(camRoll);
    // leérkezés-rugó és a látványos (nem célzást eltoló) visszarúgás
    if (P.landAt !== lastLandSeen) {
      lastLandSeen = P.landAt; const lv = P.landV || 0;
      if (lv > 3 && !P.veh) { camLandV -= Math.min(5, lv * .45); vm.land(lv); puff(260 + Math.random() * 80, .1, Math.min(.022, lv * .0022)); }
    }
    { let left = dt; while (left > 0) { const h = Math.min(left, 1 / 120); camLandV += (-camLandY * 140 - camLandV * 15) * h; camLandY += camLandV * h; left -= h; } }
    camKick = Math.max(0, camKick - camKick * Math.min(1, dt * 14) - dt * .5);
    if (fpsOn) {
      const kSp = clamp(footSp / 190, 0, 1.4) * (P.onGround && !P.sliding ? 1 : 0) * (aimNow ? .25 : 1);
      const bobY = Math.sin(P.walk * 2) * .045 * kSp, bobX = Math.cos(P.walk) * .035 * kSp;
      const rgt = right;
      camera.position.set(px * S + rgt.x * bobX, P.z + 2.02 - camLow * .85 + bobY + camLandY * .12, py * S + rgt.z * bobX);
      camPos.copy(camera.position);
      camera.lookAt(tmpV.copy(camera.position).add(f3));
      const lat = (P.vx * rgt.x + P.vy * rgt.z) / 400;
      camera.rotateZ(camRoll * 1.4 - lat * .025 + Math.cos(P.walk) * .004 * kSp);
      camera.rotateX(camKick * .01 + camLandY * .02);
      // lépések hangja a lépésciklushoz igazítva
      const ph = Math.floor(P.walk / Math.PI);
      if (ph !== stepPh) { stepPh = ph; if (P.onGround && !P.sliding && footSp > 40) puff(330 + Math.random() * 140, .07, (P.crouch ? .006 : footSp > 170 ? .015 : .011)); }
    } else if (!P.veh) {
      const ph = Math.floor(P.walk / Math.PI);
      if (ph !== stepPh) { stepPh = ph; if (P.onGround && !P.sliding && footSp > 40) puff(330 + Math.random() * 140, .07, .008); }
    }
    const fovT = fpsOn ? (aimNow ? SET.fov * .72 : SET.fov + clamp((footSp - 190) / 14, 0, 10) + (P.sliding ? 3 : 0)) : aimNow ? 42 : 62 + Math.min(16, sp / 22) + clamp((footSp - 190) / 14, 0, 12);
    if (Math.abs(camera.fov - fovT) > .05) { camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * 10)); camera.updateProjectionMatrix(); }
    sky.position.copy(camera.position); stars.position.copy(camera.position);
    tmpV.set(-30, night ? 45 : 60, -20).normalize().multiplyScalar(skyFar).add(camera.position);
    sunDisk.position.copy(tmpV); sunHalo.position.copy(tmpV); sunDisk.lookAt(camera.position); sunHalo.lookAt(camera.position);
    if (intro > 0) {
      intro -= dt; const k = clamp(1 - intro / 3.6, 0, 1), e = k * k * (3 - 2 * k);
      const ang = yaw + Math.PI + (1 - e) * 2.4, R = lerp(60, dist, e), hy = lerp(34, want.y - head.y, e);
      const ip = head.clone().add(tmpV2.set(Math.cos(ang) * R, hy, Math.sin(ang) * R));
      camera.position.copy(ip); camPos.copy(ip); camera.lookAt(head);
      sky.position.copy(ip); stars.position.copy(ip);
      if (intro <= 0) $('#l3Intro').classList.add('off');
    }
    sun.position.set(px * S - 30, 60, py * S - 20); sun.target.position.set(px * S, 0, py * S);
    // ---- HUD ----
    const pr = promptText(), pe = $('#lobPrompt');
    if (pe.dataset.v !== pr) { pe.dataset.v = pr; pe.innerHTML = pr; pe.hidden = !pr; }
    const spd = $('#lobSpeed');
    if (P.veh) { spd.hidden = false; spd.textContent = `${Math.round(sp * .36)} km/h${P.boostUntil > now ? ' ☕' : ''}`; }
    else if (footSp > 215 || P.hops >= 2 || P.wr) {
      spd.hidden = false;
      const tag = P.wr ? ' 🧱 falfutás' : P.sliding ? ' 🛝 csúszás' : P.hops >= 2 ? ` 🐇 ×${P.hops}` : '';
      spd.textContent = `${Math.round(footSp * .36)} km/h${tag}`;
    } else spd.hidden = true;
    const w = WEAPONS[P.w], cross = $('#l3Cross');
    const gap = 5 + (w.melee ? 0 : w.spread * 260 * (1 + P.bloom) * (aimNow ? .45 : 1) * (P.moving ? 1.4 : 1) * (P.onGround ? 1 : 2));
    cross.style.setProperty('--g', gap.toFixed(1) + 'px'); cross.hidden = !!P.veh || P.dead || (fpsOn && aimNow && !w.melee);
    cross.classList.toggle('melee', !!w.melee);
    $('#l3Hit').style.opacity = hitFlash > 0 ? 1 : 0;
    $('#l3Vig').style.opacity = Math.max(vig, P.hp < 30 && !P.dead ? .35 + Math.sin(t * 5) * .1 : 0);
    $('#l3Slots').hidden = !!P.veh;
    const dead = $('#l3Dead');
    if (P.dead) { dead.hidden = false; const s = Math.max(0, Math.ceil((P.respawnAt - now) / 1000)); const txt = `😵 Kiütöttek!<small>Újra munkába állsz ${s} mp múlva…</small>`; if (dead.dataset.v !== txt) { dead.dataset.v = txt; dead.innerHTML = txt; } } else dead.hidden = true;
    if (P.reloadUntil && Math.floor(t * 4) !== slotTick) { slotTick = Math.floor(t * 4); renderSlots(); }
    drawMini(px, py);
  }
  function renderHp() {
    const hp = Math.max(0, Math.round(P.hp));
    $('#l3HpTxt').textContent = hp; const bar = $('#l3HpBar'); bar.style.width = hp + '%'; bar.style.background = hp > 60 ? '#5be37d' : hp > 30 ? '#f2c230' : '#ff5a4f';
    $('#l3Kd').textContent = `🎯 ${P.kl}  💀 ${P.dt}`;
  }
  function renderSlots() {
    $('#l3Slots').innerHTML = WEAPONS.map((w, i) => {
      const a = P.ammo[w.id];
      const am = w.melee ? '∞' : P.reloadUntil && i === P.w ? 'töltés…' : `${a.mag} / ${a.res === Infinity ? '∞' : a.res}`;
      return `<div class="s${i === P.w ? ' on' : ''}${a.has ? '' : ' no'}"><kbd>${i + 1}</kbd><span>${w.icon}</span><b>${w.name}</b><small>${a.has ? am : '—'}</small></div>`;
    }).join('');
    const w = WEAPONS[P.w], a = P.ammo[w.id], el = $('#l3Ammo');
    const rl = P.reloadUntil ? clamp(1 - (P.reloadUntil - performance.now()) / (w.reload * 1000), 0, 1) : 0;
    el.className = 'l3-ammo' + (!w.melee && a.mag <= Math.ceil((w.mag || 1) * .25) ? ' low' : '') + (P.reloadUntil ? ' rl' : '');
    el.innerHTML = w.melee ? `<small>${w.name}</small><b>∞</b>` : `<small>${w.name}</small><b>${a.mag}<em>/ ${a.res === Infinity ? '∞' : a.res}</em></b><i style="--p:${rl}"></i>`;
    renderHp();
  }
  function addFeed(killer, victim, w) {
    const icon = w === 'car' ? '🚗' : w === 'robot' ? '🦾' : w === 'barrel' ? '🛢️' : WEAPONS[WI[w]]?.icon || '💥';
    const el = document.createElement('div');
    el.innerHTML = killer === victim ? `${icon} <b>${esc(victim)}</b> kiütötte magát` : `<b>${esc(killer)}</b> ${icon} <b>${esc(victim)}</b>`;
    if (killer === me.username || victim === me.username) el.className = 'mine';
    const f = $('#l3Feed'); f.prepend(el); while (f.children.length > 5) f.lastChild.remove();
    setTimeout(() => el.remove(), 7000);
  }
  function renderScore() {
    const sc = $('#l3Score'); sc.hidden = !scoreOpen; if (!scoreOpen) return;
    const rows = [{ u: me.username, kl: P.kl, dt: P.dt, c: P.color, me: true }, ...[...remotes.values()].filter(r => r.d3).map(r => ({ u: r.u, kl: r.kl || 0, dt: r.dt || 0, c: r.c }))].sort((a, b) => b.kl - a.kl || a.dt - b.dt);
    sc.innerHTML = `<h3>🏆 Udvari bajnokság</h3><table><tr><th>Kolléga</th><th>Kiütés</th><th>Kiütve</th></tr>${rows.map(r => `<tr class="${r.me ? 'me' : ''}"><td><i style="background:${esc(r.c || '#888')}"></i>${esc(r.u)}</td><td>${r.kl}</td><td>${r.dt}</td></tr>`).join('')}</table><small>A 2D-s kollégák nem vesznek részt a lövöldözésben.</small>`;
  }
  const mini = $('#lobMini'), mg = mini.getContext('2d'), miniBg = document.createElement('canvas');
  miniBg.width = 220; miniBg.height = 152;
  { const g = miniBg.getContext('2d'), k = 220 / W; g.drawImage(groundCanvas, 0, 0, 220, 152); for (const b of BUILDINGS) { g.fillStyle = b.roof; g.fillRect(b.x * k, b.y * k, b.w * k, b.h * k); } for (const c of COVER) { g.fillStyle = '#' + c.color.toString(16).padStart(6, '0'); g.fillRect(c.x * k, c.y * k, Math.max(2, c.w * k), Math.max(2, c.h * k)); } }
  function drawMini(px, py) {
    const mk = 220 / W; mg.drawImage(miniBg, 0, 0);
    for (const p of pickups) if (p.ready) { mg.fillStyle = p.kind === 'health' ? '#7dff9a' : '#ffd27a'; mg.fillRect(p.x * mk - 2, p.y * mk - 2, 4, 4); }
    mg.fillStyle = '#ff3b3b'; for (const rb of robots) mg.fillRect(rb.x * mk - 2.5, rb.y * mk - 2.5, 5, 5);
    for (const r of remotes.values()) { if (r.dead) continue; mg.fillStyle = r.c || '#fff'; mg.beginPath(); mg.arc(r.rx * mk, r.ry * mk, 3.5, 0, TAU); mg.fill(); mg.strokeStyle = '#000'; mg.lineWidth = 1; mg.stroke(); }
    mg.save(); mg.translate(px * mk, py * mk); mg.rotate(yaw);
    mg.fillStyle = 'rgba(255,255,255,.18)'; mg.beginPath(); mg.moveTo(0, 0); mg.arc(0, 0, 26, -.5, .5); mg.fill();
    mg.rotate((P.veh ? P.veh.a : P.a) - yaw);
    mg.fillStyle = '#ffd27a'; mg.beginPath(); mg.moveTo(7, 0); mg.lineTo(-5, -5); mg.lineTo(-3, 0); mg.lineTo(-5, 5); mg.closePath(); mg.fill(); mg.restore();
  }
  function renderList() {
    const all = [{ u: me.username, c: P.color, me: true }, ...[...remotes.values()].map(r => ({ u: r.u + (r.d3 || r.bot ? '' : ' 🗺️'), c: r.c }))];
    $('#lobOn').textContent = `${all.length} bent`;
    $('#lobList').innerHTML = all.map(p => `<li><i style="background:${esc(p.c || '#888')}"></i>${esc(p.u)}${p.me ? ' (te)' : ''}</li>`).join('');
    if (scoreOpen) renderScore();
  }
  renderList(); renderSlots();
  // csak demó módban: tesztelési kapaszkodó
  if (api.mode === 'demo') window.__apex3d = { get vm() { return vm; }, P, CH, toggleCheat, robots, startOvertime, get ot() { return ot; }, remotes, vehicles, setFiring: v => { firing = v; }, look: (y, p) => { yaw = y; pitch = p; }, get yaw() { return yaw; } };
  camPos.set(P.x * S - 6, 3, P.y * S);
  if (isTouch) $('#l3Lock').hidden = true;

  function frame(now) {
    const raw = Math.min(.05, (now - last) / 1000); last = now;
    timeScale = now < slowUntil ? .3 : Math.min(1, timeScale + raw * 2.5); const dt = raw * timeScale;
    const t0 = performance.now();
    update(dt, now); sync(now, dt);
    windU.value = now / 1000;
    dust.visible = GFX.dust && !night;
    if (dust.visible) { dust.position.set(Math.round(P.x * S / 20) * 20, 0, Math.round(P.y * S / 20) * 20); dust.rotation.y = now * .00002; }
    if (fpsOn) {
      const fsp = Math.hypot(P.vx, P.vy), inp = input();
      const sprintNow = inp.sprint && inp.f > 0 && fsp > 140 && !(P.aimT > now);
      if (aiming || sprintNow) vm.cancelInspect();
      vm.update({ dt: raw, t: now / 1000, speed: fsp / 190, sprint: sprintNow, aiming, onGround: P.onGround || !!P.wr, crouch: P.crouch, slide: P.sliding, wall: P.wr ? P.wrSide : 0, lookDX, lookDY, lowered: !chatForm.hidden || setOpen || cheatOpen });
    }
    lookDX = lookDY = 0;
    renderer.info.reset();
    renderer.render(scene, camera);
    if (fpsOn) vm.render(renderer);
    perfTick(now, performance.now() - t0);
    raf = requestAnimationFrame(frame);
  }
  // ---------- teljesítménymérés + adaptív felbontás ----------
  const ft = new Float32Array(120); let fti = 0, ftn = 0, perfLast = 0, adaptLast = 0, cpuAcc = 0, cpuN = 0, prevNow = 0, overT = 0, blockUpUntil = 0;
  function perfTick(now, cpuMs) {
    if (prevNow) { const d = now - prevNow; if (d < 250) { ft[fti] = d; fti = (fti + 1) % ft.length; ftn = Math.min(ft.length, ftn + 1); } }
    prevNow = now; cpuAcc += cpuMs; cpuN++;
    if (now - adaptLast > 1000 && ftn > 30) {
      adaptLast = now;
      let sum = 0; for (let i = 0; i < ftn; i++) sum += ft[i]; const avg = sum / ftn;
      if (SET.adaptive && !SET.retro && !document.hidden) {
        if (avg > 19.5) { overT++; if (overT >= 2 && dynScale > .55) { dynScale = Math.max(.55, dynScale - .1); blockUpUntil = now + 15000; resize(); overT = 0; } }
        else { overT = 0; if (avg < 17.6 && dynScale < 1 && now > blockUpUntil) { dynScale = Math.min(1, dynScale + .05); resize(); } }
      }
    }
    if (SET.perf && now - perfLast > 500) {
      perfLast = now;
      let sum = 0, mx = 0; for (let i = 0; i < ftn; i++) { sum += ft[i]; mx = Math.max(mx, ft[i]); }
      const avg = ftn ? sum / ftn : 16.7, inf = renderer.info, mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : '–';
      $('#l3Perf').innerHTML = `<b>${Math.round(1000 / avg)}</b> FPS<span>képkocka ${avg.toFixed(1)} ms · max ${mx.toFixed(1)} ms</span><span>CPU ${(cpuAcc / Math.max(1, cpuN)).toFixed(2)} ms/kocka</span><span>rajzolás ${inf.render.calls} · ${Math.round(inf.render.triangles / 1000)}k háromszög</span><span>geometria ${inf.memory.geometries} · textúra ${inf.memory.textures} · JS ${mem}</span><span>${GFX.name} · felbontás ${Math.round(renderScale * 100)}%${SET.adaptive ? ' (adaptív)' : ''}</span>`;
      cpuAcc = 0; cpuN = 0;
    }
  }
  raf = requestAnimationFrame(frame);
  setTimeout(() => toast('🧊 <b>Apex udvar 3D</b> — szedd fel a fegyvereket! <kbd>G</kbd>: 🤖 Túlóra mód robothullámokkal.', 5000), 3000);

  function close() {
    cancelAnimationFrame(raf); clearInterval(beat); vm?.dispose();
    try { amb?.src.stop(); amb?.lfo.stop(); } catch { }
    if (document.pointerLockElement === cv) document.exitPointerLock();
    try { net.event({ id: me.id, k: 'bye' }); } catch { }
    setTimeout(() => net.leave(), 150);
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true);
    removeEventListener('resize', resize); removeEventListener('blur', clearKeys);
    document.removeEventListener('pointerlockchange', onLockChange); document.removeEventListener('mouseup', onMouseUp); document.removeEventListener('mousemove', onMouseMove);
    root.classList.add('out'); document.body.classList.remove('lob-open');
    setTimeout(() => {
      scene.traverse(o => { o.geometry?.dispose(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose(); x.emissiveMap?.dispose(); x.dispose(); }); });
      mats.clear(); renderer.dispose(); root.remove();
    }, 400);
    G = null; if (window.__apex3d) delete window.__apex3d;
  }
  G = { close };
}
