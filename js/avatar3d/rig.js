// =====================================================================
//  3D avatar — valódi, csontvázas karakter (Three.js)
//  Testek: Quaternius „Universal Base Characters" (CC0), Blenderben
//  felöltöztetve a gyári munkaruhába (tools/blender/characters.py →
//  assets/models/char_m.glb, char_f.glb). Animációk: Quaternius „Universal
//  Animation Library" 1+2 (CC0) → assets/models/anims.glb, közös csontváz.
//  Kiegészítők: assets/models/avatar.glb (tools/blender/avatar.py), a
//  csontokra rögzítve. Effektek: aurák, rakétaláng, kísérők.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { normAv } from './catalog.js';

const V = 'v=2';
const loader = new GLTFLoader();
const cache = {};
const load = url => (cache[url] ||= loader.loadAsync(url));
export function loadAvatarLib() {
  return load('assets/models/avatar.glb?v=1').then(g => {
    if (g.userData.map) return g.userData.map;
    const map = {};
    for (const c of g.scene.children) map[c.name] = c;
    g.userData.map = map; return map;
  });
}
const loadChar = gender => load(`assets/models/char_${gender}.glb?${V}`);
let clipsP = null;
export function loadClips() {
  clipsP ||= load(`assets/models/anims.glb?${V}`).then(g => {
    const out = {};
    for (const c of g.animations) {
      // csak forgatás (+ a medence helyzete): így bármilyen testarányra jó
      c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
      out[c.name] = c;
    }
    return out;
  });
  return clipsP;
}
export const preloadAvatar = (genders = ['m', 'f']) => Promise.all([loadClips(), loadAvatarLib(), ...genders.map(loadChar)]);

