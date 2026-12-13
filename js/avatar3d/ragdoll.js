// =====================================================================
//  Ragdoll — egyszerű verlet-fizika a karakter csontvázán (Three.js)
//  A halál pillanatában a csontok helyére részecskéket teszünk, ezeket
//  távolság-kényszerek kötik össze (merev törzs, hajló végtagok, korlátos
//  hajlás), gravitáció, talaj- és dobozütközés hat rájuk. Minden kockában
//  a részecskékből visszaszámoljuk a csontok világ-forgatását:
//    új forgatás = (mostani keret · induló keret⁻¹) · induló forgatás.
//  A csontnevek a Quaternius-rig nevei (pelvis, spine_03, hand_r…).
// =====================================================================
import * as THREE from 'three';

// részecskék: név → csont (a csont fejpontja); T = fejtető (a Head fölött)
const PTS = {
  P: 'pelvis', C: 'spine_03', N: 'neck_01', T: null,
  Sl: 'upperarm_l', El: 'lowerarm_l', Wl: 'hand_l', Sr: 'upperarm_r', Er: 'lowerarm_r', Wr: 'hand_r',
  Hl: 'thigh_l', Kl: 'calf_l', Fl: 'foot_l', Bl: 'ball_l', Hr: 'thigh_r', Kr: 'calf_r', Fr: 'foot_r', Br: 'ball_r',
};
const RAD = { T: .1, C: .12, P: .1, N: .07, Wl: .04, Wr: .04, Bl: .035, Br: .035 };
// a vezérelt csontok szülő→gyerek sorrendben: [csont, elsődleges irány (a→b), oldalirány (c→d)]
const DRIVE = [
  ['pelvis', 'P', 'C', 'Hl', 'Hr'],
  ['spine_03', 'C', 'N', 'Sl', 'Sr'],
  ['neck_01', 'N', 'T', 'Sl', 'Sr'],
  ['upperarm_l', 'Sl', 'El', 'P', 'C'], ['lowerarm_l', 'El', 'Wl', 'P', 'C'],
  ['upperarm_r', 'Sr', 'Er', 'P', 'C'], ['lowerarm_r', 'Er', 'Wr', 'P', 'C'],
  ['thigh_l', 'Hl', 'Kl', 'Hl', 'Hr'], ['calf_l', 'Kl', 'Fl', 'Hl', 'Hr'], ['foot_l', 'Fl', 'Bl', 'Hl', 'Hr'],
  ['thigh_r', 'Hr', 'Kr', 'Hl', 'Hr'], ['calf_r', 'Kr', 'Fr', 'Hl', 'Hr'], ['foot_r', 'Fr', 'Br', 'Hl', 'Hr'],
];
const TORSO = ['P', 'C', 'N', 'Sl', 'Sr', 'Hl', 'Hr'];

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function frame(out, p, a, b, c, d) {
  const x = _a.subVectors(p[b].x, p[a].x).normalize();
  const s = _b.subVectors(p[d].x, p[c].x);
  const z = _c.crossVectors(x, s);
  if (z.lengthSq() < 1e-8) z.set(0, 1, 0).cross(x);
  z.normalize();
  const y = s.crossVectors(z, x).normalize();
  return out.setFromRotationMatrix(_m.makeBasis(x, y, z));
}

/**
 * rig: buildAvatar eredménye (rig.bones). opts: { ground: y, boxes: Box3[], dir: Vector3, power, part: 'head'|'chest'|'legs' }
 * Visszaad: { step(dt), stop() }
 */
