// =====================================================================
//  Kaszinó — küldetések és achievementek (014_quests.sql)
//  A számok (cél, jutalom) ugyanazok, mint az adatbázisban; a haladást
//  az adatbázis számolja a lejátszott körökből.
// =====================================================================
import { $, call, setBalance, toast, sfx, coinBurst, fmt, esc, reduce } from './core.js';

// m = mit számol, g = cél, r = jutalom (coin)
export const DAILY = [
  { id: 'd_rounds',  m: 'rounds',   g: 20,    r: 1000, i: '🎰', t: 'Játssz {g} kört' },
  { id: 'd_wins',    m: 'wins',     g: 10,    r: 1500, i: '🏅', t: 'Nyerj meg {g} kört' },
  { id: 'd_daily',   m: 'daily',    g: 1,     r: 500,  i: '📅', t: 'Vedd fel a napi bónuszt' },
  { id: 'd_mult',    m: 'mult',     g: 5,     r: 2000, i: '⚡', t: 'Érj el legalább {g}× szorzót' },
  { id: 'd_games',   m: 'games',    g: 3,     r: 1500, i: '🧭', t: 'Játssz {g} különböző játékkal' },
  { id: 'd_profit',  m: 'profit',   g: 5000,  r: 2500, i: '💰', t: 'Nyerj összesen {g} coint' },
  { id: 'd_wager',   m: 'wagered',  g: 20000, r: 2000, i: '🪙', t: 'Tegyél fel összesen {g} coint' },
  { id: 'd_plinko',  m: 'plinko',   g: 30,    r: 1000, i: '🔻', t: 'Ejts {g} golyót a Vagyon-Plinkón' },
  { id: 'd_crash',   m: 'crash_w',  g: 5,     r: 1500, i: '📈', t: 'Szállj ki időben {g}-ször a Kassza Crashen' },
  { id: 'd_bj',      m: 'bj_w',     g: 3,     r: 1500, i: '🃏', t: 'Győzd le {g}-szor az osztót Blackjackben' },
  { id: 'd_roul',    m: 'roulette', g: 15,    r: 1000, i: '🎡', t: 'Játssz {g} kört a Közös Ruletten' },
  { id: 'd_fs',      m: 'fs',       g: 1,     r: 500,  i: '🎁', t: 'Használj el egy ingyen pörgetést' },
  { id: 'd_wheel',   m: 'wheel',    g: 10,    r: 1000, i: '🌈', t: 'Pörgesd meg {g}-szer a Káosz Kereket' },
  { id: 'd_avia',    m: 'avia_w',   g: 3,     r: 1500, i: '🛥️', t: 'Nyerj {g} kört a Jacht Pilótán' },
];
export const WEEKLY = [
  { id: 'w_rounds',  m: 'rounds',   g: 300,     r: 15000, i: '🎰', t: 'Játssz {g} kört a héten' },
  { id: 'w_wins',    m: 'wins',     g: 100,     r: 20000, i: '🏅', t: 'Nyerj meg {g} kört a héten' },
  { id: 'w_mult',    m: 'mult',     g: 25,      r: 25000, i: '🌩️', t: 'Érj el legalább {g}× szorzót' },
  { id: 'w_profit',  m: 'profit',   g: 100000,  r: 30000, i: '💰', t: 'Nyerj összesen {g} coint a héten' },
  { id: 'w_streak',  m: 'streak',   g: 3,       r: 5000,  i: '📅', t: 'Lépj be {g} egymást követő napon (napi bónusz)' },
  { id: 'w_games',   m: 'games',    g: 6,       r: 10000, i: '🧭', t: 'Játssz {g} különböző játékkal' },
  { id: 'w_wager',   m: 'wagered',  g: 1000000, r: 25000, i: '🪙', t: 'Tegyél fel összesen {g} coint' },
  { id: 'w_best',    m: 'best',     g: 50000,   r: 20000, i: '🐟', t: 'Nyerj egyetlen körben legalább {g} coint' },
];
export const ACH = [
  { id: 'a_first',  m: 'wins',     g: 1,         r: 500,    i: '🐣', n: 'Első vér',           t: 'Nyerj meg egy kört' },
  { id: 'a_r100',   m: 'rounds',   g: 100,       r: 2000,   i: '🪑', n: 'Törzsvendég',        t: '{g} lejátszott kör' },
  { id: 'a_r1k',    m: 'rounds',   g: 1000,      r: 20000,  i: '🛋️', n: 'Kaszinó-bútor',      t: '{g} lejátszott kör' },
  { id: 'a_r10k',   m: 'rounds',   g: 10000,     r: 150000, i: '🏛️', n: 'Seszták jobbkeze',  t: '{g} lejátszott kör' },
  { id: 'a_w100',   m: 'wins',     g: 100,       r: 5000,   i: '🎯', n: 'Szerencsés kéz',     t: '{g} megnyert kör' },
  { id: 'a_w1k',    m: 'wins',     g: 1000,      r: 50000,  i: '🍀', n: 'Négylevelű lóhere',  t: '{g} megnyert kör' },
  { id: 'a_x10',    m: 'mult',     g: 10,        r: 5000,   i: '⚡', n: 'Tízszeres',          t: 'Érj el {g}× szorzót' },
  { id: 'a_x50',    m: 'mult',     g: 50,        r: 25000,  i: '🌩️', n: 'Villámcsapás',       t: 'Érj el {g}× szorzót' },
  { id: 'a_x100',   m: 'mult',     g: 100,       r: 75000,  i: '☄️', n: 'Üstökös',            t: 'Érj el {g}× szorzót' },
  { id: 'a_big',    m: 'best',     g: 100000,    r: 10000,  i: '🐟', n: 'Nagy fogás',         t: 'Nyerj egy körben {g} coint' },
  { id: 'a_mega',   m: 'best',     g: 1000000,   r: 100000, i: '🐋', n: 'Bálna',              t: 'Nyerj egy körben {g} coint' },
  { id: 'a_wag1m',  m: 'wagered',  g: 1000000,   r: 10000,  i: '🎲', n: 'Nagyvad',            t: 'Tegyél fel összesen {g} coint' },
  { id: 'a_wag100m',m: 'wagered',  g: 100000000, r: 200000, i: '👑', n: 'Seszták-szint',     t: 'Tegyél fel összesen {g} coint' },
  { id: 'a_all',    m: 'games',    g: 6,         r: 5000,   i: '🧭', n: 'Mindenevő',          t: 'Játssz {g} különböző játékkal' },
  { id: 'a_bj100',  m: 'bj_w',     g: 100,       r: 20000,  i: '🃏', n: 'Az osztó réme',      t: 'Nyerj {g}-szor Blackjackben' },
  { id: 'a_crash50',m: 'crash_w',  g: 50,        r: 15000,  i: '🪂', n: 'Ejtőernyős',         t: 'Szállj ki időben {g}-szer a Crashen' },
  { id: 'a_streak7',m: 'streak',   g: 7,         r: 10000,  i: '🔥', n: 'Hűséges',            t: '{g} napos napibónusz-sorozat' },
  { id: 'a_fs25',   m: 'fs',       g: 25,        r: 5000,   i: '🎁', n: 'Pörgetőgép',         t: 'Használj el {g} ingyen pörgetést' },
  { id: 'a_pay',    m: 'pay',      g: 1,         r: 1000,   i: '🤝', n: 'Bőkezű',             t: 'Küldj coint valakinek' },
  { id: 'a_q10',    m: 'quests',   g: 10,        r: 10000,  i: '📜', n: 'Kalandor',           t: 'Teljesíts {g} küldetést' },
  { id: 'a_q100',   m: 'quests',   g: 100,       r: 100000, i: '🗺️', n: 'Küldetésmániás',     t: 'Teljesíts {g} küldetést' },
  { id: 'a_lv25',   m: 'level',    g: 25,        r: 10000,  i: '🥉', n: 'Negyedszázad',       t: 'Érd el a {g}. szintet' },
  { id: 'a_lv50',   m: 'level',    g: 50,        r: 25000,  i: '🥈', n: 'Félúton',            t: 'Érd el az {g}. szintet' },
  { id: 'a_lv100',  m: 'level',    g: 100,       r: 250000, i: '🥇', n: 'Élő legenda',        t: 'Érd el a {g}. szintet' },
];
export const DAILY_ALL = 3000, WEEKLY_ALL = 30000, DAILY_N = 4, WEEKLY_N = 3;

