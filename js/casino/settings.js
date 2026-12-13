// =====================================================================
//  KASZINÓ BEÁLLÍTÁSOK — egy központi konfiguráció (user_settings.casino, 025)
//  Azonnal a helyi gyorsítótárból indul, majd a szerverről frissül; minden
//  változás késleltetve (összevonva) mentődik, és a többi fülön is életbe lép.
//  Kategóriák: Megjelenés, Témák, Animációk, Hang, Vizuális effektek,
//  Játékmenet, Akadálymentesség, Személyre szabás.
// =====================================================================
import { api } from '../backend.js';
import { setFxLevel, elastic, holdToConfirm, burst, esc } from '../ui/fx.js';

export const DEFAULTS = {
  theme: 'villa', discovered: ['villa', 'classic'],
  bacsi: true,             // Seszták bácsi, a házigazda (lent balra)
  villaIntro: false,       // egyszeri átállás az új Seszták-villa témára
  motion: 'full',          // full | calm | off
  fx: 2,                   // 0 ki, 1 visszafogott, 2 teljes (részecskék)
  bgfx: true,              // animált háttér
  cursor: true,            // kurzor-fény
  sound: true, volume: 0.7,
  music: true, musicVol: 0.35,   // aláfestő zene (voice.js)
  voice: true, voiceVol: 0.9,    // Seszták bácsi hangja
  holdBig: true, bigBet: 50000,   // nagy tét előtt nyomva tartásos megerősítés
  chatAuto: false,         // chat nyitva induláskor
  contrast: false, bigText: false, focusRing: false,
  claude: true,            // Claude használat-monitor a lobbiban
  compact: false,          // tömörebb lobbi
};
const LS = 'apex-cz-settings';
let state = { ...DEFAULTS };
try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch {}
const subs = new Set();
let saveT = 0, serverOk = true;

export const get = k => state[k];
export const all = () => ({ ...state });
export function on(f) { subs.add(f); return () => subs.delete(f); }
export function set(patch, { persist = true } = {}) {
  const prev = state;
  state = { ...state, ...patch };
  try { localStorage.setItem(LS, JSON.stringify(state)); } catch {}
  apply(prev);
  subs.forEach(f => f(state, prev));
  if (persist && serverOk && api.rpc) { clearTimeout(saveT); saveT = setTimeout(() => api.rpc('settings_set', { p_scope: 'casino', p_value: state }).catch(() => { serverOk = false; }), 700); }
}
// szerverről (másik eszközön beállított értékek)
export async function sync() {
  if (!api.rpc) return;
  try {
    const s = await api.rpc('settings_get');
    if (s?.casino && Object.keys(s.casino).length) set({ ...s.casino, discovered: [...new Set([...(state.discovered || []), ...(s.casino.discovered || [])])] }, { persist: false });
    else set({}, { persist: true });   // első alkalom: feltöltjük a helyit
    // a szerveren tárolt régi beállítás még nem látta a villát: ott is átállunk egyszer
    if (s?.casino && !s.casino.villaIntro) migrateVilla(true);
  } catch { serverOk = false; }
  migrateVilla();
}
// egyszer mindenki megkapja az új Seszták-villa témát (utána szabadon választhat)
function migrateVilla(force = false) {
  if (state.villaIntro && !force) return;
  set({ theme: 'villa', villaIntro: true, discovered: [...new Set(['villa', ...(state.discovered || [])])] });
}
addEventListener('storage', e => { if (e.key === LS && e.newValue) { try { const prev = state; state = { ...DEFAULTS, ...JSON.parse(e.newValue) }; apply(prev); subs.forEach(f => f(state, prev)); } catch {} } });

// ---------------------------------------------------------------- alkalmazás az oldalra
export function apply(prev = {}) {
  const b = document.body, r = document.documentElement;
  const calm = state.motion !== 'full' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  b.classList.toggle('calm', state.motion === 'calm');
  b.classList.toggle('still', state.motion === 'off');
  b.classList.toggle('hc', !!state.contrast);
  b.classList.toggle('bigtext', !!state.bigText);
  b.classList.toggle('rings', !!state.focusRing);
  b.classList.toggle('compact', !!state.compact);
  b.classList.toggle('no-cursor', !state.cursor);
  setFxLevel(state.motion === 'off' ? 0 : calm ? Math.min(1, state.fx) : state.fx);
  r.style.setProperty('--cz-vol', state.sound ? state.volume : 0);
  window.__czVolume = state.sound ? Number(state.volume) : 0;
}
apply();
migrateVilla();

