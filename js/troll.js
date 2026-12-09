// =====================================================================
//  Élő admin események + "troll" effektek.
//  Minden felhasználónál fut; az admin panel az adatbázison keresztül küldi őket.
//  Egyik sem árt semminek: pár másodperc után minden visszaáll.
// =====================================================================

// A katalógus, amit az admin panel Troll központja is használ.
// mode: 'flash' = egyszeri, 'timed' = percekig tart (újratöltés után is!)
export const EFFECTS = [
  { key: 'quake',      icon: '🌋', name: 'Földrengés',        desc: 'Megrázza az egész képernyőt.' },
  { key: 'flip',       icon: '🙃', name: 'Fejjel lefelé',     desc: '10 másodpercre megfordul a világ.' },
  { key: 'barrel',     icon: '🌀', name: 'Hordóorsó',         desc: 'Egy elegáns 360°-os pörgés.' },
  { key: 'mirror',     icon: '🪞', name: 'Tükörvilág',        desc: 'Minden tükrözve, 12 másodpercig.' },
  { key: 'invert',     icon: '🌗', name: 'Negatív',           desc: 'Megfordulnak a színek.' },
  { key: 'tiny',       icon: '🐜', name: 'Zsugorító',         desc: 'Az oldal lassan összemegy, aztán visszapattan.' },
  { key: 'slowmo',     icon: '🐌', name: 'Lassított felvétel', desc: 'Minden animáció csigalassú lesz egy percig.' },
  { key: 'gravity',    icon: '🍂', name: 'Gravitáció',        desc: 'A felület darabjai lepotyognak.' },
  { key: 'rain',       icon: '🦆', name: 'Emoji eső',         desc: 'Eső a választott emojiból.', param: { name: 'emoji', label: 'Emoji', options: ['🦆', '🍌', '🥔', '☕', '🧀', '💸', '🐸', '🔩'] } },
  { key: 'snow',       icon: '❄️', name: 'Havazás',           desc: 'Csendes, karácsonyi hóesés.' },
  { key: 'disco',      icon: '🪩', name: 'Diszkó',            desc: 'Villogó színek és ütem 8 másodpercig.' },
  { key: 'airhorn',    icon: '📯', name: 'Légkürt',           desc: 'BÖÖÖÖP. Hangosan.' },
  { key: 'duck',       icon: '🐤', name: 'Gumikacsa',         desc: 'Egy kacsa sétál át a képernyőn, hápogva.' },
  { key: 'eyes',       icon: '👀', name: 'Nagy Testvér',      desc: 'Két szem követi az egeret: „az admin figyel”.' },
  { key: 'bsod',       icon: '🟦', name: 'Kék halál',         desc: 'Ál-összeomlás képernyő, aztán „csak vicc”.' },
  { key: 'update',     icon: '⏳', name: 'Végtelen frissítés', desc: 'Kamu frissítés, ami 99%-nál visszaugrik.' },
  { key: 'call',       icon: '📞', name: 'Hív az igazgató',   desc: 'Bejövő hívás. Az „Elutasítás” gomb elszökik.' },
  { key: 'matrix',     icon: '🟩', name: 'Mátrix',            desc: 'Zöld kódeső, „rendszer feltörve”.' },
  { key: 'popups',     icon: '🪟', name: 'Gratulálunk!',      desc: 'Retró „Ön nyert!” felugró ablakok.' },
  { key: 'runaway',    icon: '🏃', name: 'Szökevény gomb',    desc: 'A küldés gomb 20 mp-ig menekül az egér elől.' },
  { key: 'typo',       icon: '⌨️', name: 'Elgépelő',          desc: 'A chatben néha két betű helyet cserél. 2 perc.', timed: 2 },
  { key: 'comic',      icon: '🤡', name: 'Comic Sans',        desc: 'Minden betű Comic Sans lesz. Fájdalmas.', timed: 5 },
  { key: 'cursor',     icon: '🍌', name: 'Banán kurzor',      desc: 'Az egérmutató banán lesz.', timed: 5 },
  { key: 'uwu',        icon: '🐱', name: 'UwU mód',           desc: 'Minden üzenete cuki lesz. uwu', timed: 5 },
  { key: 'pirate',     icon: '🏴‍☠️', name: 'Kalóz mód',        desc: 'Arrr! A kávé rum lesz, a kolléga matróz.', timed: 5 },
  { key: 'yoda',       icon: '🟢', name: 'Yoda mód',          desc: 'Fordított szórendben írni fog, hmm.', timed: 5 },
  { key: 'caps',       icon: '📢', name: 'Üvöltő mód',        desc: 'MINDEN ÜZENETE NAGYBETŰS LESZ.', timed: 5 },
  { key: 'shout',      icon: '💥', name: 'Óriásfelirat',      desc: 'Egy saját szöveg betölti a képernyőt.', param: { name: 'text', label: 'Szöveg', placeholder: 'KÁVÉSZÜNET!' } },
  { key: 'medal',      icon: '🏅', name: 'A hónap dolgozója', desc: 'Ünnepélyes kitüntetés konfettivel (kedves!).' },
  { key: 'compliment', icon: '💐', name: 'Bók',               desc: 'Egy véletlen kedves üzenet (nem troll).' },
];

