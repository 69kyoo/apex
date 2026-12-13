// =====================================================================
//  3D avatar — valódi, csontvázas karakter (Three.js)
//  Testek: Quaternius „Universal Base Characters" (CC0), Blenderben
//  felöltöztetve a gyári munkaruhába (tools/blender/characters.py →
//  assets/models/char_m.glb, char_f.glb). Animációk: Quaternius „Universal
//  Animation Library" 1+2 (CC0) → assets/models/anims.glb, közös csontváz.
//  Kiegészítők: assets/models/gear.glb (tools/blender/gear.py) — mindkét
//  nemre külön, a test alap pózában modellezve; a „bone" extra mondja meg,
//  melyik csonthoz rögzítjük. Effektek: aurák, rakétaláng, kísérők.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { normAv } from './catalog.js';
import { captureRef, buildAllMoves, IDLE_MOVES } from './moves.js';
import { createRagdoll } from './ragdoll.js';
const moveCache = {};   // nemenként: saját mozdulatok (moves.js) klipjei

const V = 'v=4';   // char_*.glb: tools/blender/detail.py + cute.py utómenet (cuki arányok, meshopt)
// a cute.py ugyanezekkel a szorzókkal nagyította a testrészeket a csukló körül → a kiegészítők is így kerülnek fel
const CHIBI = { Head: [1.58, 1.58, 1.58], hand_l: [1.12, 1.12, 1.12], hand_r: [1.12, 1.12, 1.12], foot_l: [1.16, 1, 1.16], foot_r: [1.16, 1, 1.16] };
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = {};
const load = url => (cache[url] ||= loader.loadAsync(url));
export function loadAvatarLib() {
  return load('assets/models/gear.glb?v=2').then(g => {
    if (g.userData.map) return g.userData.map;
    const map = {};
    g.scene.updateMatrixWorld(true);
    for (const c of g.scene.children) map[c.name] = c;
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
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
  } else if (kind === 'flake') {
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.translate(32, 32);
    for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26); g.moveTo(0, -15); g.lineTo(-8, -22); g.moveTo(0, -15); g.lineTo(8, -22); g.stroke(); }
  } else if (kind === 'heart') {
    const r = g.createLinearGradient(0, 8, 0, 60); r.addColorStop(0, '#ff9ed2'); r.addColorStop(1, '#ff2d7a');
    g.fillStyle = r; g.beginPath(); g.moveTo(32, 58); g.bezierCurveTo(-8, 30, 8, 2, 32, 18); g.bezierCurveTo(56, 2, 72, 30, 32, 58); g.fill();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(20, 20, 6, 4, -.6, 0, 7); g.fill();
  } else if (kind === 'star') {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(255,255,255,.9)'); r.addColorStop(.4, 'rgba(255,255,255,.15)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,255,255,.95)';
    g.beginPath(); g.moveTo(32, 2); g.lineTo(35, 29); g.lineTo(62, 32); g.lineTo(35, 35); g.lineTo(32, 62); g.lineTo(29, 35); g.lineTo(2, 32); g.lineTo(29, 29); g.fill();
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
  if (type === 'snow') {
    // saját kis hófelhő a fej fölött, belőle hull a hó
    const p = particles(70, 0xffffff, .075, 'flake', THREE.NormalBlending); g.add(p);
    const cloud = particles(18, 0xdfe9ff, .55, 'dot', THREE.NormalBlending); cloud.material.opacity = .55; g.add(cloud);
    const ca = cloud.geometry.attributes.position;
    for (let i = 0; i < 18; i++) ca.setXYZ(i, Math.cos(i * 2.1) * .32 * Math.random(), 2.45 + Math.random() * .12, Math.sin(i * 2.1) * .32 * Math.random());
    g.userData.tick = (dt, t) => {
      const a = p.geometry.attributes.position;
      p.userData.v.forEach((v, i) => {
        if (v.y < 0) Object.assign(v, { x: (Math.random() - .5) * .8, y: 2.4, z: (Math.random() - .5) * .8, vy: -(.35 + Math.random() * .3), ph: Math.random() * 6 });
        v.y += v.vy * dt; v.ph = (v.ph || 0) + dt * 2;
        a.setXYZ(i, v.x + Math.sin(v.ph) * .06, v.y, v.z + Math.cos(v.ph * .8) * .06);
      });
      a.needsUpdate = true; cloud.rotation.y = t * .2;
    };
  }
  if (type === 'hearts') {
    const p = particles(26, 0xffffff, .16, 'heart', THREE.NormalBlending); g.add(p);
    const glow = particles(20, 0xff6fb5, .12, 'spark'); g.add(glow);
    g.userData.tick = (dt, t) => {
      const a = p.geometry.attributes.position;
      p.userData.v.forEach((v, i) => {
        v.life -= dt * .4;
        if (v.life <= 0) { const an = Math.random() * 6.28, r = .3 + Math.random() * .3; Object.assign(v, { x: Math.cos(an) * r, y: .3 + Math.random() * .6, z: Math.sin(an) * r, life: 1, ph: Math.random() * 6 }); }
        v.y += dt * .35; v.ph = (v.ph || 0) + dt * 3;
        a.setXYZ(i, v.x + Math.sin(v.ph) * .05, v.y, v.z);
      });
      a.needsUpdate = true; p.material.size = .15 + Math.sin(t * 6) * .02;
      const b = glow.geometry.attributes.position;
      for (let i = 0; i < 20; i++) { const an = t * 1.5 + i * .314, r = .45; b.setXYZ(i, Math.cos(an) * r, 1 + Math.sin(an * 3) * .4, Math.sin(an) * r); }
      b.needsUpdate = true;
    };
  }
  if (type === 'galaxy') {
    // két ferde gyűrűben keringő csillagok + lassan forgó csillagköd
    const rings = [[0xb89bff, .55, .35, 1.1], [0x7fe3ff, .7, -.5, .8]].map(([c, r, tilt, sp]) => {
      const p = particles(60, c, .09, 'star'); g.add(p);
      p.userData.r = r; p.userData.tilt = tilt; p.userData.sp = sp; return p;
    });
    const neb = particles(40, 0xd36bff, .35, 'dot'); neb.material.opacity = .35; g.add(neb);
    const na = neb.geometry.attributes.position;
    for (let i = 0; i < 40; i++) { const an = Math.random() * 6.28, r = .25 + Math.random() * .4; na.setXYZ(i, Math.cos(an) * r, .2 + Math.random() * 1.8, Math.sin(an) * r); }
    g.userData.tick = (dt, t) => {
      for (const p of rings) {
        const a = p.geometry.attributes.position, { r, tilt, sp } = p.userData;
        for (let i = 0; i < 60; i++) {
          const an = t * sp + i / 60 * 6.28, x = Math.cos(an) * r, z = Math.sin(an) * r;
          a.setXYZ(i, x, 1.05 + z * Math.sin(tilt) + Math.sin(an * 5 + t) * .02, z * Math.cos(tilt));
        }
        a.needsUpdate = true;
      }
      neb.rotation.y = t * .15; neb.material.size = .33 + Math.sin(t * 2) * .04;
    };
  }
  if (type === 'aurora') {
    // északi fény: hullámzó, színátmenetes fényfüggöny körben a karakter körül
    const geo = new THREE.CylinderGeometry(.75, .75, 1.6, 64, 8, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 } },
      vertexShader: `uniform float uT; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; float a = atan(p.z, p.x);
        p.xz *= 1. + .12 * sin(a * 5. + uT * 1.3 + p.y * 2.) + .06 * sin(a * 11. - uT * 2.);
        p.y += .08 * sin(a * 3. + uT); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv; void main(){
        float band = smoothstep(0., .35, vUv.y) * smoothstep(1., .55, vUv.y);
        float rays = .55 + .45 * sin(vUv.x * 80. + uT * 3. + sin(vUv.x * 13. + uT) * 3.);
        vec3 c = mix(vec3(.1, 1., .6), vec3(.6, .3, 1.), smoothstep(.3, .9, vUv.y + .15 * sin(vUv.x * 20. + uT)));
        gl_FragColor = vec4(c * band * rays * .55, 1.); }`,
    });
    const m = new THREE.Mesh(geo, mat); m.position.y = 1.15; m.frustumCulled = false; g.add(m);
    const sp = particles(30, 0xb6ffe0, .07, 'spark'); g.add(sp);
    g.userData.tick = (dt, t) => {
      mat.uniforms.uT.value = t;
      const a = sp.geometry.attributes.position;
      sp.userData.v.forEach((v, i) => { v.life -= dt * .5; if (v.life <= 0) { const an = Math.random() * 6.28; Object.assign(v, { x: Math.cos(an) * .7, y: .4 + Math.random() * 1.4, z: Math.sin(an) * .7, life: 1 }); } v.y += dt * .3; a.setXYZ(i, v.x, v.y, v.z); });
      a.needsUpdate = true;
    };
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
  const rig = { root, body, av: null, mats: {}, fx: [], flames: [], parts: [], wings: [], spin: [], cape: null, actions: {}, cur: null, oneShot: null,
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
    // az animációk medence-magassága kb. 6 cm-rel a padló alá vinné a cipőt (a vastag talp eltűnne)
    model.position.y = .055;
    body.add(model);
    rig.mixer = new THREE.AnimationMixer(model);
    rig.actions = {}; rig.cur = null;
    rig.mixer.addEventListener('finished', e => { if (rig.oneShot && e.action === rig.oneShot.action) { const cb = rig.oneShot.done; rig.oneShot = null; cb?.(); } });
    for (const [n, c] of Object.entries(clips)) rig.actions[n] = rig.mixer.clipAction(c);
    // saját mozdulatok: az alap állókép (Idle első képkockája) alapján, nemenként egyszer
    if (!moveCache[g] && rig.actions.Idle_Loop) {
      rig.actions.Idle_Loop.reset().play(); rig.mixer.update(0);
      moveCache[g] = buildAllMoves(captureRef(model, body));
      rig.mixer.stopAllAction();
    }
    for (const [n, c] of Object.entries(moveCache[g] || {})) rig.actions[n] = rig.mixer.clipAction(c);
  }

  // ---- kiegészítő a csontra: a gear.glb részei a karakter alap pózában, a
  // karakter koordinátáiban állnak; a csonthoz képesti helyüket az eredeti
  // (nem animált) betöltött jelenet csontjaiból számoljuk.
  const restInv = {};
  function boneRestInv(gltf, name) {
    const key = rig.gender + name;
    if (!restInv[key]) { gltf.scene.updateMatrixWorld(true); const b = gltf.scene.getObjectByName(name); restInv[key] = b ? b.matrixWorld.clone().invert() : null; }
    return restInv[key];
  }
  function attach(gltf, id) {
    const src = L[`Acc_${id}_${rig.gender}`]; if (!src) return [];
    const out = [];
    for (const p of src.children) {
      const boneName = p.userData.bone, bone = rig.bones[boneName], inv = boneName && boneRestInv(gltf, boneName);
      if (!bone || !inv) continue;
      const h = new THREE.Group(); inv.decompose(h.position, h.quaternion, h.scale);
      const o = p.clone(true);
      const sc = CHIBI[boneName];
      if (sc) {   // a csukló (a csont nyugalmi helye) körül nagyítjuk, mint a testet
        _p.setFromMatrixPosition(_m1.copy(inv).invert());
        o.applyMatrix4(_m1.makeTranslation(_p.x, _p.y, _p.z).multiply(_m2.makeScale(...sc)).multiply(_m2.clone().makeTranslation(-_p.x, -_p.y, -_p.z)));
      }
      h.add(o); bone.add(h); rig.parts.push(h);
      o.userData.base = o.quaternion.clone();
      o.traverse(n => {
        if (n.userData.fx === 'flame') { const f = flame(id === 'rocket' ? .8 : 1.25); n.add(f); rig.fx.push(f); rig.flames.push(f); }
        if (n.userData.spin) rig.spin.push(n);
      });
      if (o.userData.flap) rig.wings.push(o);
      if (o.userData.cape) rig.cape = o;
      out.push(o);
    }
    return out;
  }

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

    // ---- kiegészítők
    rig.cape = null; rig.wings = []; rig.spin = [];
    for (const slot of ['hat', 'face', 'neck', 'back', 'hand']) if (a[slot]) attach(gltf, a[slot]);
    if (a.look === 'owner') attach(gltf, 'watch');
    // rakétacsizma: krómozott bakancs + a sarkán fúvóka lánggal
    const rocket = a.feet === 'rocket';
    rig.mats.Boots?.forEach(m => {
      m.color.set(rocket ? '#cfd6e2' : '#0f0f11'); m.metalness = rocket ? .95 : 0; m.roughness = rocket ? .2 : .42;
      m.emissive.set('#000000'); m.emissiveIntensity = 0;
    });
    if (rocket) attach(gltf, 'rocket');
    // effektek
    if (a.aura) { const f = makeAura(a.aura); root.add(f); rig.fx.push(f); }
    if (a.pet) {
      const src = L['Pet_' + a.pet]; rig.pet = new THREE.Group();
      if (src) { const o = src.clone(true); o.position.set(0, 0, 0); rig.pet.add(o); o.traverse(n => { if (n.userData.spin) rig.spin.push(n); }); }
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
  const EMO = { dance: 'Dance_Loop', yes: 'Yes', no: 'Idle_No_Loop', arms: 'Idle_FoldArms_Loop', talk: 'Idle_Talking_Loop', punch: 'Punch_Cross' };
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
    // hiszterézis: a küszöb körül nem villog a két járásmód között
    const cn = rig.curName, h = (n, up, down) => sp > (cn === n ? down : up);
    if (h('Sprint_Loop', .8, .74)) return 'Sprint_Loop';
    if (h('Jog_Fwd_Loop', .42, .37)) return 'Jog_Fwd_Loop';
    if (h('Walk_Loop', .04, .025)) return 'Walk_Loop';
    if (S.emote) { const e = EMO[S.emote] || 'Mv_' + S.emote; if (rig.actions[e]) return e; }
    return 'Idle_Loop';
  };
  const lerp = (a, b, k) => a + (b - a) * k;
  const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
  rig.update = (dt, worldPos) => {
    const S = rig.state; S.t += dt; S.emoteT += dt; const t = S.t;
    if (!rig.mixer) return;
    if (rig.rag) { rig.rag.step(dt); finishUpdate(dt, worldPos); return; }
    if (!rig.oneShot) {
      const want = rig.pick(); const sp = S.speed;
      const ts = want === 'Walk_Loop' ? Math.max(.6, sp / .3) : want === 'Jog_Fwd_Loop' ? Math.max(.8, sp / .62) : want === 'Sprint_Loop' ? Math.max(.85, sp / .95) : 1;
      // sokáig állva magától mozdul egyet (körülnéz, nyújtózik, órára néz…)
      if (want === 'Idle_Loop' && !S.noIdleFx) {
        S.idleT = (S.idleT || 0) + dt; S.idleNext ||= 7 + Math.random() * 7;
        if (S.idleT > S.idleNext) { S.idleT = 0; S.idleNext = 9 + Math.random() * 9; const mv = 'Mv_' + IDLE_MOVES[Math.floor(Math.random() * IDLE_MOVES.length)]; if (rig.actions[mv]) { rig.once(mv, { fade: .45 }); rig.mixer.update(dt); return finishUpdate(dt, worldPos); } }
      } else S.idleT = 0;
      if (rig.curName !== want) rig.play(want, want === 'Jump_Loop' || want === 'Slide_Loop' ? .12 : want.startsWith('Mv_') || rig.curName?.startsWith('Mv_') ? .3 : .22);
      // a lépés üteme a valódi sebességhez igazodik, simítva (nincs ugrás az ütemben)
      rig._ts = rig.curName === want && rig._ts ? lerp(rig._ts, ts, Math.min(1, dt * 8)) : ts;
      if (rig.cur) rig.cur.timeScale = rig._ts;
    }
    rig.mixer.update(dt);
    finishUpdate(dt, worldPos);
  };
  // testdőlés: kanyarban befelé (centripetális gyorsulás), gyorsításkor előre, fékezéskor hátra
  let lastYaw = null, yawRate = 0, lastSp = 0, accF = 0;
  function lean(dt) {
    const S = rig.state, k = Math.min(1, dt * 7);
    if (rig.rag || dt <= 0) return;
    const y = root.rotation.y;
    if (lastYaw !== null) { const d = ((y - lastYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; yawRate = lerp(yawRate, d / dt, Math.min(1, dt * 10)); }
    lastYaw = y;
    const v = Math.min(1.3, S.speed || 0) * 8.2;
    accF = lerp(accF, ((S.speed || 0) - lastSp) * 8.2 / dt, Math.min(1, dt * 6)); lastSp = S.speed || 0;
    const ground = !S.air && !S.sit && !S.emote;
    const roll = ground ? Math.max(-.22, Math.min(.22, -Math.atan(v * yawRate / 9.8) * .45)) : 0;
    const pitch = ground ? Math.max(-.08, Math.min(.12, accF * .012 + v * .006)) : 0;
    body.rotation.z = lerp(body.rotation.z, roll, k);
    body.rotation.x = lerp(body.rotation.x, pitch, k);
  }
  // ragdoll: halálkor a csontváz összeesik (ragdoll.js), újraéledéskor visszaáll az animáció
  rig.ragdoll = (opts = {}) => {
    if (!rig.model || rig.rag) return;
    rig.oneShot = null;
    body.rotation.set(0, 0, 0); rig.model.updateMatrixWorld(true);
    rig.rag = createRagdoll(rig, opts);
    if (rig.__wm) rig.__wm.visible = false;
  };
  rig.ragdollStop = () => {
    if (!rig.rag) return;
    rig.rag = null; rig.cur = null; rig.curName = null; rig._ts = 0;
    rig.mixer?.stopAllAction();
    if (rig.__wm) rig.__wm.visible = true;
    rig.play(rig.pick(), 0); rig.mixer?.update(0);
  };
  function finishUpdate(dt, worldPos) {
    const S = rig.state, t = S.t;
    lean(dt);
    // palást lobog, szárny csapkod, lángok
    if (rig.cape) rig.cape.rotation.x = lerp(rig.cape.rotation.x, (.03 + Math.min(1.2, S.speed) * .3 + (S.air ? .22 : 0) + (S.slide ? .3 : 0)) + Math.sin(t * 7.5) * .035 * (S.speed + .25), Math.min(1, dt * 5));
    for (const w of rig.wings) {
      // szárnycsapás a függőleges tengely körül; levegőben nagyobb, siklásnál kiterítve
      const amp = S.glide ? .06 : S.air ? .55 : .07, sp = S.glide ? 3 : S.air ? 11 : 1.6, open = S.glide ? .55 : S.air ? .2 : 0;
      const ang = (open + Math.sin(t * sp) * amp) * w.userData.flap;
      w.userData.ang = lerp(w.userData.ang || 0, ang, Math.min(1, dt * 10));
      w.quaternion.copy(w.userData.base).premultiply(_q.setFromAxisAngle(_up, -w.userData.ang));
    }
    for (const n of rig.spin) n.rotation.y += dt * n.userData.spin;
    for (const f of rig.flames) { f.userData.power = lerp(f.userData.power, S.air ? (S.hover ? 1 : .7) : (S.editor ? .35 : 0), Math.min(1, dt * 6)); f.userData.tick(dt, t); }
    for (const f of rig.fx) if (!rig.flames.includes(f)) f.userData.tick?.(dt, t);
    if (rig.shadow) { const h = Math.max(0, S.height || 0); rig.shadow.position.y = .012 - h; rig.shadow.material.opacity = Math.max(.15, 1 - h * .35); }
    if (rig.pet) {
      const bob = Math.sin(t * 2.4) * .08;
      const ground = rig.pet.userData.kind === 'snowman';   // a hóember a földön totyog mellettünk
      if (rig.pet.userData.local) { rig.pet.position.set(.65, ground ? .17 + Math.abs(Math.sin(t * 3)) * .03 : 1.6 + bob, .1); rig.pet.rotation.y = Math.sin(t * .8) * .5; }
      else if (ground && worldPos) {
        const a = root.rotation.y, hop = Math.abs(Math.sin(t * 7)) * Math.min(1, S.speed * 3) * .08;
        const target = new THREE.Vector3(worldPos.x + Math.cos(a) * .75, worldPos.y + .17 + hop, worldPos.z - Math.sin(a) * .75);
        rig.pet.position.lerp(target, Math.min(1, dt * 5)); rig.pet.position.y = target.y;
        rig.pet.rotation.y = lerp(rig.pet.rotation.y, root.rotation.y, Math.min(1, dt * 4));
      }
      else if (worldPos) {
        const drone = rig.pet.userData.kind === 'drone', a = root.rotation.y + (drone ? t * 1.2 : 0), r = drone ? .9 : .75;
        const target = drone ? new THREE.Vector3(worldPos.x + Math.cos(a) * r, worldPos.y + 1.7 + bob, worldPos.z - Math.sin(a) * r)
          : new THREE.Vector3(worldPos.x + Math.cos(root.rotation.y) * .7, worldPos.y + 1.6 + bob, worldPos.z - Math.sin(root.rotation.y) * .7);
        rig.pet.position.lerp(target, Math.min(1, dt * 4));
        rig.pet.rotation.y = lerp(rig.pet.rotation.y, root.rotation.y, Math.min(1, dt * 3));
      }
    }
  }
  rig.petToWorld = (world) => { rig.world = world; if (rig.pet) { rig.pet.parent?.remove(rig.pet); rig.pet.userData.local = false; world.add(rig.pet); rig.pet.position.copy(root.position).add(new THREE.Vector3(.7, 1.5, 0)); } };
  rig.dispose = () => {
    rig.pet?.parent?.remove(rig.pet);
    root.parent?.remove(root);
    rig.mixer?.stopAllAction();
  };
  await rig.set(av);
  return rig;
}