// Melyik küldetések aktívak (ugyanaz a képlet, mint az SQL-ben): naponta/hetente lép tovább
export const pickDaily = dn => [0, 1, 2, 3].map(v => DAILY[(((5 * v + 3 * dn) % 14) + 14) % 14]);
export const pickWeekly = wn => [0, 1, 2].map(v => WEEKLY[(((3 * v + wn) % 8) + 8) % 8]);

const DEF = Object.fromEntries([...DAILY, ...WEEKLY, ...ACH].map(q => [q.id, q]));
const num = (m, v) => m === 'mult' ? String(v).replace('.', ',') : fmt(v);
export const qText = (q, key = 't') => (q[key] || '').replace('{g}', num(q.m, q.g));
export const qName = id => id === 'd_all' ? 'Napi láda' : id === 'w_all' ? 'Heti nagyláda' : DEF[id]?.n || qText(DEF[id] || {});
export const claimableIds = st => !st ? [] : [
  ...[...st.daily, ...st.weekly, ...st.ach].filter(q => q.p >= q.g && !q.claimed).map(q => q.id),
  ...(st.daily_all?.done && !st.daily_all.claimed ? ['d_all'] : []),
  ...(st.weekly_all?.done && !st.weekly_all.claimed ? ['w_all'] : []),
];