const LS = 'apex-fx';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let ctx, styleEl;
const timers = {};

// ---------- tartós (perces) effektek, újratöltés után is ----------
function timedState() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } }
function setTimed(key, minutes) {
  const st = timedState();
  if (minutes > 0) st[key] = Date.now() + minutes * 60e3; else delete st[key];
  localStorage.setItem(LS, JSON.stringify(st));
  applyTimed();
}
function activeTimed() {
  const st = timedState(), t = Date.now(), out = {};
  for (const [k, v] of Object.entries(st)) if (v > t) out[k] = v;
  return out;
}
function applyTimed() {
  const on = activeTimed();
  document.body.classList.toggle('fx-comic', !!on.comic);
  document.body.classList.toggle('fx-cursor', !!on.cursor);
  clearTimeout(timers.timed);
  const next = Math.min(...Object.values(on));
  if (Number.isFinite(next)) timers.timed = setTimeout(() => { applyTimed(); ctx?.toast('😮‍💨 Egy troll effekt lejárt. Visszatért a rend.', 2500); }, next - Date.now() + 50);
}

// Kimenő chatüzenet átalakítása az aktív módok szerint
export function transformOutgoing(text) {
  const on = activeTimed();
  if (text.startsWith('/')) return text;
  let s = text;
  if (on.yoda) { const w = s.replace(/[.!?]+$/, '').split(/\s+/); s = w.length > 2 ? `${w.slice(Math.ceil(w.length / 2)).join(' ')}, ${w.slice(0, Math.ceil(w.length / 2)).join(' ')} — hmm.` : s + ', hmm.'; }
  if (on.pirate) {
    const dict = [[/\bkávé/gi, 'rum'], [/\bkolléga/gi, 'matróz'], [/\bfőnök/gi, 'kapitány'], [/\bigen\b/gi, 'aye'], [/\bszia\b/gi, 'ahoj'], [/\bmunka/gi, 'fosztogatás'], [/\bgép/gi, 'hajó'], [/\bpénz/gi, 'dublon']];
    for (const [re, to] of dict) s = s.replace(re, to);
    s = `Arrr! ${s} ☠️`;
  }
  if (on.uwu) s = s.replace(/[rl]/g, 'w').replace(/[RL]/g, 'W').replace(/!+/g, '! ✧') + ' ' + pick(['uwu', 'owo', '>w<', '(´・ω・`)', 'nya~']);
  if (on.typo) s = s.replace(/(\p{L})(\p{L})/gu, (m, a, b) => Math.random() < .12 ? b + a : m);
  if (on.caps) s = s.toUpperCase() + '!!!';
  return s.slice(0, 2000);
}

