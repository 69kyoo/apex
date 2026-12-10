// =====================================================================
//  Kaszinó — oldal: belépés-ellenőrzés, háttér, lobbi, napi bónusz, útválasztás
// =====================================================================
import { api } from '../backend.js';
import { $, call, setBalance, balance, onBalance, toast, sfx, coinBurst, fmt, esc, reduce, sleep } from './core.js';
import { mountXpPill, levelWatcher, openLadder } from '../levels.js';
import { payModal, transfersCard, checkInbox, freespinSection, freespinModal, startCountdowns } from './extras.js';

const GAMES = {
  plinko:    { title: 'Plinko',          sub: 'Ejtsd le a golyót a tüskék között.',              load: () => import('./games/plinko.js') },
  wheel:     { title: 'Káosz Kerék',     sub: 'Szerencsekerék-show négy bónuszjátékkal.',        load: () => import('./games/wheel.js') },
  crash:     { title: 'Crash',           sub: 'Száll a szorzó. Szállj ki, mielőtt lezuhan.',     load: () => import('./games/crash.js') },
  avia:      { title: 'Tengeri Pilóta',  sub: 'Gyűjts szorzókat, és tedd le a gépet a hajóra.',  load: () => import('./games/avia.js') },
  roulette:  { title: 'Rulett',          sub: 'Európai rulett, egy nullával.',                   load: () => import('./games/roulette.js') },
  blackjack: { title: 'Blackjack',       sub: 'Győzd le az osztót 21 alatt.',                    load: () => import('./games/blackjack.js') },
};

const ART = {
  plinko: `<svg viewBox="0 0 260 150">${Array.from({ length: 5 }, (_, r) => Array.from({ length: r + 3 }, (_, i) => `<circle cx="${130 - (r + 2) * 13 + i * 26}" cy="${28 + r * 22}" r="3.2" fill="#e9ece2" opacity=".7"/>`).join('')).join('')}<circle cx="143" cy="62" r="8" fill="#5bf0e0"><animate attributeName="cy" values="20;62;84;106;128" dur="2.4s" repeatCount="indefinite"/><animate attributeName="cx" values="130;143;130;143;156" dur="2.4s" repeatCount="indefinite"/></circle></svg>`,
  wheel: `<svg viewBox="0 0 260 150"><g transform="translate(130 82)"><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="14s" repeatCount="indefinite"/>${Array.from({ length: 18 }, (_, i) => { const a = i * 20 * Math.PI / 180, b = (i + 1) * 20 * Math.PI / 180, R = 62; const c = ['#e3a15e', '#2b6cb0', '#6b46c1', '#2f855a', '#c53030', '#b7791f'][i % 6]; return `<path d="M0 0 L${Math.cos(a) * R} ${Math.sin(a) * R} A${R} ${R} 0 0 1 ${Math.cos(b) * R} ${Math.sin(b) * R}Z" fill="${c}" opacity=".85"/>`; }).join('')}</g><circle r="16" fill="#061d16" stroke="#e3a15e" stroke-width="3"/></g><path d="M130 10 l-8 -2 8 18 8 -18z" fill="#5bf0e0"/></svg>`,
  crash: `<svg viewBox="0 0 260 150"><path d="M20 130 Q140 128 230 30" fill="none" stroke="#5bf0e0" stroke-width="4" stroke-dasharray="300" stroke-dashoffset="300"><animate attributeName="stroke-dashoffset" values="300;0;0" dur="3s" repeatCount="indefinite"/></path><text x="40" y="60" fill="#e9ece2" font-family="Chakra Petch" font-weight="700" font-size="34">2.48×</text></svg>`,
  avia: `<svg viewBox="0 0 260 150"><path d="M0 120 Q30 112 60 120 T120 120 T180 120 T240 120 T300 120V150H0z" fill="#0c5b6b" opacity=".8"/><rect x="170" y="108" width="70" height="10" rx="3" fill="#e9ece2" opacity=".8"/><g><animateTransform attributeName="transform" type="translate" values="0 0;150 40;0 0" dur="5s" repeatCount="indefinite"/><path d="M30 40 l34 6 l10 -10 l4 2 l-6 12 l18 3 l-2 5 l-20 -1 l-10 10 l-5 -2 l6 -10 l-28 -6z" fill="#e3a15e"/></g><text x="96" y="40" fill="#5bf0e0" font-family="Chakra Petch" font-weight="700" font-size="20">+5</text></svg>`,
  roulette: `<svg viewBox="0 0 260 150"><g transform="translate(130 76)"><circle r="60" fill="#3a2414"/><g><animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="9s" repeatCount="indefinite"/>${Array.from({ length: 37 }, (_, i) => { const a = i / 37 * Math.PI * 2, b = (i + 1) / 37 * Math.PI * 2; return `<path d="M${Math.cos(a) * 30} ${Math.sin(a) * 30} L${Math.cos(a) * 52} ${Math.sin(a) * 52} A52 52 0 0 1 ${Math.cos(b) * 52} ${Math.sin(b) * 52} L${Math.cos(b) * 30} ${Math.sin(b) * 30}Z" fill="${i === 0 ? '#1e7a4c' : i % 2 ? '#b7322a' : '#18201d'}"/>`; }).join('')}</g><circle r="26" fill="#a8672b"/><circle cx="0" cy="-42" r="4.5" fill="#fff"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="3s" repeatCount="indefinite"/></circle></g></svg>`,
  blackjack: `<svg viewBox="0 0 260 150"><g transform="translate(92 26) rotate(-10)"><rect width="62" height="88" rx="7" fill="#f8f6ee"/><text x="8" y="24" font-family="Chakra Petch" font-weight="700" font-size="20" fill="#16201c">A</text><text x="20" y="62" font-size="30" fill="#16201c">♠</text></g><g transform="translate(130 22) rotate(8)"><rect width="62" height="88" rx="7" fill="#f8f6ee"/><text x="8" y="24" font-family="Chakra Petch" font-weight="700" font-size="20" fill="#c0322a">K</text><text x="20" y="62" font-size="30" fill="#c0322a">♥</text></g></svg>`,
};

