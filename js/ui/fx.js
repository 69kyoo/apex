// =====================================================================
//  Közös interakciós eszközök (Apex, kaszinó, Vault):
//   · burst()          – visszafogott részecske-visszajelzés (egy közös, újrahasznosított canvason)
//   · holdToConfirm()  – nyomva tartásos megerősítés fontos műveletekhez
//   · swipe()          – húzó gesztusok (nem romboló műveletekhez)
//   · elastic()        – rugalmas túlgörgetés panelekben
//   · countUp()        – animált számláló
//  Minden effekt tiszteletben tartja a „csökkentett mozgás” beállítást, és az
//  effektszintet (setFxLevel: 0 = ki, 1 = visszafogott, 2 = teljes).
// =====================================================================
const mq = matchMedia('(prefers-reduced-motion: reduce)');
let fxLevel = 2;
export const reduced = () => mq.matches || fxLevel === 0;
export function setFxLevel(n) { fxLevel = Math.max(0, Math.min(2, Number(n) || 0)); document.documentElement.dataset.fx = fxLevel; }
export const getFxLevel = () => fxLevel;

// ---------------------------------------------------------------- részecskék
let cvs = null, g = null, parts = [], raf = 0, dpr = 1;
const MAX = 420;
function ensure() {
  if (cvs) return;
  cvs = document.createElement('canvas');
  cvs.className = 'fx-layer'; cvs.setAttribute('aria-hidden', 'true');
  cvs.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9998';
  document.body.append(cvs); g = cvs.getContext('2d');
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); cvs.width = innerWidth * dpr; cvs.height = innerHeight * dpr; };
  size(); addEventListener('resize', size);
}
const PALETTE = ['#ffc93c', '#ff4fa3', '#3ef0c8', '#7c5cff', '#4fc3ff', '#ffffff'];
/**
 * @param {number|Element} x  képernyő-x vagy elem (a közepéből indul)
 * @param {number} [y]
 * @param {{count?:number, colors?:string[], spread?:number, speed?:number, gravity?:number, shape?:'dot'|'spark'|'star'|'coin'|'square', life?:number, up?:boolean}} o
 */
export function burst(x, y, o = {}) {
  if (reduced()) return;
  if (x && typeof x === 'object') { const r = x.getBoundingClientRect(); y = r.top + r.height / 2; x = r.left + r.width / 2; }
  ensure();
  const n = Math.round((o.count ?? 18) * (fxLevel === 1 ? .5 : 1));
  const cols = o.colors || getComputedStyle(document.body).getPropertyValue('--fx-colors').split(',').map(s => s.trim()).filter(Boolean);
  const colors = cols.length ? cols : PALETTE;
  const spread = o.spread ?? Math.PI * 2, speed = o.speed ?? 5, base = o.up ? -Math.PI / 2 : 0;
  for (let i = 0; i < n && parts.length < MAX; i++) {
    const a = base + (o.up ? (Math.random() - .5) * spread : Math.random() * spread), v = speed * (.45 + Math.random() * .8);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: (o.life ?? 900) * (.7 + Math.random() * .6),
      c: colors[i % colors.length], s: 2 + Math.random() * 3.5, r: Math.random() * 6.28, vr: (Math.random() - .5) * .3, shape: o.shape || 'dot', gr: o.gravity ?? .12 });
  }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}
let last = 0;
function tick(now) {
  const dt = Math.min(2.5, (now - last) / 16.67); last = now;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => (p.life += dt * 16.67) < p.max);
  for (const p of parts) {
    p.vx *= .985; p.vy = p.vy * .985 + p.gr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    const k = 1 - p.life / p.max;
    g.globalAlpha = Math.min(1, k * 1.6); g.fillStyle = p.c;
    g.save(); g.translate(p.x, p.y); g.rotate(p.r);
    if (p.shape === 'spark') { g.fillRect(-p.s * 2, -.8, p.s * 4, 1.6); }
    else if (p.shape === 'square') { g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); }
    else if (p.shape === 'star') { star(g, p.s * 1.3); }
    else if (p.shape === 'coin') { g.scale(Math.abs(Math.cos(p.r)) + .1, 1); g.beginPath(); g.arc(0, 0, p.s * 1.4, 0, 6.28); g.fill(); g.globalAlpha *= .5; g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(-p.s * .3, -p.s * .3, p.s * .5, 0, 6.28); g.fill(); }
    else { g.beginPath(); g.arc(0, 0, p.s * k + .6, 0, 6.28); g.fill(); }
    g.restore();
  }
  g.globalAlpha = 1;
  raf = parts.length ? requestAnimationFrame(tick) : (g.clearRect(0, 0, innerWidth, innerHeight), 0);
}
function star(c, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill(); }

