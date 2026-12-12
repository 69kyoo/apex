// =====================================================================
//  3D avatar — összerakás és animáció (Three.js)
//  A modell Blenderben készült (assets/models/avatar.glb, forrás:
//  tools/blender/avatar.py). Minden testrész a saját csuklópontjához képest
//  van exportálva, így csontváz nélkül, csuklók forgatásával animálunk.
//  Állapotok: áll, sétál, fut, levegőben, ül + emote-ok (integet, táncol…).
//  Effektek: aurák (szikra, láng, villám, pénzeső), rakétaláng, kísérők.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { normAv } from './catalog.js';

const URL = 'assets/models/avatar.glb?v=1';
let lib = null;
export function loadAvatarLib() {
  lib ||= new GLTFLoader().loadAsync(URL).then(g => {
    const map = {};
    g.scene.traverse(o => { if (o.isMesh || (o.children.length && o.parent === g.scene)) map[o.name] = o; });
    for (const c of g.scene.children) map[c.name] = c;
    return map;
  });
  return lib;
}

// csuklópontok (Blender Z-fent koordinátákból: three = (x, z, -y))
const J = {
  m: { arm: .255, leg: .10 }, f: { arm: .232, leg: .105 },
  hips: .92, head: 1.47, shoulder: 1.41, elbow: 1.15, hip: .90, knee: .49,
};
const TINT = new Set(['Skin', 'Hair', 'Brow']);