// ---------- segédek ----------
function layer(cls, html = '') {
  const el = document.createElement('div');
  el.className = 'fx-layer ' + cls;
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}
function tone(freqs, dur = .12, type = 'sine', vol = .08, gap = .02) {
  try {
    const ac = tone.ac ||= new (window.AudioContext || window.webkitAudioContext)();
    let t = ac.currentTime;
    for (const f of freqs) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
      t += dur + gap;
    }
  } catch { /* nincs hang, nem baj */ }
}
function rootFx(transform, ms, extra = {}) {
  const r = document.documentElement;
  Object.assign(r.style, { transition: 'transform .8s cubic-bezier(.65,0,.2,1), filter .6s', transformOrigin: '50% 50%', ...extra, transform });
  clearTimeout(timers.root);
  timers.root = setTimeout(() => Object.assign(r.style, { transform: '', filter: '' }), ms);
}
function fallers(chars, n, dur, size = [22, 44]) {
  const box = layer('fx-fall');
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.textContent = Array.isArray(chars) ? pick(chars) : chars;
    s.style.cssText = `left:${rnd(0, 100)}vw;font-size:${rnd(...size)}px;animation-duration:${rnd(dur * .6, dur)}s;animation-delay:${rnd(0, dur * .7)}s;--sway:${rnd(-80, 80)}px`;
    box.appendChild(s);
  }
  setTimeout(() => box.remove(), dur * 1700 + 400);
}