// ---------------------------------------------------------------- belépés
const me = await api.me().catch(() => null);
if (!me) { location.replace('index.html'); throw new Error('nincs belépve'); }
const view = $('#view');
let state = null, unmount = null;

// ---------------------------------------------------------------- háttér: NYÁK-nyomvonalak, kurzorral megvilágítva
(() => {
  const cvs = $('#bg'), g = cvs.getContext('2d');
  let W, H, dim, lit, tmp, mx = -999, my = -999, dirty = true;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  function build() {
    W = cvs.width = innerWidth; H = cvs.height = innerHeight;
    dim = mk(); lit = mk(); tmp = mk();
    const step = 28, cols = Math.ceil(W / step), rows = Math.ceil(H / step);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const paths = [];
    for (let i = 0; i < (W * H) / 9000; i++) {
      let x = Math.floor(rnd() * cols), y = Math.floor(rnd() * rows); const pts = [[x, y]];
      let dir = Math.floor(rnd() * 4);
      for (let s = 0; s < 4 + rnd() * 8; s++) {
        if (rnd() < .35) dir = (dir + (rnd() < .5 ? 1 : 3)) % 4;
        const len = 1 + Math.floor(rnd() * 4);
        x += [1, 0, -1, 0][dir] * len; y += [0, 1, 0, -1][dir] * len; pts.push([x, y]);
      }
      paths.push(pts);
    }
    for (const [c, col, w] of [[dim, 'rgba(120,190,150,.07)', 1.4], [lit, 'rgba(227,161,94,.85)', 1.8]]) {
      const x = c.getContext('2d'); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = w; x.lineJoin = 'round';
      for (const p of paths) {
        x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a * step, b * step) : x.moveTo(a * step, b * step)); x.stroke();
        for (const [a, b] of [p[0], p.at(-1)]) { x.beginPath(); x.arc(a * step, b * step, 3.2, 0, 7); x.fill(); }
      }
    }
    dirty = true;
  }
  function draw() {
    if (dirty) {
      dirty = false;
      g.clearRect(0, 0, W, H); g.drawImage(dim, 0, 0);
      if (mx > -500) {
        const t = tmp.getContext('2d'); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H); t.drawImage(lit, 0, 0);
        t.globalCompositeOperation = 'destination-in';
        const gr = t.createRadialGradient(mx, my, 0, mx, my, 240); gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        t.fillStyle = gr; t.fillRect(0, 0, W, H); g.drawImage(tmp, 0, 0);
      }
    }
    requestAnimationFrame(draw);
  }
  addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY; dirty = true;
    document.body.style.setProperty('--mx', mx + 'px'); document.body.style.setProperty('--my', my + 'px');
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 150); });
  build(); if (!reduce) draw(); else { g.drawImage(dim, 0, 0); }
})();

