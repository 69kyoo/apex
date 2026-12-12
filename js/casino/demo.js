// =====================================================================
//  Kaszinó — DEMÓ motor. Ugyanazt csinálja, mint a 005_casino.sql
//  függvényei, csak a böngészőben (localStorage). Akkor fut, ha nincs
//  Supabase beállítva. Élesben minden az adatbázisban dől el.
// =====================================================================
import { progress as lvProgress, xpFor, reward as lvReward } from '../levels.js';
import { ACH, DAILY_ALL, WEEKLY_ALL, pickDaily, pickWeekly } from './quests.js';
import { h7Spin, h7Eval, kfRound } from './slotmath.js';
const KEY = 'apex-casino-demo';
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = (items, w) => { let t = w.reduce((a, b) => a + b, 0), r = rand() * t; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return items[i]; } return items.at(-1); };
const fail = msg => { throw new Error(msg); };
// adminok nem szerepelnek a toplistákon (020_hide_admins_levels_1000.sql)
const demoUsers = () => { try { return JSON.parse(localStorage.getItem('apex-demo-db-v2')).users || []; } catch { return []; } };
const hiddenIds = () => new Set(demoUsers().filter(u => u.role === 'admin').map(u => u.id));
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
const dayBefore = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };

function db() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function save(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
function wallet(d, uid) {
  d.w ??= {}; d.rounds ??= []; d.live ??= {};
  return d.w[uid] ??= { balance: 1000, streak: 0, last_daily: null, won_total: 0 };
}
function take(w, bet) {
  if (!Number.isFinite(bet) || bet < 1) fail('A tét legalább 1 coin.');
  if (w.balance < bet) fail('Nincs elég coinod ehhez a téthez.');
  w.balance -= bet;
}
function settle(d, w, uid, game, bet, pay) {
  pay = Math.max(0, Math.floor(pay));
  w.balance += pay; w.won_total += Math.max(0, pay - bet);
  d.rounds.unshift({ uid, game, bet, payout: pay, created_at: new Date().toISOString() });
  d.rounds.length = Math.min(d.rounds.length, 3000);
  // szintrendszer (ugyanaz, mint a 012_levels.sql triggere)
  const gain = LV_GAMES.has(game) ? xpFor(bet, pay) : 0;
  if (gain > 0) {
    d.lv ??= {}; const s = d.lv[uid] ??= { xp: 0, level: 1, events: [] };
    const old = s.level; s.xp += gain; s.level = lvProgress(s.xp).level;
    let total = 0;
    for (let l = old + 1; l <= s.level; l++) { s.events.push({ level: l, reward: lvReward(l) }); total += lvReward(l); }
    if (total) { w.balance += total; d.rounds.unshift({ uid, game: 'levelup', bet: 0, payout: total, created_at: new Date().toISOString() }); }
  }
  return w.balance;
}
const LV_GAMES = new Set(['plinko', 'roulette', 'wheel', 'crash', 'avia', 'blackjack', 'mines', 'stocks', 'chicken', 'slot', 'heist']);
// ---- küldetések (ugyanaz, mint a 014_quests.sql)
const budaDay = () => new Date(today() + 'T00:00:00');
function qStats(d, uid, since) {
  const s = { rounds: 0, wins: 0, wagered: 0, profit: 0, mult: 0, best: 0, games: 0, plinko: 0, roulette: 0, wheel: 0, crash_w: 0, bj_w: 0, avia_w: 0, daily: 0, fs: 0, pay: 0 }, gs = new Set();
  for (const r of d.rounds) {
    if (r.uid !== uid || new Date(r.created_at) < since) continue;
    if (r.game === 'daily') s.daily++; else if (r.game === 'freespin') s.fs++; else if (r.game === 'pay_out') s.pay++;
    if (!LV_GAMES.has(r.game) || r.bet < 10) continue;
    const win = r.payout > r.bet;
    s.rounds++; s.wagered += r.bet; gs.add(r.game);
    if (win) { s.wins++; s.profit += r.payout - r.bet; }
    s.mult = Math.max(s.mult, Math.round(r.payout / r.bet * 100) / 100); s.best = Math.max(s.best, r.payout - r.bet);
    if (r.game in { plinko: 1, roulette: 1, wheel: 1 }) s[r.game]++;
    if (win && r.game === 'crash') s.crash_w++; if (win && r.game === 'blackjack') s.bj_w++; if (win && r.game === 'avia') s.avia_w++;
  }
  s.games = gs.size; return s;
}
function questState(d, w, uid) {
  d.qc ??= {}; const t = today(), day0 = budaDay(), wk0 = new Date(day0); wk0.setDate(wk0.getDate() - (wk0.getDay() + 6) % 7);
  const wkKey = wk0.toLocaleDateString('sv-SE'), dn = Math.round((day0 - new Date('2026-01-01T00:00:00')) / 864e5), wn = Math.floor(Math.round((wk0 - new Date('2026-01-05T00:00:00')) / 864e5) / 7);
  const extra = { streak: w.last_daily && w.last_daily >= dayBefore(t) ? w.streak : 0, level: d.lv?.[uid]?.level || 1, quests: Object.keys(d.qc).filter(k => k.startsWith(uid + '|') && /\|[dw]_(?!all)/.test(k)).length };
  const ev = (list, st, per) => list.map(({ id, m, g, r }) => ({ id, m, g, r, p: Math.min(st[m] ?? extra[m] ?? 0, g), claimed: !!d.qc[`${uid}|${id}|${per}`] }));
  const daily = ev(pickDaily(dn), { ...qStats(d, uid, day0), ...extra }, t), weekly = ev(pickWeekly(wn), { ...qStats(d, uid, wk0), ...extra }, wkKey);
  const nextDay = new Date(day0); nextDay.setDate(nextDay.getDate() + 1); const nextWk = new Date(wk0); nextWk.setDate(nextWk.getDate() + 7);
  return {
    daily, weekly, ach: ev(ACH, { ...qStats(d, uid, new Date(0)), ...extra }, 'ach'),
    daily_all: { r: DAILY_ALL, done: daily.every(q => q.claimed), claimed: !!d.qc[`${uid}|d_all|${t}`] },
    weekly_all: { r: WEEKLY_ALL, done: weekly.every(q => q.claimed), claimed: !!d.qc[`${uid}|w_all|${wkKey}`] },
    daily_reset: nextDay.toISOString(), weekly_reset: nextWk.toISOString(), _per: { d: t, w: wkKey },
  };
}
const dailyAmount = s => 250 * Math.min(Math.max(s, 1), 7);

// Ingyen pörgetés (ugyanaz, mint a 010_pay_freespin.sql casino_fs_config-ja)
const FS = {
  hourly: { secs: 3600, values: [20, 30, 50, 75, 100, 150, 250, 500, 1000] },
  daily: { secs: 86400, values: [200, 300, 500, 750, 1000, 1500, 2500, 5000, 10000] },
  weekly: { secs: 604800, values: [1500, 2500, 4000, 6000, 8000, 12000, 20000, 40000, 100000] },
  broke: { secs: 0, values: [0, 10, 25, 50, 100, 200, 500], weights: [35, 25, 18, 11, 7, 3, 1] },
};
const FS_WEIGHTS = [24, 20, 18, 13, 10, 7, 5, 2, 1];
function fsStatus(w, d, uid) {
  w.fs ??= {};
  const broke = w.balance < 10 && !Object.values(d?.live || {}).some(r => r.uid === uid && !r.done);
  return Object.fromEntries(Object.entries(FS).map(([k, c]) => {
    const ok = k !== 'broke' || broke;
    const nxt = w.fs[k] ? w.fs[k] + c.secs * 1000 : 0, cool = !w.fs[k] || nxt <= Date.now();
    return [k, { ready: ok && cool, eligible: ok, next: cool ? null : new Date(nxt).toISOString(), values: c.values, weights: c.weights || FS_WEIGHTS }];
  }));
}

const PLINKO = {
  '8low': [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6], '8mid': [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13], '8high': [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
  '12low': [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10], '12mid': [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33], '12high': [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
  '16low': [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16], '16mid': [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110], '16high': [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
};
export const WHEEL_LAYOUT = '21C2C21P2H1X11C121H2T15125121525115251C11P12X2111X152X';
const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];

function bjValue(cards) {
  let t = 0, a = 0;
  for (const c of cards) { const r = c[0]; if (r === 'A') { t += 11; a++; } else if ('TJQK'.includes(r)) t += 10; else t += +r; }
  while (t > 21 && a) { t -= 10; a--; }
  return t;
}
function bjView(r, balance) {
  return {
    id: r.id, bet: r.bet, player: r.player, dealer: r.done ? r.dealer : [r.dealer[0], null], done: r.done,
    result: r.result ?? null, payout: r.payout ?? 0, player_value: bjValue(r.player),
    dealer_value: r.done ? bjValue(r.dealer) : null, can_double: !r.done && r.player.length === 2, balance,
  };
}
function bjFinish(d, w, uid, r, dealerPlays) {
  const pv = bjValue(r.player), pbj = r.player.length === 2 && pv === 21 && !r.doubled;
  if (dealerPlays && pv <= 21 && !pbj) while (bjValue(r.dealer) < 17) r.dealer.push(r.deck.shift());
  const dv = bjValue(r.dealer), dbj = r.dealer.length === 2 && dv === 21;
  let res, pay = 0;
  if (pv > 21) res = 'bust';
  else if (pbj && dbj) { res = 'push'; pay = r.bet; }
  else if (pbj) { res = 'blackjack'; pay = r.bet + Math.floor(r.bet * 1.5); }
  else if (dbj) res = 'dealer_bj';
  else if (dv > 21) { res = 'dealer_bust'; pay = r.bet * 2; }
  else if (pv > dv) { res = 'win'; pay = r.bet * 2; }
  else if (pv === dv) { res = 'push'; pay = r.bet; }
  else res = 'lose';
  Object.assign(r, { done: true, result: res, payout: pay });
  const bal = settle(d, w, uid, 'blackjack', r.bet, pay);
  return bjView(r, bal);
}
const crashMult = started => Math.floor(Math.exp(0.06 * (Date.now() - started) / 1000) * 100) / 100;
function crashResolve(d, w, uid, r) {
  if (r.done) return { state: r.result, crash: r.crash, payout: r.payout, mult: r.mult, balance: w.balance };
  const m = crashMult(r.started);
  if (r.auto && r.auto <= r.crash && m >= r.auto) {
    const pay = Math.floor(r.bet * r.auto); Object.assign(r, { done: true, result: 'cashed', payout: pay, mult: r.auto });
    return { state: 'cashed', crash: r.crash, payout: pay, mult: r.auto, balance: settle(d, w, uid, 'crash', r.bet, pay) };
  }
  if (m >= r.crash) { Object.assign(r, { done: true, result: 'crashed', payout: 0 }); return { state: 'crashed', crash: r.crash, payout: 0, balance: settle(d, w, uid, 'crash', r.bet, 0) }; }
  return { state: 'running', mult: m, elapsed: (Date.now() - r.started) / 1000 };
}
function crashCashout(d, w, uid, r) {
  const res = crashResolve(d, w, uid, r);
  if (res.state !== 'running') return res;
  const m = crashMult(r.started), pay = Math.floor(r.bet * m);
  Object.assign(r, { done: true, result: 'cashed', payout: pay, mult: m });
  return { state: 'cashed', crash: r.crash, payout: pay, mult: m, balance: settle(d, w, uid, 'crash', r.bet, pay) };
}

// ---- új játékok (018_new_games.sql)
const minesMult = (n, k) => { let m = 0.97; for (let i = 0; i < k; i++) m *= (25 - i) / (25 - n - i); return Math.floor(m * 100 + 1e-9) / 100; };
const minesView = (r, bal) => ({ id: r.id, bet: r.bet, mines: r.n, picks: r.picks, mult: r.picks.length ? minesMult(r.n, r.picks.length) : 0,
  next: r.picks.length >= 25 - r.n ? null : minesMult(r.n, r.picks.length + 1), done: r.done, result: r.result ?? null, payout: r.payout || 0,
  hit: r.hit ?? null, field: r.done ? r.mines : null, balance: bal });
function minesEnd(d, w, uid, r, cash) {
  const pay = cash ? Math.floor(r.bet * minesMult(r.n, r.picks.length)) : 0;
  Object.assign(r, { done: true, result: cash ? 'cashed' : 'boom', payout: pay });
  return minesView(r, settle(d, w, uid, 'mines', r.bet, pay));
}
const CHICK = { easy: { s: 0.96, lanes: 24 }, medium: { s: 0.88, lanes: 20 }, hard: { s: 0.78, lanes: 16 }, daredevil: { s: 0.6, lanes: 10 } };
const chickMult = (s, k) => k <= 0 ? 0 : Math.floor(0.97 / Math.pow(s, k) * 100 + 1e-9) / 100;
const chickView = (r, bal) => { const c = CHICK[r.diff]; return { id: r.id, bet: r.bet, diff: r.diff, step: r.step, lanes: c.lanes,
  mults: Array.from({ length: c.lanes }, (_, i) => chickMult(c.s, i + 1)), mult: chickMult(c.s, r.step), done: r.done, result: r.result ?? null, payout: r.payout || 0, balance: bal }; };
function chickEnd(d, w, uid, r, cash) {
  const pay = cash ? Math.floor(r.bet * chickMult(CHICK[r.diff].s, r.step)) : 0;
  Object.assign(r, { done: true, result: cash ? 'cashed' : 'hit', payout: pay });
  return chickView(r, settle(d, w, uid, 'chicken', r.bet, pay));
}
function stocksResolve(d, w, uid, r, from, sell) {
  const end = (idx, why) => { const price = r.path[idx], pay = Math.floor(r.bet * 0.97 * price); Object.assign(r, { done: true, result: why, idx, price, payout: pay }); settle(d, w, uid, 'stocks', r.bet, pay); };
  let idx;
  if (r.done) idx = r.idx;
  else {
    idx = Math.min(300, Math.floor((Date.now() - r.started) / 200));
    const bust = r.path.slice(0, idx + 1).indexOf(0);
    if (bust >= 0) { end(bust, 'bust'); idx = bust; }
    else if (idx >= 300) end(300, 'closed');
    else if (sell) end(idx, 'sold');
  }
  const f = Math.min(Math.max(0, from || 0), idx + 1);
  const base = r.done ? { state: r.result, idx, price: r.price, payout: r.payout, balance: w.balance } : { state: 'running', idx };
  return { ...base, from: f, points: r.path.slice(f, idx + 1) };
}

const FN = {
  level_pending(d, w, uid) {
    d.lv ??= {}; const s = d.lv[uid] ??= { xp: 0, level: 1, events: [] };
    const pr = lvProgress(s.xp), events = s.events; s.events = [];
    return { xp: s.xp, level: pr.level, into: pr.into, need: pr.need, next_reward: pr.level >= 1000 ? 0 : lvReward(pr.level + 1), events, balance: w.balance };
  },
  casino_last_wins(d, w, uid, { p_limit = 8 }) {
    let users = []; try { users = JSON.parse(localStorage.getItem('apex-demo-db-v2')).users || []; } catch {}
    const hid = hiddenIds();
    return d.rounds.filter(r => LV_GAMES.has(r.game) && r.payout > r.bet && !hid.has(r.uid)).slice(0, Math.min(Math.max(p_limit, 1), 20)).map(r => {
      const u = users.find(x => x.id === r.uid) || {};
      return { username: u.username || '?', display_name: u.display_name, color: u.color, game: r.game, bet: r.bet, payout: r.payout, profit: r.payout - r.bet, created_at: r.created_at };
    });
  },
  // élő kijelző: kimagasló nyeremények (023_big_wins.sql). Demóban a botok is nyernek néha nagyot.
  casino_big_wins(d, w, uid, { p_period = 'live', p_limit = 12 }) {
    const users = demoUsers(), hid = hiddenIds(), bots = users.filter(u => !hid.has(u.id));
    d.botWins ??= [];
    const games = [...LV_GAMES], mk = ago => {
      const u = bots[Math.floor(Math.random() * bots.length)], bet = [100, 250, 500, 1000, 5000, 20000][Math.floor(Math.random() * 6)];
      const mult = Math.random() < .15 ? 100 + Math.floor(Math.random() * 900) : 20 + Math.floor(Math.random() * 60);
      return { uid: u?.id, game: games[Math.floor(Math.random() * games.length)], bet, payout: bet * mult, created_at: new Date(Date.now() - ago).toISOString() };
    };
    if (bots.length && !d.botWins.length) for (let i = 0; i < 9; i++) d.botWins.push(mk((i + 1) * 3.7e6 * Math.random() + i * 6e5));
    const last = d.botWins.reduce((m, r) => Math.max(m, +new Date(r.created_at)), 0);
    if (bots.length && Date.now() - last > 30e3 && Math.random() < .35) d.botWins.unshift(mk(0));
    d.botWins.length = Math.min(d.botWins.length, 60);
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const since = { today: +day0, week: Date.now() - 7 * 864e5, live: Date.now() - 30 * 864e5 }[p_period] ?? -Infinity;
    const rows = [...d.rounds, ...d.botWins].filter(r => LV_GAMES.has(r.game) && r.bet > 0 && r.payout > r.bet && !hid.has(r.uid)
      && (r.payout - r.bet >= 10000 || (r.payout >= r.bet * 20 && r.payout - r.bet >= 1000)) && +new Date(r.created_at) >= since)
      .map(r => {
        const u = users.find(x => x.id === r.uid) || {}, profit = r.payout - r.bet, mult = Math.round(r.payout / r.bet * 100) / 100;
        return { id: `${r.uid}-${r.created_at}`, username: u.username || '?', display_name: u.display_name, color: u.color, avatar_url: u.avatar_url || null, game: r.game, bet: r.bet, payout: r.payout, profit, mult, created_at: r.created_at,
          tier: profit >= 1e6 || mult >= 1000 ? 3 : profit >= 1e5 || mult >= 100 ? 2 : 1 };
      })
      .sort((a, b) => p_period === 'live' ? b.created_at.localeCompare(a.created_at) : b.profit - a.profit);
    return rows.slice(0, Math.min(Math.max(p_limit, 1), 30));
  },
  casino_daily_top(d, w, uid) {
    let users = []; try { users = JSON.parse(localStorage.getItem('apex-demo-db-v2')).users || []; } catch {}
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const per = {};
    for (const r of d.rounds) {
      if (!LV_GAMES.has(r.game) || !(r.bet > 0) || new Date(r.created_at) < day0) continue;
      const s = per[r.uid] ??= { rounds: 0, wins: 0, best_win: 0, worst_loss: 0, net: 0, wagered: 0, best_mult: 0, best_game: null, worst_game: null, _b: -Infinity, _w: Infinity };
      const dd = r.payout - r.bet;
      s.rounds++; if (dd > 0) s.wins++; s.net += dd; s.wagered += r.bet;
      s.best_mult = Math.max(s.best_mult, Math.round(r.payout / r.bet * 100) / 100);
      if (dd > s._b) { s._b = dd; s.best_game = r.game; }
      if (dd < s._w) { s._w = dd; s.worst_game = r.game; }
    }
    const list = Object.entries(per).map(([id, s]) => {
      const u = users.find(x => x.id === id) || (id === uid ? { username: 'te' } : {});
      const best_win = Math.max(s._b, 0), worst_loss = Math.max(-s._w, 0);
      return { username: u.username || '?', display_name: u.display_name, color: u.color, rounds: s.rounds, wins: s.wins, best_win, worst_loss,
        net: s.net, wagered: s.wagered, best_mult: s.best_mult, best_game: best_win > 0 ? s.best_game : null, worst_game: worst_loss > 0 ? s.worst_game : null, is_me: id === uid, _id: id };
    });
    const hid = hiddenIds(), pub = list.filter(x => !hid.has(x._id));
    const byWin = pub.filter(x => x.best_win > 0).sort((a, b) => b.best_win - a.best_win || b.net - a.net);
    const byLoss = pub.filter(x => x.worst_loss > 0).sort((a, b) => b.worst_loss - a.worst_loss || a.net - b.net);
    return { me: list.find(x => x.is_me) || null, top: byWin[0] || null, runner: byWin[1] || null, loser: byLoss[0] || null, players: pub.length, day: day0.toISOString().slice(0, 10) };
  },
  quest_state(d, w, uid) { const s = questState(d, w, uid); delete s._per; return s; },
  quest_claim(d, w, uid, { p_id }) {
    const st = questState(d, w, uid);
    let item, per;
    if (p_id === 'd_all') { item = st.daily_all; per = st._per.d; }
    else if (p_id === 'w_all') { item = st.weekly_all; per = st._per.w; }
    else {
      item = [...st.daily, ...st.weekly, ...st.ach].find(q => q.id === p_id) || fail('Ez a küldetés most nem elérhető.');
      per = p_id.startsWith('d_') ? st._per.d : p_id.startsWith('w_') ? st._per.w : 'ach';
      if (item.p < item.g) fail('Ez még nincs teljesítve.');
      item = { ...item, done: true };
    }
    if (item.claimed) fail('Ezt a jutalmat már felvetted.');
    if (!item.done) fail('Előbb vedd fel az összes küldetés jutalmát.');
    d.qc[`${uid}|${p_id}|${per}`] = Date.now(); w.balance += item.r;
    d.rounds.unshift({ uid, game: p_id.startsWith('a_') ? 'ach' : 'quest', bet: 0, payout: item.r, created_at: new Date().toISOString() });
    const s = questState(d, w, uid); delete s._per;
    return { balance: w.balance, amount: item.r, id: p_id, state: s };
  },
  quest_recent_ach(d) {
    let users = []; try { users = JSON.parse(localStorage.getItem('apex-demo-db-v2')).users || []; } catch {}
    return Object.entries(d.qc || {}).filter(([k]) => k.split('|')[1].startsWith('a_')).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([k, t]) => { const [id, qid] = k.split('|'), u = users.find(x => x.id === id) || {}; return { username: u.username || '?', display_name: u.display_name, color: u.color, qid, created_at: new Date(t).toISOString() }; });
  },
  level_top(d) {
    let users = []; try { users = JSON.parse(localStorage.getItem('apex-demo-db-v2')).users || []; } catch {}
    const hid = hiddenIds();
    return Object.entries(d.lv || {}).filter(([id, s]) => s.xp > 0 && !hid.has(id)).sort((a, b) => b[1].xp - a[1].xp).slice(0, 10)
      .map(([id, s]) => { const u = users.find(x => x.id === id) || {}; return { id, username: u.username || '?', display_name: u.display_name, color: u.color, level: s.level, xp: s.xp }; });
  },
  casino_state(d, w, uid) {
    const t = today(), next = w.last_daily === dayBefore(t) ? w.streak + 1 : 1;
    const tomorrow = new Date(); tomorrow.setHours(24, 0, 0, 0);
    return {
      balance: w.balance, streak: w.last_daily && w.last_daily >= dayBefore(t) ? w.streak : 0,
      daily_ready: w.last_daily !== t, daily_amount: dailyAmount(w.last_daily === t ? w.streak + 1 : next),
      next_daily: tomorrow.toISOString(), won_total: w.won_total, freespins: fsStatus(w, d, uid),
      history: d.rounds.filter(r => r.uid === uid).slice(0, 12),
    };
  },
  casino_daily(d, w, uid) {
    const t = today();
    if (w.last_daily === t) fail('A mai bónuszt már felvetted. Holnap újra jöhetsz.');
    const s = w.last_daily === dayBefore(t) ? w.streak + 1 : 1, amt = dailyAmount(s);
    Object.assign(w, { streak: s, last_daily: t }); w.balance += amt;
    d.rounds.unshift({ uid, game: 'daily', bet: 0, payout: amt, created_at: new Date().toISOString() });
    return { balance: w.balance, amount: amt, streak: s };
  },
  casino_freespin(d, w, uid, { p_kind }) {
    const c = FS[p_kind] || fail('Ismeretlen pörgetés.');
    const st = fsStatus(w, d, uid)[p_kind];
    if (p_kind === 'broke' && w.balance >= 10) fail('A Csődkereket csak akkor pörgetheted, ha 10 coin alá fogyott az egyenleged.');
    if (!st.eligible) fail('Előbb fejezd be a folyamatban lévő játékodat.');
    if (!st.ready) fail('Ezt a pörgetést még nem használhatod. Nézz vissza később.');
    const index = pick(c.values.map((_, i) => i), c.weights || FS_WEIGHTS), amount = c.values[index];
    w.fs[p_kind] = Date.now(); w.balance += amount;
    d.rounds.unshift({ uid, game: 'freespin', bet: 0, payout: amount, created_at: new Date().toISOString() });
    return { balance: w.balance, amount, index, kind: p_kind, freespins: fsStatus(w, d, uid) };
  },
  // Seszták-páncélterem (029_vault_payout.sql): minden nyitás véletlen összeg,
  // kb. 1% eséllyel a titkos páncélszekrény: 6,5 milliárd
  casino_vault_open(d, w, uid) {
    if (w.vault_at && Date.now() - w.vault_at < 5000) fail('Kattog még a páncélajtó zárja. Várj pár másodpercet.');
    const secret = rand() < 0.01;
    const amount = secret ? 6500000000 : pick([25, 50, 100, 150, 250, 500, 1000, 2500, 5000], [22, 20, 18, 13, 10, 8, 5, 3, 1]);
    w.vault_at = Date.now(); w.balance += amount;
    d.rounds.unshift({ uid, game: 'vault', bet: 0, payout: amount, created_at: new Date().toISOString() });
    return { balance: w.balance, amount, secret };
  },
  casino_pay(d, w, uid, { p_to, p_amount, p_note }) {
    if (!p_to) fail('Válaszd ki, kinek küldöd.');
    if (p_to === uid) fail('Saját magadnak nem küldhetsz coint.');
    if (!Number.isFinite(p_amount) || p_amount < 1) fail('Legalább 1 coint küldj.');
    if (w.balance < p_amount) fail(`Nincs elég coinod. Egyenleg: ${w.balance}`);
    const to = wallet(d, p_to), note = String(p_note || '').trim().slice(0, 80) || null, at = new Date().toISOString();
    w.balance -= p_amount; to.balance += p_amount;
    d.transfers ??= []; d.transfers.unshift({ id: Date.now(), from: uid, to: p_to, amount: p_amount, note, created_at: at });
    d.rounds.unshift({ uid, game: 'pay_out', bet: p_amount, payout: 0, created_at: at }, { uid: p_to, game: 'pay_in', bet: 0, payout: p_amount, created_at: at });
    return { balance: w.balance, amount: p_amount, to: null };
  },
  casino_transfers_list(d, w, uid) {
    return (d.transfers || []).filter(t => t.from === uid || t.to === uid).slice(0, 20).map(t => ({
      id: t.id, amount: t.amount, note: t.note, created_at: t.created_at, dir: t.from === uid ? 'out' : 'in',
      other_id: t.from === uid ? t.to : t.from, other_name: null, other_color: '#5bf0e0',
    }));
  },
  casino_inbox(d, w, uid) {
    const seen = w.pay_seen_at || '';
    const res = (d.transfers || []).filter(t => t.to === uid && t.created_at > seen).reverse()
      .map(t => ({ amount: t.amount, note: t.note, created_at: t.created_at, from_id: t.from, from_name: null }));
    w.pay_seen_at = new Date().toISOString();
    return res;
  },
  casino_top(d) {
    const hid = hiddenIds();
    return Object.entries(d.w || {}).filter(([uid]) => !hid.has(uid)).map(([uid, w]) => ({ username: uid === 'me' ? 'te' : uid.replace(/^u-/, '').slice(0, 8), balance: w.balance, won_total: w.won_total }))
      .sort((a, b) => b.balance - a.balance).slice(0, 10);
  },
  casino_plinko(d, w, uid, { p_bet, p_rows, p_risk }) {
    const tbl = PLINKO[p_rows + p_risk] || fail('Érvénytelen plinko beállítás.');
    take(w, p_bet);
    const path = Array.from({ length: p_rows }, () => rand() < 0.5 ? 0 : 1), slot = path.reduce((a, b) => a + b, 0);
    const mult = tbl[slot], pay = Math.floor(p_bet * mult);
    return { balance: settle(d, w, uid, 'plinko', p_bet, pay), path, slot, mult, payout: pay };
  },
  casino_roulette(d, w, uid, { p_bets }) {
    if (!Array.isArray(p_bets) || !p_bets.length) fail('Tegyél fel legalább egy tétet.');
    const total = p_bets.reduce((a, b) => a + (b.amount | 0), 0);
    take(w, total);
    const n = int(0, 36); let pay = 0; const wins = [];
    for (const b of p_bets) {
      const v = b.value, t = b.type, red = REDS.includes(n);
      const win = { straight: n === v, red, black: n > 0 && !red, even: n > 0 && n % 2 === 0, odd: n % 2 === 1, low: n >= 1 && n <= 18, high: n >= 19, dozen: n > 0 && Math.floor((n - 1) / 12) + 1 === v, column: n > 0 && (n - 1) % 3 + 1 === v }[t];
      if (win) { const k = t === 'straight' ? 36 : (t === 'dozen' || t === 'column') ? 3 : 2; pay += b.amount * k; wins.push({ ...b, payout: b.amount * k }); }
    }
    return { balance: settle(d, w, uid, 'roulette', total, pay), number: n, payout: pay, bet: total, wins };
  },
  casino_wheel(d, w, uid, { p_bets }) {
    const keys = ['1', '2', '5', '10', 'coin', 'hunt', 'pachinko', 'chaos'];
    const total = keys.reduce((a, k) => a + (p_bets[k] | 0), 0);
    if (total < 1) fail('Tegyél fel legalább egy tétet.');
    take(w, total);
    const topSpot = rand() < 0.4 ? keys[int(0, 7)] : null;
    const topMult = pick([2, 3, 4, 5, 7, 10, 15, 20, 25, 50], [22, 18, 15, 12, 10, 8, 6, 4, 3, 2]);
    const index = int(0, 53), code = WHEEL_LAYOUT[index];
    const spot = { 1: '1', 2: '2', 5: '5', X: '10', C: 'coin', H: 'hunt', P: 'pachinko', T: 'chaos' }[code];
    const small = [2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 50, 100], smallW = [14, 13, 12, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0.5];
    let mult, bonus = null, base;
    if (['1', '2', '5', '10'].includes(spot)) mult = spot === topSpot ? +spot * topMult + 1 : +spot + 1;
    else {
      if (spot === 'coin') { const values = [pick(small, smallW), pick(small, smallW)], side = int(0, 1); base = values[side]; bonus = { type: 'coin', values, side }; }
      if (spot === 'hunt') { const grid = Array.from({ length: 48 }, () => pick([5, 7, 10, 15, 20, 25, 50, 75, 100, 200, 500], [20, 16, 14, 12, 10, 8, 6, 4, 3, 1.5, 0.5])), p = int(0, 47); base = grid[p]; bonus = { type: 'hunt', grid, pick: p }; }
      if (spot === 'pachinko') { const slots = Array.from({ length: 16 }, () => pick([5, 7, 10, 15, 20, 25, 50, 100, 200], [18, 16, 15, 13, 11, 9, 8, 4, 2])), p = int(0, 15); base = slots[p]; bonus = { type: 'pachinko', slots, pick: p }; }
      if (spot === 'chaos') { const segments = Array.from({ length: 32 }, () => pick([10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000], [22, 18, 15, 13, 10, 7, 5, 3, 2, 1.5, 0.7, 0.3])), p = int(0, 31); base = segments[p]; bonus = { type: 'chaos', segments, pick: p }; }
      if (spot === topSpot) base *= topMult;
      bonus.mult = base; mult = base + 1;
    }
    const pay = Math.floor((p_bets[spot] | 0) * mult);
    return { balance: settle(d, w, uid, 'wheel', total, pay), index, spot, top: topSpot ? { spot: topSpot, mult: topMult } : null, bonus, payout: pay, bet: total };
  },
  casino_avia(d, w, uid, { p_bet, p_speed }) {
    if (!(p_speed >= 1 && p_speed <= 4)) fail('Érvénytelen sebesség.');
    take(w, p_bet);
    const n = [0, int(2, 4), int(3, 5), int(4, 7), int(6, 9)][p_speed], pl = [0, 0.24, 0.19, 0.15, 0.12][p_speed];
    let c = 1; const events = [];
    for (let i = 0; i < n; i++) {
      const [type, value] = pick([['add', 1], ['add', 2], ['add', 5], ['add', 10], ['mul', 2], ['mul', 3], ['mul', 4], ['mul', 5], ['rocket', 0]], [34, 16, 5, 1.5, 6, 2, 0.8, 0.5, 34.2]);
      c = type === 'add' ? c + value : type === 'mul' ? c * value : Math.max(0.1, Math.round(c / 2 * 100) / 100);
      c = Math.min(c, 250); events.push({ type, value, total: c });
    }
    const land = rand() < pl, pay = land ? Math.floor(p_bet * c) : 0;
    return { balance: settle(d, w, uid, 'avia', p_bet, pay), events, mult: c, land, payout: pay };
  },
  casino_crash_start(d, w, uid, { p_bet, p_auto }) {
    for (const r of Object.values(d.live)) if (r.uid === uid && r.game === 'crash' && !r.done) crashCashout(d, w, uid, r);
    if (p_auto != null && p_auto < 1.01) fail('Az automatikus kiszállás legalább 1.01×.');
    take(w, p_bet);
    const id = crypto.randomUUID();
    d.live[id] = { id, uid, game: 'crash', bet: p_bet, auto: p_auto ?? null, crash: Math.min(1000, Math.max(1, Math.floor(0.97 / (1 - rand()) * 100) / 100)), started: Date.now() };
    return { id, balance: w.balance, elapsed: 0 };
  },
  casino_crash_poll(d, w, uid, { p_id }) { return crashResolve(d, w, uid, d.live[p_id] || fail('Nincs ilyen kör.')); },
  casino_crash_cashout(d, w, uid, { p_id }) { return crashCashout(d, w, uid, d.live[p_id] || fail('Nincs ilyen kör.')); },
  casino_bj_start(d, w, uid, { p_bet }) {
    for (const r of Object.values(d.live)) if (r.uid === uid && r.game === 'blackjack' && !r.done) bjFinish(d, w, uid, r, true);
    take(w, p_bet);
    const deck = [];
    for (let k = 0; k < 6; k++) for (const r of 'A23456789TJQK') for (const s of 'SHDC') deck.push(r + s);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const id = crypto.randomUUID();
    const r = d.live[id] = { id, uid, game: 'blackjack', bet: p_bet, player: [deck[0], deck[2]], dealer: [deck[1], deck[3]], deck: deck.slice(4), done: false };
    if (bjValue(r.player) === 21 || bjValue(r.dealer) === 21) return bjFinish(d, w, uid, r, false);
    return bjView(r, w.balance);
  },
  casino_bj_action(d, w, uid, { p_id, p_action }) {
    const r = d.live[p_id];
    if (!r || r.done) fail('Ez a leosztás már véget ért.');
    if (p_action === 'stand') return bjFinish(d, w, uid, r, true);
    if (p_action === 'double') {
      if (r.player.length !== 2) fail('Duplázni csak az első két lapnál lehet.');
      take(w, r.bet); r.bet *= 2; r.doubled = true; r.player.push(r.deck.shift());
      return bjFinish(d, w, uid, r, true);
    }
    r.player.push(r.deck.shift());
    const v = bjValue(r.player);
    if (v >= 21) return bjFinish(d, w, uid, r, v === 21);
    return bjView(r, w.balance);
  },
  // ---- Aknamező
  casino_mines_start(d, w, uid, { p_bet, p_mines }) {
    if (!(p_mines >= 1 && p_mines <= 24)) fail('Az aknák száma 1 és 24 között lehet.');
    for (const r of Object.values(d.live)) if (r.uid === uid && r.game === 'mines' && !r.done) {
      if (r.picks.length) minesEnd(d, w, uid, r, true); else { r.done = true; settle(d, w, uid, 'mines', r.bet, r.bet); }
    }
    take(w, p_bet);
    const cells = [...Array(25).keys()]; for (let i = 24; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    const id = crypto.randomUUID();
    return minesView(d.live[id] = { id, uid, game: 'mines', bet: p_bet, n: p_mines, mines: cells.slice(0, p_mines), picks: [], done: false, started: Date.now() }, w.balance);
  },
  casino_mines_pick(d, w, uid, { p_id, p_cell }) {
    const r = d.live[p_id]; if (!r || r.done) fail('Ez a kör már véget ért.');
    if (!(p_cell >= 0 && p_cell <= 24)) fail('Érvénytelen mező.');
    if (r.picks.includes(p_cell)) fail('Ezt a mezőt már felfedted.');
    if (r.mines.includes(p_cell)) { r.hit = p_cell; return minesEnd(d, w, uid, r, false); }
    r.picks.push(p_cell);
    if (r.picks.length >= 25 - r.n) return minesEnd(d, w, uid, r, true);
    return minesView(r, w.balance);
  },
  casino_mines_cashout(d, w, uid, { p_id }) {
    const r = d.live[p_id]; if (!r || r.done) fail('Ez a kör már véget ért.');
    if (!r.picks.length) fail('Előbb fedj fel legalább egy mezőt.');
    return minesEnd(d, w, uid, r, true);
  },
  casino_mines_current(d, w, uid) { const r = Object.values(d.live).find(x => x.uid === uid && x.game === 'mines' && !x.done); return r ? minesView(r, w.balance) : null; },
  // ---- Csirke a sztrádán
  casino_chicken_start(d, w, uid, { p_bet, p_diff }) {
    if (!CHICK[p_diff]) fail('Ismeretlen nehézség.');
    for (const r of Object.values(d.live)) if (r.uid === uid && r.game === 'chicken' && !r.done) {
      if (r.step) chickEnd(d, w, uid, r, true); else { r.done = true; settle(d, w, uid, 'chicken', r.bet, r.bet); }
    }
    take(w, p_bet);
    const id = crypto.randomUUID();
    return chickView(d.live[id] = { id, uid, game: 'chicken', bet: p_bet, diff: p_diff, step: 0, done: false, started: Date.now() }, w.balance);
  },
  casino_chicken_step(d, w, uid, { p_id }) {
    const r = d.live[p_id]; if (!r || r.done) fail('Ez a kör már véget ért.');
    const c = CHICK[r.diff];
    if (rand() >= c.s) return { ...chickEnd(d, w, uid, r, false), hit_lane: r.step + 1 };
    r.step++;
    if (r.step >= c.lanes) return chickEnd(d, w, uid, r, true);
    return chickView(r, w.balance);
  },
  casino_chicken_cashout(d, w, uid, { p_id }) {
    const r = d.live[p_id]; if (!r || r.done) fail('Ez a kör már véget ért.');
    if (!r.step) fail('Előbb lépj legalább egy sávot.');
    return chickEnd(d, w, uid, r, true);
  },
  casino_chicken_current(d, w, uid) { const r = Object.values(d.live).find(x => x.uid === uid && x.game === 'chicken' && !x.done); return r ? chickView(r, w.balance) : null; },
  // ---- Seszták Tőzsde
  casino_stocks_start(d, w, uid, { p_bet, p_vol }) {
    if (![1, 2, 3].includes(p_vol)) fail('Érvénytelen volatilitás.');
    for (const r of Object.values(d.live)) if (r.uid === uid && r.game === 'stocks' && !r.done) stocksResolve(d, w, uid, r, 0, true);
    take(w, p_bet);
    const sig = [0, 0.012, 0.028, 0.05][p_vol]; let p = 1; const path = [1];
    for (let i = 1; i <= 300; i++) {
      if (p > 0) {
        const z = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
        p *= Math.exp(sig * z - sig * sig / 2);
        if (p_vol === 3) { const u = rand(); if (u < 0.006) p *= 1.6; else if (u < 0.012) p *= 0.4; }
        p = Math.min(p, 250); if (p < 0.02) p = 0;
      }
      path.push(Math.round(p * 1e4) / 1e4);
    }
    const id = crypto.randomUUID();
    d.live[id] = { id, uid, game: 'stocks', bet: p_bet, vol: p_vol, path, started: Date.now(), done: false };
    return { id, balance: w.balance, idx: 0, points: [1] };
  },
  casino_stocks_poll(d, w, uid, { p_id, p_from }) { return stocksResolve(d, w, uid, d.live[p_id] || fail('Nincs ilyen kör.'), p_from, false); },
  casino_stocks_sell(d, w, uid, { p_id, p_from }) { return stocksResolve(d, w, uid, d.live[p_id] || fail('Nincs ilyen kör.'), p_from, true); },
  casino_stocks_current(d, w, uid) {
    const r = Object.values(d.live).find(x => x.uid === uid && x.game === 'stocks' && !x.done);
    return r ? { ...stocksResolve(d, w, uid, r, 0, false), id: r.id, bet: r.bet, vol: r.vol } : null;
  },
  // ---- nyerőgépek
  casino_slot(d, w, uid, { p_bet }) {
    take(w, p_bet);
    const grid = h7Spin(rand), ev = h7Eval(grid), payout = Math.floor(p_bet * ev.mult);
    return { grid, wins: ev.wins, mult: ev.mult, payout, balance: settle(d, w, uid, 'slot', p_bet, payout) };
  },
  casino_heist(d, w, uid, { p_bet }) {
    take(w, p_bet);
    const r = kfRound(rand), payout = Math.floor(p_bet * r.mult);
    return { ...r, payout, balance: settle(d, w, uid, 'heist', p_bet, payout) };
  },
  casino_bj_current(d, w, uid) {
    const r = Object.values(d.live).find(x => x.uid === uid && x.game === 'blackjack' && !x.done);
    return r ? bjView(r, w.balance) : null;
  },
};

// ---- admin „szerencse” (019_casino_rig.sql): mindig nyer / mindig veszít
const RIG_RETRY = new Set(['casino_plinko', 'casino_roulette', 'casino_wheel', 'casino_avia', 'casino_slot', 'casino_heist',
  'casino_bj_start', 'casino_bj_action', 'casino_mines_pick', 'casino_chicken_step']);
const RIG_STRICT = new Set(['casino_mines_pick', 'casino_chicken_step']);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function rigOk(r, bet, mode, strict) {
  if (r && r.done === false) return mode === 'win' || !strict;
  const pay = r?.payout ?? 0, b = r?.bet ?? bet;
  return mode === 'win' ? pay > b : pay < b;
}
function rigPre(fn, d, a, mode) {
  const r = d.live[a.p_id];
  if (!r || r.done) return;
  if (fn === 'casino_bj_action') { const deck = shuffle([...r.deck, r.dealer[1]]); r.dealer = [r.dealer[0], deck.shift()]; r.deck = deck; }
  if (fn === 'casino_mines_pick') r.mines = shuffle([...Array(25).keys()].filter(i => !r.picks.includes(i))).slice(0, r.n);
  if (fn === 'casino_crash_cashout' && mode === 'lose') r.crash = Math.min(r.crash, crashMult(r.started));
}
function rigPost(fn, d, res, a, mode) {
  const r = d.live[res?.id];
  if (!r) return;
  if (fn === 'casino_crash_start') r.crash = mode === 'win' ? 1000 : Math.max(1, Math.min(Math.floor((1 + rand() * 1.5) * 100) / 100, a.p_auto != null ? a.p_auto - 0.01 : 99));
  if (fn === 'casino_stocks_start') {
    const sig = [0, 0.012, 0.028, 0.05][a.p_vol]; let p = 1; r.path = [1];
    for (let i = 1; i <= 300; i++) {
      if (p > 0) {
        const z = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
        if (mode === 'win') { p *= Math.exp(sig * z + sig * 0.3); if (p < 1.04) p = 1.04 + (1.04 - p) * 0.5; }
        else { p *= Math.exp(sig * z - sig * 0.3); if (p > 0.98) p = 0.98 - (p - 0.98) * 0.5; if (p < 0.02) p = 0; }
        p = Math.min(p, 250);
      }
      r.path.push(Math.round(p * 1e4) / 1e4);
    }
  }
}

export async function call(fn, args, uid = 'me') {
  const f = FN[fn] || fail(`Ismeretlen kaszinó függvény: ${fn}`);
  args = args || {};
  let d = db(), res;
  const mode = d.rig?.[uid];
  if (mode && RIG_RETRY.has(fn)) {
    const snap = JSON.stringify(d);
    for (let i = 1; i <= 300; i++) {
      d = JSON.parse(snap); const w = wallet(d, uid);
      rigPre(fn, d, args, mode);
      res = f(d, w, uid, args);
      if (i === 300 || rigOk(res, args.p_bet, mode, RIG_STRICT.has(fn))) break;
    }
  } else {
    const w = wallet(d, uid);
    if (mode) rigPre(fn, d, args, mode);
    res = f(d, w, uid, args);
    if (mode) rigPost(fn, d, res, args, mode);
  }
  for (const [k, r] of Object.entries(d.live)) if (r.done && Date.now() - (r.started || 0) > 6e5) delete d.live[k];
  save(d);
  await new Promise(r => setTimeout(r, 120 + Math.random() * 120)); // hálózati késés imitálása
  return JSON.parse(JSON.stringify(res));
}

// ---- admin (demó): egyenlegek és coin jóváírás/levonás
export function adminBalances(uids) {
  const d = db(); const out = {};
  for (const u of uids) out[u] = wallet(d, u).balance;
  save(d); return out;
}
export function adminGive(uids, amount) {
  if (!amount) fail('Adj meg egy összeget (negatív szám levon).');
  const d = db();
  for (const u of uids) {
    const w = wallet(d, u); w.balance = Math.max(0, w.balance + amount);
    d.rounds.unshift({ uid: u, game: 'admin', bet: Math.max(-amount, 0), payout: Math.max(amount, 0), created_at: new Date().toISOString() });
  }
  save(d); return { users: uids.length, balance: uids.length === 1 ? wallet(d, uids[0]).balance : null };
}
export function adminRigs() { return { ...(db().rig || {}) }; }
export function adminSetRig(uid, mode) {
  const d = db(); d.rig ??= {};
  if (mode === 'win' || mode === 'lose') d.rig[uid] = mode; else delete d.rig[uid];
  save(d);
}