export function createRagdoll(rig, { ground = 0, boxes = [], dir = null, power = 3, part = 'chest' } = {}) {
  const B = rig.bones; if (!B?.pelvis) return null;
  rig.model.updateMatrixWorld(true);
  const p = {};
  for (const [k, bn] of Object.entries(PTS)) {
    if (!bn) continue;
    const v = B[bn].getWorldPosition(new THREE.Vector3());
    p[k] = { x: v, o: v.clone(), r: RAD[k] || .05 };
  }
  // fejtető: a nyaktól a fej irányában ~22 cm
  const hd = B.Head.getWorldPosition(new THREE.Vector3());
  const tp = hd.clone().add(hd.clone().sub(p.N.x).setLength(.2));
  p.T = { x: tp, o: tp.clone(), r: RAD.T };

  // kényszerek: [a, b, min, max]
  const cons = [];
  const dist = (a, b) => p[a].x.distanceTo(p[b].x);
  const rigid = (a, b) => { const d = dist(a, b); cons.push([a, b, d, d]); };
  const range = (a, b, lo, hi) => { const d = dist(a, b); cons.push([a, b, d * lo, d * hi]); };
  for (let i = 0; i < TORSO.length; i++) for (let j = i + 1; j < TORSO.length; j++) rigid(TORSO[i], TORSO[j]);
  rigid('N', 'T'); range('C', 'T', .9, 1.03); range('Sl', 'T', .85, 1.15); range('Sr', 'T', .85, 1.15);
  for (const s of ['l', 'r']) {
    rigid('S' + s, 'E' + s); rigid('E' + s, 'W' + s);
    { const L = dist('S' + s, 'E' + s) + dist('E' + s, 'W' + s); cons.push(['S' + s, 'W' + s, L * .3, L]); }
    rigid('H' + s, 'K' + s); rigid('K' + s, 'F' + s); rigid('F' + s, 'B' + s); range('K' + s, 'B' + s, .9, 1.1);
    { const L = dist('H' + s, 'K' + s) + dist('K' + s, 'F' + s); cons.push(['H' + s, 'F' + s, L * .45, L]); }
    // a kéz ne menjen át a törzsön/combon túl közel
    cons.push(['W' + s, 'C', .12, 9]); cons.push(['W' + s, 'P', .1, 9]); cons.push(['K' + s, 'C', .3, 9]);
  }
  cons.push(['Kl', 'Kr', .1, 9]); cons.push(['Fl', 'Fr', .08, 9]); cons.push(['T', 'P', .4, 9]);

  // induló keretek és forgatások
  const drive = DRIVE.filter(d => B[d[0]]).map(([bn, a, b, c, d]) => {
    const bone = B[bn];
    return { bone, a, b, c, d, q0: bone.getWorldQuaternion(new THREE.Quaternion()), f0i: frame(new THREE.Quaternion(), p, a, b, c, d).invert(), pos0: bn === 'pelvis' };
  });

  // lökés: az egész testre kicsi, a találati részre nagyobb, enyhén fölfelé
  // (verlet: a sebesség = elmozdulás / lépésköz, ezért az előző helyzetet toljuk el)
  const H = 1 / 120;
  if (dir) {
    const d = dir.clone(); d.y = Math.max(d.y, 0); d.normalize();
    const hit = part === 'head' ? ['T', 'N'] : part === 'legs' ? ['Kl', 'Kr', 'P'] : ['C', 'Sl', 'Sr'];
    for (const [k, q] of Object.entries(p)) {
      const on = hit.includes(k), v = on ? power : power * .35;
      q.o.addScaledVector(d, -v * H); q.o.y -= (on ? .25 : .08) * power * H;   // enyhén fölfelé is
    }
  }
  // a térd előre bukik, hogy ne merev oszlopként dőljön el
  for (const s of ['l', 'r']) p['K' + s].o.addScaledVector(rig.root.getWorldDirection(_a), -.8 * H);

  const keys = Object.keys(p), G = 9.8;
  let acc = 0, t = 0, still = 0;
  function collide(q) {
    if (q.x.y < ground + q.r) {
      q.x.y = ground + q.r;
      // talajsúrlódás: a vízszintes sebesség nagy része elvész
      q.o.x += (q.x.x - q.o.x) * .35; q.o.z += (q.x.z - q.o.z) * .35;
      if (q.o.y < q.x.y) q.o.y = q.x.y + (q.o.y - q.x.y) * -.2;
    }
    for (const b of boxes) {
      if (b.max.y - b.min.y > 11) continue;
      const v = q.x, r = q.r;
      if (v.x < b.min.x - r || v.x > b.max.x + r || v.y < b.min.y - r || v.y > b.max.y + r || v.z < b.min.z - r || v.z > b.max.z + r) continue;
      const dx1 = v.x - (b.min.x - r), dx2 = (b.max.x + r) - v.x, dy1 = v.y - (b.min.y - r), dy2 = (b.max.y + r) - v.y, dz1 = v.z - (b.min.z - r), dz2 = (b.max.z + r) - v.z;
      const m = Math.min(dx1, dx2, dy1, dy2, dz1, dz2);
      if (m === dy2) { v.y = b.max.y + r; q.o.x += (v.x - q.o.x) * .35; q.o.z += (v.z - q.o.z) * .35; }
      else if (m === dx1) v.x = b.min.x - r; else if (m === dx2) v.x = b.max.x + r;
      else if (m === dz1) v.z = b.min.z - r; else if (m === dz2) v.z = b.max.z + r; else v.y = b.min.y - r;
    }
  }
  function sim(h) {
    let move = 0;
    for (const k of keys) {
      const q = p[k], x = q.x;
      const vx = (x.x - q.o.x) * .995, vy = (x.y - q.o.y) * .995, vz = (x.z - q.o.z) * .995;
      q.o.copy(x);
      x.x += vx; x.y += vy - G * h * h; x.z += vz;
      move += vx * vx + vy * vy + vz * vz;
    }
    for (let it = 0; it < 10; it++) {
      for (const [a, b, lo, hi] of cons) {
        const A = p[a].x, Bv = p[b].x;
        _a.subVectors(Bv, A); const d = _a.length() || 1e-6;
        const want = d < lo ? lo : d > hi ? hi : d; if (want === d) continue;
        _a.multiplyScalar((d - want) / d * .5);
        A.add(_a); Bv.sub(_a);
      }
      for (const k of keys) collide(p[k]);
    }
    return move;
  }
  function pose() {
    for (const dr of drive) {
      const bone = dr.bone, par = bone.parent;
      frame(_q, p, dr.a, dr.b, dr.c, dr.d).multiply(dr.f0i).multiply(dr.q0);   // világ-forgatás
      par.updateWorldMatrix(true, false);
      par.getWorldQuaternion(_q2).invert();
      bone.quaternion.copy(_q2.multiply(_q));
      if (dr.pos0) bone.position.copy(par.worldToLocal(_b.copy(p.P.x)));
      bone.updateMatrixWorld(true);
    }
  }
  pose();
  return {
    points: p,
    get t() { return t; },
    step(dt) {
      t += dt; acc = Math.min(acc + dt, .1);
      while (acc >= H) { acc -= H; const mv = sim(H); still = mv < 1e-9 ? still + H : 0; }
      if (still < 1) pose();     // ha már nyugalomban van, nem számolunk feleslegesen
    },
    center: () => p.P.x,
  };
}