// ---------------------------------------------------------------- szintrendszer (012_levels.sql)
// Nyerés után (nő az egyenleg) lekérjük az XP-t: lebegő +XP, töltődő sáv, szintlépésnél ünneplés.
const xpPill = mountXpPill($('.top-right'), {
  onClick: async () => { sfx.tick(); openLadder(lv.state, await api.casino('level_top').catch(() => [])); },
});
$('.top-right').insertBefore(xpPill.el, $('#wallet'));
const lv = levelWatcher({ fetch: () => api.casino('level_pending').catch(() => null), pill: xpPill, onBalance: b => setBalance(b) });
let lvTimer = 0, lastBal = null;
onBalance(v => {
  if (lastBal != null && v > lastBal) { clearTimeout(lvTimer); lvTimer = setTimeout(() => lv.check(), 900); }
  lastBal = v;
});

// ---------------------------------------------------------------- állapot + napi bónusz
async function refresh() {
  try { state = await call('casino_state'); } catch { return null; }
  setBalance(state.balance, { instant: !refresh.done }); refresh.done = true;
  const btn = $('#dailyBtn');
  btn.hidden = !state.daily_ready;
  $('#dailyTxt').textContent = `Napi bónusz +${fmt(state.daily_amount)}`;
  $('#fsBtn').hidden = !Object.values(state.freespins || {}).some(f => f.ready);
  return state;
}
async function claimDaily(fromEl) {
  try {
    const r = await call('casino_daily');
    sfx.big(); coinBurst(fromEl || $('#dailyBtn'), r.amount); setTimeout(() => setBalance(r.balance), 600);
    toast(`<b>+${fmt(r.amount)} coin</b> napi bónusz. Sorozat: ${r.streak}. nap.`);
    await refresh(); if (!unmount) renderLobby();
  } catch {}
}
function dailyModal() {
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Napi bónusz');
  const day = Math.min(7, (state.streak || 0) + 1);
  m.innerHTML = `<div class="modal-box"><span class="coin"></span><h2>Napi bónusz</h2>
    <p>${state.streak ? `Ez a(z) ${day}. napod sorban. Minden nap többet kapsz, a 7. naptól a maximumot.` : 'Lépj be minden nap: a sorozattal nő a bónusz.'}</p>
    <div class="amt">+${fmt(state.daily_amount)}</div>
    <button class="go" type="button">Felveszem</button></div>`;
  document.body.append(m);
  const go = m.querySelector('.go'); go.focus();
  go.addEventListener('click', async () => { go.disabled = true; await claimDaily(m.querySelector('.coin')); m.remove(); });
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  addEventListener('keydown', function k(e) { if (e.key === 'Escape') { m.remove(); removeEventListener('keydown', k); } });
}
$('#dailyBtn').addEventListener('click', dailyModal);

// ---------------------------------------------------------------- utalás + ingyen pörgetés
const openPay = to => payModal({ me, to, onDone: async () => { await refresh(); if (!unmount) renderLobby(); } });
$('#payBtn').addEventListener('click', () => openPay());
function openSpin(kind) {
  if (!state?.freespins) return;
  freespinModal(kind, state.freespins, { onDone: async () => { await refresh(); if (!unmount) renderLobby(); } });
}
$('#fsBtn').addEventListener('click', () => {
  const k = ['weekly', 'daily', 'hourly'].find(k => state?.freespins?.[k]?.ready);
  if (k) openSpin(k);
});

// ---------------------------------------------------------------- lobbi
const GAME_LABEL = { plinko: 'Plinko', wheel: 'Káosz Kerék', crash: 'Crash', avia: 'Tengeri Pilóta', roulette: 'Rulett', blackjack: 'Blackjack', daily: 'Napi bónusz', admin: 'Admin jóváírás', gift: 'Ajándék', freespin: 'Ingyen pörgetés', pay_in: 'Kapott utalás', pay_out: 'Küldött utalás', troll: 'Troll bolt', cosm: 'Kozmetika bolt', levelup: 'Szintlépés jutalom' };
const ago = iso => { const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? 'most' : s < 3600 ? `${Math.floor(s / 60)} perce` : s < 86400 ? `${Math.floor(s / 3600)} órája` : new Date(iso).toLocaleDateString('hu-HU'); };

