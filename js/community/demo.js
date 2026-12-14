// =====================================================================
//  DEMÓ mód: a 033_community.sql függvényeinek böngészős megfelelője.
//  Csak akkor fut, ha nincs Supabase beállítva. Ugyanazokat a szabályokat
//  követi, mint az adatbázis (összegek, korlátok, hibaüzenetek).
// =====================================================================
const GAMES = new Set(['plinko', 'roulette', 'wheel', 'crash', 'avia', 'blackjack', 'mines', 'stocks', 'chicken', 'slot', 'heist', 'bjtable']);
const fail = m => { throw new Error(m); };
const iso = (t = Date.now()) => new Date(t).toISOString();
const fmt = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');
const pad = n => String(n).padStart(2, '0');

export const RARE = [
  { id: 'r_cigar', i: '🚬', n: 'Seszták szivarja', p: 150000, d: 'Kubai, félig elszívva. Állítólag még meleg.' },
  { id: 'r_crown', i: '👑', n: 'Arany korona', p: 300000, d: 'Nem a tied, de jól áll.' },
  { id: 'r_yacht', i: '🛥️', n: 'Jacht-makett', p: 600000, d: '1:100 arányban. Az eredeti 30 méteres.' },
  { id: 'r_ring', i: '💍', n: 'Gyémánt pecsétgyűrű', p: 1200000, d: 'Csókolni lehet, viselni muszáj.' },
  { id: 'r_unicorn', i: '🦄', n: 'Arany egyszarvú', p: 2500000, d: 'Ritkább, mint egy nyerő hét.' },
  { id: 'r_rocket', i: '🚀', n: 'Holdrakéta', p: 5000000, d: 'Ha minden coinod elfogyott, legalább menekülni tudsz.' },
  { id: 'r_planet', i: '🪐', n: 'Saját bolygó', p: 10000000, d: 'A végső státuszszimbólum. Senkinek sincs. Még.' },
  ...[['x_meteor', '☄️', 'Meteor-szilánk'], ['x_dragon', '🐉', 'Sárkánytojás'], ['x_phoenix', '🔥', 'Főnixtoll'], ['x_galaxy', '🌌', 'Zsebgalaxis'],
    ['x_kraken', '🦑', 'Kraken-csáp'], ['x_sphinx', '🗿', 'A Kőfej'], ['x_clover', '🍀', 'Négylevelű lóhere'], ['x_crystal', '🔮', 'Jóskristály']]
    .map(([id, i, n]) => ({ id, i, n, p: null, d: 'Csak aukción szerezhető.' })),
];
const GOAL_REWARD = 5000, BDAY_GIFT = 10000, TEAM_COST = 10000, TEAM_MAX = 6, FAME_MIN = 25000, AUCTION_MIN = 20000, JP_SEED = 50000;
const PRIZES = [50000, 25000, 10000];

