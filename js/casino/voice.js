// =====================================================================
//  HANG — aláfestő zene az egész kaszinó alá + Seszták bácsi hangja
//  (ElevenLabs: magyar hangsorok és egy hurkolt lounge-jazz alap,
//  assets/audio/). A böngésző csak az első kattintás / billentyű után
//  enged hangot: addig minden csendben vár. A beállítások (zene, bácsi
//  hangja, hangerők) a settings.js-ben → localStorage + szerver.
//  level(): a bácsi épp mennyire hangos (0..1) → ebből mozog a szája.
// =====================================================================
import * as S from './settings.js';

const MUSIC = 'assets/audio/villa_lounge.mp3?v=1';
const LINE = k => `assets/audio/bacsi_${k}.mp3?v=1`;
// a hangsorok szövege (a buborékba ugyanez kerül)
export const LINES = {
  enter1: 'Isten hozott a villámban! Ne nyúlj semmihez, ami arany.',
  enter2: 'Üdv a Seszták-villában! A bejárati díjat már levontam. Vicc. Talán.',
  enter3: 'Na, fiam, merre kezdjük? Én a rulettet javaslom. Nekem jól megy.',
  win1: 'Na-na-na. Ez véletlen volt, fiam.',
  win2: 'Hé! Az az én jachtom üzemanyaga volt!',
  win3: 'Nyertél. Gratulálok. Fáj.',
  win4: 'Hívjátok a könyvelőmet. Gyorsan!',
  lose1: 'Köszönöm a hozzájárulást a közös kasszához!',
  lose2: 'Látod, a ház mindig nyer. Én vagyok a ház.',
  lose3: 'Ne búsulj, fiam, a pénz jó helyre került. Hozzám.',
  lose4: 'Ez a coin már a jachton pihen.',
  big1: 'NEEE! A JACHTOM!',
  big2: 'Ez nem lehet igaz. Ez NEM LEHET IGAZ!',
  big3: 'Leülök. Le kell ülnöm.',
  poke1: 'Ne bökdöss, fiam, nem vagyok nyerőgép.',
  poke2: 'Mi az? Kölcsön? Szó se lehet róla.',
  poke3: 'Pörgess, ne engem nézz!',
  poke4: 'Jachtot láttál már belülről? Én igen. Naponta.',
  idle1: 'Zzz… közös kassza… zzz…',
  wake1: 'Hm? Nem aludtam! Csak a számokat ellenőriztem.',
};
export const VOICED = { enter: ['enter1', 'enter2', 'enter3'], win: ['win1', 'win2', 'win3', 'win4'], lose: ['lose1', 'lose2', 'lose3', 'lose4'],
  bigwin: ['big1', 'big2', 'big3'], poke: ['poke1', 'poke2', 'poke3', 'poke4'], idle: ['idle1'], wake: ['wake1'] };

let ac = null, master, musicGain, voiceGain, analyser, buf = null;
let unlocked = false, musicEl = null, musicNode = null, cur = null, duckT = 0;
const cache = new Map();
const unlockCbs = new Set();

function graph() {
  if (ac) return ac;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  master = ac.createGain(); master.connect(ac.destination);
  musicGain = ac.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
  voiceGain = ac.createGain(); analyser = ac.createAnalyser(); analyser.fftSize = 512;
  voiceGain.connect(analyser); analyser.connect(master);
  buf = new Float32Array(analyser.fftSize);
  return ac;
}
const musicTarget = () => (S.get('music') !== false ? Number(S.get('musicVol') ?? .35) : 0) * (cur ? .45 : 1);
function applyVolumes(ramp = .4) {
  if (!ac) return;
  const t = ac.currentTime;
  musicGain.gain.cancelScheduledValues(t);
  musicGain.gain.setTargetAtTime(musicTarget(), t, ramp / 3);
  voiceGain.gain.setTargetAtTime(S.get('voice') !== false ? Number(S.get('voiceVol') ?? .9) : 0, t, .05);
  if (musicEl) {
    if (S.get('music') !== false && unlocked && document.visibilityState === 'visible') musicEl.play().catch(() => {});
    else if (S.get('music') === false) setTimeout(() => { if (S.get('music') === false) musicEl.pause(); }, ramp * 1000 + 100);
  }
}
function startMusic() {
  if (musicEl || S.get('music') === false) return applyVolumes();
  musicEl = new Audio(MUSIC); musicEl.loop = true; musicEl.preload = 'auto'; musicEl.crossOrigin = 'anonymous';
  try { musicNode = ac.createMediaElementSource(musicEl); musicNode.connect(musicGain); } catch { musicEl.volume = .3; }
  musicEl.play().catch(() => {});
  applyVolumes(2.5);   // lassan úszik be
}

