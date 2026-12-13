// =====================================================================
//  Saját mozdulatok: emote-ok, táncok, idle-mozdulatok
//  A Quaternius-csomagban csak egy tánc van, ezért a többit itt, kódból
//  „animáljuk": minden mozdulat egy függvény, ami az idő függvényében
//  megmondja, melyik csont hogyan forduljon el a KARAKTER terében
//  (x = a karakter bal keze felé, y = fel, z = előre). Ebből mintavétellel
//  rendes AnimationClip lesz, ugyanúgy keveredik, mint a gyáriak.
//  A forgatások hierarchikusak (mint egy bábunál): ha a felkar elfordul,
//  az alkar vele megy, és az alkar saját hajlítása ehhez adódik.
// =====================================================================
import * as THREE from 'three';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
const sin = Math.sin, cos = Math.cos;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
// fel-le „hullám" 0..1 között, ütemre
const beat = (t, f, ph = 0) => .5 - .5 * cos(TAU * (t * f + ph));
// be-ki úsztatás egyszeri mozdulatnál
const env = (t, T, a = .35) => ease(t / a) * ease((T - t) / a);

// ---------------------------------------------------------------- mozdulatok
// Minden mozdulat: { T: hossz (mp), loop, f(t, P) }, ahol P segédfüggvények:
//   P.arm(side, { out, fwd, inw, elbow, twist, wrist })   — side: 'l' | 'r'
//   P.leg(side, { fwd, out, knee }), P.spine({ bend, side, twist }),
//   P.head({ nod, turn, tilt }), P.hip(dx, dy, dz), P.hipRot({ x, y, z })
// A szögek fokban. arm.out: oldalra emelés, arm.fwd: előre emelés,
// arm.inw: befelé (a test elé) fordítás, elbow: könyökhajlítás.
export const MOVES = {
  // ---------------- emote-ok
  wave: { T: 2.4, loop: true, f(t, P) {
    P.arm('r', { out: 150 + sin(t * 9) * 14, fwd: 15, elbow: 25 + sin(t * 9) * 18, twist: -40 });
    P.arm('l', { out: 8 });
    P.head({ turn: -8, tilt: 6 }); P.spine({ side: -4 });
  } },
  clap: { T: 1.2, loop: true, f(t, P) {
    const c = beat(t, 2.5);
    for (const s of ['l', 'r']) P.arm(s, { fwd: 52, inw: 18 + c * 22, elbow: 62 - c * 10 });
    P.head({ nod: 5 + c * 4 }); P.hip(0, -c * .01, 0);
  } },
  salute: { T: 3, loop: true, f(t, P) {
    P.arm('r', { out: 92, fwd: 38, elbow: 138, twist: -30, wrist: 10 });
    P.arm('l', { out: 6 });
    P.spine({ bend: -4 }); P.head({ nod: -4 });
  } },
  bow: { T: 3, loop: true, f(t, P) {
    const k = ease(Math.min(t, 3 - t) / .8);
    P.spine({ bend: 42 * k }); P.head({ nod: 14 * k });
    P.arm('r', { fwd: 18 * k, inw: 30 * k, elbow: 85 * k }); P.arm('l', { out: 12 * k, fwd: -10 * k });
    P.hip(0, 0, -.06 * k);
  } },
  cheer: { T: 1.6, loop: true, f(t, P) {
    const j = beat(t, 1.25);
    for (const s of ['l', 'r']) P.arm(s, { out: 150 + j * 12, fwd: 15, elbow: 22 - j * 15 });
    P.head({ nod: -12 }); P.hip(0, j * .1, 0);
    for (const s of ['l', 'r']) P.leg(s, { fwd: 10 * (1 - j), knee: 25 * (1 - j) });
  } },
  heart: { T: 2.4, loop: true, f(t, P) {
    const b = beat(t, 1.25) * .5;
    for (const s of ['l', 'r']) P.arm(s, { fwd: 72, inw: 30, elbow: 100, wrist: -25 });
    P.head({ tilt: 10 * sin(t * 2.6), nod: -4 }); P.spine({ side: 5 * sin(t * 2.6) });
    P.hip(0, -b * .02, 0);
  } },
  facepalm: { T: 2.6, loop: true, f(t, P) {
    P.arm('r', { fwd: 70, inw: 34, elbow: 142, twist: 20 });
    P.arm('l', { out: 6, fwd: 6 });
    P.head({ nod: 22, turn: sin(t * 5) * 9 }); P.spine({ bend: 10 });
  } },
  // ---------------- táncok
  bounce: { T: 1.0, loop: true, f(t, P) {
    const b = beat(t, 2), s = sin(TAU * t);
    P.hip(s * .03, -b * .07, 0); P.hipRot({ y: s * 10 });
    for (const sd of ['l', 'r']) P.leg(sd, { fwd: 14 * b, knee: 30 * b, out: 5 });
    P.arm('l', { out: 22, fwd: 30 + s * 30, elbow: 70 + b * 20 }); P.arm('r', { out: 22, fwd: 30 - s * 30, elbow: 70 + b * 20 });
    P.spine({ bend: 8 * b, twist: -s * 10 }); P.head({ nod: 12 * b - 4 });
  } },
  disco: { T: 1.6, loop: true, f(t, P) {
    const k = sin(TAU * t / 1.6), up = k > 0 ? 1 : 0, sw = ease(Math.abs(k) * 1.4);
    P.arm('r', { out: 40 + 100 * (up ? sw : 0), fwd: 20, inw: up ? 0 : 40 * sw, elbow: 10 });
    P.arm('l', { out: 20, fwd: 30, inw: 25, elbow: 95, wrist: 10 });
    P.hip(k * .05, -Math.abs(k) * .03, 0); P.hipRot({ z: -k * 8, y: k * 12 });
    P.leg('l', { out: 8, knee: 12 * (1 - up) }); P.leg('r', { out: 6, knee: 18 * up, fwd: 8 * up });
    P.spine({ side: k * 8 }); P.head({ turn: k * 25, tilt: -k * 8 });
  } },
  robot: { T: 2.4, loop: true, f(t, P) {
    // lépcsős, „gépies" mozgás: 0,3 mp-enként ugrik a következő pózba
    const q = Math.floor(t / .3), poses = [[90, 0, 90], [90, 90, 0], [0, 90, 90], [90, 90, 90], [45, 45, 90], [90, 0, 0], [0, 90, 0], [90, 45, 90]];
    const [a, b, e] = poses[q % 8];
    P.arm('l', { out: a * .9, fwd: 0, elbow: e, twist: 0 }); P.arm('r', { out: b * .9, fwd: 0, elbow: 90 - e * .5 });
    P.head({ turn: [0, 30, 0, -30][q % 4] }); P.spine({ twist: [0, 8, 0, -8][q % 4] });
    P.hip(0, -(q % 2) * .02, 0); P.leg('l', { knee: (q % 2) * 10 }); P.leg('r', { knee: ((q + 1) % 2) * 10 });
  } },
  floss: { T: .8, loop: true, f(t, P) {
    const s = sin(TAU * t / .8), c = cos(TAU * t / .8);
    // karok kinyújtva lengenek: egyszer a csípő elé, egyszer mögé
    P.arm('l', { out: 22 + s * 18, fwd: c * 32, elbow: 6 });
    P.arm('r', { out: 22 - s * 18, fwd: -c * 32, elbow: 6 });
    P.hip(-s * .06, -.02, 0); P.hipRot({ z: s * 12 });
    P.spine({ side: -s * 8 }); P.head({ tilt: s * 6 });
    P.leg('l', { out: 4, knee: 8 }); P.leg('r', { out: 4, knee: 8 });
  } },
  jacks: { T: .9, loop: true, f(t, P) {
    const j = beat(t, 1 / .9), h = sin(Math.PI * ((t / .9 * 2) % 1));
    for (const s of ['l', 'r']) { P.arm(s, { out: 10 + j * 155, elbow: 8 }); P.leg(s, { out: j * 16, knee: 10 * (1 - h) }); }
    P.hip(0, h * .09 - .01, 0); P.head({ nod: -5 });
  } },
  jingle: { T: 1.2, loop: true, f(t, P) {
    // csengő-tánc: oldalra szökdel, a feje fölött rázza a „csengőket"
    const p = t / 1.2, side = sin(TAU * p), hop = Math.abs(sin(TAU * p * 2)), sh = sin(t * 40) * 6;
    P.hip(side * .12, hop * .07, 0); P.hipRot({ y: side * 15, z: -side * 6 });
    P.arm('l', { out: 140 + sh, fwd: 10, elbow: 30 + sh }); P.arm('r', { out: 140 - sh, fwd: 10, elbow: 30 - sh });
    P.leg('l', { out: 10 + side * 10, knee: 20 * (1 - hop) }); P.leg('r', { out: 10 - side * 10, knee: 20 * hop, fwd: 10 * hop });
    P.spine({ side: -side * 10 }); P.head({ tilt: side * 14, nod: -6 });
  } },
  // ---------------- idle-mozdulatok (egyszer futnak le, ha sokáig állsz)
  idle_look: { T: 4, f(t, P) {
    const k = env(t, 4, .6), a = sin(TAU * t / 4) * 55;
    P.head({ turn: a * k, nod: -4 * k }); P.spine({ twist: a * .25 * k });
  } },
  idle_stretch: { T: 3.6, f(t, P) {
    const k = env(t, 3.6, 1);
    for (const s of ['l', 'r']) P.arm(s, { out: 165 * k, fwd: 10 * k, inw: 12 * k, elbow: 10 });
    P.spine({ bend: -14 * k, side: sin(t * 2) * 6 * k }); P.head({ nod: -18 * k });
    P.hip(0, .02 * k, 0);
  } },
  idle_watch: { T: 3, f(t, P) {
    const k = env(t, 3, .6);
    P.arm('l', { fwd: 62 * k, inw: 38 * k, elbow: 108 * k, twist: 60 * k });
    P.head({ nod: 26 * k, turn: 16 * k });
  } },
  idle_shift: { T: 3.4, f(t, P) {
    const k = env(t, 3.4, .9);
    P.hip(.045 * k, -.012 * k, 0); P.hipRot({ z: 6 * k });
    P.leg('r', { knee: 16 * k, fwd: 6 * k, out: 4 * k }); P.spine({ side: -5 * k }); P.head({ tilt: 4 * k });
    P.arm('l', { out: 10 * k, fwd: 18 * k, inw: 20 * k, elbow: 40 * k }); P.arm('r', { out: 10 * k, fwd: 18 * k, inw: 20 * k, elbow: 40 * k });
  } },
};
export const IDLE_MOVES = ['idle_look', 'idle_stretch', 'idle_watch', 'idle_shift'];