// ---------------------------------------------------------------- beállítások panel
const CATS = [
  ['look', '🎨', 'Megjelenés és témák'], ['anim', '🌀', 'Animációk'], ['sound', '🔊', 'Hangok'], ['vfx', '✨', 'Vizuális effektek'],
  ['play', '🎰', 'Játékmenet'], ['a11y', '♿', 'Akadálymentesség'], ['me', '🧩', 'Személyre szabás'],
];
let openThemes = null;
export function onOpenThemes(f) { openThemes = f; }
export function openSettings(start = 'look') {
  document.querySelector('.cs-sheet')?.remove();
  const el = document.createElement('aside');
  el.className = 'cs-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Kaszinó beállítások');
  el.innerHTML = `<div class="cs-scrim"></div><div class="cs-panel">
    <header class="cs-head"><span class="cs-gear" aria-hidden="true">⚙</span><div><b>Beállítások</b><small>Minden eszközödön megmarad.</small></div><button type="button" class="cs-x" aria-label="Bezárás">×</button></header>
    <div class="cs-scroll"><div class="cs-acc">${CATS.map(([k, i, t]) => `<section class="cs-sec${k === start ? ' open' : ''}" data-sec="${k}"><button type="button" class="cs-sh" aria-expanded="${k === start}"><i>${i}</i>${t}<span>▾</span></button><div class="cs-sb"><div class="cs-in">${body(k)}</div></div></section>`).join('')}</div>
    <div class="cs-reset"><button type="button" class="cs-rbtn" id="csReset">↺ Alapértékek visszaállítása</button><small>Tartsd nyomva. A felfedezett témák megmaradnak.</small></div></div>
  </div>`;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const close = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 320); removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', key);
  el.querySelector('.cs-scrim').onclick = close; el.querySelector('.cs-x').onclick = close;
  elastic(el.querySelector('.cs-scroll'));
  el.querySelector('.cs-acc').addEventListener('click', e => {
    const h = e.target.closest('.cs-sh'); if (h) { const s = h.parentElement, o = !s.classList.contains('open'); s.classList.toggle('open', o); h.setAttribute('aria-expanded', String(o)); return; }
    const b = e.target.closest('[data-set]');
    if (b) {
      const [k, raw] = b.dataset.set.split('='), v = raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw;
      set({ [k]: v }); b.parentElement.querySelectorAll('[data-set]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      burst(b, undefined, { count: 8, shape: 'spark' });
    }
    if (e.target.closest('[data-themes]')) { close(); openThemes?.(); }
    if (e.target.closest('[data-test-sound]')) import('./core.js').then(m => m.sfx.win());
  });
  el.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => set({ [r.name]: Number(r.value) })));
  el.querySelectorAll('input[type=checkbox][name]').forEach(c => c.addEventListener('change', () => set({ [c.name]: c.checked })));
  el.querySelectorAll('select[name]').forEach(s => s.addEventListener('change', () => set({ [s.name]: Number(s.value) })));
  holdToConfirm(el.querySelector('#csReset'), { ms: 1200, onConfirm: () => { set({ ...DEFAULTS, discovered: state.discovered, theme: state.theme }); close(); openSettings(); } });
}
const seg = (k, opts) => `<div class="cs-seg">${opts.map(([v, t]) => `<button type="button" data-set="${k}=${v}" aria-pressed="${String(state[k]) === String(v)}">${t}</button>`).join('')}</div>`;
const sw = (k, t, d = '') => `<label class="cs-sw"><input type="checkbox" name="${k}" ${state[k] ? 'checked' : ''}><i aria-hidden="true"></i><span>${t}${d ? `<small>${d}</small>` : ''}</span></label>`;
function body(k) {
  switch (k) {
    case 'look': return `<button type="button" class="cs-themes" data-themes><span class="cs-tprev" style="background:var(--t-prev, linear-gradient(135deg,#ff4fa3,#7c5cff,#3ef0c8))"></span><span><b>Téma-galéria</b><small>${(state.discovered || []).length} / 13 téma felfedezve · most: ${esc(document.body.dataset.themeName || state.theme)}</small></span><i>→</i></button>
      ${sw('compact', 'Tömör lobbi', 'Kisebb hézagok, több fér a képernyőre.')}`;
    case 'anim': return `<p class="cs-l">Animációk mértéke</p>${seg('motion', [['full', 'Teljes'], ['calm', 'Visszafogott'], ['off', 'Kikapcsolva']])}<p class="cs-hint">Visszafogott: rövidebb, lágyabb mozgás. Kikapcsolva: nincs háttér-animáció és részecske.</p>`;
    case 'sound': return `${sw('sound', 'Hangeffektek')}<label class="cs-range"><span>Hangerő</span><input type="range" name="volume" min="0" max="1" step="0.05" value="${state.volume}"></label><button type="button" class="cs-mini" data-test-sound>▶ Próbahang</button>
      ${sw('music', 'Aláfestő zene', 'Lounge-jazz a villában, az első kattintás után indul.')}<label class="cs-range"><span>Zene</span><input type="range" name="musicVol" min="0" max="1" step="0.05" value="${state.musicVol}"></label>
      ${sw('voice', 'Seszták bácsi hangja', 'A házigazda hangosan is beszól.')}<label class="cs-range"><span>Bácsi</span><input type="range" name="voiceVol" min="0" max="1" step="0.05" value="${state.voiceVol}"></label>`;
    case 'vfx': return `<p class="cs-l">Részecskék</p>${seg('fx', [[0, 'Ki'], [1, 'Kevés'], [2, 'Sok']])}${sw('bgfx', 'Animált téma-háttér', 'Gyengébb gépen kapcsold ki.')}${sw('cursor', 'Kurzor-fény', 'Egérrel a kurzor körül lágy fény.')}`;
    case 'play': return `${sw('holdBig', 'Nagy tét megerősítése', 'A beállított összeg feletti tét előtt nyomva kell tartani a gombot.')}<label class="cs-range"><span>Határ</span><select name="bigBet">${[10000, 50000, 100000, 500000, 1000000].map(v => `<option value="${v}" ${state.bigBet === v ? 'selected' : ''}>${v.toLocaleString('hu-HU')} coin</option>`).join('')}</select></label>${sw('chatAuto', 'Chat nyitva induláskor')}`;
    case 'a11y': return `${sw('contrast', 'Nagy kontraszt')}${sw('bigText', 'Nagyobb betűk')}${sw('focusRing', 'Erős fókuszkeret', 'Billentyűzetes navigációhoz.')}<p class="cs-hint">A rendszer „csökkentett mozgás” beállítását mindig figyelembe vesszük.</p>`;
    case 'me': return `${sw('bacsi', 'Seszták bácsi beszól', 'A házigazda lent balra figyel, és megjegyzéseket tesz a játékodra.')}${sw('claude', 'Claude használat-monitor a lobbiban')}`;
  }
  return '';
}

