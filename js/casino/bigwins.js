// =====================================================================
//  KASZINÓ · ÉLŐ KIJELZŐ — kimagasló nyeremények (023_big_wins.sql)
//  1) Lobbi panel: Élő / Ma / 7 nap / Örök rekord fülekkel
//  2) Felugró bejelentés bármelyik kaszinóoldalon, ha valaki nagyot nyer
// =====================================================================
import { api } from '../backend.js';
import { esc, fmt, fmtX, sfx, reduce } from './core.js';

const POLL_MS = 8000;
const GAME = {
  plinko: ['🎯', 'Vagyon-Plinko'], wheel: ['🎡', 'Káosz Kerék'], crash: ['📈', 'Kassza Crash'], avia: ['🛥️', 'Jacht Pilóta'],
  roulette: ['🎲', 'Közös Rulett'], blackjack: ['🃏', 'Blackjack'], mines: ['💣', 'Aknamező'], stocks: ['💹', 'Seszták Tőzsde'],
  chicken: ['🐔', 'Csirke a sztrádán'], slot: ['🎰', 'Arany Hetes'], heist: ['🦹', 'Kasszafúró'],
};
const TIER = { 1: ['🔥', 'NAGY NYEREMÉNY'], 2: ['💎', 'MEGA NYEREMÉNY'], 3: ['👑', 'LEGENDÁS NYEREMÉNY'] };
const TABS = [['live', 'Élő'], ['today', 'Ma'], ['week', '7 nap'], ['all', 'Örök rekord']];
const nm = w => w.display_name || w.username || 'Valaki';
const initials = n => (String(n).match(/[\p{L}\p{N}]+/gu) || ['?']).map(x => Array.from(x)[0]).slice(0, 2).join('').toUpperCase();
const keyOf = w => String(w.id ?? `${w.username}-${w.created_at}`);
const ago = iso => { const s = (Date.now() - new Date(iso)) / 1000; return s < 45 ? 'épp most' : s < 3600 ? `${Math.max(1, Math.floor(s / 60))} perce` : s < 86400 ? `${Math.floor(s / 3600)} órája` : new Date(iso).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' }); };
const av = (w, cls) => w.avatar_url
  ? `<span class="${cls} img" data-uname="${esc(w.username)}" style="--uc:${esc(w.color || '#7c5cff')}"><img src="${esc(w.avatar_url)}" alt="" loading="lazy"></span>`
  : `<span class="${cls}" data-uname="${esc(w.username)}" style="background:${esc(w.color || '#7c5cff')};--uc:${esc(w.color || '#7c5cff')}">${esc(initials(nm(w)))}</span>`;
const fetchWins = (period, limit) => api.casino('casino_big_wins', { p_period: period, p_limit: limit });

function countUp(el, to, ms = 1300) {
  if (reduce) { el.textContent = '+' + fmt(to); return; }
  const t0 = performance.now();
  const step = now => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / ms); el.textContent = '+' + fmt(to * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- közös figyelő
const listeners = new Set();
let liveRows = null, me = null, timer = 0, seen = null, broken = false;

async function poll() {
  if (document.hidden) return;
  let rows;
  try { rows = await fetchWins('live', 15); broken = false; } catch { broken = true; listeners.forEach(f => f(null)); return; }
  const fresh = seen ? rows.filter(w => !seen.has(keyOf(w))) : [];
  seen ??= new Set();
  rows.forEach(w => seen.add(keyOf(w)));
  liveRows = rows;
  listeners.forEach(f => f(rows, new Set(fresh.map(keyOf))));
  fresh.filter(w => w.username !== me?.username && Date.now() - new Date(w.created_at) < 5 * 60e3)
    .reverse().forEach(queueAlert);
}

export function mountBigWins(ctx) {
  me = ctx.me;
  poll();
  clearInterval(timer);
  timer = setInterval(poll, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
}

// ---------------------------------------------------------------- felugró bejelentés
const queue = [];
let showing = false;
const host = Object.assign(document.createElement('div'), { className: 'bwa-host' });
host.setAttribute('aria-live', 'polite');
document.body.append(host);

function queueAlert(w) { queue.push(w); if (!showing) nextAlert(); }
function nextAlert() {
  const w = queue.shift(); if (!w) { showing = false; return; }
  showing = true;
  const [gi, gn] = GAME[w.game] || ['🎰', w.game], [ti, tn] = TIER[w.tier] || TIER[1];
  const el = document.createElement('div');
  el.className = `bwa t${w.tier || 1}`;
  el.innerHTML = `<div class="bwa-glow"></div>
    <div class="bwa-tag"><span class="bwa-dot"></span>ÉLŐ · ${ti} ${tn}</div>
    <div class="bwa-main">
      ${av(w, 'bwa-av')}
      <div class="bwa-txt"><b class="ulink" data-uname="${esc(w.username)}" style="color:${esc(w.color || '#ffc93c')}">${esc(nm(w))}</b>
        <span>${gi} ${esc(gn)} · ${fmt(w.bet)} tét</span></div>
      <div class="bwa-win"><strong class="bwa-amt">+0</strong><em>${fmtX(w.mult)}</em></div>
    </div>
    <button class="bwa-x" type="button" aria-label="Bezárás">×</button>
    <i class="bwa-bar"></i>`;
  if (!reduce && w.tier >= 2) for (let i = 0; i < 26; i++) {
    const p = document.createElement('i'); p.className = 'bwa-p';
    p.style.cssText = `--x:${(Math.random() * 2 - 1) * 260}px;--y:${-40 - Math.random() * 140}px;--r:${Math.random() * 720 - 360}deg;--d:${Math.random() * .25}s;--c:${['#ffc93c', '#ff4fa3', '#3ef0c8', '#4fc3ff', '#fff'][i % 5]}`;
    el.append(p);
  }
  host.append(el);
  countUp(el.querySelector('.bwa-amt'), w.profit, w.tier >= 2 ? 1800 : 1200);
  (w.tier >= 2 ? sfx.big : sfx.win)?.();
  const life = w.tier >= 3 ? 9000 : w.tier >= 2 ? 7500 : 6000;
  el.style.setProperty('--life', life + 'ms');
  let t = setTimeout(close, life);
  el.addEventListener('pointerenter', () => { clearTimeout(t); el.classList.add('hold'); });
  el.addEventListener('pointerleave', () => { el.classList.remove('hold'); t = setTimeout(close, 2500); });
  el.querySelector('.bwa-x').addEventListener('click', close);
  function close() {
    clearTimeout(t);
    if (el.classList.contains('out')) return;
    el.classList.add('out');
    setTimeout(() => { el.remove(); setTimeout(nextAlert, 350); }, 450);
  }
}

// ---------------------------------------------------------------- lobbi panel
export function bigWinsSection(el) {
  let period = 'live', rows = [], firstPaint = true;
  el.innerHTML = `
    <header class="bw-head">
      <div class="bw-title"><span class="bw-live"><i></i>ÉLŐ</span><h2>Kimagasló nyeremények</h2>
        <small>10 000+ coin nyereség vagy 20×+ szorzó · frissül magától</small></div>
      <div class="bw-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-p="${k}" aria-selected="${k === period}">${l}</button>`).join('')}<span class="bw-ink"></span></div>
    </header>
    <div class="bw-body">
      <div class="bw-hero"></div>
      <ol class="bw-list"><li class="bw-empty">Betöltés…</li></ol>
    </div>`;
  const hero = el.querySelector('.bw-hero'), list = el.querySelector('.bw-list'), tabs = el.querySelector('.bw-tabs');
  const ink = () => { const b = tabs.querySelector('[aria-selected="true"]'); const s = tabs.querySelector('.bw-ink'); s.style.width = b.offsetWidth + 'px'; s.style.transform = `translateX(${b.offsetLeft}px)`; };

  function paint(fresh = new Set()) {
    if (!rows.length) {
      hero.innerHTML = '';
      list.innerHTML = `<li class="bw-empty">${period === 'today' ? 'Ma még senki nem nyert kimagaslót. Te lehetsz az első! 🍀' : 'Még nincs kimagasló nyeremény. Te lehetsz az első! 🍀'}</li>`;
      return;
    }
    const top = period === 'live' ? [...rows].sort((a, b) => b.profit - a.profit)[0] : rows[0];
    const [gi, gn] = GAME[top.game] || ['🎰', top.game], [ti, tn] = TIER[top.tier] || TIER[1];
    const heroKey = keyOf(top) + period;
    if (hero.dataset.k !== heroKey) {
      hero.dataset.k = heroKey;
      hero.className = `bw-hero t${top.tier}`;
      hero.innerHTML = `<div class="bwh-shine"></div>
        <span class="bwh-k">${period === 'live' ? '🏆 A listán a legnagyobb' : period === 'today' ? '🏆 A nap legnagyobb nyereménye' : period === 'week' ? '🏆 A hét legnagyobb nyereménye' : '🏆 Minden idők legnagyobb nyereménye'}</span>
        <div class="bwh-row">${av(top, 'bwh-av')}<div><b class="ulink" data-uname="${esc(top.username)}" style="color:${esc(top.color || '#ffc93c')}">${esc(nm(top))}</b>
          <small>${gi} ${esc(gn)} · ${ago(top.created_at)}</small></div></div>
        <strong class="bwh-amt">+0</strong>
        <div class="bwh-meta"><span class="bw-tier t${top.tier}">${ti} ${tn}</span><span>${fmt(top.bet)} tét → ${fmt(top.payout)}</span><span class="bwh-x">${fmtX(top.mult)}</span></div>`;
      countUp(hero.querySelector('.bwh-amt'), top.profit, 1500);
    }
    list.innerHTML = rows.map((w, i) => {
      const [gi, gn] = GAME[w.game] || ['🎰', w.game], isNew = fresh.has(keyOf(w)) && !firstPaint;
      return `<li class="bw-row t${w.tier}${isNew ? ' new' : ''}${w.username === me?.username ? ' me' : ''}" style="--i:${Math.min(i, 14)}">
        ${period === 'live' ? `<span class="bw-g" title="${esc(gn)}">${gi}</span>` : `<span class="bw-n">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>`}
        ${av(w, 'bw-av')}
        <span class="bw-who"><b class="ulink" data-uname="${esc(w.username)}" style="color:${esc(w.color || '#f4f1ff')}">${esc(nm(w))}</b><small>${period === 'live' ? '' : `${gi} `}${esc(gn)} · ${fmt(w.bet)} tét</small></span>
        <span class="bw-x t${w.tier}">${fmtX(w.mult)}</span>
        <span class="bw-amt"><b>+${fmt(w.profit)}</b><time>${ago(w.created_at)}</time></span>
      </li>`;
    }).join('');
    firstPaint = false;
  }

  async function load(p) {
    period = p; firstPaint = true;
    tabs.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.p === p)));
    ink();
    el.classList.add('loading');
    if (p === 'live' && liveRows) rows = liveRows;
    else {
      try { rows = await fetchWins(p, 12); }
      catch { rows = []; list.innerHTML = '<li class="bw-empty">Az élő kijelző még nincs bekapcsolva (023_big_wins.sql).</li>'; hero.innerHTML = ''; el.classList.remove('loading'); return; }
    }
    if (period !== p) return;
    el.classList.remove('loading');
    paint();
  }
  tabs.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b && b.dataset.p !== period) load(b.dataset.p); });

  const onLive = (r, fresh) => {
    if (!el.isConnected) { listeners.delete(onLive); return; }
    if (!r) { if (period === 'live' && !rows.length) list.innerHTML = '<li class="bw-empty">Az élő kijelző még nincs bekapcsolva (023_big_wins.sql).</li>'; return; }
    if (period === 'live') { rows = r; paint(fresh); }
    else if (fresh?.size && period !== 'all') fetchWins(period, 12).then(x => { if (el.isConnected && period !== 'live') { rows = x; paint(); } }).catch(() => {});
  };
  listeners.add(onLive);
  // az „x perce” feliratok frissüljenek
  const tick = setInterval(() => { if (!el.isConnected) return clearInterval(tick); el.querySelectorAll('.bw-row time').forEach((t, i) => { if (rows[i]) t.textContent = ago(rows[i].created_at); }); }, 30e3);
  requestAnimationFrame(ink);
  addEventListener('resize', ink);
  load('live');
}