async function renderLobby() {
  const streak = state?.streak || 0, ready = state?.daily_ready;
  view.innerHTML = `
    <section class="lobby-head">
      <div>
        <h1>Műszak után jár egy kis szerencse</h1>
        <p>Virtuális coinokkal játszol, valódi pénz nincs a dologban. Minden nap jár bónusz, és a coinod mind a hat játékban ugyanaz.</p>
        <a class="shop-link" href="app.html?shop=1">✨ Költsd el a coinod: animált név, keret, profilháttér a Kozmetika boltban →</a>
      </div>
      <aside class="streak" aria-label="Napi bónusz sorozat">
        <h2>Belépési sorozat</h2>
        <ol>${Array.from({ length: 7 }, (_, i) => `<li class="${i < streak ? 'on' : ''} ${ready && i === Math.min(streak, 6) ? 'next' : ''}"><i></i>${i + 1}.</li>`).join('')}</ol>
        <div class="s-foot">${ready ? `Ma még felveheted: <b>+${fmt(state.daily_amount)} coin</b>` : `Mai bónusz felvéve. Holnap: <b>+${fmt(state?.daily_amount || 250)} coin</b>`}</div>
      </aside>
    </section>
    <section class="fs" id="fsSec" aria-label="Ingyen pörgetések"></section>
    <h2 class="sec-h">Játékok</h2>
    <section class="games" aria-label="Játékok">
      ${Object.entries(GAMES).map(([id, g]) => `<button class="chip" data-game="${id}"><span class="pin1"></span><span class="art">${ART[id]}</span><span class="txt"><b>${g.title}</b><span>${g.sub}</span></span></button>`).join('')}
    </section>
    <section class="board">
      <div class="card"><h2>Ranglista</h2><ol class="rank" id="rank"><li class="empty">Betöltés…</li></ol></div>
      <div class="card"><h2>Az utolsó köreid</h2>${state?.history?.length ? `<ul class="hist">${state.history.map(h => { const d = h.payout - h.bet; return `<li><span>${GAME_LABEL[h.game] || h.game}</span><span class="d ${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))}</span><time>${ago(h.created_at)}</time></li>`; }).join('')}</ul>` : '<p class="empty">Még nem játszottál. Válassz egy játékot fent.</p>'}</div>
      <div class="card" id="trCard"></div>
    </section>`;
  freespinSection($('#fsSec'), state?.freespins, { onSpin: openSpin });
  startCountdowns(async () => { await refresh(); if (!unmount) renderLobby(); });
  transfersCard($('#trCard'), { me, onPay: () => openPay() });
  // kurzorra dőlő chipek
  view.querySelectorAll('.chip').forEach(c => {
    c.addEventListener('pointermove', e => {
      if (reduce) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--ry', ((x - .5) * 14).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 10).toFixed(2) + 'deg');
      const art = c.querySelector('.art'); art.style.setProperty('--gx', x * 100 + '%'); art.style.setProperty('--gy', y * 130 + '%');
    });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    c.addEventListener('click', () => { sfx.tick(); location.hash = c.dataset.game; });
  });
  try {
    const top = await call('casino_top');
    const rank = $('#rank'); if (!rank) return;
    rank.innerHTML = top.length ? top.map(t => `<li class="${t.username === me.username ? 'me' : ''}"><span class="n"><i style="background:${esc(t.color || '#5bf0e0')}"></i>${esc(t.username)}</span><span class="v">${fmt(t.balance)}</span></li>`).join('') : '<li class="empty">Még senki nem játszott.</li>';
  } catch {}
}

// ---------------------------------------------------------------- útválasztás
async function route() {
  unmount?.(); unmount = null;
  const id = location.hash.slice(1), g = GAMES[id];
  scrollTo({ top: 0 });
  if (!g) { await refresh(); renderLobby(); document.title = 'Apex · Műszakvégi kaszinó'; return; }
  document.title = `Apex · ${g.title}`;
  view.innerHTML = `<section class="game"><header class="game-head"><h1>${g.title}</h1><p>${g.sub}</p></header></section>`;
  const mod = await g.load();
  if (location.hash.slice(1) !== id) return;
  unmount = mod.mount(view.querySelector('.game'), { me, refresh });
}
addEventListener('hashchange', route);
$('#home').addEventListener('click', () => { location.hash = ''; });

await refresh();
await route();
document.body.classList.remove('booting');
await lv.check();
checkInbox();
const payTo = new URLSearchParams(location.search).get('pay');
if (payTo) { history.replaceState(null, '', location.pathname + location.hash); openPay(payTo); }
else if (state?.daily_ready) { await sleep(500); dailyModal(); }
if (api.mode === 'demo') toast('Demó mód: a coinok csak ebben a böngészőben tárolódnak.', '', 4200);