// ---------- az effektek ----------
const FX = {
  quake() { document.body.classList.remove('fx-quake'); void document.body.offsetWidth; document.body.classList.add('fx-quake'); tone([60, 50, 45], .25, 'sawtooth', .09); setTimeout(() => document.body.classList.remove('fx-quake'), 2600); },
  flip() { rootFx('rotate(180deg)', 10000); ctx.toast('🙃 Ausztráliai nézet bekapcsolva.', 3000); },
  barrel() { const r = document.documentElement; r.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 1300, easing: 'cubic-bezier(.65,0,.2,1)' }); },
  mirror() { rootFx('scaleX(-1)', 12000); ctx.toast('🪞 .tóliv rökküT', 3000); },
  invert() { rootFx('', 10000, { filter: 'invert(1) hue-rotate(180deg)' }); },
  tiny() { rootFx('scale(.45) rotate(-4deg)', 6000, { transition: 'transform 6s ease-in' }); setTimeout(() => { document.documentElement.style.transition = 'transform .6s cubic-bezier(.3,1.6,.5,1)'; }, 5900); },
  slowmo() { document.body.classList.add('fx-slow'); ctx.toast('🐌 Lassított felvétel…', 3000); clearTimeout(timers.slow); timers.slow = setTimeout(() => document.body.classList.remove('fx-slow'), 60000); },
  gravity() {
    const els = [...document.querySelectorAll('.topbar > *, .subnav > *, .side-head, .chat-top, .online, .msg, .composer, .doctab, .vbar > *, .page')].filter(e => e.offsetParent).slice(0, 60);
    els.forEach((el, i) => {
      el.dataset.fxT = el.style.transform || '';
      el.style.transition = `transform ${rnd(.9, 1.6)}s cubic-bezier(.55,0,1,.45) ${i * 25}ms`;
      el.style.transform = `translateY(${innerHeight + 200}px) rotate(${rnd(-70, 70)}deg)`;
    });
    tone([400, 300, 200, 120], .15, 'triangle', .07);
    setTimeout(() => els.forEach((el, i) => { el.style.transition = `transform .9s cubic-bezier(.3,1.4,.5,1) ${i * 15}ms`; el.style.transform = el.dataset.fxT; }), 5000);
    setTimeout(() => els.forEach(el => { el.style.transition = ''; }), 7500);
  },
  rain(p) { fallers(p.emoji || '🦆', 70, 5); },
  snow() { fallers(['❄', '❅', '❆', '•'], 90, 9, [10, 26]); },
  disco() {
    const el = layer('fx-disco');
    document.body.classList.add('fx-discobody');
    let i = 0; const beat = setInterval(() => tone([[220, 277, 330, 440][i++ % 4]], .09, 'square', .045), 250);
    setTimeout(() => { clearInterval(beat); el.remove(); document.body.classList.remove('fx-discobody'); }, 8000);
  },
  airhorn() {
    const el = layer('fx-center', '<b class="fx-horn">📯</b>');
    for (let k = 0; k < 3; k++) setTimeout(() => tone([466, 470, 474], .38, 'sawtooth', .07, 0), k * 450);
    setTimeout(() => el.remove(), 1800);
  },
  duck() {
    const el = layer('fx-duck', '<span>🦆</span><i>háp!</i>');
    let n = 0; const q = setInterval(() => { tone([880, 620], .07, 'square', .05); el.classList.toggle('q'); if (++n > 9) clearInterval(q); }, 700);
    setTimeout(() => el.remove(), 8200);
  },
  eyes() {
    const el = layer('fx-eyes', '<div class="eye"><i></i></div><div class="eye"><i></i></div><small>Az admin figyel.</small>');
    const move = e => el.querySelectorAll('.eye').forEach(eye => {
      const r = eye.getBoundingClientRect(), a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
      eye.firstChild.style.transform = `translate(${Math.cos(a) * 14}px, ${Math.sin(a) * 14}px)`;
    });
    addEventListener('mousemove', move);
    setTimeout(() => { removeEventListener('mousemove', move); el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 15000);
  },
  async bsod() {
    const el = layer('fx-bsod', `<div><div class="sad">:(</div><p>Az Apex problémába ütközött, és újra kell indulnia. Összegyűjtünk néhány hibainformációt, majd újraindítjuk a gépet.</p><p class="pct"><b>0</b>% kész</p><small>Leállási kód: KAVE_NEM_TALALHATO (0x0000C0FFEE)<br>Ha hívni akarsz valakit, ne hívj. Csak vicc volt.</small></div>`);
    const b = el.querySelector('b');
    for (let i = 0; i <= 100; i += Math.ceil(rnd(3, 14))) { b.textContent = Math.min(i, 100); await sleep(rnd(120, 380)); }
    b.textContent = 100; await sleep(500);
    el.innerHTML = '<div class="fx-joke">😄 Csak vicc!<small>Üdv: az admin</small></div>';
    await sleep(1800); el.classList.add('out'); setTimeout(() => el.remove(), 600);
  },
  async update() {
    const el = layer('fx-update', '<div class="spin"></div><h3>Frissítések telepítése</h3><p class="v">0%</p><p class="s">Ne kapcsold ki a számítógépet.</p>');
    const v = el.querySelector('.v'), s = el.querySelector('.s');
    const steps = [[30, 'Ne kapcsold ki a számítógépet.'], [67, 'Kávé betöltése…'], [99, 'Majdnem kész…'], [3, 'Hoppá. Kezdjük újra.'], [64, 'Hörcsögök felhúzása…'], [99, 'Most már tényleg majdnem…'], [100, 'Kész! (semmi nem változott) 🙂']];
    let cur = 0;
    for (const [to, msg] of steps) {
      s.textContent = msg;
      const up = to > cur;
      while (cur !== to) { cur += up ? 1 : -1; v.textContent = cur + '%'; await sleep(up ? 22 : 6); }
      await sleep(700);
    }
    await sleep(900); el.classList.add('out'); setTimeout(() => el.remove(), 600);
  },
  call() {
    const el = layer('fx-call', '<div class="card"><div class="ring">📞</div><b>Bejövő hívás</b><span>Igazgató</span><div class="btns"><button class="no">Elutasítás</button><button class="yes">Felvesz</button></div></div>');
    const ring = setInterval(() => tone([523, 659], .18, 'sine', .06), 1400); tone([523, 659], .18, 'sine', .06);
    const no = el.querySelector('.no'); let flee = 0;
    no.addEventListener('mouseenter', () => { if (flee++ < 4) no.style.transform = `translate(${rnd(-140, 140)}px, ${rnd(-90, 90)}px)`; });
    const end = html => { clearInterval(ring); el.querySelector('.card').innerHTML = html; setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 2400); };
    no.addEventListener('click', () => end('<b>Hívás elutasítva</b><span>Ezt még megbánod. 😏</span>'));
    el.querySelector('.yes').addEventListener('click', () => end('<b>„Halló?”</b><span>…csak vicc. Dolgozz tovább! 😎</span>'));
    setTimeout(() => { if (el.isConnected) end('<b>Nem fogadott hívás</b><span>Az igazgató csalódott.</span>'); }, 15000);
  },
  matrix() {
    const el = layer('fx-matrix', '<canvas></canvas><b>RENDSZER FELTÖRVE_</b>');
    const c = el.querySelector('canvas'), g = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const cols = Math.ceil(c.width / 16), y = Array(cols).fill(0).map(() => rnd(-50, 0));
    const chars = 'アカサタナ01APEX<>/$#ÁÉŐŰ'.split('');
    const loop = setInterval(() => {
      g.fillStyle = 'rgba(0,10,0,.12)'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#3bff6c'; g.font = '15px monospace';
      y.forEach((v, i) => { g.fillText(pick(chars), i * 16, v * 16); y[i] = v * 16 > c.height && Math.random() > .97 ? 0 : v + 1; });
    }, 45);
    tone([1200, 900, 1200, 600], .05, 'square', .03);
    setTimeout(() => { clearInterval(loop); el.classList.add('out'); setTimeout(() => el.remove(), 600); ctx.toast('…csak vicc, minden rendben. 🟩', 2500); }, 7000);
  },
  popups() {
    const msgs = ['🎉 Gratulálunk! Ön a 1 000 000. operátor! Nyereménye: 1 db kávé.', '⚠️ Figyelem! A számítógépén 3 db hétfő található.', '💾 Kevés a hely: a C: meghajtón csak 2 TB szabad.', '🏆 Ön nyert egy ingyenes műszakot! (éjszakás)', '🐞 Bug észlelve a szomszéd monitorán.', '📎 Úgy tűnik, dolgozni próbál. Segíthetek?'];
    const box = layer('fx-popups');
    msgs.forEach((m, i) => setTimeout(() => {
      const w = document.createElement('div');
      w.className = 'w95'; w.style.cssText = `left:${rnd(4, 62)}vw;top:${rnd(8, 62)}vh`;
      w.innerHTML = `<div class="tb">Apex üzenet <button>✕</button></div><p>${m}</p><button class="ok">OK</button>`;
      w.querySelectorAll('button').forEach(b => b.onclick = () => w.remove());
      box.appendChild(w); tone([800], .06, 'square', .04);
    }, i * 380));
    setTimeout(() => box.remove(), 16000);
  },
  runaway() {
    const btn = document.querySelector('.send'); if (!btn) return;
    const move = e => {
      const r = btn.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < 90) btn.style.transform = `translate(${-Math.sign(dx) * rnd(60, 160)}px, ${-Math.sign(dy || 1) * rnd(20, 120)}px)`;
    };
    btn.style.transition = 'transform .25s'; addEventListener('mousemove', move);
    setTimeout(() => { removeEventListener('mousemove', move); btn.style.transform = ''; }, 20000);
  },
  shout(p) {
    const t = (p.text || 'KÁVÉSZÜNET!').slice(0, 60);
    const el = layer('fx-shout', `<b>${esc(t)}</b>`);
    tone([330, 440, 660], .14, 'square', .06);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 3600);
  },
  medal(p) {
    const el = layer('fx-center fx-medal', `<div class="m"><span>🏅</span><b>A hónap dolgozója</b><small>${esc(p.name || ctx.me.username)}</small></div>`);
    ctx.confetti?.(160); tone([523, 659, 784, 1047], .16, 'triangle', .07);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 5000);
  },
  compliment() {
    const list = ['Ma különösen jól nézel ki a védőköpenyben. 🥼', 'A forrasztásaid simábbak, mint a hétfő reggeli kávé. ☕', 'Nélküled ez a műszak fele ilyen jó lenne. 💚', 'Az MVR-jeid hibátlanok. Az admin is irigyli. 📋', 'Valaki ma rád gondolt, és mosolygott. 😊', 'Te vagy a sor csendes hőse. 🦸'];
    ctx.toast(`💐 ${pick(list)}`, 6000); tone([784, 988, 1175], .14, 'sine', .05);
  },
};
const TIMED = new Set(EFFECTS.filter(e => e.timed).map(e => e.key));