// ---------------------------------------------------------------- nyomva tartásos megerősítés
/**
 * A gombot nyomva kell tartani `ms` ideig. Korai elengedésnél a művelet elmarad.
 * Billentyűzettel: Enter / Szóköz nyomva tartása. Visszaadja a leválasztó függvényt.
 */
export function holdToConfirm(btn, { ms = 1100, onConfirm, hint = 'Tartsd nyomva a megerősítéshez' } = {}) {
  btn.classList.add('hold');
  if (!btn.querySelector('.hold-fill')) btn.insertAdjacentHTML('afterbegin', '<i class="hold-fill" aria-hidden="true"></i>');
  btn.setAttribute('aria-description', hint);
  if (!btn.title) btn.title = hint;
  let t0 = 0, id = 0, active = false, done = false;
  const set = k => btn.style.setProperty('--hold', k.toFixed(3));
  const step = now => {
    if (!active) return;
    const k = Math.min(1, (now - t0) / ms); set(k);
    if (k >= 1) { active = false; done = true; btn.classList.remove('holding'); btn.classList.add('held'); navigator.vibrate?.(18); burst(btn, undefined, { count: 22, shape: 'spark' }); onConfirm?.(); setTimeout(() => { btn.classList.remove('held'); set(0); done = false; }, 700); return; }
    id = requestAnimationFrame(step);
  };
  const start = e => {
    if (btn.disabled || active || done) return;
    if (e.type === 'pointerdown' && e.button !== 0) return;
    e.preventDefault?.();
    active = true; t0 = performance.now(); btn.classList.add('holding'); id = requestAnimationFrame(step);
  };
  const stop = () => {
    if (!active) return;
    active = false; cancelAnimationFrame(id); btn.classList.remove('holding');
    const k = Number(btn.style.getPropertyValue('--hold')) || 0;
    if (k > .04) { btn.classList.remove('nope'); void btn.offsetWidth; btn.classList.add('nope'); }
    set(0);
  };
  const kd = e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(e); };
  const ku = e => { if (e.key === 'Enter' || e.key === ' ') stop(); };
  const click = e => { e.preventDefault(); e.stopImmediatePropagation(); };   // sima kattintás nem indít műveletet
  btn.addEventListener('pointerdown', start); btn.addEventListener('pointerup', stop); btn.addEventListener('pointerleave', stop); btn.addEventListener('pointercancel', stop);
  btn.addEventListener('keydown', kd); btn.addEventListener('keyup', ku); btn.addEventListener('click', click, true);
  btn.addEventListener('contextmenu', e => e.preventDefault());
  return () => { stop(); ['pointerdown', 'pointerup', 'pointerleave', 'pointercancel'].forEach((t, i) => btn.removeEventListener(t, [start, stop, stop, stop][i])); btn.removeEventListener('keydown', kd); btn.removeEventListener('keyup', ku); btn.removeEventListener('click', click, true); };
}

// ---------------------------------------------------------------- húzó gesztus
/**
 * @param {Element} el
 * @param {{axis?:'x'|'y', threshold?:number, onMove?:(d:number)=>void, onEnd?:(dir:-1|0|1, d:number)=>void, ignore?:string}} o
 */