// régi (alkatrészes) avatar csuklói, three-koordinátában: ehhez képest vannak a kiegészítők
const OLD = { hips: .92, head: 1.47, shoulder: 1.41, elbow: 1.15, wrist: .88, knee: .49, armX: .255, legX: .10, headTop: 1.47 + .31 * 1.12 };
const SKIN_REF = new THREE.Color('#eec1a1');
const HAIRMAP = { short: 'SimpleParted', spiky: 'SimpleParted', buzz: 'Buzzed', curly: 'Buzzed', mohawk: 'Buzzed',
  long: 'Long', pony: 'Long', bob: 'Long', bun: 'Buns', bald: null };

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
  const [clips, L] = await Promise.all([loadClips(), loadAvatarLib()]);
  const root = new THREE.Group(); root.name = 'avatar';
  const body = new THREE.Group(); root.add(body);
  const rig = { root, body, av: null, mats: {}, fx: [], flames: [], parts: [], actions: {}, cur: null, oneShot: null,
    state: { speed: 0, air: false, vy: 0, emote: null, emoteT: 0, glide: false, hover: false, sit: false, slide: false, crouch: false, flip: false, t: 0 },
    pet: null };

  if (shadow) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = .012; sh.renderOrder = -1; root.add(sh); rig.shadow = sh;
  }

  // ---- egy nem testének felépítése (nemváltáskor újra)
  function buildBody(g, gltf) {
    if (rig.model && rig.gender === g) return;
    if (rig.model) { body.remove(rig.model); rig.mixer?.stopAllAction(); }
    const model = SkeletonUtils.clone(gltf.scene);
    rig.model = model; rig.gender = g; rig.bones = {}; rig.meshes = {};
    model.traverse(o => {
      if (o.isBone) rig.bones[o.name] = o;
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        rig.meshes[o.name] = o;
        const mn = o.material?.name || '';
        if (mn === 'Skin' || mn.startsWith('Hair') || mn.startsWith('MI_Hair') || mn === 'Shirt' || mn === 'Boots') o.material = o.material.clone();
        if (mn.startsWith('Hair') || mn.startsWith('MI_Hair')) { o.material.alphaTest = .45; o.material.transparent = false; o.material.side = THREE.DoubleSide; }
        if (mn === 'MI_Eyes') o.material.roughness = .15;
      }
    });
    rig.mats = {}; // újragyűjtjük, hogy csak az aktuális modellé legyen benne
    model.traverse(o => { if (o.isMesh) { const mn = o.material.name || ''; const k = mn === 'Skin' ? 'Skin' : mn.startsWith('Hair') ? 'Hair' : mn.startsWith('MI_Hair') ? 'Brow' : mn === 'Shirt' ? 'Shirt' : mn === 'Boots' ? 'Boots' : null; if (k) (rig.mats[k] ||= []).push(o.material); } });
    // előre nézzen (+Z)
    model.updateMatrixWorld(true);
    const f = new THREE.Vector3(), b = new THREE.Vector3();
    rig.bones.foot_l.getWorldPosition(f); rig.bones.ball_l.getWorldPosition(b);
    model.rotation.y = b.z < f.z ? Math.PI : 0;
    body.add(model);
    rig.mixer = new THREE.AnimationMixer(model);
    rig.actions = {}; rig.cur = null;
    rig.mixer.addEventListener('finished', e => { if (rig.oneShot && e.action === rig.oneShot.action) { const cb = rig.oneShot.done; rig.oneShot = null; cb?.(); } });
    for (const [n, c] of Object.entries(clips)) rig.actions[n] = rig.mixer.clipAction(c);
  }

  // ---- csontra rögzített tartó: a régi avatar-koordinátákat (oldP, oldDir) a csontvázra képezi
  const tmpM = new THREE.Matrix4(), relM = new THREE.Matrix4();
  function restRel(bone) {          // a csont mátrixa a body-hoz képest, alap (bind) pózban
    body.updateMatrixWorld(true);
    return relM.copy(body.matrixWorld).invert().multiply(bone.matrixWorld);
  }
  function holder(boneName, anchor, scale, rotQ = new THREE.Quaternion()) {
    const bone = rig.bones[boneName]; const h = new THREE.Group(); h.userData.part = true;
    const rel = restRel(bone).clone();
    tmpM.compose(anchor, rotQ, new THREE.Vector3(scale, scale, scale));
    rel.invert().multiply(tmpM).decompose(h.position, h.quaternion, h.scale);
    bone.add(h); rig.parts.push(h); return h;
  }
  const bpos = n => { const v = new THREE.Vector3(); restRel(rig.bones[n]); return v.setFromMatrixPosition(relM); };
  const take = (name, parent, x = 0, y = 0, z = 0) => {
    const src = L[name]; if (!src) return null;
    const o = src.clone(true); o.position.set(x, y, z); o.rotation.set(0, 0, 0);
    o.traverse(n => { if (n.isMesh) n.castShadow = true; });
    parent.add(o); return o;
  };

  rig.set = async (av2) => {
    const a = normAv(av2);
    const tok = rig._tok = (rig._tok || 0) + 1;
    const gltf = await loadChar(a.gender);
    if (tok !== rig._tok) return;          // közben újabb beállítás jött
    rig.av = a;
    buildBody(a.gender, gltf);
    // alap póz a méréshez
    rig.mixer.stopAllAction(); rig.cur = null;
    rig.model.traverse(o => { if (o.isSkinnedMesh) o.skeleton.pose(); });
    rig.parts.forEach(p => p.parent?.remove(p)); rig.parts = [];
    rig.fx.forEach(f => f.parent?.remove(f)); rig.fx = []; rig.flames = [];
    if (rig.pet) { rig.pet.parent?.remove(rig.pet); rig.pet = null; }

    // frizura, szakáll
    const hair = HAIRMAP[a.hair] === undefined ? 'SimpleParted' : HAIRMAP[a.hair];
    const hairName = hair === 'Buzzed' && a.gender === 'f' ? 'BuzzedFemale' : hair;
    for (const [n, m] of Object.entries(rig.meshes)) {
      if (n.startsWith('Hair_')) m.visible = n === 'Hair_' + hairName || (n === 'Hair_Beard' && a.facial && a.facial !== 'none' && a.gender === 'm');
    }
    // színek: a bőr- és hajtextúra világos, ezért szorzással színezünk
    const sk = new THREE.Color(a.skin);
    const tint = new THREE.Color(Math.min(1.08, sk.r / SKIN_REF.r), Math.min(1.08, sk.g / SKIN_REF.g), Math.min(1.08, sk.b / SKIN_REF.b));
    rig.mats.Skin?.forEach(m => m.color.copy(tint));
    const hc = new THREE.Color(a.hairColor).multiplyScalar(1.7);
    rig.mats.Hair?.forEach(m => m.color.copy(hc));
    rig.mats.Brow?.forEach(m => m.color.copy(hc).multiplyScalar(.7));

    // ---- mérések az új csontvázon
    const head = bpos('Head'), neck = bpos('neck_01'), pel = bpos('pelvis'), up = bpos('upperarm_l');
    const meshTop = 1.0 * new THREE.Box3().setFromObject(rig.meshes.Body).max.y;
    const sHead = (meshTop - head.y) / (OLD.headTop - OLD.head) * 1.05;
    const sTorso = (up.y - pel.y) / (OLD.shoulder - OLD.hips);
    const torsoAnchor = new THREE.Vector3(0, pel.y - (OLD.hips - OLD.hips) * sTorso, pel.z);
    const torso = () => holder('spine_03', torsoAnchor, sTorso);

    if (a.hat) take('Acc_' + a.hat, holder('Head', new THREE.Vector3(0, head.y, head.z), sHead));
    if (a.face) take('Acc_' + a.face, holder('Head', new THREE.Vector3(0, head.y, head.z), sHead));
    if (a.neck) take('Acc_' + a.neck, torso());
    if (a.back === 'cape') {
      const h = torso(); const piv = new THREE.Group(); piv.position.set(0, 1.42 - OLD.hips, -.17); h.add(piv);
      take('Acc_cape', piv, 0, -(1.42 - OLD.hips), .17); rig.cape = piv;
    } else rig.cape = null;
    if (a.back && a.back !== 'cape') {
      const h = torso(); const o = take('Acc_' + a.back, h);
      if (a.back.startsWith('wings') && o) { rig.wings = o; o.userData.base = o.scale.clone(); } else rig.wings = null;
      if (a.back === 'jetpack') for (const sx of [-1, 1]) { const f = flame(1.3); f.position.set(sx * .1, .895 - OLD.hips, -.245); h.add(f); rig.fx.push(f); rig.flames.push(f); }
    } else rig.wings = null;
    // kézben: a régi lelógó alkart (0,-1,0) az új alkar irányába forgatjuk
    const armHolder = side => {
      const e = bpos('lowerarm_' + side), w = bpos('hand_' + side);
      const dir = w.clone().sub(e); const len = dir.length(); dir.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      return holder('lowerarm_' + side, e, len / (OLD.elbow - OLD.wrist), q);
    };
    if (a.hand) take('Acc_' + a.hand, armHolder('r'));
    if (a.look === 'owner') take('Watch', armHolder('r'));
    // rakétacsizma: a bakancs krómra vált, a sarkából láng csap ki
    const rocket = a.feet === 'rocket';
    rig.mats.Boots?.forEach(m => {
      m.color.set(rocket ? '#cfd6e2' : '#0f0f11'); m.metalness = rocket ? .95 : 0; m.roughness = rocket ? .2 : .42;
      m.emissive.set(rocket ? '#0a5f7a' : '#000000'); m.emissiveIntensity = rocket ? .35 : 0;
    });
    if (rocket) for (const side of ['l', 'r']) {
      const ft = bpos('foot_' + side);
      const h = holder('foot_' + side, new THREE.Vector3(ft.x, ft.y - .03, ft.z - .07), 1);
      const f = flame(.9); h.add(f); rig.fx.push(f); rig.flames.push(f);
    }
    // effektek
    if (a.aura) { const f = makeAura(a.aura); root.add(f); rig.fx.push(f); }
    if (a.pet) {
      rig.pet = take('Pet_' + a.pet, new THREE.Group()).parent; rig.pet.scale.setScalar(.62);
      rig.pet.userData.kind = a.pet;
      if (rig.world) { rig.world.add(rig.pet); rig.pet.position.copy(root.position).add(new THREE.Vector3(.7, 1.5, 0)); }
      else { root.add(rig.pet); rig.pet.userData.local = true; }
    }
    rig.play(rig.pick(), 0);
  };

  // ------------------------------------------------------------ animáció
  rig.play = (name, fade = .18, { once = false, speed = 1, done } = {}) => {
    const act = rig.actions[name]; if (!act) return;
    if (once) {
      act.reset(); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true;
      rig.oneShot = { action: act, done, name };
    } else act.setLoop(THREE.LoopRepeat, Infinity);
    act.timeScale = speed;
    if (rig.cur === act) return;
    act.enabled = true; act.setEffectiveWeight(1);
    if (rig.cur && fade > 0) { if (once) act.reset(); act.play(); rig.cur.crossFadeTo(act, fade, false); }
    else { rig.mixer.stopAllAction(); act.play(); }
    rig.cur = act; rig.curName = name;
  };
  // egyszeri mozdulat (dash, gurulás, felhúzódás, landolás) — a vezérlő hívja
  rig.once = (name, { speed = 1, fade = .1 } = {}) => new Promise(res => rig.play(name, fade, { once: true, speed, done: res }));
  const EMO = { dance: 'Dance_Loop', yes: 'Yes', no: 'Idle_No_Loop', arms: 'Idle_FoldArms_Loop', talk: 'Idle_Talking_Loop', punch: 'Punch_Cross',
    wave: 'Yes', dab: 'Punch_Jab', flex: 'Idle_FoldArms_Loop', laugh: 'Idle_Talking_Loop' };
  rig.pick = () => {
    const S = rig.state;
    if (S.sit) return 'Sitting_Idle_Loop';
    if (S.slide) return 'Slide_Loop';
    if (S.air) {
      if (S.flip) return 'NinjaJump_Idle_Loop';
      if (S.hover) return 'Swim_Idle_Loop';
      return 'Jump_Loop';
    }
    const sp = S.speed;
    if (S.crouch) return sp > .05 ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop';
    if (sp > .8) return 'Sprint_Loop';
    if (sp > .42) return 'Jog_Fwd_Loop';
    if (sp > .04) return 'Walk_Loop';
    if (S.emote && EMO[S.emote]) return EMO[S.emote];
    return 'Idle_Loop';
  };
  const lerp = (a, b, k) => a + (b - a) * k;
  rig.update = (dt, worldPos) => {
    const S = rig.state; S.t += dt; S.emoteT += dt; const t = S.t;
    if (!rig.mixer) return;
    if (!rig.oneShot) {
      const want = rig.pick(); const sp = S.speed;
      const ts = want === 'Walk_Loop' ? Math.max(.6, sp / .3) : want === 'Jog_Fwd_Loop' ? Math.max(.8, sp / .62) : want === 'Sprint_Loop' ? Math.max(.85, sp / .95) : 1;
      if (rig.curName !== want) rig.play(want, want === 'Jump_Loop' || want === 'Slide_Loop' ? .12 : .22);
      if (rig.cur) rig.cur.timeScale = ts;
    }
    rig.mixer.update(dt);
    // palást lobog, szárny csapkod, lángok
    if (rig.cape) rig.cape.rotation.x = lerp(rig.cape.rotation.x, -(.05 + S.speed * .55 + (S.air ? .4 : 0)) + Math.sin(t * 7) * .04 * (S.speed + .2), Math.min(1, dt * 5));
    if (rig.wings) { const b = rig.wings.userData.base, f = S.air ? 1 + Math.sin(t * (S.glide ? 4 : 12)) * .12 : 1 + Math.sin(t * 1.6) * .03; rig.wings.scale.set(b.x * f, b.y, b.z * (2 - f)); }
    for (const f of rig.flames) { f.userData.power = lerp(f.userData.power, S.air ? (S.hover ? 1 : .7) : (S.editor ? .35 : 0), Math.min(1, dt * 6)); f.userData.tick(dt, t); }
    for (const f of rig.fx) if (!rig.flames.includes(f)) f.userData.tick?.(dt, t);
    if (rig.shadow) { const h = Math.max(0, S.height || 0); rig.shadow.position.y = .012 - h; rig.shadow.material.opacity = Math.max(.15, 1 - h * .35); }
    if (rig.pet) {
      const bob = Math.sin(t * 2.4) * .08;
      if (rig.pet.userData.local) { rig.pet.position.set(.65, 1.6 + bob, .1); rig.pet.rotation.y = Math.sin(t * .8) * .5; }
      else if (worldPos) {
        const drone = rig.pet.userData.kind === 'drone', a = root.rotation.y + (drone ? t * 1.2 : 0), r = drone ? .9 : .75;
        const target = drone ? new THREE.Vector3(worldPos.x + Math.cos(a) * r, worldPos.y + 1.7 + bob, worldPos.z - Math.sin(a) * r)
          : new THREE.Vector3(worldPos.x + Math.cos(root.rotation.y) * .7, worldPos.y + 1.6 + bob, worldPos.z - Math.sin(root.rotation.y) * .7);
        rig.pet.position.lerp(target, Math.min(1, dt * 4));
        rig.pet.rotation.y = lerp(rig.pet.rotation.y, root.rotation.y, Math.min(1, dt * 3));
      }
    }
  };
  rig.petToWorld = (world) => { rig.world = world; if (rig.pet) { rig.pet.parent?.remove(rig.pet); rig.pet.userData.local = false; world.add(rig.pet); rig.pet.position.copy(root.position).add(new THREE.Vector3(.7, 1.5, 0)); } };
  rig.dispose = () => {
    rig.pet?.parent?.remove(rig.pet);
    root.parent?.remove(root);
    rig.mixer?.stopAllAction();
  };
  await rig.set(av);
  return rig;
}