// ---------------------------------------------------------------- mintavétel → AnimationClip
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

// ref: a karakter egy állóképe (Idle_Loop első képkockája) — minden csont
// helyi és karaktertérbeli forgatása. holder: a karakter tere (+Z előre).
export function captureRef(model, holder) {
  holder.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  const ref = { bones: {}, order: [] };
  model.traverse(o => {
    if (!o.isBone) return;
    const wm = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const wq = new THREE.Quaternion(); wm.decompose(_v, wq, new THREE.Vector3());
    const pm = new THREE.Matrix4().multiplyMatrices(inv, o.parent.matrixWorld);
    const pq = new THREE.Quaternion(); pm.decompose(new THREE.Vector3(), pq, new THREE.Vector3());
    ref.bones[o.name] = { local: o.quaternion.clone(), pos: o.position.clone(), world: wq, parentWorld: pq, parentMat: pm, worldPos: new THREE.Vector3().setFromMatrixPosition(wm) };
    ref.order.push(o.name);
  });
  // melyik oldalon van a bal kar? (a karakter terében)
  ref.L = Math.sign(ref.bones.upperarm_l.worldPos.x) || 1;
  return ref;
}

function poseFns(ref, out) {
  const L = ref.L;
  const sg = s => s === 'l' ? L : -L;           // bal oldal: +, jobb: − (x tengely mentén)
  const rot = (bone, list) => {
    const q = out.rot[bone] ||= new THREE.Quaternion();
    for (const [ax, deg] of list) if (deg) q.multiply(_q.setFromAxisAngle(AX[ax], deg * D2R));
  };
  return {
    arm(s, { out: o = 0, fwd = 0, inw = 0, elbow = 0, twist = 0, wrist = 0 } = {}) {
      const k = sg(s);
      // felkar: oldalra (z körül), előre (x körül), befelé (y körül); a sorrend a „bábus" érzethez igazítva
      rot(`upperarm_${s}`, [['y', -k * inw], ['x', -fwd], ['z', k * o], ['y', k * twist]]);
      rot(`lowerarm_${s}`, [['x', -elbow]]);
      if (wrist) rot(`hand_${s}`, [['x', -wrist]]);
    },
    leg(s, { fwd = 0, out: o = 0, knee = 0 } = {}) {
      const k = sg(s);
      rot(`thigh_${s}`, [['x', -fwd - knee * .5], ['z', k * o]]);
      rot(`calf_${s}`, [['x', knee]]);
      rot(`foot_${s}`, [['x', -knee * .5 + fwd * .5]]);
    },
    spine({ bend = 0, side = 0, twist = 0 } = {}) {
      for (const [b, w] of [['spine_01', .3], ['spine_02', .35], ['spine_03', .35]]) rot(b, [['x', bend * w], ['z', -side * w], ['y', twist * w]]);
    },
    head({ nod = 0, turn = 0, tilt = 0 } = {}) {
      rot('neck_01', [['x', nod * .4], ['y', turn * .4], ['z', -tilt * .4]]);
      rot('Head', [['x', nod * .6], ['y', turn * .6], ['z', -tilt * .6]]);
    },
    hip(dx = 0, dy = 0, dz = 0) { out.hip.set(dx * L, dy, dz); },
    hipRot({ x = 0, y = 0, z = 0 } = {}) { rot('pelvis', [['x', x], ['y', y], ['z', z * L]]); },
  };
}

