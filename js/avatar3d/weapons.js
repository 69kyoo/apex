// =====================================================================
//  CSARNOK — ARÉNA: fegyverek (kés, pisztoly, AWP), PvP, halálképernyő
//  • A fegyver csak az ARÉNÁBAN (a csarnok hátsó-jobb sarka, piros-arany
//    határvonal) vehető elő; kint béke van, ott a számgombok emote-ok.
//  • Belső nézetben a fegyver külön „viewmodel" jelenetben rajzolódik
//    (saját FOV / eltolás a beállításokból), külső nézetben a kezedben van.
//  • Találat: a lövő gépe számol (sugár vs. fej-gömb + test-kapszula, falak
//    takarnak), a sebzést a találat címzettje alkalmazza magán, és ő jelenti
//    a halálát. Gyakorló bot (Rudolf) mindenkinél helyben fut.
//  • A skinek (SKIN_LOOK) vásznon rajzolt mintái: csíkos, terep, márvány,
//    cukorbot, arany, neon rács, kártyaszínek, hópehely…
// =====================================================================
import * as THREE from 'three';
import { SKIN_LOOK, KNIFE_MODEL, GUNS, WEAPON_ITEMS } from './arsenal.js';
import { RARITY_COLOR } from './catalog.js';
import { cfg } from './settings.js?v=2';

// ---------------------------------------------------------------- aréna-zóna
export const ARENA = { x0: 4.6, x1: 21.4, z0: 6.2, z1: 14.6 };
export const inArena = p => p.x > ARENA.x0 && p.x < ARENA.x1 && p.z > ARENA.z0 && p.z < ARENA.z1;
const SPAWNS = [[6, 13.6, -2.4], [20, 13.6, 2.4], [20.2, 7.2, .8], [6, 7.2, -.8], [12.8, 13.8, 3.14], [10, 7, 0]];
// fedezékek (ládák, ajándékdobozok): [x, z, szél, mély, mag, szín]
const COVER = [[9.4, 9.2, 1.2, 1.2, 1.1, '#8a5a2b'], [10.5, 9.2, .9, .9, .75, '#e8344e'], [16.8, 12.1, 1.3, 1.3, 1.25, '#8a5a2b'], [17.9, 12.4, .8, .8, .6, '#1fa463'],
  [12.2, 12.6, 2.6, .5, 1.05, '#5b6470'], [15.8, 8.3, 2.4, .5, 1.05, '#5b6470'], [19.6, 9.6, 1.1, 1.1, 1.1, '#e8344e'], [7, 11.8, 1, 1, .95, '#1fa463']];

// ---------------------------------------------------------------- skin-anyagok
const texCache = new Map(), matCache = new Map();
function patTex(key) {
  if (texCache.has(key)) return texCache.get(key);
  const L = SKIN_LOOK[key] || SKIN_LOOK.default, S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = L.a; g.fillRect(0, 0, S, S);
  const rnd = (() => { let s = [...key].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  g.fillStyle = L.b; g.strokeStyle = L.b;
  switch (L.pat) {
    case 'stripes': for (let i = -S; i < S * 2; i += 36) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 14, 0); g.lineTo(i + 14 - S, S); g.lineTo(i - S, S); g.fill(); } break;
    case 'candy': for (let i = -S; i < S * 2; i += 48) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 22, 0); g.lineTo(i + 22 - S, S); g.lineTo(i - S, S); g.fill(); } g.globalAlpha = .35; g.fillStyle = '#fff'; for (let i = 0; i < 30; i++) g.fillRect(rnd() * S, rnd() * S, 2, 2); break;
    case 'camo': for (let i = 0; i < 26; i++) { g.globalAlpha = .55 + rnd() * .4; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 12 + rnd() * 30, 8 + rnd() * 18, rnd() * 3, 0, 7); g.fill(); } g.fillStyle = '#5d6670'; for (let i = 0; i < 12; i++) { g.globalAlpha = .5; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 6 + rnd() * 16, 5 + rnd() * 10, rnd() * 3, 0, 7); g.fill(); } break;
    case 'gradient': { const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, L.a); gr.addColorStop(.5, L.b); gr.addColorStop(1, L.a); g.fillStyle = gr; g.fillRect(0, 0, S, S); g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { g.globalAlpha = rnd() * .8; g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5); } break; }
    case 'grid': g.lineWidth = 2; g.shadowColor = L.b; g.shadowBlur = 8; for (let i = 0; i <= S; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); } break;
    case 'suits': g.font = '34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { g.fillStyle = (x + y) % 2 ? L.b : '#e8344e'; g.fillText('♠♥♦♣'[(x + y * 2) % 4], x * 56 + (y % 2) * 28 + 14, y * 56 + 22); } break;
    case 'snow': g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { g.beginPath(); const y = i * 30 + 12; g.moveTo(0, y); for (let x = 0; x <= S; x += 16) g.quadraticCurveTo(x + 8, y + (x / 16 % 2 ? 8 : -8), x + 16, y); g.stroke(); } g.font = '22px serif'; for (let i = 0; i < 8; i++) g.fillText('❄', rnd() * S, rnd() * S); break;
    case 'marble': g.lineWidth = 1.5; for (let i = 0; i < 14; i++) { g.globalAlpha = .3 + rnd() * .6; g.beginPath(); let x = rnd() * S, y = 0; g.moveTo(x, y); while (y < S) { x += (rnd() - .5) * 40; y += 10 + rnd() * 20; g.lineTo(x, y); } g.stroke(); } break;
    case 'gold': { const gr = g.createLinearGradient(0, 0, 0, S); [L.b, L.a, '#fff6cf', L.a, L.b].forEach((col, i) => gr.addColorStop(i / 4, col)); g.fillStyle = gr; g.fillRect(0, 0, S, S); g.globalAlpha = .12; g.fillStyle = '#000'; for (let i = 0; i < S; i += 3) g.fillRect(0, i, S, 1); break; }
    default: g.globalAlpha = .08; g.fillStyle = '#fff'; for (let i = 0; i < 400; i++) g.fillRect(rnd() * S, rnd() * S, 1, 1);
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
function mats(key) {
  key = SKIN_LOOK[key] ? key : 'default';
  if (matCache.has(key)) return matCache.get(key);
  const L = SKIN_LOOK[key], map = patTex(key);
  const m = {
    main: new THREE.MeshStandardMaterial({ map, metalness: L.metal, roughness: .32 + (1 - L.metal) * .3, emissive: L.glow ? new THREE.Color(L.glow) : new THREE.Color(0), emissiveMap: L.glow ? map : null, emissiveIntensity: L.glow ? .35 : 0 }),
    alt: new THREE.MeshStandardMaterial({ color: L.b, metalness: L.metal * .8, roughness: .45 }),
    dark: new THREE.MeshStandardMaterial({ color: '#17191e', metalness: .7, roughness: .38 }),
    steel: new THREE.MeshStandardMaterial({ color: '#c9d1da', metalness: 1, roughness: .18 }),
    glow: new THREE.MeshBasicMaterial({ color: L.glow || '#7fd8ff', toneMapped: false }),
  };
  matCache.set(key, m); return m;
}
const gloveMat = new THREE.MeshStandardMaterial({ color: '#b3122a', roughness: .75 });
const furMat = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 1 });
const leatherMat = new THREE.MeshStandardMaterial({ color: '#2a1d17', roughness: .8 });