// ---------------------------------------------------------------- nagy tét megerősítése (a core.js call() hívja)
export function needsHold(bet) { return state.holdBig && Number(bet) >= Number(state.bigBet || Infinity); }
export function confirmBet(bet, label = 'tét') {
  return new Promise(resolve => {
    const m = document.createElement('div');
    m.className = 'cs-hold'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-label', 'Nagy tét megerősítése');
    m.innerHTML = `<div class="cs-hbox"><span class="cs-hic">🎲</span><h3>Nagy ${esc(label)}</h3><p><b>${Number(bet).toLocaleString('hu-HU')} coin</b> megy most a közösbe.<br>Biztos? Tartsd nyomva a gombot.</p>
      <button type="button" class="cs-hbtn">Tartsd nyomva: mehet!</button><button type="button" class="cs-hno">Mégse</button><small>A határt a ⚙ Beállítások → Játékmenet alatt módosíthatod.</small></div>`;
    document.body.append(m);
    const done = v => { m.classList.add('out'); setTimeout(() => m.remove(), 220); removeEventListener('keydown', k); resolve(v); };
    const k = e => { if (e.key === 'Escape') done(false); };
    addEventListener('keydown', k);
    m.querySelector('.cs-hno').onclick = () => done(false);
    m.addEventListener('click', e => { if (e.target === m) done(false); });
    holdToConfirm(m.querySelector('.cs-hbtn'), { ms: 1000, onConfirm: () => setTimeout(() => done(true), 250) });
    setTimeout(() => m.querySelector('.cs-hbtn').focus(), 50);
  });
}
