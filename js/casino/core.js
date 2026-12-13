// =====================================================================
//  Kaszinó — közös eszközök: egyenleg, tét-vezérlő, hangok, effektek
// =====================================================================
import { api, huError } from '../backend.js';

export const $ = (s, el = document) => el.querySelector(s);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const fmt = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');
export const fmtX = m => (Math.round(Number(m) * 100) / 100).toLocaleString('hu-HU', { maximumFractionDigits: 2 }) + '×';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ease = { out: t => 1 - Math.pow(1 - t, 3), inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, outQuint: t => 1 - Math.pow(1 - t, 5) };

// ---------------------------------------------------------------- hívás
// Nagy tét előtt (beállítható határ) nyomva tartásos megerősítést kérünk (settings.js).
const BET_FNS = new Set(['casino_plinko', 'casino_roulette', 'casino_wheel', 'casino_avia', 'casino_slot', 'casino_heist', 'casino_bj_start', 'casino_mines_start', 'casino_chicken_start', 'casino_crash_start', 'casino_stocks_start']);
const betOf = a => a?.p_bet ?? (Array.isArray(a?.p_bets) ? a.p_bets.reduce((s, b) => s + (Number(b.amount) || 0), 0) : 0);
export async function call(fn, args) {
  if (BET_FNS.has(fn)) {
    const S = await import('./settings.js'), bet = betOf(args);
    if (S.needsHold(bet) && !(await S.confirmBet(bet))) { const e = new Error('Megszakítva'); e.cancelled = true; throw e; }
  }
  try { return await api.casino(fn, args); }
  catch (err) { toast(huError(err), 'err'); sfx.err(); throw err; }
}

// ---------------------------------------------------------------- egyenleg
let shown = 0, target = 0, raf = 0;
const listeners = new Set();
export const balance = () => target;
export function onBalance(f) { listeners.add(f); return () => listeners.delete(f); }
export function setBalance(v, { instant = false } = {}) {
  v = Math.floor(v);
  const el = $('#balance'), wal = $('#wallet');
  if (!el) return;
  const from = shown, diff = v - from;
  target = v; listeners.forEach(f => f(v));
  cancelAnimationFrame(raf);
  if (instant || reduce || !diff) { shown = v; el.textContent = fmt(v); return; }
  wal.classList.toggle('loss', diff < 0);
  if (diff > 0) { wal.classList.remove('bump'); void wal.offsetWidth; wal.classList.add('bump'); }
  const t0 = performance.now(), dur = Math.min(1200, 300 + Math.abs(diff) / 4);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    shown = Math.round(from + diff * ease.out(k));
    el.textContent = fmt(shown);
    if (k < 1) raf = requestAnimationFrame(step); else setTimeout(() => wal.classList.remove('loss'), 400);
  };
  raf = requestAnimationFrame(step);
}

// ---------------------------------------------------------------- toast
export function toast(html, kind = '', ms = 3200) {
  const box = $('#toasts'), t = document.createElement('div');
  t.className = 'cz-toast ' + kind; t.innerHTML = html; box.append(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 320); }, ms);
}

// ---------------------------------------------------------------- hangok (WebAudio, saját generálás)
let ac = null;
const ctx = () => (ac ??= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, dur = .08, type = 'triangle', vol = .05, when = 0, slide = 0) {
  const master = window.__czVolume ?? 1;   // beállítások: hang ki / hangerő
  if (!master) return;
  vol *= master;
  try {
    const a = ctx(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  } catch {}
}
export const sfx = {
  tick: (p = 1) => tone(1400 * p, .03, 'square', .015),
  peg: () => tone(900 + Math.random() * 500, .04, 'sine', .03),
  chip: () => { tone(2200, .03, 'square', .02); tone(1600, .04, 'triangle', .02, .02); },
  card: () => tone(300, .06, 'sawtooth', .02, 0, .4),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .16, 'triangle', .05, i * .08)),
  big: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, .22, 'triangle', .06, i * .07)),
  lose: () => { tone(220, .25, 'sawtooth', .03, 0, .5); },
  err: () => tone(160, .18, 'square', .03),
  whoosh: () => tone(200, .5, 'sine', .03, 0, 4),
  boom: () => { tone(90, .6, 'sawtooth', .07, 0, .3); tone(60, .8, 'square', .04, .05, .4); },
};