// ---------------------------------------------------------------- fegyvermodellek (−Z előre, +Y fel, origó: a markolat)
const box = (w, h, l, m, x = 0, y = 0, z = 0, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); o.rotation.x = rx; return o; };
const cyl = (r, l, m, x = 0, y = 0, z = 0, r2 = r, seg = 14) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, l, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); return o; };
function blade(pts, m, depth = .005) {
  const s = new THREE.Shape(); s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0012, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2); geo.rotateY(Math.PI / 2);
  // UV: a minta a penge hosszában fusson
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
  return new THREE.Mesh(geo, m);
}
const BLADES = {
  default: [[0, -.013], [.15, -.013], [.205, .008], [.15, .017], [0, .017]],
  huntsman: [[0, -.014], [.16, -.016], [.21, .006], [.185, .012], [.16, .02], [.14, .016], [.12, .02], [.1, .016], [.08, .02], [0, .019]],
  flip: [[0, -.016], [.12, -.02, .17, -.014, 4], [.185, .012], [.12, .02], [0, .018]],
  bayonet: [[0, -.012], [.19, -.012], [.235, 0], [.19, .013], [0, .013]],
  butterfly: [[0, -.011], [.14, -.012], [.175, .006], [.15, .012], [.13, .009], [0, .012]],
  karambit: [[0, .012], [.07, .02, .125, -.045, 4], [.118, -.05], [.065, -.008, 0, -.012, 4]],
};
export function buildWeapon(slot, key) {
  const k = key || 'default', m = mats(k), g = new THREE.Group();
  g.userData = { slot, key: k, muzzle: new THREE.Vector3(), parts: {} };
  if (slot === 'knife') {
    const model = KNIFE_MODEL[k] || 'default';
    const bl = blade(BLADES[model], m.main); bl.position.z = -.012; g.add(bl);
    if (model === 'karambit') {
      g.add(box(.02, .026, .1, m.alt, 0, -.004, .045, -.25));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.017, .0055, 8, 20), m.steel); ring.rotation.y = Math.PI / 2; ring.position.set(0, -.022, .11); g.add(ring);
    } else if (model === 'butterfly') {
      const pivot = new THREE.Group(); pivot.position.z = -.008; g.add(pivot);
      const h1 = box(.009, .02, .115, m.alt, .007, 0, .06), h2 = box(.009, .02, .115, m.alt, -.007, 0, .06);
      const a1 = new THREE.Group(), a2 = new THREE.Group(); a1.add(h1); a2.add(h2); pivot.add(a1, a2); g.userData.parts.bfly = [a1, a2];
      g.add(box(.006, .006, .02, m.steel, 0, 0, .12));
    } else {
      g.add(box(.006, .05, .012, m.steel, 0, .002, -.006));                // keresztvas
      g.add(box(.022, .027, .11, model === 'default' ? leatherMat : m.alt, 0, .001, .052));
      g.add(box(.024, .029, .012, m.steel, 0, .001, .112));
      if (model === 'bayonet') g.add(box(.006, .004, .15, m.dark, 0, .006, -.09));
    }
    g.userData.muzzle.set(0, 0, -.2);
  } else if (slot === 'pistol') {
    g.add(box(.028, .032, .19, m.main, 0, .03, -.06));                     // szán
    g.add(box(.026, .02, .15, m.alt, 0, .006, -.05));                      // tok
    g.add(cyl(.0065, .02, m.dark, 0, .03, -.158));
    g.add(box(.027, .108, .046, m.main, 0, -.048, .014, -.22));            // markolat
    g.add(box(.029, .02, .048, m.dark, 0, -.096, .026, -.22));
    const guard = new THREE.Mesh(new THREE.TorusGeometry(.016, .0028, 6, 14, Math.PI), m.dark); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -.004, -.03); g.add(guard);
    g.add(box(.004, .014, .004, m.dark, 0, -.006, -.028));                 // ravasz
    g.add(box(.006, .006, .006, m.dark, 0, .049, -.148), box(.018, .006, .006, m.dark, 0, .049, .028));
    if (SKIN_LOOK[k]?.glow) g.add(box(.029, .003, .17, m.glow, 0, .017, -.06));
    g.userData.parts.slide = g.children[0];
    g.userData.muzzle.set(0, .03, -.17);
  } else {
    g.add(box(.042, .058, .3, m.main, 0, .03, -.1));                       // tok
    g.add(cyl(.0115, .56, m.dark, 0, .042, -.52));                         // cső
    g.add(cyl(.017, .055, m.dark, 0, .042, -.81));                         // csőszájfék
    g.add(box(.05, .05, .28, m.main, 0, .02, -.38));                       // előagy
    g.add(box(.042, .06, .3, m.main, 0, .02, .2), box(.042, .05, .1, m.main, 0, -.04, .31)); // tus
    g.add(box(.044, .02, .04, m.dark, 0, .02, .36));                       // tustalp
    g.add(box(.03, .095, .042, m.alt, 0, -.045, .03, -.18));               // markolat
    g.add(box(.03, .07, .06, m.dark, 0, -.025, -.09));                     // tár
    g.add(cyl(.017, .27, m.dark, 0, .115, -.08));                          // távcső
    g.add(cyl(.027, .07, m.dark, 0, .115, -.24, .018), cyl(.023, .05, m.dark, 0, .115, .08, .018));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.024, 20), new THREE.MeshStandardMaterial({ color: '#0b2236', metalness: 1, roughness: 0, emissive: '#1b5fa8', emissiveIntensity: .6 })); lens.position.set(0, .115, -.276); lens.rotation.y = Math.PI; g.add(lens);
    g.add(box(.012, .03, .02, m.dark, 0, .085, -.17), box(.012, .03, .02, m.dark, 0, .085, .02));
    const bolt = cyl(.005, .05, m.steel, .03, .05, .06); bolt.rotation.set(0, 0, Math.PI / 2); g.add(bolt);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.009, 10, 8), m.steel); knob.position.set(.055, .05, .06); g.add(knob);
    if (SKIN_LOOK[k]?.glow) g.add(box(.044, .004, .28, m.glow, 0, .045, -.38));
    g.userData.parts.bolt = [bolt, knob];
    g.userData.muzzle.set(0, .042, -.84);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}
// kar kesztyűvel (mikulás-ujj): a fegyver mellé a viewmodelben
function arm(left) {
  const g = new THREE.Group();
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(.028, .034, .3, 12), gloveMat); fore.rotation.x = Math.PI / 2 - .55; fore.position.set(0, -.07, .15); g.add(fore);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .035, 14), furMat); cuff.rotation.x = Math.PI / 2 - .55; cuff.position.set(0, -.022, .045); g.add(cuff);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(.05, .045, .07), new THREE.MeshStandardMaterial({ color: '#1f1f24', roughness: .7 })); hand.position.set(left ? .004 : -.004, -.004, .004); g.add(hand);
  return g;
}

// ---------------------------------------------------------------- hang (szintetizált)
let ac = null, noiseBuf = null;
function audio() {
  if (!ac) { try { ac = new AudioContext(); const n = ac.sampleRate; noiseBuf = ac.createBuffer(1, n, n); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } catch { return null; } }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function snd(kind, vol = 1) {
  const a = audio(); if (!a) return;
  const t = a.currentTime, master = cfg.vol / 100, out = a.createGain(); out.connect(a.destination);
  const v = master * vol * ({ pistol: cfg.volFire, awp: cfg.volFire, knife: cfg.volFire, dry: cfg.volUi, reload: cfg.volUi, hit: cfg.volHit, head: cfg.volHit, hurt: cfg.volHit, die: cfg.volUi, kill: cfg.volHit, draw: cfg.volUi }[kind] ?? 80) / 100;
  if (v <= 0) return;
  const noise = (dur, f0, f1, q = 1, type = 'lowpass') => { const s = a.createBufferSource(); s.buffer = noiseBuf; const f = a.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); const gn = a.createGain(); s.connect(f).connect(gn).connect(out); s.start(t, Math.random() * .5); s.stop(t + dur + .05); return gn.gain; };
  const tone = (f0, f1, dur, type = 'sine', at = 0) => { const o = a.createOscillator(), gn = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + dur); gn.gain.setValueAtTime(.0001, t); gn.gain.setValueAtTime(1, t + at); gn.gain.exponentialRampToValueAtTime(.0001, t + at + dur); o.connect(gn).connect(out); o.start(t + at); o.stop(t + at + dur + .02); };
  out.gain.value = v;
  if (kind === 'pistol') { const gg = noise(.22, 4200, 300, .7); gg.setValueAtTime(.9, t); gg.exponentialRampToValueAtTime(.001, t + .22); tone(180, 50, .12, 'triangle'); }
  if (kind === 'awp') { const gg = noise(.9, 2600, 90, .5); gg.setValueAtTime(1.4, t); gg.exponentialRampToValueAtTime(.001, t + .9); tone(90, 30, .35, 'sawtooth'); out.gain.value = v * .9; }
  if (kind === 'knife') { const gg = noise(.22, 900, 4500, 3, 'bandpass'); gg.setValueAtTime(.0001, t); gg.linearRampToValueAtTime(.5, t + .08); gg.exponentialRampToValueAtTime(.001, t + .22); }
  if (kind === 'dry') tone(2200, 1800, .03, 'square');
  if (kind === 'reload') { tone(900, 700, .04, 'square', 0); tone(1300, 900, .04, 'square', .35); tone(600, 500, .06, 'square', .8); out.gain.value = v * .25; }
  if (kind === 'draw') { const gg = noise(.12, 2000, 6000, 2, 'bandpass'); gg.setValueAtTime(.25, t); gg.exponentialRampToValueAtTime(.001, t + .12); }
  if (kind === 'hit') { tone(1650, 1600, .09); out.gain.value = v * .35; }
  if (kind === 'head') { tone(2400, 2300, .07); tone(3100, 3000, .14, 'sine', .05); out.gain.value = v * .4; }
  if (kind === 'hurt') { tone(160, 70, .18, 'sawtooth'); out.gain.value = v * .25; }
  if (kind === 'kill') { tone(880, 880, .08, 'triangle'); tone(1320, 1320, .16, 'triangle', .08); out.gain.value = v * .3; }
  if (kind === 'die') { tone(220, 40, 1.2, 'sawtooth'); const gg = noise(1.2, 600, 60, .5); gg.setValueAtTime(.4, t); gg.exponentialRampToValueAtTime(.001, t + 1.2); out.gain.value = v * .5; }
}