// apró, közös textúrák a részecskékhez
const tex = {};
function dotTex(kind) {
  if (tex[kind]) return tex[kind];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  if (kind === 'bill') {
    c.width = 64; c.height = 32;
    g.fillStyle = '#4fbf6a'; g.fillRect(0, 0, 64, 32); g.strokeStyle = '#1e6b33'; g.lineWidth = 3; g.strokeRect(2, 2, 60, 28);
    g.fillStyle = '#1e6b33'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 32, 17);
  } else if (kind === 'coin') {
    const r = g.createRadialGradient(28, 26, 4, 32, 32, 30); r.addColorStop(0, '#fff3b0'); r.addColorStop(.5, '#ffc53d'); r.addColorStop(1, '#a86d00');
    g.fillStyle = r; g.beginPath(); g.arc(32, 32, 29, 0, 7); g.fill();
    g.fillStyle = '#8a5a00'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('¢', 32, 34);
  } else {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(kind === 'spark' ? .15 : .35, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    if (kind === 'spark') { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(30, 4, 4, 56); g.fillRect(4, 30, 56, 4); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; tex[kind] = t; return t;
}

// ---------------------------------------------------------------- effektek
function particles(n, color, size, kind, blending = THREE.AdditiveBlending) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.PointsMaterial({ color, size, map: dotTex(kind), transparent: true, depthWrite: false, blending, sizeAttenuation: true });
  const p = new THREE.Points(geo, m); p.frustumCulled = false;
  p.userData.v = Array.from({ length: n }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, life: Math.random() }));
  return p;
}
function makeAura(type) {
  const g = new THREE.Group(); g.name = 'aura';
  if (type === 'sparkle') {
    const p = particles(46, 0xfff1a8, .09, 'spark'); g.add(p);
    g.userData.tick = (dt, t) => {
      const a = p.geometry.attributes.position;
      p.userData.v.forEach((v, i) => {
        v.life -= dt * .5; if (v.life <= 0) { const r = .35 + Math.random() * .35, an = Math.random() * 6.28; Object.assign(v, { x: Math.cos(an) * r, y: .1 + Math.random() * 1.9, z: Math.sin(an) * r, life: 1 }); }
        a.setXYZ(i, v.x + Math.sin(t * 2 + i) * .03, v.y + Math.sin(t + i) * .05, v.z);
      });
      p.material.size = .07 + Math.sin(t * 9) * .02; a.needsUpdate = true;
    };
  }
  if (type === 'fire') {
    const p = particles(110, 0xff7a1a, .28, 'dot'); const p2 = particles(50, 0xffe066, .15, 'dot'); g.add(p, p2);
    const step = (pp, dt, h) => {
      const a = pp.geometry.attributes.position;
      pp.userData.v.forEach((v, i) => {
        v.life -= dt * (1.1 + (i % 5) * .15);
        if (v.life <= 0) { const an = Math.random() * 6.28, r = .25 + Math.random() * .2; Object.assign(v, { x: Math.cos(an) * r, y: Math.random() * .3, z: Math.sin(an) * r, vy: .9 + Math.random() * 1.2, life: 1 }); }
        v.y += v.vy * dt; v.x *= 1 - dt * .9; v.z *= 1 - dt * .9;
        a.setXYZ(i, v.x, v.y * h, v.z);
      });
      a.needsUpdate = true;
    };
    g.userData.tick = (dt, t) => { step(p, dt, 1); step(p2, dt, .8); p.material.size = .26 + Math.sin(t * 13) * .03; };
  }
  if (type === 'lightning') {
    const mats = [0x8fe8ff, 0xc77dff].map(c => new THREE.LineBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const lines = Array.from({ length: 5 }, (_, i) => { const l = new THREE.Line(new THREE.BufferGeometry(), mats[i % 2]); l.frustumCulled = false; g.add(l); return l; });
    const glow = particles(30, 0x9fe8ff, .14, 'spark'); g.add(glow);
    let next = 0;
    g.userData.tick = (dt, t) => {
      if (t > next) {
        next = t + .06 + Math.random() * .12;
        for (const l of lines) {
          const pts = []; let an = Math.random() * 6.28, y = .05 + Math.random() * .3;
          for (let k = 0; k < 9; k++) { const r = .38 + Math.random() * .12; pts.push(new THREE.Vector3(Math.cos(an) * r, y, Math.sin(an) * r)); an += (Math.random() - .3) * .7; y += .14 + Math.random() * .12; }
          l.geometry.setFromPoints(pts); l.visible = Math.random() < .8;
        }
        const a = glow.geometry.attributes.position;
        for (let i = 0; i < 30; i++) { const an = Math.random() * 6.28, r = .3 + Math.random() * .3; a.setXYZ(i, Math.cos(an) * r, Math.random() * 2, Math.sin(an) * r); }
        a.needsUpdate = true;
      }
      mats[0].opacity = .6 + Math.random() * .4;
    };
  }
  if (type === 'money') {
    const bills = particles(36, 0xffffff, .2, 'bill', THREE.NormalBlending), coins = particles(36, 0xffffff, .14, 'coin', THREE.NormalBlending);
    g.add(bills, coins);
    const step = (pp, dt, sp) => {
      const a = pp.geometry.attributes.position;
      pp.userData.v.forEach((v, i) => {
        if (v.y < 0) { const an = Math.random() * 6.28, r = Math.random() * .7; Object.assign(v, { x: Math.cos(an) * r, y: 2.2 + Math.random() * 1.2, z: Math.sin(an) * r, vy: -(sp + Math.random() * sp), ph: Math.random() * 6 }); }
        v.y += v.vy * dt; v.ph += dt * 3;
        a.setXYZ(i, v.x + Math.sin(v.ph) * .08, v.y, v.z + Math.cos(v.ph) * .08);
      });
      a.needsUpdate = true;
    };
    g.userData.tick = dt => { step(bills, dt, .45); step(coins, dt, 1.1); };
  }
  return g;
}

function flame(scale = 1) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(.055 * scale, .32 * scale, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
  const inner = new THREE.Mesh(new THREE.ConeGeometry(.03 * scale, .2 * scale, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  outer.rotation.x = inner.rotation.x = Math.PI; outer.position.y = -.16 * scale; inner.position.y = -.1 * scale;
  g.add(outer, inner); g.userData.power = .3;
  g.userData.tick = (dt, t) => { const p = g.userData.power, s = (.5 + p) * (1 + Math.sin(t * 40) * .12); g.scale.set(1, s, 1); g.visible = p > .02; };
  return g;
}

// ---------------------------------------------------------------- avatar
export async function buildAvatar(av, { shadow = true } = {}) {
  const L = await loadAvatarLib();
  const root = new THREE.Group(); root.name = 'avatar';
  const body = new THREE.Group(); root.add(body);
  const rig = { root, body, av: null, mats: {}, fx: [], state: { speed: 0, air: false, vy: 0, emote: null, emoteT: 0, ph: 0, glide: false, hover: false, t: 0 }, pet: null, petPos: new THREE.Vector3() };
  const P = name => { const o = new THREE.Object3D(); o.name = name; return o; };
  const hips = P('hips'), head = P('head'), armL = P('armL'), armR = P('armR'), foreL = P('foreL'), foreR = P('foreR'),
    legL = P('legL'), legR = P('legR'), shinL = P('shinL'), shinR = P('shinR'), cape = P('cape');
  body.add(hips); hips.add(head, armL, armR, legL, legR, cape); armL.add(foreL); armR.add(foreR); legL.add(shinL); legR.add(shinR);
  Object.assign(rig, { hips, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR, cape });

  if (shadow) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = .012; sh.renderOrder = -1; root.add(sh); rig.shadow = sh;
  }

  const matFor = m => {
    if (!m || !TINT.has(m.name)) return m;
    return rig.mats[m.name] ||= m.clone();
  };
  const take = (name, parent) => {
    const src = L[name]; if (!src) return null;
    const o = src.clone(true);
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
    o.traverse(n => { if (n.isMesh) { n.material = Array.isArray(n.material) ? n.material.map(matFor) : matFor(n.material); n.castShadow = true; } });
    parent.add(o); return o;
  };

  rig.set = (av2) => {
    const a = normAv(av2), g = a.gender;
    rig.av = a;
    for (const p of [hips, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR, cape]) [...p.children].filter(c => c.userData.part).forEach(c => p.remove(c));
    rig.fx.forEach(f => f.parent?.remove(f)); rig.fx = [];
    if (rig.pet) { rig.pet.parent?.remove(rig.pet); rig.pet = null; }
    const s = g === 'f' ? 'F_' : 'M_', ax = J[g].arm, lx = J[g].leg;
    hips.position.set(0, J.hips, 0);
    head.position.set(0, J.head - J.hips, 0);
    armL.position.set(ax, J.shoulder - J.hips, 0); armR.position.set(-ax, J.shoulder - J.hips, 0);
    foreL.position.set(0, J.elbow - J.shoulder, 0); foreR.position.set(0, J.elbow - J.shoulder, 0);
    legL.position.set(lx, J.hip - J.hips, 0); legR.position.set(-lx, J.hip - J.hips, 0);
    shinL.position.set(0, J.knee - J.hip, 0); shinR.position.set(0, J.knee - J.hip, 0);
    cape.position.set(0, 1.42 - J.hips, -.17);
    head.scale.setScalar(1.12);                 // kicsit nagyobb fej: barátságosabb, „játékos" arány
    body.scale.setScalar(g === 'f' ? .965 : 1);
    const mark = o => { if (o) o.userData.part = true; return o; };
    mark(take(s + 'Torso', hips));
    mark(take(s + 'ArmL', armL)); mark(take(s + 'ArmR', armR)); mark(take(s + 'ForeL', foreL)); mark(take(s + 'ForeR', foreR));
    mark(take(s + 'LegL', legL)); mark(take(s + 'LegR', legR)); mark(take(s + 'ShinL', shinL)); mark(take(s + 'ShinR', shinR));
    mark(take('H_Head', head)); if (g === 'f') mark(take('H_Lash', head));
    if (a.hair && a.hair !== 'none') mark(take('Hair_' + a.hair, head));
    if (a.facial && a.facial !== 'none') mark(take('Facial_' + a.facial, head));
    if (a.look === 'owner') { const t = mark(take('Tattoo', foreR)); const w = mark(take('Watch', foreR)); if (g === 'f') [t, w].forEach(o => o && o.scale.set(.88, 1, .9)); }
    if (a.hat) mark(take('Acc_' + a.hat, head));
    if (a.face) mark(take('Acc_' + a.face, head));
    if (a.neck) mark(take('Acc_' + a.neck, hips));
    if (a.back === 'cape') { const c = mark(take('Acc_cape', cape)); if (c) c.position.set(0, -(1.42 - J.hips), .17); }
    else if (a.back) mark(take('Acc_' + a.back, hips));
    if (a.hand) mark(take('Acc_' + a.hand, foreR));
    if (a.feet === 'rocket') { mark(take('Acc_rocket_L', shinL)); mark(take('Acc_rocket_R', shinR)); }
    // színek
    const skin = new THREE.Color(a.skin), hair = new THREE.Color(a.hairColor);
    rig.mats.Skin?.color.copy(skin);
    rig.mats.Hair?.color.copy(hair);
    rig.mats.Brow?.color.copy(hair).multiplyScalar(.75);
    // effektek
    if (a.aura) { const f = makeAura(a.aura); root.add(f); rig.fx.push(f); }
    rig.flames = [];
    if (a.back === 'jetpack') for (const sx of [-1, 1]) { const f = flame(1.3); f.position.set(sx * .1, .895 - J.hips, -.245); hips.add(f); rig.fx.push(f); rig.flames.push(f); }
    if (a.feet === 'rocket') for (const sh of [shinL, shinR]) { const f = flame(.9); f.position.set(0, .09 - J.knee, -.16); sh.add(f); rig.fx.push(f); rig.flames.push(f); }
    rig.wings = a.back?.startsWith('wings') ? hips.children.find(c => c.userData.part && c.name.startsWith('Acc_wings')) : null;
    if (rig.wings) {   // a szárnyakat két félre bontani nem tudjuk, ezért az egész „lélegzik"
      rig.wings.userData.base = rig.wings.scale.clone();
    }
    if (a.pet) {
      rig.pet = take('Pet_' + a.pet, new THREE.Group()).parent;
      rig.pet.userData.kind = a.pet;
      if (rig.world) { rig.world.add(rig.pet); rig.pet.position.copy(root.position).add(new THREE.Vector3(.7, 1.5, 0)); }
      else { root.add(rig.pet); rig.pet.userData.local = true; }
    }
    rig.saber = a.hand === 'saber';
  };

  // ------------------------------------------------------------ animáció
  const lerp = (a, b, k) => a + (b - a) * k;
  rig.update = (dt, worldPos) => {
    const S = rig.state; S.t += dt; const t = S.t;
    const sp = S.speed;                                    // 0 = áll, ~.5 = séta, 1 = futás
    S.ph += dt * (4 + sp * 7.5) * (sp > .02 ? 1 : 0);
    const k = Math.min(1, dt * 12);
    const sw = Math.sin(S.ph), cw = Math.cos(S.ph);
    let tg = { hipY: 0, hipZ: 0, lean: 0, twist: 0, aL: [0, .07, 0], aR: [0, -.07, 0], fL: 0, fR: 0, lL: 0, lR: 0, sL: 0, sR: 0, head: [0, 0, 0] };
    const breathe = Math.sin(t * 2) * .012;
    if (S.sit) {
      tg = { ...tg, hipY: -.45, lL: -1.45, lR: -1.45, sL: 1.45, sR: 1.45, aL: [-.35, .12, 0], aR: [-.35, -.12, 0], fL: -.6, fR: -.6, head: [Math.sin(t * .7) * .05, Math.sin(t * .4) * .2, 0] };
    } else if (S.air) {
      const up = S.vy > 0;
      if (S.glide) tg = { ...tg, lean: .55, aL: [0, 1.35, 0], aR: [0, -1.35, 0], lL: .25, lR: .3, sL: .4, sR: .5 };
      else if (S.hover) tg = { ...tg, lean: .15 + sp * .3, aL: [-.25, .35, 0], aR: [-.25, -.35, 0], lL: -.2, lR: .1, sL: .5, sR: .3 };
      else tg = { ...tg, lean: .1, aL: [up ? -2.6 : -1.2, .35, 0], aR: [up ? -2.6 : -1.2, -.35, 0], fL: -.3, fR: -.3, lL: up ? -.9 : -.3, lR: up ? .2 : -.1, sL: up ? 1.3 : .5, sR: up ? .5 : .3 };
    } else if (sp > .02) {
      const run = Math.min(1, sp * 1.4);
      tg = { ...tg, hipY: Math.abs(cw) * .04 * run - .02 * run, lean: .08 + run * .14, twist: sw * .12 * run,
        lL: -sw * (.45 + .45 * run), lR: sw * (.45 + .45 * run), sL: Math.max(0, -cw) * (.5 + .9 * run) + .1, sR: Math.max(0, cw) * (.5 + .9 * run) + .1,
        aL: [sw * (.4 + .6 * run), .1, 0], aR: [-sw * (.4 + .6 * run), -.1, 0], fL: -.25 - run * .9, fR: -.25 - run * .9 };
    } else if (S.emote) {
      const e = S.emote, et = S.emoteT;
      if (e === 'wave') tg = { ...tg, aR: [0, -2.7, 0], fR: Math.sin(et * 10) * .5 - .3, head: [0, .15, -.1], twist: .1 };
      if (e === 'dance') tg = { ...tg, hipY: Math.abs(Math.sin(et * 6)) * .06 - .04, twist: Math.sin(et * 3) * .3, hipZ: Math.sin(et * 6) * .08,
        aL: [-1.6 - Math.sin(et * 6) * .8, .5, 0], aR: [-1.6 + Math.sin(et * 6) * .8, -.5, 0], fL: -1.2, fR: -1.2, lL: Math.max(0, Math.sin(et * 6)) * -.5, lR: Math.max(0, -Math.sin(et * 6)) * -.5,
        sL: Math.max(0, Math.sin(et * 6)) * .8, sR: Math.max(0, -Math.sin(et * 6)) * .8, head: [Math.sin(et * 12) * .12, 0, 0] };
      if (e === 'dab') tg = { ...tg, aL: [-.4, 2.2, 0], aR: [-1.2, -1.2, -.4], fR: -2.2, head: [.55, -.4, .2], twist: -.2 };
      if (e === 'flex') tg = { ...tg, aL: [0, 1.5, 0], aR: [0, -1.5, 0], fL: -1.9 - Math.sin(et * 5) * .15, fR: -1.9 - Math.sin(et * 5) * .15, lean: -.08, head: [-.15, 0, 0] };
      if (e === 'laugh') tg = { ...tg, lean: -.2 + Math.sin(et * 14) * .04, aL: [-.3, .25, 0], aR: [-.3, -.25, 0], fL: -1.5, fR: -1.5, head: [-.35 + Math.sin(et * 14) * .08, 0, 0] };
    } else {
      tg = { ...tg, hipY: breathe, aL: [Math.sin(t * 1.3) * .04, .08, 0], aR: [Math.sin(t * 1.3 + 1) * .04, -.08, 0], fL: -.12, fR: -.12, head: [Math.sin(t * .6) * .04, Math.sin(t * .37) * .25, 0] };
    }
    S.emoteT += dt;
    hips.position.y = lerp(hips.position.y, J.hips + tg.hipY, k);
    hips.rotation.x = lerp(hips.rotation.x, tg.lean, k); hips.rotation.y = lerp(hips.rotation.y, tg.twist, k); hips.rotation.z = lerp(hips.rotation.z, tg.hipZ, k);
    // a lábak ne dőljenek a törzzsel együtt előre
    legL.rotation.x = lerp(legL.rotation.x, tg.lL - tg.lean, k); legR.rotation.x = lerp(legR.rotation.x, tg.lR - tg.lean, k);
    legL.rotation.y = legR.rotation.y = lerp(legL.rotation.y, -tg.twist, k);
    shinL.rotation.x = lerp(shinL.rotation.x, tg.sL, k); shinR.rotation.x = lerp(shinR.rotation.x, tg.sR, k);
    armL.rotation.x = lerp(armL.rotation.x, tg.aL[0], k); armL.rotation.z = lerp(armL.rotation.z, tg.aL[1], k); armL.rotation.y = lerp(armL.rotation.y, tg.aL[2], k);
    armR.rotation.x = lerp(armR.rotation.x, tg.aR[0], k); armR.rotation.z = lerp(armR.rotation.z, tg.aR[1], k); armR.rotation.y = lerp(armR.rotation.y, tg.aR[2], k);
    foreL.rotation.x = lerp(foreL.rotation.x, tg.fL, k); foreR.rotation.x = lerp(foreR.rotation.x, tg.fR, k);
    head.rotation.x = lerp(head.rotation.x, tg.head[0], k); head.rotation.y = lerp(head.rotation.y, tg.head[1], k); head.rotation.z = lerp(head.rotation.z, tg.head[2], k);
    // palást lobog
    cape.rotation.x = lerp(cape.rotation.x, -(.05 + sp * .55 + (S.air ? .4 : 0)) + Math.sin(t * 7) * .04 * (sp + .2), Math.min(1, dt * 5));
    // szárny csapkod
    if (rig.wings) { const b = rig.wings.userData.base, f = S.air ? 1 + Math.sin(t * (S.glide ? 4 : 12)) * .12 : 1 + Math.sin(t * 1.6) * .03; rig.wings.scale.set(b.x * f, b.y, b.z * (2 - f)); }
    // lángok
    for (const f of rig.flames || []) { f.userData.power = lerp(f.userData.power, S.air ? (S.hover ? 1 : .7) : (S.editor ? .35 : 0), Math.min(1, dt * 6)); f.userData.tick(dt, t); }
    for (const f of rig.fx) f.userData.tick?.(dt, t);
    if (rig.shadow) { const h = Math.max(0, S.height || 0); rig.shadow.position.y = .012 - h; rig.shadow.material.opacity = Math.max(.15, 1 - h * .35); }
    // kísérő
    if (rig.pet) {
      const bob = Math.sin(t * 2.4) * .08;
      if (rig.pet.userData.local) {
        rig.pet.position.set(.65, 1.55 + bob, .1); rig.pet.rotation.y = Math.sin(t * .8) * .5;
      } else if (worldPos) {
        const a = root.rotation.y + (rig.pet.userData.kind === 'drone' ? t * 1.2 : 0), r = rig.pet.userData.kind === 'drone' ? .9 : .75;
        const target = new THREE.Vector3(worldPos.x + Math.cos(a) * r, worldPos.y + 1.6 + bob, worldPos.z - Math.sin(a) * r);
        if (rig.pet.userData.kind !== 'drone') target.set(worldPos.x + Math.cos(root.rotation.y) * .7, worldPos.y + 1.5 + bob, worldPos.z - Math.sin(root.rotation.y) * .7);
        rig.pet.position.lerp(target, Math.min(1, dt * 4));
        rig.pet.rotation.y = lerp(rig.pet.rotation.y, root.rotation.y, Math.min(1, dt * 3));
      }
    }
  };
  // a kísérő a világban mozogjon (lemaradva kövesse a gazdit), ne a figurához ragadva
  rig.petToWorld = (world) => { rig.world = world; if (rig.pet) { rig.pet.parent?.remove(rig.pet); rig.pet.userData.local = false; world.add(rig.pet); rig.pet.position.copy(root.position).add(new THREE.Vector3(.7, 1.5, 0)); } };
  rig.dispose = () => {
    rig.pet?.parent?.remove(rig.pet);
    root.parent?.remove(root);
    Object.values(rig.mats).forEach(m => m.dispose());
  };
  rig.set(av);
  return rig;
}