// Egy mozdulatból AnimationClip. A nem érintett csontok az alap állóképben
// maradnak (így nem ugrik T-pózba semmi).
export function buildMoveClip(name, mv, ref, fps = 30) {
  const n = Math.max(2, Math.round(mv.T * fps) + 1), times = new Float32Array(n);
  const qv = {}, pv = new Float32Array(n * 3);
  for (const b of ref.order) qv[b] = new Float32Array(n * 4);
  const world = {}, out = { rot: {}, hip: new THREE.Vector3() };
  const P = poseFns(ref, out);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) * mv.T; times[i] = t;
    out.rot = {}; out.hip.set(0, 0, 0);
    mv.f(t, P);
    // hierarchikus: L' = (Wp_ref⁻¹ · D · Wp_ref) · L_ref
    for (const b of ref.order) {
      const r = ref.bones[b], D = out.rot[b];
      if (D) { _q2.copy(r.parentWorld).invert().multiply(D).multiply(r.parentWorld).multiply(r.local); }
      else _q2.copy(r.local);
      _q2.toArray(qv[b], i * 4);
    }
    // medence helyzete: karaktertérbeli eltolás → a szülő terébe
    const pr = ref.bones.pelvis;
    _v.copy(pr.worldPos).add(out.hip).applyMatrix4(_m.copy(pr.parentMat).invert());
    _v.toArray(pv, i * 3);
  }
  const tracks = ref.order.map(b => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, qv[b]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip('Mv_' + name, mv.T, tracks);
}

export function buildAllMoves(ref) {
  const out = {};
  for (const [k, mv] of Object.entries(MOVES)) out['Mv_' + k] = buildMoveClip(k, mv, ref);
  return out;
}