// ---------------------------------------------------------------- előnézet a beállításokban
export function weaponPreview(slot, key, canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const W = canvas.clientWidth || 320, H = canvas.clientHeight || 200; r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(W, H, false);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, W / H, .01, 10);
  sc.add(new THREE.HemisphereLight('#fff6e8', '#2a2040', 1.6)); const d = new THREE.DirectionalLight('#ffffff', 2.4); d.position.set(1, 2, 2); sc.add(d);
  const rim = new THREE.DirectionalLight('#7dffcf', 1.5); rim.position.set(-2, 1, -2); sc.add(rim);
  const w = buildWeapon(slot, key), pivot = new THREE.Group(); pivot.add(w); sc.add(pivot);
  const bb = new THREE.Box3().setFromObject(w), c = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3()).length();
  w.position.sub(c); cam.position.set(0, size * .25, size * 1.9); cam.lookAt(0, 0, 0);
  let on = true, t = 0; const loop = () => { if (!on) return; t += .016; pivot.rotation.y = Math.PI / 2 + Math.sin(t * .8) * 1.1; pivot.rotation.x = Math.sin(t * .5) * .15; if (w.userData.parts.bfly) { const a = (Math.sin(t * 2) * .5 + .5) * Math.PI; w.userData.parts.bfly[0].rotation.y = a; w.userData.parts.bfly[1].rotation.y = -a; } r.render(sc, cam); requestAnimationFrame(loop); };
  loop();
  return () => { on = false; r.dispose(); };
}

// ---------------------------------------------------------------- a harcrendszer
/**
 * ctx: { scene, camera, renderer, COL, pos, vel, P, me, meName, net, feed(html,kind), peers:Map, buildAvatar, normAv, getAv(), lockedView() , respawn(vec,yaw) , canvasEl, hitFx }
 */