// ---------- esemény feldolgozás ----------
export function runEffect(kind, payload = {}, from = '') {
  if (TIMED.has(kind)) {
    const fx = EFFECTS.find(e => e.key === kind), min = payload.minutes ?? fx.timed;
    const wasOn = !!activeTimed()[kind];
    setTimed(kind, min);
    if (min <= 0 && !wasOn) return;
    ctx.toast(min > 0 ? `${fx.icon} <b>${fx.name}</b> bekapcsolva ${min} percre.${from ? ` (köszönd: ${esc(from)})` : ''}` : `${fx.icon} ${fx.name} kikapcsolva.`, 4000);
    return;
  }
  FX[kind]?.(payload);
}

function banner(text) {
  let el = document.getElementById('fxBanner');
  if (!text) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'fxBanner'; el.className = 'fx-banner';
    document.querySelector('.subnav')?.after(el);
  }
  el.innerHTML = `<span>📢</span><div class="mq"><b>${esc(text)}</b></div><button aria-label="Elrejtés" title="Elrejtés">×</button>`;
  el.querySelector('button').onclick = () => { el.remove(); sessionStorage.setItem('apex-banner-hide', text); };
}

export async function initEffects(c) {
  ctx = c;
  applyTimed();
  try {
    const b = await ctx.api.banner();
    const t = b?.payload?.text;
    if (t && sessionStorage.getItem('apex-banner-hide') !== t) banner(t);
  } catch { /* nincs még tábla: nem baj */ }

  ctx.api.events(async e => {
    const p = e.payload || {};
    const fp = e.created_by ? await ctx.api.profile(e.created_by).catch(() => null) : null;
    const from = fp ? (fp.display_name || fp.username) : '';
    switch (e.kind) {
      case 'banner': sessionStorage.removeItem('apex-banner-hide'); banner(p.text); if (p.text) tone([660, 880], .1); return;
      case 'refresh': ctx.toast('🔄 Az admin frissítést kért. Újratöltés…', 2000); setTimeout(() => location.reload(), 1800); return;
      case 'kick': ctx.onKick?.(); return;
      case 'muted': ctx.onMuted?.(p.until, p.minutes); return;
      case 'profile': ctx.onProfile?.(p.id); return;
      case 'channels': ctx.onChannels?.(); return;
      case 'cleared': ctx.onCleared?.(p.channel); return;
      default:
        runEffect(e.kind, p, from);
        // coinért vett trollkodásnál megmondjuk, ki volt (a perces módoknál ezt a runEffect már kiírja)
        if (p.paid && from && !TIMED.has(e.kind) && e.created_by !== ctx.me.id)
          setTimeout(() => ctx.toast(`😈 Ezt <b>${esc(from)}</b> küldte neked${p.price ? ` <b>${p.price}</b> coinért` : ''}. Visszavágás? A Troll boltban megteheted.`, 5500), e.kind === 'bsod' || e.kind === 'update' || e.kind === 'call' ? 6500 : 1500);
    }
  });
}