const left = iso => {
  const s = Math.max(0, (new Date(iso) - Date.now()) / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? `${d} nap ${h} óra` : h ? `${h} óra ${m} perc` : `${m} perc`;
};
const pct = q => Math.min(100, q.g ? q.p / q.g * 100 : 0);
const prog = q => q.m === 'mult' ? `${num('mult', Math.min(q.p, q.g))}× / ${num('mult', q.g)}×` : `${fmt(Math.min(q.p, q.g))} / ${fmt(q.g)}`;

function row(q) {
  const d = DEF[q.id] || {}, done = q.p >= q.g;
  return `<li class="q ${q.claimed ? 'got' : done ? 'ready' : ''}" style="--p:${pct(q).toFixed(1)}%">
    <span class="q-ic">${d.i || '🎯'}</span>
    <span class="q-tx"><b>${esc(qText({ ...d, g: q.g }))}</b><span class="q-bar"><i></i></span><small>${prog(q)}</small></span>
    ${q.claimed ? '<span class="q-ok" title="Felvéve">✓</span>' : done
      ? `<button class="q-go" type="button" data-claim="${q.id}">+${fmt(q.r)}<small>Felveszem</small></button>`
      : `<span class="q-rw">+${fmt(q.r)}</span>`}
  </li>`;
}
function chest(id, all, n, label) {
  const got = all.claimed, ready = all.done && !got;
  return `<div class="q-chest ${got ? 'got' : ready ? 'ready' : ''}">
    <span class="q-ch-ic">${got ? '📭' : '🎁'}</span>
    <span class="q-tx"><b>${label}</b><small>${got ? 'Felvéve. Jön a következő!' : `Vedd fel mind a ${n} küldetés jutalmát, és jár a láda is.`}</small></span>
    ${ready ? `<button class="q-go" type="button" data-claim="${id}">+${fmt(all.r)}<small>Kinyitom</small></button>` : got ? '<span class="q-ok">✓</span>' : `<span class="q-rw">+${fmt(all.r)}</span>`}
  </div>`;
}

// Lobbi: küldetés-panelek + achievement-rács. onClaimed(res) frissíti a többit.
export function questSections(host, achHost, st, { onClaimed } = {}) {
  if (!host || !st) return;
  host.innerHTML = `
    <div class="qpanel day"><header><h3>☀️ Mai küldetések</h3><span class="q-reset">Új küldetések: <b>${left(st.daily_reset)}</b> múlva</span></header>
      <ul class="qlist">${st.daily.map(row).join('')}</ul>${chest('d_all', st.daily_all, st.daily.length, 'Napi láda')}</div>
    <div class="qpanel week"><header><h3>🗓️ Heti küldetések</h3><span class="q-reset">Új hét: <b>${left(st.weekly_reset)}</b> múlva</span></header>
      <ul class="qlist">${st.weekly.map(row).join('')}</ul>${chest('w_all', st.weekly_all, st.weekly.length, 'Heti nagyláda')}</div>`;
  if (achHost) {
    const got = st.ach.filter(a => a.claimed).length;
    const sorted = [...st.ach].sort((a, b) => ((b.p >= b.g && !b.claimed) - (a.p >= a.g && !a.claimed)) || (b.claimed - a.claimed) || (pct(b) - pct(a)));
    achHost.innerHTML = `<div class="ach-sum"><b>${got}</b> / ${st.ach.length} megszerezve<span class="ach-bar"><i style="width:${(got / st.ach.length * 100).toFixed(1)}%"></i></span></div>
      <div class="achs">${sorted.map(a => { const d = DEF[a.id] || {}, ready = a.p >= a.g && !a.claimed;
        return `<div class="ach ${a.claimed ? 'got' : ready ? 'ready' : 'locked'}" style="--p:${pct(a).toFixed(1)}%" tabindex="0">
          <span class="ach-ic">${d.i}</span><b>${esc(d.n)}</b><span class="ach-d">${esc(qText(d))}</span>
          ${a.claimed ? `<span class="ach-rw got">✓ +${fmt(a.r)}</span>` : ready
            ? `<button class="q-go" type="button" data-claim="${a.id}">+${fmt(a.r)}<small>Felveszem!</small></button>`
            : `<span class="ach-prog"><i></i></span><span class="ach-rw">${prog(a)} · +${fmt(a.r)}</span>`}
        </div>`; }).join('')}</div>`;
    if (!reduce) achHost.querySelectorAll('.ach').forEach(c => {
      c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) / r.width * 100 + '%'); c.style.setProperty('--my', (e.clientY - r.top) / r.height * 100 + '%'); });
    });
  }
  [host, achHost].forEach(h => h?.querySelectorAll('[data-claim]').forEach(b => b.addEventListener('click', () => claim(b, onClaimed))));
}