export function setupArena(ctx) {
  const { scene, camera, renderer, COL } = ctx;
  const A = {
    slot: null, hp: 100, dead: false, deathT: 0, killer: null, spawnProt: 0, zoom: 0, kills: 0, deaths: 0, streak: 0,
    ammo: { pistol: { mag: GUNS.pistol.mag, res: GUNS.pistol.ammo }, awp: { mag: GUNS.awp.mag, res: GUNS.awp.ammo } },
    next: 0, reloadUntil: 0, reloadSlot: null, inspectT: -1, swingT: -1, swingHeavy: false, kick: 0, drawT: 1, inside: false, dmgTaken: [], dmgDealt: new Map(),
  };
  const now = () => performance.now() / 1000;

  // ---- a pálya: határvonal, felirat, fedezékek
  const deco = new THREE.Group(); scene.add(deco);
  {
    const W = ARENA.x1 - ARENA.x0, D = ARENA.z1 - ARENA.z0, cx = (ARENA.x0 + ARENA.x1) / 2, cz = (ARENA.z0 + ARENA.z1) / 2;
    const c = document.createElement('canvas'); c.width = 2048; c.height = Math.round(2048 * D / W); const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    // csíkos határ (piros-arany, mint a karácsonyi szalag)
    const bw = 26; for (let i = 0; i < c.width + c.height; i += 60) { g.fillStyle = (i / 60) % 2 ? '#ffc93c' : '#e8344e'; g.save(); g.beginPath(); g.rect(0, 0, c.width, bw); g.rect(0, c.height - bw, c.width, bw); g.rect(0, 0, bw, c.height); g.rect(c.width - bw, 0, bw, c.height); g.clip(); g.translate(i, 0); g.rotate(.6); g.fillRect(-20, -400, 30, 2400); g.restore(); }
    g.globalAlpha = .18; g.fillStyle = '#e8344e'; g.font = '900 230px Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⚔ ARÉNA', c.width / 2, c.height / 2);
    g.globalAlpha = .6; g.strokeStyle = '#ffc93c'; g.lineWidth = 5; g.beginPath(); g.arc(c.width / 2, c.height / 2, c.height * .32, 0, 7); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, .012, cz); floor.renderOrder = 1; deco.add(floor);
    // neon tábla a falon
    const s = document.createElement('canvas'); s.width = 1024; s.height = 256; const sg = s.getContext('2d');
    sg.shadowColor = '#ff2a4a'; sg.shadowBlur = 40; sg.fillStyle = '#ff5b72'; sg.font = '900 150px Outfit, sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('⚔ ARÉNA', 512, 128); sg.fillText('⚔ ARÉNA', 512, 128);
    const st = new THREE.CanvasTexture(s); st.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.25), new THREE.MeshBasicMaterial({ map: st, transparent: true, toneMapped: false })); sign.position.set(cx - 3.5, 2.55, 14.95); sign.rotation.y = Math.PI; deco.add(sign);
    // fedezékek: fa ládák és óriás ajándékdobozok masnival
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: .85 });
    for (const [x, z, w, d, h, col] of COVER) {
      const isWood = col === '#8a5a2b', mat = isWood ? wood : new THREE.MeshStandardMaterial({ color: col, roughness: .6 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, h / 2, z); b.castShadow = b.receiveShadow = true; deco.add(b);
      if (!isWood && col !== '#5b6470') { const rib = new THREE.MeshStandardMaterial({ color: '#ffd36b', metalness: .6, roughness: .3 }); const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + .02, h + .02, d * .16), rib), r2 = new THREE.Mesh(new THREE.BoxGeometry(w * .16, h + .02, d + .02), rib); r1.position.set(x, h / 2, z); r2.position.set(x, h / 2, z); deco.add(r1, r2); }
      if (isWood) { const edge = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: '#4a2e14' })); edge.position.copy(b.position); deco.add(edge); }
      COL.push(new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h, z + d / 2)));
    }
  }

  // ---- viewmodel jelenet (a fő kép fölé rajzolva, saját mélységgel)
  const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(cfg.vm.fov, innerWidth / innerHeight, .01, 5);
  vmScene.add(new THREE.HemisphereLight('#fff4e6', '#4a4640', 1.3));
  const vmSun = new THREE.DirectionalLight('#fff1dc', 2); vmSun.position.set(.6, 1, .4); vmScene.add(vmSun);
  vmScene.environment = scene.environment;
  const vmRoot = new THREE.Group(); vmScene.add(vmRoot);
  const vmFlash = new THREE.PointLight('#ffb35a', 0, 1.5, 2); vmScene.add(vmFlash);
  const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex(), color: '#ffd28a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); flashSprite.visible = false;
  let vm = null, vmKey = '';
  function equipVM() {
    const key = A.slot ? (ctx.getAv()[A.slot] || 'default') : '';
    const want = A.slot ? A.slot + ':' + key : '';
    if (want === vmKey) return; vmKey = want;
    vmRoot.clear(); vm = null; if (!A.slot) return;
    vm = new THREE.Group(); const w = buildWeapon(A.slot, key); vm.add(w); vm.userData.w = w;
    const r = arm(false); r.position.set(0, -.012, .02); vm.add(r);
    if (A.slot !== 'knife') { const l = arm(true); if (A.slot === 'awp') { l.position.set(-.012, -.028, -.36); l.rotation.y = .18; } else { l.position.set(-.035, -.04, 0); l.rotation.y = .55; } vm.add(l); }
    w.add(flashSprite);
    vmRoot.add(vm);
  }

  // ---- harmadik személy: fegyver a kézben (saját, társak, bot)
  // a helyét a kéz csontja adja, az irányát a test: mindig előre mutat (enyhén lefelé)
  const held = new Set(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(.12, Math.PI, 0));
  function poseHeld() {
    for (const rig of held) {
      if (!rig.__wm?.parent) { held.delete(rig); continue; }
      rig.root.getWorldQuaternion(qA).multiply(qTilt);
      rig.__hand.getWorldQuaternion(qB).invert();
      rig.__wm.quaternion.copy(qB.multiply(qA));
    }
  }
  function holdTP(rig, slot, key) {
    const want = slot ? slot + ':' + (key || 'default') : '';
    if (rig.__w === want) return; rig.__w = want;
    rig.__wm?.parent?.remove(rig.__wm); rig.__wm = null;
    const hand = rig.bones?.hand_r; if (!slot || !hand) return;
    const w = buildWeapon(slot, key), h = new THREE.Group(); h.add(w);
    // a kéz csontjához igazítva (a Blender-rig kézfeje: +Y az ujjak felé)
    const s = 1 / (hand.getWorldScale(new THREE.Vector3()).x || 1);
    h.scale.setScalar(s); h.position.set(0, .075 * s, .015 * s);
    if (slot === 'awp') w.position.z = .1;
    hand.add(h); rig.__wm = h; rig.__hand = hand; held.add(rig);
  }

  // ---- HUD (DOM)
  const hud = document.createElement('div'); hud.className = 'ar-hud'; hud.hidden = true;
  hud.innerHTML = `<div class="ar-hp"><i>✚</i><b id="arHp">100</b><span><em id="arHpBar"></em></span></div>
    <div class="ar-ammo"><small id="arWName">—</small><b id="arMag">–</b><span id="arRes"></span></div>
    <ol class="ar-slots" id="arSlots"><li data-s="awp"><kbd>1</kbd>🎯 AWP</li><li data-s="pistol"><kbd>2</kbd>🔫 Pisztoly</li><li data-s="knife"><kbd>3</kbd>🔪 Kés</li></ol>
    <div class="ar-kd" id="arKd">0 / 0</div>`;
  document.body.append(hud);
  const hitm = document.createElement('div'); hitm.className = 'ar-hitm'; hitm.innerHTML = '<i></i><i></i><i></i><i></i>'; document.body.append(hitm);
  const dmgRing = document.createElement('div'); dmgRing.className = 'ar-dmgring'; document.body.append(dmgRing);
  const scope = document.createElement('div'); scope.className = 'ar-scope'; scope.hidden = true; scope.innerHTML = '<div class="ar-scope-c"></div>'; document.body.append(scope);
  const kf = document.createElement('ul'); kf.className = 'ar-killfeed'; document.body.append(kf);
  const banner = document.createElement('div'); banner.className = 'ar-banner'; document.body.append(banner);
  const death = document.createElement('div'); death.className = 'ar-death'; death.hidden = true; document.body.append(death);
  const $h = id => document.getElementById(id);

  function showBanner(html, cls = '') { banner.className = 'ar-banner ' + cls; banner.innerHTML = html; void banner.offsetWidth; banner.classList.add('on'); clearTimeout(showBanner.t); showBanner.t = setTimeout(() => banner.classList.remove('on'), 2600); }
  function updHud() {
    hud.hidden = !A.inside;
    const hp = Math.max(0, Math.round(A.hp)); $h('arHp').textContent = hp; $h('arHpBar').style.width = hp + '%';
    hud.classList.toggle('low', hp <= 30);
    hud.dataset.hp = cfg.hudHealthStyle;
    const g = A.slot && GUNS[A.slot], am = A.slot && A.ammo[A.slot];
    $h('arWName').textContent = A.slot ? (WEAPON_ITEMS.find(i => i.id === A.slot + ':' + ctx.getAv()[A.slot])?.name || g.name + ' — gyári') : 'Fegyver elrakva (1/2/3)';
    $h('arMag').textContent = am ? am.mag : A.slot === 'knife' ? '∞' : '–';
    $h('arRes').textContent = am ? '/ ' + am.res : '';
    hud.querySelectorAll('[data-s]').forEach(li => li.classList.toggle('on', li.dataset.s === A.slot));
    $h('arKd').innerHTML = `<b>${A.kills}</b> ölés · <b>${A.deaths}</b> halál`;
  }
  function killfeed(killer, victim, w, hs, me, extra = '') {
    if (!cfg.killfeed) return;
    const li = document.createElement('li'); if (me) li.className = 'me';
    li.innerHTML = `<b class="${killer === ctx.meName ? 'you' : ''}">${esc(killer)}</b><span class="w">${({ knife: '🔪', pistol: '🔫', awp: '🎯' })[w] || '💥'}</span>${hs ? '<span class="hs" title="fejlövés">💀</span>' : ''}${extra}<b class="${victim === ctx.meName ? 'you' : ''}">${esc(victim)}</b>`;
    kf.prepend(li); while (kf.children.length > 5) kf.lastChild.remove();
    setTimeout(() => { li.classList.add('out'); setTimeout(() => li.remove(), 500); }, 7000);
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- célpontok
  const bot = { id: 'bot:rudolf', name: 'Rudolf (gyakorló bot)', ent: null, hp: 100, dead: true, respawnAt: now() + 2, pos: new THREE.Vector3(), yaw: 0, goal: null, seeT: 0, nextShot: 0, crouch: false, strafe: 1, strafeT: 0 };
  function targets() {
    const out = [];
    for (const [id, p] of ctx.peers) if (inArena(p.root.position) && !p.dead) out.push({ id, name: p.name, pos: p.root.position, crouch: !!p.st?.c, yaw: p.root.rotation.y, ent: p });
    if (!bot.dead && bot.ent) out.push({ id: bot.id, name: bot.name, pos: bot.pos, crouch: bot.crouch, yaw: bot.yaw, ent: bot.ent, local: true });
    return out;
  }
  const ray = new THREE.Ray(), tmpV = new THREE.Vector3(), segA = new THREE.Vector3(), segB = new THREE.Vector3(), onRay = new THREE.Vector3();
  function wallDist(o, d, max) {
    ray.set(o, d); let best = max;
    for (const b of COL) { if (b.max.y - b.min.y > 11) { /* külső falak */ } const p = ray.intersectBox(b, tmpV); if (p) { const dd = p.distanceTo(o); if (dd > .05 && dd < best) best = dd; } }
    return best;
  }
  function trace(o, d, max, fat = 0) {
    const wd = wallDist(o, d, max); ray.set(o, d);
    let best = null;
    for (const t of targets()) {
      const hy = t.pos.y + (t.crouch ? 1.13 : 1.58);
      segA.set(t.pos.x, hy, t.pos.z);
      const dh = ray.distanceSqToPoint(segA), along = segA.clone().sub(o).dot(d);
      if (along > 0 && along < wd && dh < (.15 + fat) ** 2) { if (!best || along < best.d) best = { t, d: along, hs: true }; continue; }
      segA.set(t.pos.x, t.pos.y + .12, t.pos.z); segB.set(t.pos.x, t.pos.y + (t.crouch ? .95 : 1.4), t.pos.z);
      const ds = ray.distanceSqToSegment(segA, segB, onRay); const al = onRay.clone().sub(o).dot(d);
      if (al > 0 && al < wd && ds < (.27 + fat) ** 2) { if (!best || al < best.d) best = { t, d: al, hs: false }; }
    }
    return { hit: best, wall: wd };
  }

  // ---- tűz
  const eye = () => camera.getWorldPosition(new THREE.Vector3());
  const fwd = () => camera.getWorldDirection(new THREE.Vector3());
  function spreadNow() {
    if (!A.slot || A.slot === 'knife') return 0;
    const g = GUNS[A.slot], sp = Math.hypot(ctx.vel.x, ctx.vel.z) / 6.35;
    let s = g.spread + g.moveSpread * Math.min(1, sp) + (ctx.P.grounded ? 0 : g.airSpread);
    if (A.slot === 'awp' && !A.zoom) s += g.unscoped;
    if (ctx.P.ducking && ctx.P.grounded) s *= .7;
    return s + A.kick * .03;
  }
  function fire(alt) {
    if (A.dead || !A.slot || !A.inside) return;
    const t = now(); if (t < A.next || t < A.reloadUntil) return;
    const g = GUNS[A.slot];
    A.inspectT = -1;
    if (A.slot === 'knife') {
      A.next = t + (alt ? g.heavyRate : g.rate); A.swingT = 0; A.swingHeavy = alt; snd('knife', alt ? 1.2 : 1);
      setTimeout(() => { if (A.dead) return; const o = eye(), d = fwd(); const r = trace(o, d, g.range, .2); if (r.hit) { const tg = r.hit.t, fwdT = new THREE.Vector3(Math.sin(tg.yaw), 0, Math.cos(tg.yaw)), back = fwdT.dot(new THREE.Vector3(d.x, 0, d.z).normalize()) > .5; damage(tg, alt ? (back ? g.back : g.heavy) : (back ? g.dmg * 2 : g.dmg), r.hit.hs, back); } }, alt ? 180 : 90);
      return;
    }
    const am = A.ammo[A.slot];
    if (am.mag <= 0) { snd('dry'); A.next = t + .25; if (am.res > 0) reload(); return; }
    am.mag--; A.next = t + g.rate; A.kick = Math.min(1.6, A.kick + (A.slot === 'awp' ? 1.4 : .65));
    snd(A.slot);
    const o = eye(), d = fwd(), s = spreadNow();
    if (s > 0) { const r = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize().multiplyScalar(Math.tan(s) * Math.random()); d.add(r).normalize(); }
    const res = trace(o, d, g.range), endD = res.hit ? res.hit.d : res.wall;
    const end = o.clone().addScaledVector(d, endD);
    // csőtorkolat-villanás + nyomjelző
    flashSprite.visible = true; flashSprite.position.copy(vm?.userData.w.userData.muzzle || new THREE.Vector3()); flashSprite.scale.setScalar(A.slot === 'awp' ? .22 : .12); flashSprite.material.rotation = Math.random() * 6; vmFlash.intensity = 6;
    setTimeout(() => { flashSprite.visible = false; vmFlash.intensity = 0; }, 45);
    tracer(o.clone().add(new THREE.Vector3(0, -.12, 0)).addScaledVector(d, .6), end, A.slot === 'awp');
    if (!res.hit) impact(end, d);
    ctx.net.send({ t: 'fire', w: A.slot, o: [o.x, o.y, o.z].map(v => +v.toFixed(2)), e: [end.x, end.y, end.z].map(v => +v.toFixed(2)) });
    if (res.hit) { const fall = A.slot === 'pistol' ? Math.pow(.92, res.hit.d / 10) : 1; damage(res.hit.t, g.dmg * fall * (res.hit.hs ? g.head : 1), res.hit.hs); }
    // AWP: lövés után kilép a távcsőből (mint CS-ben), a zár hátrahúzása
    if (A.slot === 'awp') { if (A.zoom) { setTimeout(() => setZoom(0), 60); } A.boltT = 0; }
    if (am.mag === 0 && am.res > 0) setTimeout(() => { if (A.slot && A.ammo[A.slot]?.mag === 0) reload(); }, 350);
    updHud();
  }
  function damage(tg, dmg, hs, back) {
    dmg = Math.round(dmg);
    hitmark(hs, dmg >= 100); snd(hs ? 'head' : 'hit');
    A.dmgDealt.set(tg.id, (A.dmgDealt.get(tg.id) || 0) + dmg);
    if (tg.local) {
      bot.hp -= dmg; bot.flinch = .25;
      if (bot.hp <= 0) {
        bot.dead = true; bot.respawnAt = now() + 3.5; bot.ent.root.position.y = bot.pos.y;
        bot.ent.rig.ragdoll({ ground: bot.pos.y, boxes: COL, dir: fwd(), power: RAG_POWER[A.slot] || 3, part: hs ? 'head' : 'chest' });
        gotKill(bot.name, hs); killfeed(ctx.meName, bot.name, A.slot, hs, true); botGib();
      }
      return;
    }
    ctx.net.send({ t: 'hit', to: tg.id, d: dmg, w: A.slot, k: ctx.getAv()[A.slot] || null, hs: !!hs, b: !!back, f: [ctx.pos.x, ctx.pos.z].map(v => +v.toFixed(2)) });
  }
  function gotKill(name, hs) {
    A.kills++; A.streak++; snd('kill');
    const msg = A.streak >= 5 ? '🔥 MEGÁLLÍTHATATLAN' : A.streak === 4 ? '🎄 NÉGYES!' : A.streak === 3 ? '⭐ TRIPLA!' : A.streak === 2 ? 'DUPLA!' : hs ? '💀 FEJLÖVÉS' : '✔ Kiiktatva';
    showBanner(`<b>${msg}</b><span>${esc(name)}</span>`, 'kill'); updHud();
  }
  function hitmark(hs, big) { hitm.className = 'ar-hitm on' + (hs ? ' hs' : '') + (big ? ' big' : ''); void hitm.offsetWidth; clearTimeout(hitmark.t); hitmark.t = setTimeout(() => hitm.classList.remove('on'), 220); if (cfg.hitSound === false) return; }
  function reload() {
    if (!A.slot || A.slot === 'knife' || A.dead) return; const am = A.ammo[A.slot], g = GUNS[A.slot];
    if (am.mag >= g.mag || am.res <= 0 || now() < A.reloadUntil) return;
    setZoom(0); A.reloadSlot = A.slot; A.reloadUntil = now() + g.reload; A.reloadT0 = now(); A.inspectT = -1; snd('reload');
    setTimeout(() => { if (A.reloadSlot !== A.slot || A.dead) return; const need = Math.min(g.mag - am.mag, am.res); am.mag += need; am.res -= need; A.reloadSlot = null; updHud(); }, g.reload * 1000);
  }
  function select(slot) {
    if (A.dead) return;
    if (slot && !A.inside) { ctx.feed('⚔️ Fegyvert csak az <b>ARÉNÁBAN</b> vehetsz elő (hátul jobbra, piros-arany vonal).', 'sys'); return; }
    if (slot === A.slot) return;
    A.slot = slot; A.drawT = 0; A.reloadUntil = 0; A.reloadSlot = null; A.inspectT = -1; A.swingT = -1; setZoom(0); A.next = now() + .35;
    if (slot) snd('draw'); equipVM(); updHud();
    ctx.net.send({ t: 'wpn', w: slot || '' });
  }
  function setZoom(z) {
    A.zoom = z; scope.hidden = !z; document.body.classList.toggle('ar-zoomed', !!z);
  }

  // ---- nyomjelző, becsapódás, robbanás-pelyhek
  const fxList = [];
  function tracer(a, b, heavy) {
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: heavy ? '#fff1b0' : '#ffd28a', transparent: true, opacity: .9, toneMapped: false }));
    scene.add(l); fxList.push({ o: l, life: heavy ? .35 : .12, t: 0, fade: true });
  }
  const sparkGeo = new THREE.SphereGeometry(.02, 6, 4);
  function impact(p, d) {
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffd28a' : '#ffffff', toneMapped: false, transparent: true }));
      s.position.copy(p).addScaledVector(d, -.03); s.userData.v = new THREE.Vector3((Math.random() - .5) * 2, Math.random() * 2, (Math.random() - .5) * 2).addScaledVector(d, -2);
      scene.add(s); fxList.push({ o: s, life: .45, t: 0, spark: true });
    }
  }
  function botGib() {
    // ajándékpapír-konfetti ott, ahol a bot elesett
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(.06, .04), new THREE.MeshBasicMaterial({ color: ['#e8344e', '#ffc93c', '#1fa463', '#ffffff'][i % 4], side: THREE.DoubleSide }));
      s.position.copy(bot.pos).add(new THREE.Vector3(0, 1.1, 0)); s.userData.v = new THREE.Vector3((Math.random() - .5) * 3, 2 + Math.random() * 2.5, (Math.random() - .5) * 3); s.userData.spin = Math.random() * 10;
      scene.add(s); fxList.push({ o: s, life: 1.6, t: 0, spark: true, conf: true });
    }
  }
  function tickFx(dt) {
    for (let i = fxList.length - 1; i >= 0; i--) {
      const f = fxList[i]; f.t += dt;
      if (f.spark) { f.o.userData.v.y -= 9.8 * dt * (f.conf ? .35 : 1); f.o.position.addScaledVector(f.o.userData.v, dt); if (f.conf) { f.o.rotation.x += dt * f.o.userData.spin; f.o.rotation.y += dt * 3; } }
      if (f.o.material) { f.o.material.transparent = true; f.o.material.opacity = 1 - f.t / f.life; }
      if (f.t >= f.life) { scene.remove(f.o); if (f.o.geometry !== sparkGeo) f.o.geometry?.dispose(); f.o.material?.dispose(); fxList.splice(i, 1); }
    }
  }

  // ---- sebződés, halál, újraéledés
  function hurt(dmg, from, w, k, hs, back, fromXZ) {
    if (A.dead || A.spawnProt > 0 || !A.inside) return;
    A.hp -= dmg; snd('hurt'); ctx.hitFx('#ff2a3a');
    A.dmgTaken.push({ from: from.id, name: from.name, dmg, w, hs });
    if (fromXZ) { const ang = Math.atan2(fromXZ[0] - ctx.pos.x, fromXZ[1] - ctx.pos.z); const camAng = Math.atan2(fwd().x, fwd().z); const el = document.createElement('i'); el.style.setProperty('--a', (camAng - ang) + 'rad'); dmgRing.append(el); setTimeout(() => el.remove(), 1200); }
    A.kick += .4;
    if (A.hp <= 0) die(from, w, k, hs, back, fromXZ);
    updHud();
  }
  const QUIPS = ['Ez most a szaloncukor-pult mögül jött…', 'A Mikulás látta. Jövőre virgács.', 'Forralt bort neki, mert megérdemelte.', 'Legközelebb guggolj a láda mögött!', 'Hó, hó, hó… helyett jaj, jaj, jaj.', 'A rénszarvasok is tapsoltak.'];
  function die(from, w, k, hs, back, fromXZ) {
    A.dead = true; A.deathT = 0; A.deaths++; A.streak = 0; A.killer = from; A.hp = 0; setZoom(0);
    const kPos = from.id === bot.id ? bot.pos.clone() : ctx.peers.get(from.id)?.root.position.clone() || null;
    A.killerPos = kPos; A.deathYaw = Math.atan2(fwd().x, fwd().z);
    A.deathEye = null;
    // a saját test ragdollként esik össze, a lövés irányába lökve
    const src = fromXZ ? new THREE.Vector3(fromXZ[0], ctx.pos.y, fromXZ[1]) : kPos;
    const dir = src ? ctx.pos.clone().sub(src).setY(0) : fwd().negate().setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    ctx.selfRig?.ragdoll({ ground: ctx.pos.y, boxes: COL, dir: dir.normalize(), power: RAG_POWER[w] || 3, part: hs ? 'head' : 'chest' });
    vmRoot.visible = false; snd('die');
    if (from.id !== bot.id) ctx.net.send({ t: 'kill', by: from.id, w, k, hs: !!hs });
    killfeed(from.name, ctx.meName, w, hs, true);
    const taken = A.dmgTaken.filter(x => x.from === from.id), totalTaken = taken.reduce((s, x) => s + x.dmg, 0), dealt = A.dmgDealt.get(from.id) || 0;
    const skin = WEAPON_ITEMS.find(i => i.id === `${w}:${k}`), wName = skin?.name || (GUNS[w]?.name || 'Ismeretlen') + ' — gyári', wCol = skin ? RARITY_COLOR[skin.rarity] : '#b8c4d6';
    const dist = kPos ? kPos.distanceTo(ctx.pos).toFixed(1) : '?';
    death.innerHTML = `<div class="ar-d-vig"></div><div class="ar-d-snow"></div>
      <div class="ar-d-card">
        <div class="ar-d-title" data-t="KIESTÉL">KIESTÉL</div>
        <div class="ar-d-sub">${back ? '🔪 Hátba szúrtak!' : hs ? '💀 Fejlövés' : esc(QUIPS[Math.floor(Math.random() * QUIPS.length)])}</div>
        <div class="ar-d-killer"><span class="ar-d-av">${from.id === bot.id ? '🦌' : '🎅'}</span><div><small>Kiiktatott:</small><b>${esc(from.name)}</b></div></div>
        <div class="ar-d-wpn" style="--rc:${wCol}"><span>${({ knife: '🔪', pistol: '🔫', awp: '🎯' })[w] || '💥'}</span><div><b>${esc(wName)}</b><small>${dist} m távolságból</small></div>${hs ? '<em>FEJLÖVÉS</em>' : ''}</div>
        <dl class="ar-d-stats"><div><dt>Kapott sebzés</dt><dd>${totalTaken} <small>(${taken.length} találat)</small></dd></div><div><dt>Okozott sebzés neki</dt><dd>${dealt}</dd></div><div><dt>Ölések / halálok</dt><dd>${A.kills} / ${A.deaths}</dd></div></dl>
        <div class="ar-d-resp"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle class="p" cx="22" cy="22" r="19"/></svg><b id="arResp">5</b><span>Újraéledés…</span><button type="button" id="arRespNow" disabled>Újraéledés most <kbd>Szóköz</kbd></button></div>
      </div>`;
    death.hidden = false; document.body.classList.add('ar-dead');
    for (let i = 0; i < 40; i++) { const f = document.createElement('i'); f.style.cssText = `left:${Math.random() * 100}%;--d:${4 + Math.random() * 5}s;--dl:${-Math.random() * 6}s;--s:${.5 + Math.random()}`; death.querySelector('.ar-d-snow').append(f); }
    death.querySelector('#arRespNow').onclick = () => respawn();
    A.dmgTaken = []; A.dmgDealt.clear();
    updHud();
  }
  function respawn() {
    if (!A.dead || A.deathT < 2) return;
    A.dead = false; A.hp = 100; A.spawnProt = 2; A.killer = null;
    ctx.selfRig?.ragdollStop();
    A.ammo.pistol = { mag: GUNS.pistol.mag, res: GUNS.pistol.ammo }; A.ammo.awp = { mag: GUNS.awp.mag, res: GUNS.awp.ammo };
    death.hidden = true; document.body.classList.remove('ar-dead');
    // a legtávolabbi kezdőpont a gyilkostól
    const kp = A.killerPos || ctx.pos; const sp = SPAWNS.map(s => ({ s, d: Math.hypot(s[0] - kp.x, s[1] - kp.z) })).sort((a, b) => b.d - a.d)[Math.floor(Math.random() * 2)].s;
    ctx.respawn(new THREE.Vector3(sp[0], 0, sp[1]), sp[2]);
    vmRoot.visible = true; A.slot = null; select('pistol'); showBanner('<b>Újra harcban!</b><span>2 mp sérthetetlenség</span>', 'spawn');
    updHud();
  }

  // ---- gyakorló bot: Rudolf
  async function spawnBot() {
    if (!bot.ent) {
      const av = ctx.normAv({ gender: 'm', hair: 'short', hairColor: '#7a4a30', hat: 'antlers', neck: 'scarf', skin: '#d29a74', pistol: 'snowcamo' });
      const rig = await ctx.buildAvatar(av); bot.ent = { rig, root: rig.root, name: bot.name, av }; scene.add(rig.root);
      holdTP(rig, 'pistol', 'snowcamo'); ctx.tag?.(bot.ent, '🦌 ' + bot.name, '#ffc93c');
    }
    const sp = SPAWNS.map(q => ({ q, d: Math.hypot(q[0] - ctx.pos.x, q[1] - ctx.pos.z) })).sort((a, b) => b.d - a.d)[Math.floor(Math.random() * 2)].q;
    bot.ent.rig.ragdollStop();
    bot.pos.set(sp[0], 0, sp[1]); bot.hp = 100; bot.dead = false; bot.ent.root.visible = true; bot.goal = null; bot.seeT = 0; bot.nextShot = 0;
  }
  function tickBot(dt) {
    if (bot.dead) {
      if (bot.ent?.rig.rag) bot.ent.rig.update(dt, bot.pos);   // a ragdoll tovább esik
      if (bot.respawnAt && now() > bot.respawnAt && A.inside) { bot.respawnAt = 0; spawnBot(); }
      return;
    }
    if (!bot.ent) return;
    const S = bot.ent.rig.state, me = ctx.pos;
    const myEye = new THREE.Vector3(me.x, me.y + 1.5, me.z), bEye = bot.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    const to = myEye.clone().sub(bEye), dist = to.length(); to.normalize();
    const see = A.inside && !A.dead && wallDist(bEye, to, dist) >= dist - .05;
    bot.seeT = see ? bot.seeT + dt : 0;
    // mozgás: fedezéktől fedezékig, lövöldözés közben oldalazás
    if (!bot.goal || bot.pos.distanceTo(bot.goal) < .3) { const c = COVER[Math.floor(Math.random() * COVER.length)]; bot.goal = new THREE.Vector3(c[0] + (Math.random() - .5) * 3, 0, c[1] + (Math.random() > .5 ? 1.2 : -1.2)); bot.goal.x = Math.min(ARENA.x1 - .5, Math.max(ARENA.x0 + .5, bot.goal.x)); bot.goal.z = Math.min(ARENA.z1 - .5, Math.max(ARENA.z0 + .5, bot.goal.z)); }
    let mv = bot.goal.clone().sub(bot.pos); mv.y = 0;
    if (see) { bot.strafeT -= dt; if (bot.strafeT <= 0) { bot.strafe *= -1; bot.strafeT = .6 + Math.random(); } mv = new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(bot.strafe); }
    const spd = see ? 2.2 : 3.4; if (mv.lengthSq() > .001) { mv.setLength(Math.min(mv.length(), spd * dt)); const np = bot.pos.clone().add(mv); if (!COL.some(b => b.max.y > .4 && b.max.y < 6 && np.x > b.min.x - .3 && np.x < b.max.x + .3 && np.z > b.min.z - .3 && np.z < b.max.z + .3) && inArena(np)) bot.pos.copy(np); else bot.goal = null; }
    bot.yaw = lerpA(bot.yaw, see ? Math.atan2(to.x, to.z) : Math.atan2(mv.x, mv.z), dt * 8);
    bot.ent.root.position.copy(bot.pos); bot.ent.root.rotation.y = bot.yaw;
    S.speed = mv.length() / dt / 8; S.air = false; S.crouch = false; S.emote = null;
    bot.ent.rig.update(dt, bot.pos);
    // lövés: reakcióidő után, a találati esély a távolságtól és a mozgásodtól függ
    if (see && bot.seeT > .75 && now() > bot.nextShot && A.spawnProt <= 0) {
      bot.nextShot = now() + .75 + Math.random() * .6;
      const mySpeed = Math.hypot(ctx.vel.x, ctx.vel.z), pHit = Math.max(.1, .5 - dist * .02 - mySpeed * .05 - (ctx.P.ducking ? .08 : 0));
      const hitMe = Math.random() < pHit, hs = hitMe && Math.random() < .12;
      const end = hitMe ? myEye.clone().add(new THREE.Vector3(0, -.3, 0)) : myEye.clone().add(new THREE.Vector3((Math.random() - .5) * 1.6, (Math.random() - .5), (Math.random() - .5) * 1.6));
      tracer(bEye.clone().addScaledVector(to, .5).add(new THREE.Vector3(0, -.2, 0)), end, false); snd('pistol', .6);
      if (hitMe) hurt(hs ? 60 : 12 + Math.floor(Math.random() * 9), { id: bot.id, name: bot.name }, 'pistol', 'snowcamo', hs, false, [bot.pos.x, bot.pos.z]);
    }
    if (bot.flinch > 0) { bot.flinch -= dt; bot.ent.root.position.y = Math.sin(bot.flinch * 40) * .02; }
  }
  const RAG_POWER = { awp: 7, pistol: 3.6, knife: 2.4 };
  const lerpA = (a, b, k) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); };

  // ---- üzenetek a többiektől
  function onMsg(m, ent) {
    if (m.t === 'wpn') { if (ent) { ent.wslot = ['knife', 'pistol', 'awp'].includes(m.w) ? m.w : null; holdTP(ent.rig, ent.wslot, ent.av?.[ent.wslot]); } return true; }
    if (m.t === 'fire' && Array.isArray(m.o) && Array.isArray(m.e)) {
      const o = new THREE.Vector3(...m.o.map(Number)), e = new THREE.Vector3(...m.e.map(Number)); if (o.distanceTo(e) > 250) return true;
      tracer(o.clone().add(new THREE.Vector3(0, -.2, 0)), e, m.w === 'awp'); const d = o.distanceTo(ctx.pos); snd(m.w === 'awp' ? 'awp' : 'pistol', Math.max(.08, 1 - d / 40) * .7);
      ent?.rig.once?.('Punch_Cross', { speed: 3 });
      return true;
    }
    if (m.t === 'hit' && m.to === ctx.me.id) {
      if (!ent || !inArena(ent.root.position)) return true;
      const g = GUNS[m.w]; if (!g) return true;
      const max = m.w === 'knife' ? g.back : g.dmg * (g.head || 1); const dmg = Math.max(0, Math.min(max, +m.d || 0));
      hurt(dmg, { id: m.id, name: ent.name }, m.w, typeof m.k === 'string' ? m.k.slice(0, 30) : null, !!m.hs, !!m.b, Array.isArray(m.f) ? m.f.map(Number) : null);
      return true;
    }
    if (m.t === 'kill') {
      const killerName = m.by === ctx.me.id ? ctx.meName : ctx.peers.get(m.by)?.name || 'valaki';
      if (ent) {
        ent.dead = true;
        const kp = m.by === ctx.me.id ? ctx.pos : ctx.peers.get(m.by)?.root.position;
        const dir = kp ? ent.root.position.clone().sub(kp).setY(0) : new THREE.Vector3(0, 0, 1);
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
        ent.rig.ragdoll?.({ ground: ent.root.position.y, boxes: COL, dir: dir.normalize(), power: RAG_POWER[m.w] || 3, part: m.hs ? 'head' : 'chest' });
        clearTimeout(ent.ragT); ent.ragT = setTimeout(() => { ent.dead = false; ent.rig.ragdollStop?.(); }, 3200);
      }
      if (m.by === ctx.me.id) gotKill(ent?.name || 'valaki', !!m.hs);
      killfeed(killerName, ent?.name || 'valaki', m.w, !!m.hs, m.by === ctx.me.id);
      return true;
    }
    return false;
  }

  // ---- bemenet (a hangout.js hívja az akció nevével)
  function action(a, down) {
    if (!down) return false;
    if (a === 'awp' || a === 'pistol' || a === 'knife') { if (!A.inside) return false; select(a); return true; }
    if (a === 'holster') { if (!A.inside) return false; select(null); return true; }
    if (!A.inside) return false;
    if (a === 'reload') { reload(); return true; }
    if (a === 'inspect') { if (A.slot && !A.dead && now() > A.reloadUntil) { A.inspectT = 0; setZoom(0); } return true; }
    if (a === 'fire') { fire(false); A.trigger = true; return true; }
    if (a === 'alt') {
      if (A.slot === 'awp' && !A.dead && now() > A.reloadUntil) { setZoom((A.zoom + 1) % 3); snd('draw', .5); return true; }
      if (A.slot === 'knife') { fire(true); return true; }
      return true;
    }
    if (A.dead && a === 'jump') { respawn(); return true; }
    return false;
  }
  function release(a) { if (a === 'fire') A.trigger = false; }

  // ---- képkocka
  let wasInside = false, bobPh = 0, swayX = 0, swayY = 0, lastYaw = 0, lastPitch = 0;
  function tick(dt, { yaw, pitch, fp }) {
    A.inside = inArena(ctx.pos);
    if (A.inside !== wasInside) {
      wasInside = A.inside;
      if (A.inside) { showBanner('<b>⚔️ ARÉNA</b><span>1 AWP · 2 pisztoly · 3 kés · R újratöltés · F vizsgálat</span>', 'in'); if (!A.dead) select('pistol'); if (bot.dead && !bot.ent) bot.respawnAt = now() + 1.5; }
      else { select(null); setZoom(0); A.hp = 100; showBanner('<b>🎄 Béke-zóna</b><span>Itt nem lehet harcolni</span>', 'out'); }
      updHud();
    }
    if (A.spawnProt > 0) A.spawnProt -= dt;
    document.body.classList.toggle('ar-prot', A.spawnProt > 0);
    tickBot(dt); tickFx(dt);
    // halál: visszaszámlálás
    if (A.dead) {
      A.deathT += dt; const left = Math.max(0, 5 - A.deathT), el = death.querySelector('#arResp');
      if (el) { el.textContent = Math.ceil(left); death.querySelector('.p').style.strokeDashoffset = (119.4 * (left / 5)).toFixed(1); death.querySelector('#arRespNow').disabled = A.deathT < 2; }
      if (left <= 0) respawn();
    }
    // automata tűz nincs: pisztoly félautomata; nyomva tartott késsel folyamatos szúrás
    if (A.trigger && A.slot === 'knife') fire(false);
    // viewmodel animáció
    A.kick = Math.max(0, A.kick - dt * (A.slot === 'awp' ? 2.2 : 5));
    A.drawT = Math.min(1, A.drawT + dt / .4);
    if (A.swingT >= 0) { A.swingT += dt / (A.swingHeavy ? .55 : .32); if (A.swingT >= 1) A.swingT = -1; }
    if (A.inspectT >= 0) { A.inspectT += dt / 3.4; if (A.inspectT >= 1) A.inspectT = -1; }
    if (A.boltT >= 0) { A.boltT += dt / .9; if (A.boltT >= 1) A.boltT = -1; }
    const showVM = fp && !!vm && !A.dead && !A.zoom;
    vmRoot.visible = showVM;
    if (vm) {
      const v = cfg.vm, sp = Math.hypot(ctx.vel.x, ctx.vel.z);
      bobPh += dt * sp * 1.6 * (ctx.P.grounded ? 1 : .2);
      const bob = v.bob / 100, dy = yaw - lastYaw, dp = pitch - lastPitch; lastYaw = yaw; lastPitch = pitch;
      swayX += (Math.max(-.05, Math.min(.05, dy * .8)) - swayX) * Math.min(1, dt * 10); swayY += (Math.max(-.05, Math.min(.05, dp * .8)) - swayY) * Math.min(1, dt * 10);
      const base = { knife: [.15, -.12, -.3], pistol: [.13, -.13, -.37], awp: [.14, -.16, -.38] }[A.slot] || [.12, -.12, -.3];
      const e = t => 1 - Math.pow(1 - t, 3);
      let px = base[0] + v.x * .014, py = base[1] + v.z * .014, pz = base[2] - v.y * .014, rx = 0, ry = 0, rz = 0;
      px += Math.sin(bobPh) * .006 * bob * Math.min(1, sp / 4) + swayX * .25; py += Math.abs(Math.cos(bobPh)) * .007 * bob * Math.min(1, sp / 4) - (1 - e(A.drawT)) * .22 - swayY * .15;
      if (!ctx.P.grounded) py -= .012 * bob;
      rx += (1 - e(A.drawT)) * .9 + A.kick * (A.slot === 'awp' ? .12 : .2); pz += A.kick * (A.slot === 'awp' ? .05 : .03);
      ry += swayX * 1.5; rz += swayX * .8;
      if (A.slot === 'knife') { rx += -.15; ry += .35; rz += .1; }
      if (A.slot === 'pistol') { ry += .04; }
      if (A.slot === 'awp') { ry += .03; }
      if (A.swingT >= 0) { const s = Math.sin(A.swingT * Math.PI); if (A.swingHeavy) { pz -= s * .12; rx += s * .6; } else { px -= s * .09; ry += s * 1.3; rz -= s * .6; pz -= s * .04; } }
      if (A.reloadSlot && now() < A.reloadUntil) { const r = (now() - A.reloadT0) / GUNS[A.reloadSlot].reload, s = Math.sin(Math.min(1, r) * Math.PI); py -= s * .07; rz += s * .7; rx -= s * .3; }
      if (A.inspectT >= 0) { const s = Math.sin(A.inspectT * Math.PI); ry -= s * 1.25; rz -= s * .5; px -= s * .05; py += s * .03; if (A.slot === 'knife' && A.inspectT > .5) rz += Math.sin((A.inspectT - .5) * 2 * Math.PI) * 3.14; }
      vm.position.set(px, py, pz); vm.rotation.set(rx, ry, rz);
      const w = vm.userData.w, parts = w.userData.parts;
      if (parts.slide) parts.slide.position.z = -.06 + Math.min(.03, A.kick * .05);
      if (parts.bfly) { const open = A.inspectT >= 0 ? Math.sin(A.inspectT * Math.PI * 3) * .5 + .5 : 0; parts.bfly[0].rotation.y = open * Math.PI; parts.bfly[1].rotation.y = -open * Math.PI; }
      if (parts.bolt && A.boltT >= 0) { const s = Math.sin(A.boltT * Math.PI); parts.bolt.forEach(b => { b.position.z = .06 + s * .06; }); vm.rotation.z += s * .25; }
      vmRoot.scale.x = v.left ? -1 : 1;
    }
    // saját fegyver külső nézetben
    ctx.selfRig && holdTP(ctx.selfRig, A.slot, A.slot && ctx.getAv()[A.slot]);
    if (ctx.selfRig?.__wm) ctx.selfRig.__wm.visible = !fp && !A.dead;
    updDeathFx(dt);
  }
  // halál: a kamera a szemből kihátrál, és kívülről mutatja a ragdollként összeeső testet,
  // aztán lassan a gyilkos felé fordul (a test az előtérben marad)
  function deathCam(cam, pos) {
    if (!A.dead) return false;
    const t = Math.min(1, A.deathT / 1.1), e = t * t * (3 - 2 * t);
    const c = (ctx.selfRig?.rag?.center() || pos.clone().setY(pos.y + .3)).clone();
    A.deathEye ||= new THREE.Vector3(pos.x, pos.y + 1.6, pos.z);
    let yaw = A.deathYaw;
    if (A.killerPos && A.deathT > 1) { const want = Math.atan2(A.killerPos.x - c.x, A.killerPos.z - c.z); yaw = lerpA(A.deathYaw, want, Math.min(1, (A.deathT - 1) / 1.6)); }
    const back = new THREE.Vector3(c.x - Math.sin(yaw) * 2.4, c.y + 1.45, c.z - Math.cos(yaw) * 2.4);
    // ne menjen falba: ha a kamera felé fal van, közelebb jön
    const to = back.clone().sub(c), L = to.length(); to.normalize();
    const free = wallDist(c, to, L); if (free < L) back.copy(c).addScaledVector(to, Math.max(.6, free - .2));
    cam.position.copy(A.deathEye).lerp(back, e);
    const lookFwd = new THREE.Vector3(A.deathEye.x + Math.sin(A.deathYaw) * 3, A.deathEye.y - .2, A.deathEye.z + Math.cos(A.deathYaw) * 3);
    cam.lookAt(lookFwd.lerp(c, e));
    cam.rotateZ(Math.sin(t * Math.PI) * .12);
    return true;
  }
  function updDeathFx() { /* a szürkítés/vignetta CSS-ből jön (body.ar-dead) */ }

  function render() {
    if (!vmRoot.visible) return;
    vmCam.fov = cfg.vm.fov; vmCam.aspect = innerWidth / innerHeight; vmCam.updateProjectionMatrix();
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(vmScene, vmCam); renderer.autoClear = ac;
  }
  updHud();
  return {
    state: A, action, release, tick, render, onMsg, deathCam, holdTP, select, poseHeld,
    get dead() { return A.dead; }, get inside() { return A.inside; }, get zoom() { return A.zoom; }, get slot() { return A.slot; },
    zoomFov: () => (A.zoom === 1 ? 40 : A.zoom === 2 ? 15 : 0),
    speedMul: () => (!A.slot || A.slot === 'knife' ? 1 : A.slot === 'pistol' ? .96 : A.zoom ? .6 : .8),
    spreadPx: () => { const s = spreadNow(); return s ? Math.min(60, Math.tan(s) * (innerHeight / 2) / Math.tan(camera.fov * Math.PI / 360)) : 0; },
    bot,
  };
}
function flashTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(.25, 'rgba(255,200,90,.9)'); r.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = r; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, rr = i % 2 ? 26 : 64; g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