// hét kezdete (hétfő 00:00 helyi idő)
function week0(off = 0) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7);
  return d.getTime();
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mmdd = () => { const d = new Date(); return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const t = s => new Date(s).getTime();

export function cmRpc(fn, a, { db, x, me, cz, czSave, isAdmin, notify, seedBots, deco }) {
  const c = x.cm ||= {};
  c.seq ||= 1; c.feed ||= []; c.polls ||= []; c.votes ||= []; c.kudos ||= []; c.bday ||= {}; c.bdayClaims ||= [];
  c.teams ||= []; c.members ||= {}; c.tmsgs ||= []; c.gb ||= []; c.jp ||= { amount: JP_SEED, hits: 0 };
  c.auctions ||= []; c.fame ||= []; c.rare ||= []; c.goalWeeks ||= {}; c.goalClaims ||= []; c.tour ||= [];
  const d = cz(); d.w ||= {}; d.rounds ||= [];
  const W = uid => d.w[uid] ||= { balance: 1000, streak: 0, last_daily: null, won_total: 0 };
  const done = v => { czSave(d); return structuredClone(v); };
  const user = id => { const u = db.users.find(v => v.id === id); return u ? { id: u.id, username: u.username, display_name: u.display_name || null, color: u.color, avatar_url: u.avatar_url || null } : null; };
  const rank = id => deco(db.users.find(u => u.id === id))?.rank || 0;
  const hidden = id => rank(id) >= 9 && id !== me;
  const pname = id => { const u = user(id); return u ? (u.display_name || u.username) : 'valaki'; };
  const post = (kind, uid, data = {}) => c.feed.unshift({ kind, user_id: uid, data, created_at: iso() });
  const credit = (uid, amt, game, detail = {}) => { const w = W(uid); w.balance += amt; d.rounds.unshift({ uid, game, bet: 0, payout: amt, detail, created_at: iso() }); return w.balance; };
  const charge = (amt, game) => {
    if (!(amt >= 1)) fail('Érvénytelen összeg.');
    const w = W(me);
    if (w.balance < amt) fail(`Nincs elég coinod: ${fmt(amt)} coin kell, neked ${fmt(w.balance)} van.`);
    w.balance -= amt; d.rounds.unshift({ uid: me, game, bet: amt, payout: 0, created_at: iso() }); return w.balance;
  };
  const gameRounds = (from, to = Infinity) => d.rounds.filter(r => GAMES.has(r.game) && t(r.created_at) >= from && t(r.created_at) < to);
  const wk = String(week0());
  const isBday = uid => c.bday[uid] && c.bday[uid] === mmdd();
  seedBots?.(db);

  switch (fn) {
    // ------------------------------------------------ heti cél
    case 'cm_goal': {
      if (!c.goalWeeks[wk]) {
        const last = gameRounds(week0(-1), week0()).filter(r => r.bet >= 10).length;
        c.goalWeeks[wk] = Math.max(300, Math.min(20000, Math.ceil(last * 1.2 / 50) * 50));
      }
      const rs = gameRounds(week0()).filter(r => r.bet >= 10), by = {};
      rs.forEach(r => { by[r.uid] = (by[r.uid] || 0) + 1; });
      const target = c.goalWeeks[wk], claim = c.goalClaims.filter(g => g.uid === me).sort((p, q) => q.at - p.at)[0];
      const boost = claim && claim.at + 864e5 > Date.now() ? iso(claim.at + 864e5) : null;
      return done({ target, done: rs.length, mine: by[me] || 0, people: Object.keys(by).length, reward: GOAL_REWARD,
        top: Object.entries(by).filter(([u]) => !hidden(u)).sort((p, q) => q[1] - p[1]).slice(0, 5).map(([u, n]) => ({ ...user(u), n })),
        claimed: c.goalClaims.some(g => g.uid === me && g.week === wk), reached: rs.length >= target, ends_at: iso(week0(1)), boost_until: boost });
    }
    case 'cm_goal_claim': {
      const g = cmRpc('cm_goal', {}, arguments[2]);
      if (!g.reached) fail('A közös cél még nincs meg. Pörgessetek tovább!');
      if (g.mine < 1) fail('A jutalom azoké, akik a héten legalább egy kört játszottak (min. 10 coin tét).');
      if (g.claimed) fail('Ezt a jutalmat már felvetted.');
      const d2 = cz(); Object.assign(d, d2);
      c.goalClaims.push({ uid: me, week: wk, at: Date.now() });
      const b = credit(me, GOAL_REWARD, 'goal');
      if (!c.feed.some(f => f.kind === 'goal' && t(f.created_at) >= week0())) post('goal', null, { target: g.target });
      return done({ balance: b, reward: GOAL_REWARD, boost_until: iso(Date.now() + 864e5) });
    }
    // ------------------------------------------------ heti verseny
    case 'cm_tourney': {
      const board = off => {
        const by = {};
        gameRounds(week0(off), week0(off + 1)).forEach(r => { const o = by[r.uid] ||= { net: 0, rounds: 0 }; o.net += r.payout - r.bet; o.rounds++; });
        return Object.entries(by).filter(([u, o]) => o.rounds >= 10 && !hidden(u)).sort((p, q) => q[1].net - p[1].net || q[1].rounds - p[1].rounds)
          .map(([u, o], i) => ({ ...user(u), ...o, place: i + 1, uid: u }));
      };
      const now = board(0), last = board(-1), meRow = now.find(r => r.uid === me);
      return done({ prizes: PRIZES, ends_at: iso(week0(1)), min_rounds: 10, top: now.slice(0, 10),
        me: meRow ? { net: meRow.net, rounds: meRow.rounds, place: meRow.place } : null,
        my_rounds: gameRounds(week0()).filter(r => r.uid === me).length,
        last: last.slice(0, 3).map(r => ({ ...r, claimed: c.tour.some(q => q.uid === r.uid && q.week === String(week0(-1))) })),
        wins: c.tour.filter(q => q.uid === me && q.place === 1).length });
    }
    case 'cm_tourney_claim': {
      const tr = cmRpc('cm_tourney', {}, arguments[2]), mine = tr.last.find(r => r.id === me);
      if (!mine) fail('A múlt heti versenyen nem voltál dobogós.');
      if (mine.claimed) fail('Ezt a díjat már felvetted.');
      Object.assign(d, cz());
      const amt = PRIZES[mine.place - 1];
      c.tour.push({ uid: me, week: String(week0(-1)), place: mine.place, reward: amt });
      const b = credit(me, amt, 'tourney'); post('tourney', me, { place: mine.place, reward: amt });
      return done({ balance: b, reward: amt, place: mine.place });
    }
    // ------------------------------------------------ szavazás
    case 'cm_poll_create': {
      const q = String(a.p_question || '').trim();
      if (q.length < 3 || q.length > 200) fail('A kérdés 3–200 karakter legyen.');
      const opts = (a.p_options || []).map(o => String(o).trim().slice(0, 80)).filter(Boolean);
      if (opts.length < 2 || opts.length > 6) fail('Legalább 2, legfeljebb 6 válaszlehetőség kell.');
      if (c.polls.filter(p => p.author === me && Date.now() - t(p.created_at) < 864e5).length >= 10) fail('Ma már elég szavazást indítottál (napi 10).');
      const p = { id: c.seq++, author: me, question: q, options: opts, created_at: iso(), closes_at: iso(Date.now() + 3 * 864e5) };
      c.polls.push(p); return done(p.id);
    }
    case 'cm_poll_get': {
      const p = c.polls.find(o => o.id === Number(a.p_id)); if (!p) return null;
      const vs = c.votes.filter(v => v.poll === p.id), voters = {};
      vs.forEach(v => (voters[v.choice] ||= []).push(pname(v.uid)));
      return done({ id: p.id, question: p.question, options: p.options, author: user(p.author), closed: t(p.closes_at) < Date.now(), closes_at: p.closes_at,
        counts: p.options.map((_, i) => vs.filter(v => v.choice === i).length), voters, total: vs.length, mine: vs.find(v => v.uid === me)?.choice ?? null });
    }
    case 'cm_poll_vote': {
      const p = c.polls.find(o => o.id === Number(a.p_id)) || fail('Ez a szavazás már nem létezik.');
      if (t(p.closes_at) < Date.now()) fail('Ez a szavazás már lezárult.');
      if (!(a.p_choice >= 0 && a.p_choice < p.options.length)) fail('Érvénytelen válasz.');
      c.votes = c.votes.filter(v => !(v.poll === p.id && v.uid === me)); c.votes.push({ poll: p.id, uid: me, choice: a.p_choice });
      return cmRpc('cm_poll_get', { p_id: p.id }, arguments[2]);
    }
    // ------------------------------------------------ köszi
    case 'cm_kudos_give': {
      const to = a.p_to, day = today();
      if (to === me) fail('Magadnak nem adhatsz köszit. 😄');
      if (!user(to)) fail('Ez a felhasználó nem létezik.');
      if (c.kudos.some(k => k.giver === me && k.receiver === to && k.day === day)) fail('Ma már adtál neki köszit.');
      const used = c.kudos.filter(k => k.giver === me && k.day === day).length;
      if (used >= 3) fail('Ma már kiosztottad mind a 3 köszit. Holnap újra lehet.');
      c.kudos.push({ giver: me, receiver: to, day, created_at: iso() });
      notify?.(db, to, 'kudos', 'apex', `🙏 ${pname(me)} köszit küldött neked`, 'Valaki értékeli, amit csinálsz.', 'cm:kudos', me);
      post('kudos', me, { to: user(to) });
      return done({ total: c.kudos.filter(k => k.receiver === to).length, left: 2 - used });
    }
    // ------------------------------------------------ születésnap
    case 'cm_bday_set': {
      if (a.p_month == null || a.p_day == null) { delete c.bday[me]; return done({ birthday: null }); }
      const dt = new Date(2000, a.p_month - 1, a.p_day);
      if (dt.getMonth() !== a.p_month - 1 || dt.getDate() !== a.p_day) fail('Érvénytelen dátum.');
      const v = `${pad(a.p_month)}-${pad(a.p_day)}`;
      if (c.bday[me] && c.bday[me] !== v && c.bdayClaims.some(b => b.uid === me && b.year === new Date().getFullYear()))
        fail('Idén már megkaptad a születésnapi ajándékot, ezért idén már nem módosíthatod a dátumot.');
      c.bday[me] = v; return done({ birthday: v, today: v === mmdd() });
    }
    case 'cm_bday': {
      const y = new Date().getFullYear(), now = new Date(); now.setHours(0, 0, 0, 0);
      const next = v => { const [m, dd] = v.split('-').map(Number); let n = new Date(y, m - 1, dd); if (n <= now) n = new Date(y + 1, m - 1, dd); return n; };
      return done({ birthday: c.bday[me] || null, today: !!isBday(me), gift: BDAY_GIFT,
        claimable: !!isBday(me) && !c.bdayClaims.some(b => b.uid === me && b.year === y),
        celebrants: Object.keys(c.bday).filter(isBday).map(user).filter(Boolean),
        upcoming: Object.entries(c.bday).filter(([u, v]) => v !== mmdd() && next(v) - now <= 30 * 864e5).sort((p, q) => next(p[1]) - next(q[1])).map(([u, v]) => ({ ...user(u), date: v })).filter(o => o.id) });
    }
    case 'cm_bday_claim': {
      const y = new Date().getFullYear();
      if (!isBday(me)) fail('Ma nem a születésnapod van.');
      if (c.bdayClaims.some(b => b.uid === me && b.year === y)) fail('Az idei ajándékot már megkaptad.');
      c.bdayClaims.push({ uid: me, year: y }); const b = credit(me, BDAY_GIFT, 'bday'); post('bday', me);
      return done({ balance: b, gift: BDAY_GIFT });
    }
    // ------------------------------------------------ csapatok
    case 'cm_team_list': {
      const wr = gameRounds(week0());
      return done({ mine: c.members[me]?.team ?? null, cost: TEAM_COST, max: TEAM_MAX, ends_at: iso(week0(1)),
        teams: c.teams.map(tm => {
          const ms = Object.entries(c.members).filter(([, m]) => m.team === tm.id).sort((p, q) => p[1].at - q[1].at).map(([u]) => u);
          return { ...tm, members: ms.map(u => ({ ...user(u), rounds: wr.filter(r => r.uid === u && r.bet >= 10).length })),
            score: wr.filter(r => ms.includes(r.uid) && r.bet >= 10).length, net: wr.filter(r => ms.includes(r.uid)).reduce((s, r) => s + r.payout - r.bet, 0) };
        }).sort((p, q) => q.score - p.score || p.name.localeCompare(q.name)) });
    }
    case 'cm_team_create': {
      const n = String(a.p_name || '').trim();
      if (n.length < 3 || n.length > 24) fail('A csapat neve 3–24 karakter legyen.');
      if (c.members[me]) fail('Már tagja vagy egy csapatnak. Előbb lépj ki belőle.');
      if (c.teams.some(tm => tm.name.toLowerCase() === n.toLowerCase())) fail('Ilyen nevű csapat már van.');
      const b = charge(TEAM_COST, 'team');
      const tm = { id: c.seq++, name: n, emoji: String(a.p_emoji || '').trim().slice(0, 4) || '⚑', color: /^#[0-9a-f]{6}$/i.test(a.p_color) ? a.p_color : '#2f855a', owner: me };
      c.teams.push(tm); c.members[me] = { team: tm.id, at: Date.now() }; post('team', me, { name: n, emoji: tm.emoji });
      return done({ id: tm.id, balance: b });
    }
    case 'cm_team_join': {
      const tm = c.teams.find(o => o.id === Number(a.p_team)) || fail('Ez a csapat már nem létezik.');
      if (c.members[me]) fail('Már tagja vagy egy csapatnak. Előbb lépj ki belőle.');
      if (Object.values(c.members).filter(m => m.team === tm.id).length >= TEAM_MAX) fail(`Ez a csapat megtelt (max. ${TEAM_MAX} fő).`);
      c.members[me] = { team: tm.id, at: Date.now() };
      c.tmsgs.push({ id: c.seq++, team: tm.id, uid: null, content: `👋 ${pname(me)} csatlakozott a csapathoz.`, created_at: iso() });
      return done({ ok: true });
    }
    case 'cm_team_leave': {
      const m = c.members[me]; if (!m) return { ok: true };
      delete c.members[me];
      const rest = Object.entries(c.members).filter(([, v]) => v.team === m.team).sort((p, q) => p[1].at - q[1].at);
      if (!rest.length) c.teams = c.teams.filter(tm => tm.id !== m.team);
      else { const tm = c.teams.find(o => o.id === m.team); if (tm.owner === me) tm.owner = rest[0][0]; c.tmsgs.push({ id: c.seq++, team: m.team, uid: null, content: `🚪 ${pname(me)} kilépett a csapatból.`, created_at: iso() }); }
      return done({ ok: true });
    }
    case 'cm_team_msgs': {
      const m = c.members[me]; if (!m) return [];
      return done(c.tmsgs.filter(o => o.team === m.team && o.id > (a.p_after || 0)).slice(-60).map(o => ({ id: o.id, content: o.content, created_at: o.created_at, user: o.uid ? user(o.uid) : null })));
    }
    case 'cm_team_send': {
      const m = c.members[me] || fail('Nem vagy csapattag.'), txt = String(a.p_text || '').trim();
      if (!txt) return null;
      c.tmsgs.push({ id: c.seq++, team: m.team, uid: me, content: txt.slice(0, 500), created_at: iso() });
      // a demóban a csapattársak néha visszaírnak
      const mates = Object.entries(c.members).filter(([u, v]) => v.team === m.team && u !== me).map(([u]) => u);
      if (mates.length && Math.random() < .7) c.tmsgs.push({ id: c.seq++, team: m.team, uid: mates[0], content: ['Hajrá, csapat! 💪', 'Ma megverjük őket!', 'Most pörgetek egy kört.', '👍'][Math.floor(Math.random() * 4)], created_at: iso(Date.now() + 1500) });
      return done({ ok: true });
    }
    // ------------------------------------------------ vendégkönyv
    case 'cm_gb_list': return done(c.gb.filter(g => g.owner === a.p_owner).sort((p, q) => q.id - p.id).slice(0, 60)
      .map(g => ({ id: g.id, content: g.content, created_at: g.created_at, author: user(g.author), can_delete: g.author === me || g.owner === me || isAdmin(db) })));
    case 'cm_gb_post': {
      const txt = String(a.p_text || '').trim();
      if (!txt) fail('Írj valamit. 🙂');
      if (txt.length > 300) fail('Legfeljebb 300 karakter fér bele.');
      if (!user(a.p_owner)) fail('Ez a felhasználó nem létezik.');
      if (c.gb.filter(g => g.author === me && Date.now() - t(g.created_at) < 36e5).length >= 10) fail('Óránként legfeljebb 10 bejegyzést írhatsz.');
      c.gb.push({ id: c.seq++, owner: a.p_owner, author: me, content: txt, created_at: iso() });
      if (a.p_owner !== me) notify?.(db, a.p_owner, 'guestbook', 'apex', `📖 ${pname(me)} írt a vendégkönyvedbe`, txt.slice(0, 140), 'gb:' + a.p_owner, me);
      return cmRpc('cm_gb_list', { p_owner: a.p_owner }, arguments[2]);
    }
    case 'cm_gb_delete': {
      const g = c.gb.find(o => o.id === Number(a.p_id)); if (!g) return null;
      if (!(g.author === me || g.owner === me || isAdmin(db))) fail('Ezt a bejegyzést nem törölheted.');
      c.gb = c.gb.filter(o => o !== g);
      return cmRpc('cm_gb_list', { p_owner: g.owner }, arguments[2]);
    }
    // ------------------------------------------------ jackpot
    case 'cm_jackpot': return done({ amount: c.jp.amount, hits: c.jp.hits, last_amount: c.jp.last_amount ?? null, last_game: c.jp.last_game ?? null,
      last_at: c.jp.last_at ?? null, last_user: c.jp.last_user ? user(c.jp.last_user) : null, mine: c.jp.last_user === me });
    // ------------------------------------------------ ritka tárgyak, aukció, hírességek fala
    case 'cm_rare_shop': return done(RARE.map(r => ({ ...r, owned: c.rare.some(o => o.uid === me && o.item === r.id), owners: c.rare.filter(o => o.item === r.id).length })));
    case 'cm_rare_buy': {
      const r = RARE.find(o => o.id === a.p_item) || fail('Nincs ilyen tárgy.');
      if (r.p == null) fail('Ez a tárgy csak aukción szerezhető meg.');
      if (c.rare.some(o => o.uid === me && o.item === r.id)) fail('Ez már a tiéd.');
      const b = charge(r.p, 'rare'); c.rare.push({ uid: me, item: r.id, how: 'shop', at: Date.now() }); post('rare', me, { item: r.id, price: r.p });
      return done({ balance: b, item: r });
    }
    case 'cm_auction': case 'cm_auction_bid': {
      // lejárt aukciók lezárása, az e heti létrehozása
      for (const au of c.auctions.filter(o => !o.settled && t(o.ends_at) <= Date.now())) {
        if (au.top_user) { if (!c.rare.some(o => o.uid === au.top_user && o.item === au.item)) c.rare.push({ uid: au.top_user, item: au.item, how: 'auction', at: Date.now() }); post('auction', au.top_user, { item: au.item, price: au.top_bid }); }
        au.settled = true;
      }
      let au = c.auctions.find(o => o.week === wk);
      if (!au) {
        const xs = RARE.filter(r => r.p == null), n = Math.round((week0() - new Date(2026, 0, 5).getTime()) / 6048e5);
        au = { id: c.seq++, item: xs[((n % xs.length) + xs.length) % xs.length].id, week: wk, ends_at: iso(week0(1) - 4 * 36e5), top_bid: 0, top_user: null, bids: 0, settled: false };
        // a demóban egy kolléga már licitált
        const bot = db.users.find(u => !u.pw && u.id !== me); if (bot) Object.assign(au, { top_bid: 24000, top_user: bot.id, bids: 1 });
        c.auctions.push(au);
      }
      const need = () => Math.max(AUCTION_MIN, au.top_bid + Math.max(1000, Math.ceil(au.top_bid * .05)));
      let bal;
      if (fn === 'cm_auction_bid') {
        if (t(au.ends_at) <= Date.now()) fail('Ez az aukció már lezárult.');
        const amt = Number(a.p_amount);
        if (!(amt >= need())) fail(`A licit legalább ${fmt(need())} coin legyen.`);
        if (au.top_user === me) bal = charge(amt - au.top_bid, 'auction');
        else {
          bal = charge(amt, 'auction');
          if (au.top_user) { credit(au.top_user, au.top_bid, 'auction_back'); notify?.(db, au.top_user, 'coins', 'casino', '🔨 Túllicitáltak az aukción', `${pname(me)} többet ajánlott. A licitedet visszakaptad.`, 'casino', me); }
        }
        Object.assign(au, { top_bid: amt, top_user: me, bids: au.bids + 1, ends_at: iso(Math.max(t(au.ends_at), Date.now() + 3e5)) });
      }
      const item = id => RARE.find(r => r.id === id);
      return done({ id: au.id, item: item(au.item), ends_at: au.ends_at, open: t(au.ends_at) > Date.now(), top_bid: au.top_bid, bids: au.bids, top_user: au.top_user ? user(au.top_user) : null,
        mine: au.top_user === me, min_next: need(), now: iso(), ...(bal != null ? { balance: bal } : {}),
        history: c.auctions.filter(o => o.settled && o.top_user).sort((p, q) => q.week - p.week).slice(0, 6).map(o => ({ item: item(o.item), price: o.top_bid, user: user(o.top_user), week: o.week })) });
    }
    case 'cm_fame': return done({ min: FAME_MIN, items: c.fame.filter(f => t(f.expires_at) > Date.now()).sort((p, q) => q.amount - p.amount || q.id - p.id).slice(0, 24).map(f => ({ ...f, user: user(f.uid) })) });
    case 'cm_fame_post': {
      const txt = String(a.p_text || '').trim(), amt = Number(a.p_amount);
      if (txt.length < 2 || txt.length > 120) fail('Az üzenet 2–120 karakter legyen.');
      if (!(amt >= FAME_MIN)) fail(`A Hírességek falára legalább ${fmt(FAME_MIN)} coinért kerülhetsz fel.`);
      if (c.fame.filter(f => f.uid === me && t(f.expires_at) > Date.now()).length >= 3) fail('Egyszerre legfeljebb 3 üzeneted lehet a falon.');
      const b = charge(amt, 'fame'); czSave(d);
      c.fame.push({ id: c.seq++, uid: me, content: txt, amount: amt, created_at: iso(), expires_at: iso(Date.now() + 7 * 864e5) }); post('fame', me, { amount: amt, text: txt });
      return { ...cmRpc('cm_fame', {}, arguments[2]), balance: b };
    }
    // ------------------------------------------------ statisztika
    case 'cm_stats': {
      const rs = d.rounds.filter(r => r.uid === me && GAMES.has(r.game)).sort((p, q) => t(p.created_at) - t(q.created_at)), dd = r => r.payout - r.bet;
      const by = {}; rs.forEach(r => { const o = by[r.game] ||= { game: r.game, rounds: 0, wins: 0, net: 0, wagered: 0, best: 0 }; o.rounds++; o.wins += dd(r) > 0; o.net += dd(r); o.wagered += r.bet; o.best = Math.max(o.best, dd(r)); });
      const best = rs.filter(r => dd(r) > 0).sort((p, q) => dd(q) - dd(p))[0], worst = rs.filter(r => dd(r) < 0).sort((p, q) => dd(p) - dd(q))[0];
      const days = [], hours = Array(24).fill(0); let streak = 0, cur = 0;
      for (let i = 29; i >= 0; i--) { const x0 = new Date(); x0.setHours(0, 0, 0, 0); x0.setDate(x0.getDate() - i); const x1 = x0.getTime() + 864e5; const dr = rs.filter(r => t(r.created_at) >= x0.getTime() && t(r.created_at) < x1); days.push({ day: `${x0.getFullYear()}-${pad(x0.getMonth() + 1)}-${pad(x0.getDate())}`, net: dr.reduce((s, r) => s + dd(r), 0), rounds: dr.length }); }
      rs.forEach(r => { hours[new Date(r.created_at).getHours()]++; cur = dd(r) > 0 ? cur + 1 : 0; streak = Math.max(streak, cur); });
      const games = Object.values(by).sort((p, q) => q.rounds - p.rounds);
      return done({ rounds: rs.length, wins: rs.filter(r => dd(r) > 0).length, wagered: rs.reduce((s, r) => s + r.bet, 0), net: rs.reduce((s, r) => s + dd(r), 0),
        best: best ? { profit: dd(best), game: best.game, bet: best.bet, payout: best.payout, at: best.created_at } : null,
        worst: worst ? { loss: -dd(worst), game: worst.game, at: worst.created_at } : null,
        best_mult: rs.reduce((m, r) => Math.max(m, r.bet ? Math.round(r.payout / r.bet * 100) / 100 : 0), 0), fav: games[0]?.game || null, games, days, hours, streak,
        jackpots: d.rounds.filter(r => r.uid === me && r.game === 'jackpot').length,
        sinks: d.rounds.filter(r => r.uid === me && ['rare', 'auction', 'fame', 'team'].includes(r.game)).reduce((s, r) => s + r.bet, 0) });
    }
    // ------------------------------------------------ profilkártya
    case 'cm_card': {
      const u = a.p_user; if (!user(u)) return null;
      const m = c.members[u], tm = m && c.teams.find(o => o.id === m.team);
      const ach = Object.entries(d.qc || {}).filter(([k]) => k.startsWith(u + '|a_')).sort((p, q) => q[1] - p[1]).map(([k]) => k.split('|')[1]);
      return done({ kudos: c.kudos.filter(k => k.receiver === u).length, kudos_week: c.kudos.filter(k => k.receiver === u && t(k.created_at) >= week0()).length,
        gave_today: c.kudos.some(k => k.giver === me && k.receiver === u && k.day === today()), my_left: 3 - c.kudos.filter(k => k.giver === me && k.day === today()).length,
        birthday: c.bday[u] || null, bday_today: !!isBday(u), team: tm ? { id: tm.id, name: tm.name, emoji: tm.emoji, color: tm.color } : null,
        rare: c.rare.filter(o => o.uid === u).sort((p, q) => p.at - q.at).map(o => o.item), ach,
        tourney_wins: c.tour.filter(q => q.uid === u && q.place === 1).length, tourney_podium: c.tour.filter(q => q.uid === u).length,
        jackpots: d.rounds.filter(r => r.uid === u && r.game === 'jackpot').length, gb: c.gb.filter(g => g.owner === u).length });
    }
    // ------------------------------------------------ hírfolyam
    case 'cm_feed_list': {
      const wk7 = Date.now() - 7 * 864e5, items = [
        ...c.feed.filter(f => t(f.created_at) > Date.now() - 14 * 864e5 && (!f.user_id || !hidden(f.user_id))).map(f => ({ kind: f.kind, at: f.created_at, user: f.user_id ? user(f.user_id) : null, data: f.data })),
        ...d.rounds.filter(r => GAMES.has(r.game) && t(r.created_at) > wk7 && r.bet >= 10 && (r.payout - r.bet >= 25000 || r.payout >= r.bet * 25) && !hidden(r.uid))
          .map(r => ({ kind: 'bigwin', at: r.created_at, user: user(r.uid), data: { game: r.game, profit: r.payout - r.bet, mult: Math.round(r.payout / r.bet * 100) / 100 } })),
        ...Object.entries(d.qc || {}).filter(([k, v]) => k.split('|')[1].startsWith('a_') && v > wk7).map(([k, v]) => ({ kind: 'ach', at: iso(v), user: user(k.split('|')[0]), data: { qid: k.split('|')[1] } })),
      ].filter(o => o.user || o.kind === 'goal').sort((p, q) => t(q.at) - t(p.at)).slice(0, Math.min(Math.max(a.p_limit || 40, 1), 100));
      return done(items);
    }
    // ------------------------------------------------ közös blackjack-asztal
    case 'bjt_list': return done([1, 2].map(id => { const s = bjtStep(id); return { id, min_bet: TBL[id].min, max_bet: TBL[id].max, phase: s.phase, players: s.seats.filter(Boolean).map(o => user(o.uid)) }; }));
    case 'bjt_state': return done(view(a.p_table, bjtStep(a.p_table)));
    case 'bjt_bet': {
      const id = a.p_table, s = bjtStep(id), bet = Number(a.p_bet);
      if (s.phase !== 'bet') fail('Most épp megy egy kör. Várd meg a következőt!');
      if (!(a.p_seat >= 0 && a.p_seat <= 4)) fail('Nincs ilyen hely.');
      if (!(bet >= TBL[id].min && bet <= TBL[id].max)) fail(`Ennél az asztalnál a tét ${fmt(TBL[id].min)} és ${fmt(TBL[id].max)} coin között lehet.`);
      if (s.seats.some(o => o?.uid === me)) fail('Már ülsz ennél az asztalnál.');
      if (s.seats[a.p_seat]) fail('Ez a hely foglalt.');
      const w = W(me); if (w.balance < bet) fail('Nincs elég coinod ehhez a téthez.'); w.balance -= bet;
      const first = !s.seats.some(Boolean);
      s.seats[a.p_seat] = { uid: me, bet, cards: [], st: 'wait' };
      // a demóban a kollégák is beülnek
      const bots = db.users.filter(u => !u.pw && u.id !== me && !s.seats.some(o => o?.uid === u.id));
      for (const b of bots.slice(0, 1 + Math.floor(Math.random() * 2))) { const free = s.seats.findIndex(o => !o); if (free < 0) break; s.seats[free] = { uid: b.id, bet: TBL[id].min * [1, 5, 10][Math.floor(Math.random() * 3)], cards: [], st: 'wait', bot: true }; }
      if (first || !s.deadline) s.deadline = Date.now() + 12000;
      return done(view(id, s));
    }
    case 'bjt_cancel': {
      const s = bjtStep(a.p_table);
      if (s.phase !== 'bet') fail('Az osztás után már nem lehet visszavonni.');
      s.seats = s.seats.map(o => { if (o?.uid === me) { W(me).balance += o.bet; return null; } return o; });
      if (!s.seats.some(o => o && !o.bot)) s.seats = s.seats.map(o => (o?.bot ? null : o));
      return done(view(a.p_table, s));
    }
    case 'bjt_act': {
      const s = bjtStep(a.p_table);
      if (s.phase !== 'play' || s.seats[s.turn]?.uid !== me) fail('Most nem te jössz.');
      const seat = s.seats[s.turn];
      if (a.p_action === 'hit') { seat.cards.push(s.deck.shift()); const pt = total(seat.cards); if (pt > 21) seat.st = 'bust'; else if (pt === 21) seat.st = 'stand'; }
      else if (a.p_action === 'stand') seat.st = 'stand';
      else if (a.p_action === 'double') {
        if (seat.cards.length !== 2) fail('Duplázni csak az első két lapnál lehet.');
        const w = W(me); if (w.balance < seat.bet) fail('Nincs elég coinod ehhez a téthez.'); w.balance -= seat.bet;
        seat.cards.push(s.deck.shift()); seat.bet *= 2; seat.dbl = true; seat.st = total(seat.cards) > 21 ? 'bust' : 'stand';
      } else fail('Ismeretlen lépés.');
      if (seat.st !== 'play') advanceTurn(s, s.turn); else s.deadline = Date.now() + 20000;
      return done(view(a.p_table, bjtStep(a.p_table)));
    }
  }
  return undefined;

  // ---- blackjack segédek
  function total(cards) { let tt = 0, ac = 0; for (const cd of cards) { const v = cd % 13; if (v === 0) { ac++; tt += 11; } else tt += v >= 9 ? 10 : v + 1; } while (tt > 21 && ac) { tt -= 10; ac--; } return tt; }
  function advanceTurn(s, from) {
    const nb = s.seats.findIndex((o, i) => i > from && o && o.st === 'play');
    if (nb < 0) { s.phase = 'dealer'; s.turn = -1; } else { s.turn = nb; s.deadline = Date.now() + 20000; }
  }
  function bjtStep(id) {
    c.bjt ||= {};
    const s = c.bjt[id] ||= { phase: 'bet', seats: [null, null, null, null, null], dealer: [], deck: [], round: 0 };
    for (let g = 0; g < 14; g++) {
      if (s.phase === 'bet') {
        if (!s.seats.some(Boolean) || s.deadline > Date.now()) break;
        s.deck = Array.from({ length: 104 }, (_, i) => i % 52).sort(() => Math.random() - .5);
        s.seats.forEach(o => { if (o) { o.cards = [s.deck.shift(), s.deck.shift()]; o.st = total(o.cards) === 21 ? 'bj' : 'play'; } });
        s.dealer = [s.deck.shift(), s.deck.shift()]; s.round++;
        if (total(s.dealer) === 21) { s.phase = 'dealer'; s.turn = -1; } else advanceTurn(s, -1), s.phase = s.turn < 0 ? 'dealer' : 'play';
      } else if (s.phase === 'play') {
        const seat = s.seats[s.turn];
        if (seat?.bot) { while (total(seat.cards) < 16) seat.cards.push(s.deck.shift()); seat.st = total(seat.cards) > 21 ? 'bust' : 'stand'; advanceTurn(s, s.turn); continue; }
        if (s.deadline > Date.now()) break;
        seat.st = 'stand'; advanceTurn(s, s.turn);
      } else if (s.phase === 'dealer') {
        if (s.seats.some(o => o?.st === 'stand')) while (total(s.dealer) < 17) s.dealer.push(s.deck.shift());
        const dt = total(s.dealer), dbj = dt === 21 && s.dealer.length === 2;
        s.seats.forEach(o => {
          if (!o) return;
          const pt = total(o.cards); let pay = 0, res = 'lose';
          if (o.st === 'bust') res = 'bust';
          else if (o.st === 'bj') { if (dbj) { pay = o.bet; res = 'push'; } else { pay = Math.floor(o.bet * 2.5); res = 'bj'; } }
          else if (dbj) res = 'lose';
          else if (dt > 21 || pt > dt) { pay = o.bet * 2; res = 'win'; }
          else if (pt === dt) { pay = o.bet; res = 'push'; }
          Object.assign(o, { pay, res, st: 'done' });
          if (!o.bot) { const w = W(o.uid); w.balance += pay; w.won_total = (w.won_total || 0) + Math.max(0, pay - o.bet); }
          d.rounds.unshift({ uid: o.uid, game: 'bjtable', bet: o.bet, payout: pay, created_at: iso() });
          if (!o.bot) jackpotRound(o.uid, 'bjtable', o.bet);
        });
        s.phase = 'done'; s.turn = -1; s.deadline = Date.now() + 7000;
      } else if (s.phase === 'done') {
        if (s.deadline > Date.now()) break;
        c.bjt[id] = { phase: 'bet', seats: [null, null, null, null, null], dealer: [], deck: [], round: s.round, last: s.seats.map(o => (o && !o.bot ? { uid: o.uid, bet: o.bet } : null)) };
        return c.bjt[id];
      } else break;
    }
    return s;
  }
  function view(id, s) {
    const hide = ['bet', 'play'].includes(s.phase) && s.dealer.length >= 2;
    return { phase: s.phase, round: s.round, turn: s.turn ?? -1, deadline: s.deadline ?? null, last: s.last ?? null, table: id, min_bet: TBL[id].min, max_bet: TBL[id].max,
      now: Date.now(), me, balance: W(me).balance,
      seats: s.seats.map(o => (o ? { ...o, user: user(o.uid), total: total(o.cards) } : null)),
      dealer: hide ? [s.dealer[0], -1] : s.dealer, dealer_total: hide || !s.dealer.length ? null : total(s.dealer) };
  }
  function jackpotRound(uid, game, bet) {
    if (bet < 10) return;
    c.jp.amount += Math.max(1, Math.floor(bet / 100));
    if (Math.random() < Math.min(bet / 2e7, .002)) {
      const pot = c.jp.amount;
      Object.assign(c.jp, { amount: JP_SEED, last_user: uid, last_amount: pot, last_game: game, last_at: iso(), hits: c.jp.hits + 1 });
      credit(uid, pot, 'jackpot'); post('jackpot', uid, { amount: pot, game });
    }
  }
}
const TBL = { 1: { min: 10, max: 50000 }, 2: { min: 1000, max: 1000000 } };

// a kaszinó-demó új köreit a jackpotba számolja (a demo-ext afterCasino hívja)
export function cmAfterRounds({ db, x, cz, czSave }) {
  const c = x.cm ||= {}; c.jp ||= { amount: JP_SEED, hits: 0 }; c.feed ||= [];
  const d = cz(); if (!d.rounds?.length) return;
  const seen = c.jpSeen || d.rounds[0].created_at;
  const fresh = d.rounds.filter(r => r.created_at > seen && GAMES.has(r.game) && r.game !== 'bjtable' && r.bet >= 10);
  c.jpSeen = d.rounds[0].created_at;
  let changed = false;
  for (const r of fresh) {
    c.jp.amount += Math.max(1, Math.floor(r.bet / 100));
    // a demóban a kipróbálhatóság kedvéért nagyobb az esély (élesben: tét / 20 000 000)
    if (Math.random() < Math.min(r.bet / 2e6, .01)) {
      const pot = c.jp.amount;
      Object.assign(c.jp, { amount: JP_SEED, last_user: r.uid, last_amount: pot, last_game: r.game, last_at: new Date().toISOString(), hits: c.jp.hits + 1 });
      const w = d.w[r.uid]; if (w) w.balance += pot;
      d.rounds.unshift({ uid: r.uid, game: 'jackpot', bet: 0, payout: pot, created_at: new Date().toISOString() });
      c.feed.unshift({ kind: 'jackpot', user_id: r.uid, data: { amount: pot, game: r.game }, created_at: new Date().toISOString() });
      changed = true;
    }
  }
  if (changed) czSave(d);
}