// ---------------------------------------------------------------- coin-eső a nyereménytől az egyenlegig
export function coinBurst(from, amount) {
  if (reduce || !amount) return;
  const r = (from?.getBoundingClientRect?.() || from), to = $('#wallet').getBoundingClientRect();
  const sx = r.left + r.width / 2, sy = r.top + r.height / 2, tx = to.left + 24, ty = to.top + to.height / 2;
  const n = Math.min(24, 6 + Math.floor(Math.log2(amount + 1) * 2));
  for (let i = 0; i < n; i++) {
    const c = document.createElement('span'); c.className = 'coin fly'; c.style.setProperty('--s', (14 + Math.random() * 10) + 'px');
    $('#fx').append(c);
    const ang = Math.random() * Math.PI * 2, spread = 40 + Math.random() * 90;
    const mx = sx + Math.cos(ang) * spread, my = sy + Math.sin(ang) * spread - 40;
    c.animate([
      { transform: `translate(${sx}px,${sy}px) scale(.3)`, opacity: 0 },
      { transform: `translate(${mx}px,${my}px) scale(1)`, opacity: 1, offset: .35 },
      { transform: `translate(${tx}px,${ty}px) scale(.5)`, opacity: .9 },
    ], { duration: 900 + Math.random() * 400, delay: i * 25, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).onfinish = () => c.remove();
  }
  setTimeout(() => sfx.chip(), 700);
}

// ---------------------------------------------------------------- eredmény-felirat a színpadon
export function banner(stage, win, title, sub = '') {
  let b = stage.querySelector('.banner');
  if (!b) { b = document.createElement('div'); b.className = 'banner'; stage.append(b); }
  b.className = 'banner ' + (win ? '' : 'lose');
  b.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
  requestAnimationFrame(() => b.classList.add('show'));
  clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), 2200);
  // Seszták bácsi (és bárki más) innen tudja meg, mi lett a kör vége
  const mx = [...String(title + ' ' + sub).matchAll(/(\d+(?:[.,]\d+)?)\s*×/g)].map(m => parseFloat(m[1].replace(',', '.')));
  dispatchEvent(new CustomEvent('cz:result', { detail: { win: !!win, big: !!win && (mx.some(x => x >= 10) || /NAGY/.test(title)) } }));
}

// ---------------------------------------------------------------- tét-vezérlő
export function betControl(host, { label = 'Tét', value = 10, key } = {}) {
  const store = key ? 'apex-bet-' + key : null;
  const saved = store ? Number(localStorage.getItem(store)) : 0;
  host.insertAdjacentHTML('beforeend', `
    <div class="field">
      <label>${label}</label>
      <div class="bet">
        <input type="number" min="1" step="1" inputmode="numeric" value="${saved || value}" aria-label="${label}">
        <button type="button" class="mini" data-k=".5">½</button>
        <button type="button" class="mini" data-k="2">2×</button>
        <button type="button" class="mini" data-k="max">Max</button>
      </div>
    </div>`);
  const field = host.lastElementChild, input = field.querySelector('input');
  const get = () => Math.max(1, Math.floor(Number(input.value) || 1));
  const set = v => { input.value = Math.max(1, Math.floor(v)); if (store) localStorage.setItem(store, input.value); };
  field.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.k; set(k === 'max' ? Math.max(1, balance()) : get() * Number(k)); sfx.tick();
  }));
  input.addEventListener('change', () => set(get()));
  return { get, set, el: field, disable(d) { field.querySelectorAll('input,button').forEach(x => x.disabled = d); } };
}

