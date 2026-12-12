// =====================================================================
//  Szintrendszer — 1000 szint, XP a kaszinós nyereményekből
//  (supabase/migrations/012_levels.sql). Itt csak megjelenítés:
//  szint-jelvény, profilkártya-rész, XP-sáv, szintlépés-animáció és hang.
//  A képletek ugyanazok, mint az adatbázisban.
// =====================================================================
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const MAX = 1000;
export const need = l => Math.round(150 * Math.pow(Math.max(l, 1), 1.5) / 10) * 10;
export const reward = l => l * 500 + (l % 100 === 0 ? l * 10000 : l % 10 === 0 ? l * 5000 : 0);
export const xpFor = (bet, payout) => payout <= bet ? 0 : Math.ceil(10 * Math.sqrt(payout - bet) * (bet > 0 && payout >= bet * 10 ? 2 : 1));
export function progress(xp) {
  let l = 1, rest = Math.max(0, Number(xp) || 0);
  while (l < MAX && rest >= need(l)) { rest -= need(l); l++; }
  const n = l >= MAX ? 0 : need(l);
  return { level: l, into: rest, need: n, pct: n ? rest / n : 1 };
}

// Rangok: 10 szintenként új szín és egyre látványosabb effekt
export const TIERS = [
  { min: 1,   name: 'Újonc',    icon: '◆', c1: '#8fa39a', c2: '#5d6f67' },
  { min: 10,  name: 'Bronz',    icon: '◈', c1: '#e0a060', c2: '#8a4b1c' },
  { min: 20,  name: 'Ezüst',    icon: '✧', c1: '#eef3f7', c2: '#8795a3' },
  { min: 30,  name: 'Arany',    icon: '✦', c1: '#ffe07a', c2: '#c48a12' },
  { min: 40,  name: 'Smaragd',  icon: '❖', c1: '#6ff2b6', c2: '#0f8a5a' },
  { min: 50,  name: 'Zafír',    icon: '✶', c1: '#8fb8ff', c2: '#2448c4' },
  { min: 60,  name: 'Rubin',    icon: '✹', c1: '#ff8aa2', c2: '#b0123a' },
  { min: 70,  name: 'Ametiszt', icon: '✺', c1: '#d6a4ff', c2: '#6a22c9' },
  { min: 80,  name: 'Gyémánt',  icon: '❂', c1: '#c8fbff', c2: '#28b8d8' },
  { min: 90,  name: 'Mitikus',  icon: '☀', c1: '#ffb347', c2: '#e2321c' },
  { min: 100, name: 'Legenda',  icon: '♛', c1: '#ffffff', c2: '#ff4fd8' },
  // 100 fölött 100 szintenként új rang
  { min: 200,  name: 'Titán',       icon: '⬢', c1: '#cfe0f5', c2: '#3a4f78' },
  { min: 300,  name: 'Főnix',       icon: '✷', c1: '#ffc06b', c2: '#d8361a' },
  { min: 400,  name: 'Sárkány',     icon: '✵', c1: '#7dffb0', c2: '#0a7a5c' },
  { min: 500,  name: 'Csillagpor',  icon: '✪', c1: '#fff3a8', c2: '#b8861a' },
  { min: 600,  name: 'Nova',        icon: '✸', c1: '#9fe9ff', c2: '#2a4cff' },
  { min: 700,  name: 'Galaxis',     icon: '❋', c1: '#e5a8ff', c2: '#3b1a8f' },
  { min: 800,  name: 'Kozmosz',     icon: '✾', c1: '#ff9ed2', c2: '#6a1478' },
  { min: 900,  name: 'Végtelen',    icon: '∞', c1: '#a8fff4', c2: '#08607f' },
  { min: 1000, name: 'Halhatatlan', icon: '♔', c1: '#fff8d6', c2: '#ff8a00' },
];
export const tierIdx = l => { l = Math.max(1, l); return l < 100 ? Math.floor(l / 10) : Math.min(TIERS.length - 1, 9 + Math.floor(l / 100)); };
// CSS osztály: a 100 fölötti rangok a Legenda effektjeit kapják, saját színekkel
export const tcls = i => i > 10 ? `t10 tx t${i}` : `t${i}`;
export const tierOf = l => TIERS[tierIdx(l)];
const lvlOf = p => Math.max(1, Math.min(MAX, Number(p?.level) || progress(p?.xp).level));
const hasLvl = p => Number(p?.xp) > 0 || Number(p?.level) > 1;