async function claim(btn, onClaimed) {
  if (btn.disabled) return; btn.disabled = true;
  const id = btn.dataset.claim, isAch = id.startsWith('a_');
  try {
    const r = await call('quest_claim', { p_id: id });
    sfx.big(); coinBurst(btn, r.amount); setTimeout(() => setBalance(r.balance), 600);
    if (isAch) achPopup(DEF[id], r.amount);
    else toast(`<b>${id.endsWith('_all') ? '🎁' : '🎯'} ${esc(qName(id))}</b> · +${fmt(r.amount)} coin`);
    onClaimed?.(r);
  } catch { btn.disabled = false; }
}

// Achievement feloldás: nagy kártya felülről
export function achPopup(d, amount) {
  if (!d) return;
  const el = document.createElement('div'); el.className = 'ach-pop'; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="ach-ic">${d.i}</span><span><small>ACHIEVEMENT FELOLDVA</small><b>${esc(d.n)}</b><em>+${fmt(amount)} coin</em></span>`;
  document.body.append(el);
  setTimeout(() => el.classList.add('out'), 3600); setTimeout(() => el.remove(), 4200);
}

// Játék közben: ha valami teljesült, szólunk (egyszer), és a fejlécben számláló jelzi
export function questWatcher({ badge } = {}) {
  let known = null, st = null;
  const paint = () => { const n = claimableIds(st).length; if (badge) { badge.hidden = !n; const b = badge.querySelector('b'); if (b) b.textContent = n; } };
  return {
    get state() { return st; },
    set(s) { st = s; if (known === null) known = new Set(claimableIds(s)); paint(); },
    async check() {
      let s; try { s = await (await import('../backend.js')).api.casino('quest_state'); } catch { return null; }
      const ids = claimableIds(s), fresh = known ? ids.filter(i => !known.has(i)) : [];
      known = new Set(ids); st = s; paint();
      if (fresh.length) {
        sfx.win();
        toast(fresh.length === 1
          ? `<b>✅ Teljesítve: ${esc(qName(fresh[0]))}</b><br>A jutalmat a lobbiban, a Küldetéseknél veheted fel.`
          : `<b>✅ ${fresh.length} küldetés teljesítve!</b><br>Vedd fel a jutalmakat a lobbiban.`, 'win', 5200);
      }
      return s;
    },
  };
}