export function swipe(el, { axis = 'x', threshold = 70, onMove, onEnd, ignore = 'input,textarea,select' } = {}) {
  let sx = 0, sy = 0, d = 0, on = false, locked = null, pid = null;
  const down = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest(ignore)) return;
    on = true; locked = null; sx = e.clientX; sy = e.clientY; d = 0; pid = e.pointerId;
  };
  const move = e => {
    if (!on || e.pointerId !== pid) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!locked) { if (Math.hypot(dx, dy) < 8) return; locked = (Math.abs(dx) > Math.abs(dy)) === (axis === 'x') ? 'me' : 'other'; if (locked === 'me') el.setPointerCapture?.(pid); }
    if (locked !== 'me') return;
    d = axis === 'x' ? dx : dy; onMove?.(d);
  };
  const up = () => {
    if (!on) return; on = false;
    if (locked === 'me') { el.dataset.swiped = '1'; setTimeout(() => delete el.dataset.swiped, 50); onEnd?.(Math.abs(d) >= threshold ? Math.sign(d) : 0, d); }
    locked = null;
  };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.style.touchAction = axis === 'x' ? 'pan-y' : 'pan-x';
  // a húzás végét követő kattintás ne nyisson meg semmit
  el.addEventListener('click', e => { if (el.dataset.swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
}

// ---------------------------------------------------------------- rugalmas túlgörgetés
export function elastic(scroller, { max = 90 } = {}) {
  if (!scroller || scroller.dataset.elastic) return;
  scroller.dataset.elastic = '1';
  const inner = scroller.firstElementChild ? scroller : null; if (!inner) return;
  let ov = 0, raf = 0, ty = 0, touching = false;
  const apply = () => { for (const c of scroller.children) c.style.transform = ov ? `translateY(${ov.toFixed(1)}px)` : ''; };
  const spring = () => { ov *= .82; if (Math.abs(ov) < .4) ov = 0; apply(); if (ov) raf = requestAnimationFrame(spring); else raf = 0; };
  const rubber = x => Math.sign(x) * max * (1 - 1 / (Math.abs(x) / max * .55 + 1));
  const atTop = () => scroller.scrollTop <= 0, atBot = () => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
  scroller.addEventListener('wheel', e => {
    if (reduced()) return;
    if ((e.deltaY < 0 && atTop()) || (e.deltaY > 0 && atBot())) {
      cancelAnimationFrame(raf); ov = Math.max(-max, Math.min(max, ov - e.deltaY * .25)); apply(); raf = requestAnimationFrame(spring);
    }
  }, { passive: true });
  scroller.addEventListener('touchstart', e => { touching = true; ty = e.touches[0].clientY; cancelAnimationFrame(raf); }, { passive: true });
  scroller.addEventListener('touchmove', e => {
    if (!touching || reduced()) return;
    const dy = e.touches[0].clientY - ty;
    if ((dy > 0 && atTop()) || (dy < 0 && atBot())) { ov = rubber(dy); apply(); } else { ty = e.touches[0].clientY; if (ov) { ov = 0; apply(); } }
  }, { passive: true });
  scroller.addEventListener('touchend', () => { touching = false; raf = requestAnimationFrame(spring); }, { passive: true });
}

// ---------------------------------------------------------------- animált számláló
export function countUp(el, to, { from = Number(el.dataset.v) || 0, dur = 900, fmt = n => Math.round(n).toLocaleString('hu-HU') } = {}) {
  to = Number(to) || 0; el.dataset.v = to;
  if (reduced() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), e = k => 1 - Math.pow(1 - k, 4);
  const step = now => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / dur); el.textContent = fmt(from + (to - from) * e(k)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- relatív idő
export function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 45) return 'most';
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} perce`;
  if (s < 86400) return `${Math.floor(s / 3600)} órája`;
  const d = new Date(iso), y = new Date(); y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'tegnap';
  return d.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
}
// az activity_bucket (025) szöveggé alakítása
export function activityText(a) {
  if (!a) return '';
  switch (a.state) {
    case 'online': return 'Online';
    case 'recent': return 'Nemrég aktív';
    case 'minutes': return `${a.n} perce aktív`;
    case 'hours': return `${a.n} órája aktív`;
    case 'yesterday': return 'Tegnap aktív';
    case 'days': return `${a.n} napja aktív`;
    case 'weeks': return `${a.n} hete aktív`;
    case 'long': return 'Régen aktív';
    case 'hidden': return 'Rejtett aktivitás';
    default: return 'Még nem volt aktív';
  }
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtN = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');