// ---------------------------------------------------------------- jelvény a név mellett
export function levelChip(p) {
  if (!hasLvl(p)) return '';
  const l = lvlOf(p), t = tierOf(l);
  return `<span class="lvx ${tcls(tierIdx(l))}" style="--c1:${t.c1};--c2:${t.c2}" title="${t.name} rang · ${l}. szint"><i>${t.icon}</i><b>${l}</b></span>`;
}
// profilkártya osztály: a kártya kerete / ragyogása a ranggal együtt nő
// az oldal tulajdonosa (025_owner.sql) — az „R” név csak neki engedélyezett
export const isOwner = p => !!(p?.is_owner || p?.username === 'R');
export function cardTierCls(p) { return (hasLvl(p) ? ` lv-card ${tcls(tierIdx(lvlOf(p)))}` : '') + (isOwner(p) ? ' owner-card' : ''); }
export function cardTierStyle(p) { if (!hasLvl(p)) return ''; const t = tierOf(lvlOf(p)); return `--c1:${t.c1};--c2:${t.c2}`; }
// profilkártya szint-rész
export function cardLevelHtml(p, self = false) {
  if (!hasLvl(p)) return self ? `<div class="pc-sec lv-sec"><h5>Szint</h5><p class="lv-hint">Nyerj a kaszinóban, és szintet lépsz. Minden szint coint ad, és egyre látványosabb lesz a profilod. 🎰</p></div>` : '';
  const pr = progress(p.xp), t = tierOf(pr.level), ti = tierIdx(pr.level), nt = TIERS[ti + 1];
  return `<div class="pc-sec lv-sec ${tcls(ti)}" style="--c1:${t.c1};--c2:${t.c2}">
    <div class="lv-row"><span class="lv-emb"><b>${pr.level}</b></span>
      <div class="lv-txt"><b>${t.icon} ${t.name}</b><small>${pr.level >= MAX ? 'Elérte a csúcsot' : `${fmt(pr.into)} / ${fmt(pr.need)} XP`}</small></div></div>
    <div class="lv-bar"><i style="width:${(pr.pct * 100).toFixed(1)}%"></i></div>
    ${self && pr.level < MAX ? `<small class="lv-next">Következő szint: <b>+${fmt(reward(pr.level + 1))} coin</b>${nt ? ` · ${nt.name} rang: ${nt.min}. szint` : ''}</small>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- hangok (WebAudio, saját generálás)
let ac = null;
const actx = () => (ac ??= new (window.AudioContext || window.webkitAudioContext)());
function note(f, t0, dur, type = 'triangle', vol = .06, vib = 0) {
  try {
    const a = actx(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 6; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
  } catch {}
}
function sweep(f1, f2, t0, dur, vol = .04, type = 'sine') {
  try {
    const a = actx(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .8); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
  } catch {}
}
function shimmer(t0, dur, vol = .05) {
  try {
    const a = actx(), len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + t0;
    f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol;
    s.buffer = buf; s.connect(f).connect(g).connect(a.destination); s.start(t);
  } catch {}
}
export const lvSfx = {
  xp: () => { note(1320, 0, .07, 'sine', .035); note(1980, .05, .09, 'sine', .03); },
  fill: k => note(500 + k * 900, 0, .05, 'square', .012),
  levelUp(big = false) {
    sweep(180, 1400, 0, .55, .035);
    const base = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    base.forEach((f, i) => note(f, .5 + i * .075, .28, 'square', .028));
    [1046.5, 1318.5, 1568, 2093].forEach(f => note(f, .9, big ? 1.9 : 1.3, 'triangle', .04, 5));
    [261.6, 392].forEach(f => note(f, .9, big ? 1.9 : 1.2, 'sawtooth', .018));
    shimmer(.88, big ? 1.6 : 1.1, .05);
    if (big) { [1568, 2093, 2637, 3136].forEach((f, i) => note(f, 1.5 + i * .09, .5, 'sine', .03)); shimmer(1.5, 1.4, .04); note(65, .9, 1.4, 'sine', .12); }
  },
  coin: () => [2093, 2637, 3136].forEach((f, i) => note(f, i * .06, .12, 'square', .015)),
};

// ---------------------------------------------------------------- XP-pirula (kaszinó felső sáv / Apex felhasználó-gomb)
export function mountXpPill(host, { onClick } = {}) {
  const el = document.createElement('button');
  el.type = 'button'; el.className = 'lv-pill t0'; el.hidden = true;
  el.innerHTML = '<span class="lv-pill-n"><i>◆</i><b>1</b></span><span class="lv-pill-bar"><i></i></span>';
  host.append(el);
  if (onClick) el.addEventListener('click', onClick);
  let cur = null;
  function paint(s) {
    const pr = progress(s.xp), t = tierOf(pr.level);
    el.hidden = false;
    el.className = `lv-pill ${tcls(tierIdx(pr.level))}`;
    el.style.cssText = `--c1:${t.c1};--c2:${t.c2}`;
    el.querySelector('i').textContent = t.icon;
    el.querySelector('b').textContent = pr.level;
    el.querySelector('.lv-pill-bar i').style.width = (pr.pct * 100).toFixed(1) + '%';
    el.title = `${t.name} rang · ${pr.level}. szint — ${pr.level >= MAX ? 'max szint' : `${fmt(pr.into)} / ${fmt(pr.need)} XP`}\nKattints a részletekért.`;
  }
  // XP-sáv feltöltése animálva, szintenként (szintlépésnél előbb megtelik, aztán újraindul)
  async function animateTo(s) {
    if (!cur || reduce || document.hidden) { cur = s; paint(s); return; }
    const from = cur.xp, to = s.xp; cur = s;
    if (to <= from) { paint(s); return; }
    const dur = Math.min(1400, 450 + Math.log10(to - from + 1) * 220), t0 = performance.now();
    let lastBeep = 0;
    await new Promise(done => {
      let fin = false;
      const finish = () => { if (fin) return; fin = true; paint(s); done(); };
      setTimeout(finish, dur + 150); // ha a lap nem rajzol (háttérben van), akkor is továbblép
      const step = now => {
        if (fin) return;
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        const x = from + (to - from) * e; paint({ xp: x });
        if (now - lastBeep > 70 && k < 1) { lastBeep = now; lvSfx.fill(progress(x).pct); }
        if (k < 1) requestAnimationFrame(step); else finish();
      };
      requestAnimationFrame(step);
    });
  }
  return { el, set: s => { cur = s; paint(s); }, animateTo };
}

// ---------------------------------------------------------------- "+N XP" lebegő felirat
export function xpFloat(gain, anchor) {
  if (!gain) return;
  lvSfx.xp();
  const r = anchor?.getBoundingClientRect?.() || { left: innerWidth / 2, top: 80, width: 0, height: 0 };
  const el = document.createElement('div');
  el.className = 'lv-float'; el.textContent = `+${fmt(gain)} XP`;
  el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = (r.top + r.height + 6) + 'px';
  document.body.append(el);
  setTimeout(() => el.remove(), 1700);
}

// ---------------------------------------------------------------- SZINTLÉPÉS — teljes képernyős ünneplés
let showing = Promise.resolve();
export function levelUp(ev) { return (showing = showing.then(() => show(ev)).catch(() => {})); }
function show({ from, to, reward: rw = 0 }) {
  return new Promise(resolve => {
    const t = tierOf(to), ti = tierIdx(to), tierUp = tierIdx(from) !== ti, big = tierUp || to === MAX;
    const box = document.createElement('div');
    box.className = `lvup ${tcls(ti)}${big ? ' big' : ''}`;
    box.style.cssText = `--c1:${t.c1};--c2:${t.c2}`;
    box.innerHTML = `<canvas></canvas><div class="lvup-rays"></div>
      <div class="lvup-in">
        <div class="lvup-kick">${to === MAX ? 'MAXIMÁLIS SZINT' : 'SZINTLÉPÉS'}</div>
        <div class="lvup-emb"><svg viewBox="0 0 100 100"><defs><linearGradient id="lvg${ti}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.c1}"/><stop offset="1" stop-color="${t.c2}"/></linearGradient></defs><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="url(#lvg${ti})"/><polygon points="50,12 85,32 85,68 50,88 15,68 15,32" fill="rgba(0,0,0,.28)"/></svg><b>${from}</b></div>
        <div class="lvup-tier">${t.icon} ${tierUp ? `Új rang: ${t.name}!` : `${t.name} rang`}</div>
        ${rw ? `<div class="lvup-rw"><span class="lvup-coin"></span>+<b>0</b> coin</div>` : ''}
        ${big ? `<div class="lvup-perk">${to === MAX ? 'Halhatatlan lettél. Elérted a legmagasabb szintet!' : ti === 10 ? 'Legenda lettél. A profilod mostantól szivárványban ragyog.' : 'A profilkártyád és a szint-jelvényed új külsőt kapott.'}</div>` : ''}
        <small class="lvup-tap">Kattints a folytatáshoz</small>
      </div>`;
    document.body.append(box);
    lvSfx.levelUp(big);

    // részecskék
    const cvs = box.querySelector('canvas'), g = cvs.getContext('2d');
    let W, H, parts = [], raf = 0, alive = true;
    const fit = () => { W = cvs.width = innerWidth; H = cvs.height = innerHeight; };
    fit();
    const cols = [t.c1, t.c2, '#ffffff', '#ffe07a'];
    const burst = (n, speed) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (.3 + Math.random()); parts.push({ x: W / 2, y: H * .42, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: 1.5 + Math.random() * 3.5, c: cols[i % cols.length], life: 1, rot: Math.random() * 6, spin: (Math.random() - .5) * .3, sq: Math.random() < .5 }); } };
    const rain = () => { for (let i = 0; i < 3; i++) parts.push({ x: Math.random() * W, y: H + 10, vx: (Math.random() - .5) * .6, vy: -1.5 - Math.random() * 2.5, r: 1 + Math.random() * 2, c: cols[i % cols.length], life: 1, rot: 0, spin: 0, sq: false, glow: true }); };
    if (!reduce) {
      setTimeout(() => burst(big ? 260 : 150, big ? 16 : 12), 850);
      if (big) setTimeout(() => burst(180, 11), 1500);
      const frame = () => {
        if (!alive) return;
        g.clearRect(0, 0, W, H);
        if (parts.length < 400) rain();
        parts = parts.filter(p => p.life > 0 && p.y < H + 40);
        for (const p of parts) {
          p.x += p.vx; p.y += p.vy; p.rot += p.spin;
          if (p.glow) p.life -= .006; else { p.vy += .22; p.vx *= .985; p.life -= .009; }
          g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c;
          if (p.sq) { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); }
          else { g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
        }
        g.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }

    // szám pörgetése from → to, majd jutalom felszámolása
    const num = box.querySelector('.lvup-emb b'), rwb = box.querySelector('.lvup-rw b');
    setTimeout(() => {
      const steps = to - from, t0 = performance.now(), dur = reduce ? 0 : Math.min(900, 250 + steps * 60);
      const tick = now => {
        const k = dur ? Math.min(1, (now - t0) / dur) : 1;
        num.textContent = Math.round(from + steps * k);
        if (k < 1) requestAnimationFrame(tick); else { box.classList.add('landed'); num.textContent = to; }
      };
      requestAnimationFrame(tick);
    }, 650);
    // háttérben (rejtett lapon) nem fut az animáció: a végeredmény akkor is látszódjon
    setTimeout(() => { num.textContent = to; box.classList.add('landed'); if (rwb) rwb.textContent = fmt(rw); }, 2600);
    if (rwb) setTimeout(() => {
      lvSfx.coin();
      const t0 = performance.now(), dur = reduce ? 0 : 900;
      const tick = now => { const k = dur ? Math.min(1, (now - t0) / dur) : 1; rwb.textContent = fmt(rw * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, 1500);

    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      box.classList.add('out');
      setTimeout(() => { alive = false; cancelAnimationFrame(raf); box.remove(); removeEventListener('resize', fit); resolve(); }, 380);
    };
    addEventListener('resize', fit);
    setTimeout(() => box.addEventListener('click', close), 900);
    setTimeout(close, big ? 7000 : 5200);
  });
}

// ---------------------------------------------------------------- szintek magyarázata + ranglista
export function openLadder(state, top = []) {
  const pr = progress(state?.xp || 0), ti = tierIdx(pr.level);
  const box = document.createElement('div');
  box.className = 'lv-modal';
  box.innerHTML = `<div class="lv-dlg" role="dialog" aria-label="Szintek">
    <button class="lv-x" type="button" aria-label="Bezárás">×</button>
    <h3>Szintek és rangok</h3>
    <p class="lv-how">XP-t a kaszinóban kapsz, ha <b>nyersz</b> egy játékban. Minél nagyobb a nyeremény, annál több XP; 10× vagy nagyobb szorzónál <b>duplán</b>. Minden szintlépés <b>coint</b> ad, minden 10. szint nagy bónuszt, és új rangot, amitől a profilkártyád és a jelvényed egyre látványosabb.</p>
    <div class="lv-me ${tcls(ti)}" style="--c1:${tierOf(pr.level).c1};--c2:${tierOf(pr.level).c2}">${cardLevelHtml({ xp: state?.xp || 0, level: pr.level }, true)}</div>
    <div class="lv-ladder">${TIERS.map((t, i) => `<div class="lv-step ${tcls(i)}${i === ti ? ' cur' : ''}${i < ti ? ' done' : ''}" style="--c1:${t.c1};--c2:${t.c2}">
      <span class="lvx ${tcls(i)}" style="--c1:${t.c1};--c2:${t.c2}"><i>${t.icon}</i><b>${t.min}</b></span>
      <b>${t.name}</b><small>${t.min === 1 ? 'Kezdő rang' : `Rangbónusz: +${fmt(reward(t.min))} coin`}</small></div>`).join('')}</div>
    ${top.length ? `<h4>Legmagasabb szintűek</h4><ol class="lv-top">${top.map(u => { const t = tierOf(u.level); return `<li><span class="lvx ${tcls(tierIdx(u.level))}" style="--c1:${t.c1};--c2:${t.c2}"><i>${t.icon}</i><b>${u.level}</b></span><b style="color:${esc(u.color || 'inherit')}">${esc(u.display_name || u.username)}</b><small>${fmt(u.xp)} XP</small></li>`; }).join('')}</ol>` : ''}
  </div>`;
  document.body.append(box);
  const close = () => box.remove();
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('.lv-x')) close(); });
  addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); removeEventListener('keydown', k); } });
}