/** az első felhasználói mozdulat után indul minden hang */
function unlock() {
  if (unlocked) return;
  unlocked = true;
  graph(); ac.resume?.().catch(() => {});
  startMusic();
  unlockCbs.forEach(f => { try { f(); } catch {} });
  unlockCbs.clear();
  ['pointerdown', 'keydown', 'touchend'].forEach(t => removeEventListener(t, unlock, true));
}
['pointerdown', 'keydown', 'touchend'].forEach(t => addEventListener(t, unlock, { capture: true, passive: true }));
export const isUnlocked = () => unlocked;
export function onUnlock(f) { if (unlocked) f(); else unlockCbs.add(f); }

S.on((s, p) => {
  if (s.music !== p.music || s.musicVol !== p.musicVol || s.voice !== p.voice || s.voiceVol !== p.voiceVol) {
    if (s.music !== false && unlocked && !musicEl) startMusic(); else applyVolumes(.3);
    syncBtn();
  }
});
// háttérbe tett fülön a zene megáll, visszatérve folytatódik
document.addEventListener('visibilitychange', () => {
  if (!musicEl) return;
  if (document.visibilityState === 'hidden') musicEl.pause(); else applyVolumes(1);
});

async function load(key) {
  if (!cache.has(key)) {
    cache.set(key, fetch(LINE(key)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((res, rej) => graph().decodeAudioData(b, res, rej))).catch(e => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}

/** egy hangsor lejátszása; a futót leállítja. Visszaadja a hosszát (mp), vagy 0-t, ha nem szól. */
export async function speak(key) {
  if (!unlocked || S.get('voice') === false || !LINES[key]) return 0;
  let b;
  try { b = await load(key); } catch { return 0; }
  stop();
  const src = ac.createBufferSource(); src.buffer = b; src.connect(voiceGain);
  cur = src; applyVolumes(.25);
  src.onended = () => { if (cur === src) { cur = null; clearTimeout(duckT); duckT = setTimeout(() => applyVolumes(.8), 250); } };
  src.start();
  return b.duration;
}
export function stop() { if (cur) { try { cur.stop(); } catch {} cur = null; } }
export const speaking = () => !!cur;
/** a bácsi hangjának pillanatnyi hangereje 0..1 (a száj nyitásához) */
export function level() {
  if (!cur || !analyser) return 0;
  analyser.getFloatTimeDomainData(buf);
  let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.min(1, Math.sqrt(s / buf.length) * 5.5);
}
// előtöltés tétlen időben, hogy az első beszólás ne késsen
const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1500));
onUnlock(() => idle(() => Object.keys(LINES).forEach(k => load(k).catch(() => {}))));

// ---------------------------------------------------------------- hang-gomb a fejlécben (némítás + hangerő)
const CSS = `
.au-wrap{position:relative}
.au-btn{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;border:0;cursor:pointer;font-size:18px;line-height:1;
  background:rgba(255,255,255,.08);color:inherit;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.14);transition:transform .15s}
.au-btn:hover{transform:translateY(-1px)}
.au-btn[data-off="true"]{opacity:.6}
.au-btn .au-eq{display:flex;gap:2px;align-items:flex-end;height:14px}
.au-btn .au-eq i{width:3px;background:currentColor;border-radius:2px;animation:auEq .9s ease-in-out infinite}
.au-btn .au-eq i:nth-child(2){animation-delay:.2s}.au-btn .au-eq i:nth-child(3){animation-delay:.45s}
.au-btn[data-off="true"] .au-eq i,.au-btn[data-idle="true"] .au-eq i{animation:none;height:3px!important}
@keyframes auEq{0%,100%{height:3px}50%{height:14px}}
.au-pop{position:absolute;right:0;top:calc(100% + 10px);z-index:80;width:250px;padding:14px 16px;border-radius:16px;
  background:#1a0810;color:#fff4dc;box-shadow:0 0 0 2.5px #0b0710,inset 0 0 0 2px #a8761f,6px 8px 0 2.5px #0b0710;font:600 13.5px/1.3 "Plus Jakarta Sans",system-ui,sans-serif}
.au-pop[hidden]{display:none}
.au-pop b{display:block;margin-bottom:8px;font:400 17px "Luckiest Guy","Outfit",sans-serif;letter-spacing:.04em;color:#f2c14e}
.au-row{display:grid;grid-template-columns:1fr auto;align-items:center;gap:6px 10px;margin:10px 0 4px}
.au-row input[type=range]{grid-column:1/-1;width:100%;accent-color:#f2c14e}
.au-tg{border:0;border-radius:99px;padding:4px 12px;font:800 12px system-ui,sans-serif;cursor:pointer;background:#f2c14e;color:#2a0710}
.au-tg[aria-pressed="false"]{background:#3a2430;color:#c9b8a8}
.au-pop small{display:block;margin-top:8px;color:#c9b8a8;font-weight:500}
`;
let btn = null, pop = null;
function syncBtn() {
  if (!btn) return;
  const m = S.get('music') !== false, v = S.get('voice') !== false;
  btn.dataset.off = String(!m && !v); btn.dataset.idle = String(!unlocked);
  btn.title = !m && !v ? 'Hang: némítva' : 'Zene és Seszták bácsi hangja';
  pop?.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', String(S.get(b.dataset.k) !== false)));
}
export function mountAudioButton(anchor) {
  if (!anchor || btn) return;
  if (!document.getElementById('auCss')) { const s = document.createElement('style'); s.id = 'auCss'; s.textContent = CSS; document.head.append(s); }
  const wrap = document.createElement('div'); wrap.className = 'au-wrap';
  wrap.innerHTML = `<button type="button" class="au-btn" id="auBtn" aria-haspopup="dialog" aria-expanded="false" aria-label="Zene és hang"><span class="au-eq" aria-hidden="true"><i></i><i></i><i></i></span></button>
    <div class="au-pop" role="dialog" aria-label="Hangbeállítás" hidden><b>🎷 A villa hangjai</b>
      <div class="au-row"><span>Aláfestő zene</span><button type="button" class="au-tg" data-k="music">BE</button><input type="range" min="0" max="1" step="0.05" name="musicVol" aria-label="Zene hangereje"></div>
      <div class="au-row"><span>Seszták bácsi hangja</span><button type="button" class="au-tg" data-k="voice">BE</button><input type="range" min="0" max="1" step="0.05" name="voiceVol" aria-label="Bácsi hangereje"></div>
      <small>A hangeffekteket a ⚙ Beállítások → Hangok alatt találod.</small></div>`;
  anchor.before(wrap);
  btn = wrap.querySelector('.au-btn'); pop = wrap.querySelector('.au-pop');
  pop.querySelector('[name=musicVol]').value = S.get('musicVol') ?? .35;
  pop.querySelector('[name=voiceVol]').value = S.get('voiceVol') ?? .9;
  const toggle = o => { pop.hidden = !o; btn.setAttribute('aria-expanded', String(o)); };
  btn.addEventListener('click', e => { e.stopPropagation(); unlock(); toggle(pop.hidden); syncBtn(); });
  btn.addEventListener('contextmenu', e => { e.preventDefault(); const on = S.get('music') !== false || S.get('voice') !== false; S.set({ music: !on, voice: !on }); });
  pop.addEventListener('click', e => {
    e.stopPropagation();
    const t = e.target.closest('[data-k]'); if (!t) return;
    const k = t.dataset.k; S.set({ [k]: S.get(k) === false });
    t.textContent = S.get(k) !== false ? 'BE' : 'KI';
    if (k === 'voice' && S.get('voice') !== false) speak(VOICED.poke[Math.floor(Math.random() * 4)]);
  });
  pop.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => S.set({ [r.name]: Number(r.value) })));
  pop.querySelectorAll('[data-k]').forEach(b => { b.textContent = S.get(b.dataset.k) !== false ? 'BE' : 'KI'; });
  addEventListener('click', e => { if (!pop.hidden && !wrap.contains(e.target)) toggle(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) toggle(false); });
  onUnlock(syncBtn);
  syncBtn();
}
