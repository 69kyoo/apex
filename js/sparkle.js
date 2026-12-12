// =====================================================================
// Rejtett effektek a munkautasítás-nézetben. Alapállapotban semmi nem
// látszik: a varázslat csak felfedezésre jelenik meg.
//  - Search gomb: apró szikrák (ünnepekkor hópehely / szív / tűzijáték)
//  - logó: hosszabb hoverre fényfutás
//  - alkatrész a rajzon: ha sokáig fölötte tartod az egeret, forrasztási
//    szikrák pattognak és elektronok keringenek körülötte
//  - „szikra” begépelése (nem mezőbe): elektronvihar
//  - a nagyítás-értékre gyorsan háromszor kattintva: hiperugrás
// Egyetlen vászon, csak akkor fut, ha van élő részecske.
// prefers-reduced-motion esetén nincs animáció (a titkok attól még nyílnak).
// =====================================================================
import { unlock, toast, chime, keyWatcher } from './eggs.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = s => document.querySelector(s);
const rnd = (a, b) => a + Math.random() * (b - a);
const MAX = 700;

let cv, cx, dpr = 1, parts = [], raf = 0;
function canvas() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.className = 'spk-canvas'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv); cx = cv.getContext('2d'); size();
  addEventListener('resize', size);
}
function size() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function add(p) {
  if (calm.matches) return;
  canvas();
  if (parts.length >= MAX) parts.shift();
  parts.push(Object.assign({ t: 0, g: 0, drag: 1, size: 2, kind: 'spark', color: '#ffd36b', alpha: 1 }, p));
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}
let last = 0;
function tick(now) {
  const dt = Math.min(now - last, 40); last = now;
  cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => (p.t += dt) < p.life);
  for (const p of parts) {
    const k = p.t / p.life;
    if (p.orbit) { // elektron egy ellipszis mentén
      const o = p.orbit; o.a += o.w * dt;
      const nx = o.cx + Math.cos(o.a) * o.rx, ny = o.cy + Math.sin(o.a) * o.ry;
      p.px = p.x; p.py = p.y; p.x = nx; p.y = ny;
    } else {
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt;
      if (p.curl) { const a = p.curl * dt; const c = Math.cos(a), s = Math.sin(a); [p.vx, p.vy] = [p.vx * c - p.vy * s, p.vx * s + p.vy * c]; }
      p.px = p.x; p.py = p.y; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    const a = p.alpha * (k < .15 ? k / .15 : 1 - (k - .15) / .85);
    cx.globalAlpha = Math.max(0, a);
    if (p.kind === 'glyph') {
      cx.fillStyle = p.color; cx.font = `${p.size}px sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.save(); cx.translate(p.x, p.y); cx.rotate((p.spin || 0) * p.t / 1000); cx.fillText(p.glyph, 0, 0); cx.restore();
    } else if (p.kind === 'streak') {
      cx.strokeStyle = p.color; cx.lineWidth = p.size; cx.lineCap = 'round';
      cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * p.len, p.y - p.vy * p.len); cx.stroke();
    } else {
      // izzó pont halvány dicsfénnyel; a szikra rövid csíkot húz maga után
      if (p.kind === 'spark' && p.px != null) {
        cx.strokeStyle = p.color; cx.lineWidth = p.size * .7; cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(p.px, p.py); cx.lineTo(p.x, p.y); cx.stroke();
      }
      const r = p.size * (p.kind === 'spark' ? 1 - k * .6 : 1);
      // fehér és sötét háttéren is látszódjon: telített mag, áttetsző dicsfény, fehér közép
      cx.fillStyle = p.color; cx.globalAlpha = Math.max(0, a) * .22;
      cx.beginPath(); cx.arc(p.x, p.y, r * 3.4, 0, 6.283); cx.fill();
      cx.globalAlpha = Math.max(0, a);
      cx.beginPath(); cx.arc(p.x, p.y, r * 1.3, 0, 6.283); cx.fill();
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(p.x, p.y, r * .55, 0, 6.283); cx.fill();
    }
  }
  cx.globalAlpha = 1;
  if (parts.length) raf = requestAnimationFrame(tick);
  else { raf = 0; cx.clearRect(0, 0, innerWidth, innerHeight); }
}

// ---------------------------------------------------------------- ünnepek
function season() {
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day === 31) || (m === 1 && day === 1)) return 'newyear';
  if (m === 12) return 'xmas';
  if (m === 2 && day === 14) return 'love';
  if (m === 3 && day === 15) return 'march';
  return '';
}

// ---------------------------------------------------------------- Search: szikra
function burst(x, y) {
  const s = season();
  if (s === 'xmas' || s === 'love') {
    const glyph = s === 'xmas' ? '❄' : '♥', color = s === 'xmas' ? '#5aa9e6' : '#ff3d77';
    for (let i = 0; i < 12; i++) add({ kind: 'glyph', glyph, color, x, y, vx: rnd(-.16, .16), vy: rnd(-.22, -.06), g: .00022, drag: .985, life: rnd(700, 1100), size: rnd(9, 15), spin: rnd(-180, 180), alpha: .95 });
    return;
  }
  const cols = s === 'newyear' ? ['#ff5d8f', '#ffd36b', '#5bf0e0', '#9d7bff', '#7dff9b']
    : s === 'march' ? ['#ff4d4d', '#ffffff', '#3fbf6e'] : ['#ffb300', '#ff7a00', '#ffd23f'];
  for (let i = 0; i < 18; i++) {
    const a = rnd(0, 6.283), v = rnd(.12, .38);
    add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .08, g: .0009, drag: .975, life: rnd(260, 520), size: rnd(.8, 1.6), color: cols[i % cols.length] });
  }
}
$('#search')?.addEventListener('submit', () => {
  const r = $('.tb-go').getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2);
});

// ---------------------------------------------------------------- logó: fényfutás
{
  const logo = $('#logo'); let tm = 0, loop = 0;
  const shine = () => { logo.classList.remove('spk-shine'); void logo.offsetWidth; logo.classList.add('spk-shine'); };
  logo?.addEventListener('pointerenter', () => {
    if (calm.matches) return;
    tm = setTimeout(() => { shine(); loop = setInterval(shine, 2600); }, 900);
  });
  logo?.addEventListener('pointerleave', () => { clearTimeout(tm); clearInterval(loop); });
}

// ---------------------------------------------------------------- alkatrész: forrasztási szikrák + elektronok
{
  let cmp = null, dwell = 0, emit = 0, mx = 0, my = 0;
  const stop = () => { clearTimeout(dwell); clearInterval(emit); dwell = emit = 0; cmp = null; };
  const start = el => {
    const r = el.getBoundingClientRect();
    const cxp = r.left + r.width / 2, cyp = r.top + r.height / 2;
    const rx = Math.max(10, r.width / 2 + 7), ry = Math.max(10, r.height / 2 + 7);
    for (let i = 0; i < 3; i++) // három elektron kering az alkatrész körül
      add({ kind: 'dot', orbit: { cx: cxp, cy: cyp, rx, ry, a: i * 2.094, w: .0042 * (i % 2 ? -1 : 1) }, x: cxp, y: cyp, life: 2600, size: 1.4, color: '#00b8d4', alpha: .95 });
    emit = setInterval(() => {
      for (let i = 0; i < 2; i++) {
        const a = rnd(-2.6, -.5), v = rnd(.08, .24);
        add({ x: mx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .0011, drag: .98, life: rnd(260, 480), size: rnd(.6, 1.2), color: Math.random() < .7 ? '#ffb300' : '#ff6a00' });
      }
    }, 110);
    setTimeout(() => { if (cmp === el) { clearInterval(emit); emit = 0; } }, 2600);
  };
  const page = $('#page');
  page?.addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY;
    const el = e.target.closest?.('.cmp');
    if (el === cmp) return;
    stop(); if (!el || calm.matches) return;
    cmp = el; dwell = setTimeout(() => start(el), 1400);
  });
  page?.addEventListener('pointerleave', stop);
  $('#canvas')?.addEventListener('scroll', stop, { passive: true });
  addEventListener('pointerdown', stop);
}

// ---------------------------------------------------------------- „szikra”: elektronvihar
function storm() {
  const lr = $('#logo').getBoundingClientRect();
  const ox = lr.left + lr.width / 2, oy = lr.top + lr.height / 2;
  const cols = ['#00b8d4', '#1e88ff', '#ffb300', '#00c853'];
  let n = 0;
  const wave = setInterval(() => {
    for (let i = 0; i < 14; i++) {
      const a = rnd(-.1, 1.3), v = rnd(.7, 1.5);
      add({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, curl: rnd(-.0022, .0022), drag: .995, life: rnd(1600, 2800), size: rnd(1.4, 2.6), color: cols[(n + i) % cols.length] });
    }
    if (++n > 22) clearInterval(wave);
  }, 60);
}
keyWatcher({
  szikra: () => {
    storm();
    if (!unlock('spark')) { chime([660, 880, 1320], .08, 'sine', .035); toast('⚡ Elektronvihar!', 2200); }
  },
});

// ---------------------------------------------------------------- nagyítás ×3: hiperugrás
{
  let clicks = [];
  $('#zVal')?.addEventListener('click', () => {
    const now = Date.now(); clicks = clicks.filter(t => now - t < 1200); clicks.push(now);
    if (clicks.length < 3) return;
    clicks = [];
    const r = $('#canvas').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    let n = 0;
    const iv = setInterval(() => {
      for (let i = 0; i < 16; i++) {
        const a = rnd(0, 6.283), d = rnd(4, 40), v = rnd(.3, 1.1);
        add({ kind: 'streak', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.03, life: rnd(500, 800), size: rnd(.6, 1.6), len: 14, color: Math.random() < .75 ? '#9fe8ff' : '#ffffff', alpha: .85 });
      }
      if (++n > 22) clearInterval(iv);
    }, 50);
    unlock('warp');
  });
}