// ---------------------------------------------------------------- figyelő: új XP és szintlépés felismerése
// fetch: () => level_pending eredménye; onBalance: új egyenleg a szintjutalom után
export function levelWatcher({ fetch, pill, onBalance, onLevel }) {
  let last = null, busy = null, again = false;
  async function run() {
    const s = await fetch();
    if (!s) return null;
    const gained = last ? s.xp - last.xp : 0;
    if (gained > 0) xpFloat(gained, pill?.el);
    if (pill) await pill.animateTo(s);
    if (s.events?.length) {
      const fromLvl = (last ? progress(last.xp).level : Math.min(...s.events.map(e => e.level)) - 1);
      const rw = s.events.reduce((a, e) => a + Number(e.reward || 0), 0);
      await levelUp({ from: Math.max(1, fromLvl), to: s.level, reward: rw });
      if (s.balance != null) onBalance?.(s.balance);
      onLevel?.(s);
    }
    last = s;
    return s;
  }
  return {
    // több gyors hívás egybe: amíg fut, a következő a végén még egyszer lefut
    async check() {
      if (busy) { again = true; return busy; }
      busy = run().catch(() => null).finally(async () => { busy = null; if (again) { again = false; await this.check(); } });
      return busy;
    },
    get state() { return last; },
  };
}