// ---------------------------------------------------------------- szegmentált választó
export function segmented(host, { label, options, value, onChange }) {
  host.insertAdjacentHTML('beforeend', `<div class="field"><span class="lbl">${label}</span><div class="seg" role="group" aria-label="${label}">
    ${options.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v == value}">${t}</button>`).join('')}</div></div>`);
  const field = host.lastElementChild;
  let cur = value;
  field.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    if (b.disabled) return;
    cur = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v;
    field.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); sfx.tick(); onChange?.(cur);
  }));
  return { get: () => cur, disable(d) { field.querySelectorAll('button').forEach(x => x.disabled = d); } };
}

// ---------------------------------------------------------------- előzmény-csík
export function strip(host) {
  const el = document.createElement('div'); el.className = 'strip'; el.setAttribute('aria-label', 'Utolsó eredmények'); host.append(el);
  return { add(text, win) { const s = document.createElement('span'); s.className = win ? 'w' : 'l'; s.textContent = text; el.prepend(s); while (el.children.length > 14) el.lastChild.remove(); } };
}

// ---------------------------------------------------------------- canvas, ami a szülő méretét követi (retina)
export function fitCanvas(canvas, onResize) {
  const ro = new ResizeObserver(() => {
    const r = canvas.parentElement.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
    const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    onResize?.(r.width, r.height);
  });
  ro.observe(canvas.parentElement);
  return () => ro.disconnect();
}

// a kurzor pozíciója a canvashoz képest (a kurzorra reagáló effektekhez)
export function trackPointer(el) {
  const p = { x: -999, y: -999, in: false };
  const mv = e => { const r = el.getBoundingClientRect(); p.x = e.clientX - r.left; p.y = e.clientY - r.top; p.in = true; };
  const lv = () => { p.in = false; };
  el.addEventListener('pointermove', mv); el.addEventListener('pointerleave', lv);
  p.stop = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerleave', lv); };
  return p;
}

// fő játékhurok
export function loop(fn) {
  let id = 0, last = performance.now(), on = true;
  const tick = now => { if (!on) return; const dt = Math.min(.05, (now - last) / 1000); last = now; fn(dt, now); id = requestAnimationFrame(tick); };
  id = requestAnimationFrame(tick);
  return () => { on = false; cancelAnimationFrame(id); };
}

// coin rajzolása canvasra
export function drawCoin(g, x, y, r, rot = 0) {
  g.save(); g.translate(x, y); g.scale(Math.max(.08, Math.abs(Math.cos(rot))), 1);
  const gr = g.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r);
  gr.addColorStop(0, '#ffe2b4'); gr.addColorStop(.45, '#e3a15e'); gr.addColorStop(1, '#a8672b');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(110,56,14,.6)'; g.lineWidth = r * .14; g.beginPath(); g.arc(0, 0, r * .8, 0, Math.PI * 2); g.stroke();
  g.restore();
}

// ---------------------------------------------------------------- játék-keret: színpad + vezérlőpanel + előzmények
export function shell(root) {
  root.insertAdjacentHTML('beforeend', `<div class="stage"></div><aside class="panel"></aside>`);
  const stage = root.querySelector('.stage'), panel = root.querySelector('.panel');
  const hist = strip(root);
  return { stage, panel, hist };
}

// függő nyeremények: a szerver egyenlege már tartalmazza őket, de csak az animáció végén mutatjuk
export function pending() {
  let sum = 0, server = null;
  const show = () => { if (server != null) setBalance(server - sum); };
  return {
    start(res) { server = res.balance; sum += res.payout || 0; show(); },
    finish(res, fromEl) { sum -= res.payout || 0; if (res.payout > 0) coinBurst(fromEl, res.payout); setTimeout(show, res.payout > 0 ? 650 : 0); },
    server(b) { server = b; show(); },
  };
}
