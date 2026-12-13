// =====================================================================
//  Leltár, csere, Upgrader, ajándékdoboz — DEMÓ megfelelő
//  (031_inventory_trade_upgrader.sql). Csak helyi teszteléshez fut,
//  élesben minden az adatbázisban dől el. A demó-kollégák (jelszó
//  nélküli felhasználók) maguktól ajánlanak és elfogadnak a cserében.
// =====================================================================
import { CASES } from './avatar3d/arsenal.js';
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const fail = m => { throw new Error(m); };
const now = () => new Date().toISOString();
const H20 = 20 * 3600e3;

export function invRpc(fn, a, { db, x, me, cz, czSave, AV3D, isAdmin }) {
  x.inv ||= []; x.invSeq ||= 1; x.upg ||= {}; x.trades ||= []; x.tradeSeq ||= 1; x.upgRolls ||= []; x.battles ||= []; x.battleSeq ||= 1; x.flips ||= []; x.flipSeq ||= 1;
  const d = cz(); d.w ||= {};
  const wal = uid => d.w[uid] ||= { balance: 1000, streak: 0, won_total: 0 };
  const item = id => AV3D.find(i => i.id === id);
  const view = r => { const t = item(r.item_id); return t && { id: r.id, item: r.item_id, name: t.name, slot: t.slot, rarity: t.rarity, value: t.price, tradable: !t.owner_only, origin: r.origin }; };
  const give = (uid, item_id, origin) => { const r = { id: x.invSeq++, user_id: uid, item_id, origin, created_at: now() }; x.inv.push(r); return r; };
  const st = uid => x.upg[uid] ||= { pity: 0, gift_at: null, rolls: 0, wins: 0, best: 0 };
  const name = uid => { const u = db.users.find(q => q.id === uid); return u ? (u.display_name || u.username) : '?'; };
  const inTrade = (uid, ids) => x.trades.some(t => t.status === 'open' && ((t.a === uid && t.a_items.some(i => ids.includes(i))) || (t.b === uid && t.b_items.some(i => ids.includes(i)))));
  const fix = uid => {
    const u = db.users.find(q => q.id === uid); if (!u?.av3d) return;
    for (const s of ['hat', 'face', 'neck', 'back', 'hand', 'feet', 'aura', 'pet', 'knife', 'pistol', 'awp']) {
      const v = u.av3d[s]; if (!v) continue; const t = item(`${s}:${v}`);
      if (t && t.price > 0 && !t.owner_only && !x.inv.some(r => r.user_id === uid && r.item_id === t.id)) u.av3d[s] = null;
    }
  };
  const isBot = uid => { const u = db.users.find(q => q.id === uid); return u && !u.pw; };
  const tview = t => ({ id: t.id, a: t.a, b: t.b, ver: t.ver, status: t.status, a_name: name(t.a), b_name: name(t.b), a_coins: t.a_coins, b_coins: t.b_coins, a_ok: t.a_ok, b_ok: t.b_ok,
    a_items: t.a_items.map(i => view(x.inv.find(r => r.id === i) || { id: i, item_id: '?' })).filter(Boolean), b_items: t.b_items.map(i => view(x.inv.find(r => r.id === i) || { id: i, item_id: '?' })).filter(Boolean), updated_at: t.updated_at });
  const seedBot = uid => { if (x.inv.some(r => r.user_id === uid)) return; ['hat:santa', 'neck:scarf', 'emote:wave', 'aura:snow', 'hat:elf'].forEach(i => give(uid, i, 'gift')); wal(uid).balance = Math.max(wal(uid).balance, 60000); };
  // a demó-kolléga „gondolkodik", aztán ajánl valamit, és elfogad, ha te is
  const botAct = t => {
    const bot = t.a === me ? t.b : t.a; if (!isBot(bot) || t.status !== 'open') return;
    const side = t.a === bot ? 'a' : 'b';
    if (!t.botOffered && Date.now() - Date.parse(t.created_at) > 1800) {
      seedBot(bot); const mine = x.inv.filter(r => r.user_id === bot && !item(r.item_id)?.owner_only);
      t[side + '_items'] = mine.slice(0, 1 + Math.floor(rand() * 2)).map(r => r.id); t[side + '_coins'] = 2500; t.a_ok = t.b_ok = false; t.ver++; t.botOffered = true; t.updated_at = now();
    }
    const other = side === 'a' ? 'b' : 'a';
    if (t.botOffered && t[other + '_ok'] && !t[side + '_ok']) { t[side + '_ok'] = true; exec(t); }
  };
  const exec = t => {
    if (!(t.a_ok && t.b_ok)) return;
    if (!t.a_coins && !t.b_coins && !t.a_items.length && !t.b_items.length) fail('Üres cserét nem lehet elfogadni.');
    const wa = wal(t.a), wb = wal(t.b);
    if (wa.balance < t.a_coins) fail(`${name(t.a)} nem rendelkezik a felajánlott coinnal.`);
    if (wb.balance < t.b_coins) fail(`${name(t.b)} nem rendelkezik a felajánlott coinnal.`);
    if (!t.a_items.every(i => x.inv.some(r => r.id === i && r.user_id === t.a)) || !t.b_items.every(i => x.inv.some(r => r.id === i && r.user_id === t.b))) fail('Egy felajánlott tárgy már nincs meg — a csere megszakadt.');
    wa.balance += t.b_coins - t.a_coins; wb.balance += t.a_coins - t.b_coins;
    x.inv.forEach(r => { if (t.a_items.includes(r.id)) { r.user_id = t.b; r.origin = 'trade'; } else if (t.b_items.includes(r.id)) { r.user_id = t.a; r.origin = 'trade'; } });
    t.status = 'done'; t.updated_at = now(); fix(t.a); fix(t.b);
  };
  const out = v => { czSave(d); return structuredClone(v); };


  // ---------------------------------------------------------------- ládák, Case Battle, Coinflip (032)
  const rigMode = () => JSON.parse(localStorage.getItem('apex-casino-demo') || '{}').rig?.[me] || null;
  const brief = id => { const t = item(id); return t && { item: t.id, name: t.name, slot: t.slot, rarity: t.rarity, value: t.price }; };
  const caseRoll = cid => { const c = CASES.find(q => q.id === cid); const tot = c.items.reduce((s, [, w]) => s + w, 0); let r = rand() * tot; for (const [i, w] of c.items) { if ((r -= w) < 0) return i; } return c.items[0][0]; };
  const escrow = (uid, ids) => {
    ids = ids || []; if (ids.length > 10) fail('Legfeljebb 10 tárgyat tehetsz fel.');
    if (new Set(ids).size !== ids.length) fail('Egy tárgyat csak egyszer tehetsz fel.');
    const rows = x.inv.filter(r => ids.includes(r.id) && r.user_id === uid && !item(r.item_id)?.owner_only);
    if (rows.length !== ids.length) fail('Valamelyik tárgy nincs meg neked (vagy nem tehető fel).');
    if (inTrade(uid, ids)) fail('Valamelyik tárgy épp egy cserében szerepel.');
    x.inv = x.inv.filter(r => !ids.includes(r.id)); fix(uid);
    return { item_ids: rows.map(r => r.item_id), total: rows.reduce((s, r) => s + item(r.item_id).price, 0) };
  };
  const bview = b => ({ ...structuredClone(b), now: now(), value: b.cost });
  const fview = f => ({ id: f.id, a: f.a, a_name: name(f.a), a_side: f.a_side, a_coins: f.a_coins, a_value: f.a_value, a_items: f.a_items.map(brief),
    b: f.b, b_name: f.b_bot ? '🎅 A ház' : f.b ? name(f.b) : null, b_bot: f.b_bot, b_coins: f.b_coins, b_value: f.b_value, b_items: f.b_items.map(brief),
    status: f.status, result: f.result, winner: f.winner, win_side: f.status === 'done' ? (f.winner === f.a ? 'a' : 'b') : null, created_at: f.created_at, done_at: f.done_at, now: now() });
  const runBattle = b => {
    const tot = Array(b.slots).fill(0), res = [], all = [];
    for (const cid of b.cases) { const row = []; for (let s = 0; s < b.slots; s++) { const it = caseRoll(cid); row.push(brief(it)); tot[s] += item(it).price; all.push(it); } res.push(row); }
    const best = Math.max(...tot), tied = tot.map((v, i) => v === best ? i : -1).filter(i => i >= 0);
    let win = tied[Math.floor(rand() * tied.length)];
    const rig = rigMode(), mySeat = b.seats.findIndex(q => q.uid === me);
    if (rig === 'win' && mySeat >= 0) win = mySeat; else if (rig === 'lose' && mySeat >= 0 && win === mySeat) win = (mySeat + 1) % b.slots;
    const wuid = b.seats[win].uid;
    if (wuid) all.forEach(i => give(wuid, i, 'battle'));
    d.rounds ||= []; b.seats.forEach((q, i) => { if (q.uid) d.rounds.unshift({ uid: q.uid, game: 'battle', bet: b.cost, payout: i === win ? tot.reduce((p, v) => p + v, 0) : 0, created_at: now() }); });
    Object.assign(b, { status: 'done', results: res, totals: tot, winner: win, started_at: now() });
  };
  const settleFlip = f => {
    let res = rand() < .5 ? 'fej' : 'iras';
    const mySide = me === f.a ? f.a_side : (f.a_side === 'fej' ? 'iras' : 'fej'), rig = rigMode();
    if (rig === 'win') res = mySide; else if (rig === 'lose') res = mySide === 'fej' ? 'iras' : 'fej';
    const win = res === f.a_side ? f.a : f.b;
    if (win) {
      const pot = f.b_bot ? f.a_coins + Math.floor(f.b_value * .95) : f.a_coins + f.b_coins;
      wal(win).balance += pot; [...f.a_items, ...f.b_items].forEach(i => give(win, i, 'coinflip'));
    }
    Object.assign(f, { status: 'done', result: res, winner: win, done_at: now() });
  };
  // a demó-kollégák maguktól beszállnak a csatákba és a feldobásokba (mintha élne a lobbi)
  const botsJoin = () => {
    const pals = db.users.filter(u => !u.pw && u.id !== me).map(u => u.id);
    if (!pals.length) return;
    for (const b of x.battles) if (b.status === 'open' && Date.now() - Date.parse(b.created_at) > 9000 && b.seats.length < b.slots && !b.botTried) {
      b.botTried = true; if (rand() < .6) { const uid = pals.find(p => !b.seats.some(q => q.uid === p)); if (uid) { b.seats.push({ uid, name: name(uid), bot: false }); if (b.seats.length >= b.slots) runBattle(b); } }
    }
    for (const f of x.flips) if (f.status === 'open' && f.a === me && Date.now() - Date.parse(f.created_at) > 12000 && !f.botTried) {
      f.botTried = true; if (rand() < .5) { const uid = pals[Math.floor(rand() * pals.length)]; seedBot(uid); Object.assign(f, { b: uid, b_coins: f.a_value, b_value: f.a_value }); wal(uid).balance -= f.a_value; settleFlip(f); }
    }
  };

  switch (fn) {
    case 'case_list': return out(CASES.map(c => { const tot = c.items.reduce((s, [, w]) => s + w, 0); return { id: c.id, name: c.name, price: c.price, color: c.color, icon: c.icon, items: c.items.map(([i, w]) => ({ ...brief(i), chance: w / tot })).sort((p, q) => q.value - p.value) }; }));
    case 'case_open': {
      const c = CASES.find(q => q.id === a.p_case); if (!c) fail('Nincs ilyen láda.');
      const w = wal(me); if (w.balance < c.price) fail(`Nincs elég coinod. A láda ${c.price} coin.`);
      let pick = null; const rig = rigMode();
      if (rig) { const pool = c.items.filter(([i]) => rig === 'win' ? item(i).price > c.price : item(i).price < c.price); if (pool.length) pick = pool[Math.floor(rand() * pool.length)][0]; }
      pick ||= caseRoll(c.id);
      w.balance -= c.price; const row = give(me, pick, 'case');
      d.rounds ||= []; d.rounds.unshift({ uid: me, game: 'case', bet: c.price, payout: item(pick).price, created_at: now() });
      return out({ balance: w.balance, case: c.id, price: c.price, item: view(row) });
    }
    case 'battle_list': botsJoin(); return out({ open: x.battles.filter(b => b.status === 'open').slice(-40).reverse().map(bview), done: x.battles.filter(b => b.status === 'done').sort((p, q) => Date.parse(q.started_at) - Date.parse(p.started_at)).slice(0, 12).map(bview), now: now() });
    case 'battle_get': { botsJoin(); const b = x.battles.find(q => q.id === a.p_id); if (!b) fail('Nincs ilyen csata.'); return out(bview(b)); }
    case 'battle_create': {
      const cs = a.p_cases || []; if (!cs.length) fail('Válassz legalább egy ládát.'); if (cs.length > 12) fail('Legfeljebb 12 kör lehet.');
      if (!(a.p_slots >= 2 && a.p_slots <= 4)) fail('2–4 játékos lehet egy csatában.');
      if (!cs.every(i => CASES.some(c => c.id === i))) fail('Ismeretlen láda a listában.');
      if (x.battles.filter(b => b.creator === me && b.status === 'open').length >= 3) fail('Egyszerre legfeljebb 3 nyitott csatád lehet.');
      const cost = cs.reduce((s, i) => s + CASES.find(c => c.id === i).price, 0), w = wal(me);
      if (w.balance < cost) fail(`Nincs elég coinod: a belépő ${cost} coin.`);
      w.balance -= cost;
      const b = { id: x.battleSeq++, creator: me, cases: cs, slots: a.p_slots, cost, seats: [{ uid: me, name: name(me), bot: false }], status: 'open', results: null, totals: null, winner: null, created_at: now(), started_at: null };
      x.battles.push(b); return out({ ...bview(b), balance: w.balance });
    }
    case 'battle_join': {
      const b = x.battles.find(q => q.id === a.p_id); if (!b) fail('Nincs ilyen csata.');
      if (b.status !== 'open') fail('Ez a csata már elindult vagy lezárult.'); if (b.seats.some(q => q.uid === me)) fail('Már bent vagy ebben a csatában.');
      const w = wal(me); if (w.balance < b.cost) fail(`Nincs elég coinod: a belépő ${b.cost} coin.`);
      w.balance -= b.cost; b.seats.push({ uid: me, name: name(me), bot: false }); if (b.seats.length >= b.slots) runBattle(b);
      return out({ ...bview(b), balance: w.balance });
    }
    case 'battle_bots': {
      const b = x.battles.find(q => q.id === a.p_id); if (!b) fail('Nincs ilyen csata.');
      if (b.creator !== me) fail('Csak a csata létrehozója hívhat botokat.'); if (b.status !== 'open') fail('Ez a csata már elindult vagy lezárult.');
      const names = ['🎅 Mikulás-bot', '🦌 Rudolf-bot', '🧝 Manó-bot']; let k = 0;
      while (b.seats.length < b.slots) b.seats.push({ uid: null, name: names[k++], bot: true });
      runBattle(b); return out(bview(b));
    }
    case 'battle_cancel': {
      const b = x.battles.find(q => q.id === a.p_id); if (!b) fail('Nincs ilyen csata.');
      if (b.creator !== me) fail('Csak a létrehozó törölheti.'); if (b.status !== 'open') fail('Ez a csata már elindult vagy lezárult.');
      if (b.seats.length > 1) fail('Már beszállt valaki — a csatát nem lehet visszavonni.');
      wal(me).balance += b.cost; b.status = 'cancelled'; return out({ ...bview(b), balance: wal(me).balance });
    }
    case 'cf_list': botsJoin(); return out({ open: x.flips.filter(f => f.status === 'open').sort((p, q) => q.a_value - p.a_value).map(fview), done: x.flips.filter(f => f.status === 'done').sort((p, q) => Date.parse(q.done_at) - Date.parse(p.done_at)).slice(0, 15).map(fview), now: now() });
    case 'cf_get': { botsJoin(); const f = x.flips.find(q => q.id === a.p_id); if (!f) fail('Nincs ilyen pénzfeldobás.'); return out(fview(f)); }
    case 'cf_create': {
      if (!['fej', 'iras'].includes(a.p_side)) fail('Válassz: fej vagy írás.');
      const coins = Math.floor(a.p_coins || 0), w = wal(me); if (coins < 0) fail('Érvénytelen összeg.'); if (coins > w.balance) fail('Nincs elég coinod.');
      if (x.flips.filter(f => f.a === me && f.status === 'open').length >= 3) fail('Egyszerre legfeljebb 3 nyitott pénzfeldobásod lehet.');
      const pre = (a.p_items || []).reduce((s, i) => s + (item(x.inv.find(r => r.id === i && r.user_id === me)?.item_id)?.price || 0), 0);
      if (coins + pre < 100) fail('Legalább 100 coin értéket tegyél fel.');
      const e = escrow(me, a.p_items); w.balance -= coins;
      const f = { id: x.flipSeq++, a: me, a_side: a.p_side, a_coins: coins, a_items: e.item_ids, a_value: coins + e.total, b: null, b_bot: false, b_coins: 0, b_items: [], b_value: 0, status: 'open', result: null, winner: null, created_at: now(), done_at: null };
      x.flips.push(f); return out({ ...fview(f), balance: w.balance });
    }
    case 'cf_join': {
      const f = x.flips.find(q => q.id === a.p_id); if (!f) fail('Nincs ilyen pénzfeldobás.');
      if (f.status !== 'open') fail('Ezt már valaki elvitte.'); if (f.a === me) fail('A saját feldobásodba nem szállhatsz be.');
      const coins = Math.floor(a.p_coins || 0), w = wal(me); if (coins < 0 || coins > w.balance) fail('Nincs elég coinod.');
      const pre = (a.p_items || []).reduce((s, i) => s + (item(x.inv.find(r => r.id === i && r.user_id === me)?.item_id)?.price || 0), 0), v = coins + pre;
      const lo = Math.ceil(f.a_value * .95), hi = Math.floor(f.a_value * 1.05);
      if (v < lo || v > hi) fail(`A tétednek ${lo} és ${hi} coin között kell lennie (most: ${v}).`);
      const e = escrow(me, a.p_items); w.balance -= coins; Object.assign(f, { b: me, b_coins: coins, b_items: e.item_ids, b_value: v }); settleFlip(f);
      return out({ ...fview(f), balance: w.balance });
    }
    case 'cf_bot': {
      const f = x.flips.find(q => q.id === a.p_id); if (!f) fail('Nincs ilyen pénzfeldobás.');
      if (f.a !== me) fail('Csak a saját feldobásodhoz hívhatod a házat.'); if (f.status !== 'open') fail('Ez a feldobás már lezárult.');
      Object.assign(f, { b_bot: true, b_value: f.a_value, b_coins: f.a_value }); settleFlip(f); return out({ ...fview(f), balance: wal(me).balance });
    }
    case 'cf_cancel': {
      const f = x.flips.find(q => q.id === a.p_id); if (!f) fail('Nincs ilyen pénzfeldobás.');
      if (f.a !== me) fail('Csak a sajátodat vonhatod vissza.'); if (f.status !== 'open') fail('Ez a feldobás már lezárult.');
      wal(me).balance += f.a_coins; f.a_items.forEach(i => give(me, i, 'refund')); Object.assign(f, { status: 'cancelled', done_at: now() });
      return out({ ...fview(f), balance: wal(me).balance });
    }
  }

  switch (fn) {
    case 'inv_list': {
      const s = st(me);
      return out({ balance: wal(me).balance, admin: isAdmin(db), pity: s.pity, rolls: s.rolls, wins: s.wins, best: s.best,
        gift_next: s.gift_at && Date.now() - Date.parse(s.gift_at) < H20 ? new Date(Date.parse(s.gift_at) + H20).toISOString() : null,
        items: x.inv.filter(r => r.user_id === me).map(view).filter(Boolean).sort((p, q) => q.value - p.value || p.id - q.id),
        catalog: AV3D.filter(i => !i.owner_only && i.price > 0).map(i => ({ id: i.id, name: i.name, slot: i.slot, rarity: i.rarity, value: i.price, shop: i.shop !== false })).sort((p, q) => p.value - q.value),
        av: db.users.find(u => u.id === me)?.av3d || null });
    }
    case 'inv_sell': {
      const ids = [...new Set(a.p_ids || [])]; if (!ids.length) fail('Válassz ki legalább egy tárgyat.');
      const rows = x.inv.filter(r => ids.includes(r.id) && r.user_id === me && !item(r.item_id)?.owner_only);
      if (rows.length !== ids.length) fail('Valamelyik tárgy nincs meg neked (vagy nem eladható).');
      if (inTrade(me, ids)) fail('Ez a tárgy épp egy cserében szerepel.');
      const gain = rows.reduce((s, r) => s + Math.floor(item(r.item_id).price * .7), 0);
      x.inv = x.inv.filter(r => !ids.includes(r.id)); wal(me).balance += gain; fix(me);
      return out({ balance: wal(me).balance, gain, sold: rows.length });
    }
    case 'gift_open': {
      const s = st(me);
      if (s.gift_at && Date.now() - Date.parse(s.gift_at) < H20) fail('A következő ajándékot ekkor nyithatod: ' + new Date(Date.parse(s.gift_at) + H20).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }));
      const r = rand(); s.gift_at = now();
      if (r < .3) { const coins = 2000 + Math.floor(rand() * 6) * 1000; wal(me).balance += coins; return out({ balance: wal(me).balance, coins, item: null, gift_next: new Date(Date.now() + H20).toISOString() }); }
      const rar = r < .64 ? 'common' : r < .86 ? 'rare' : r < .96 ? 'epic' : r < .995 ? 'legendary' : 'mythic';
      let pool = AV3D.filter(i => !i.owner_only && i.price > 0 && (i.shop === false || ['emote', 'dance'].includes(i.slot)) && i.rarity === rar);
      if (!pool.length) pool = AV3D.filter(i => !i.owner_only && i.price > 0 && i.price <= 40000);
      const row = give(me, pool[Math.floor(rand() * pool.length)].id, 'gift');
      return out({ balance: wal(me).balance, coins: 0, item: view(row), gift_next: new Date(Date.now() + H20).toISOString() });
    }
    case 'upg_roll': {
      const items = a.p_items || [], coins = Math.floor(a.p_coins || 0), w = wal(me);
      if (coins < 0) fail('Érvénytelen összeg.');
      if (items.length > 10) fail('Legfeljebb 10 tárgyat tehetsz fel egyszerre.');
      if (new Set(items).size !== items.length) fail('Egy tárgyat csak egyszer tehetsz fel.');
      const rows = x.inv.filter(r => items.includes(r.id) && r.user_id === me && !item(r.item_id)?.owner_only);
      if (rows.length !== items.length) fail('Valamelyik tárgy nincs meg neked.');
      if (inTrade(me, items)) fail('Valamelyik tárgy épp egy cserében szerepel.');
      if (coins > w.balance) fail('Nincs elég coinod.');
      const v = coins + rows.reduce((s, r) => s + item(r.item_id).price, 0);
      if (v < 100) fail('Legalább 100 coin értéket tegyél fel.');
      let tgt = null, tv;
      if (a.p_target) { tgt = item(a.p_target); if (!tgt || tgt.owner_only || !tgt.price) fail('Ez a tárgy nem lehet cél.'); tv = tgt.price; }
      else { const m = Number(a.p_mult); if (!(m >= 1.2 && m <= 100)) fail('A szorzó 1,2× és 100× között lehet.'); tv = Math.floor(v * m); }
      let ch = .94 * v / tv;
      if (ch > .8) fail('Túl kicsi a különbség: válassz értékesebb célt (legfeljebb 80% esély).');
      if (ch < .005) fail('Túl nagy ugrás: legalább 0,5% esély kell.');
      const s = st(me), boost = s.pity >= 10; if (boost) ch = Math.min(.85, ch * 1.2);
      let roll = rand(), win = roll < ch;
      const rig = JSON.parse(localStorage.getItem('apex-casino-demo') || '{}').rig?.[me];
      if (rig === 'win') { win = true; roll = ch * rand(); } else if (rig === 'lose') { win = false; roll = ch + (1 - ch) * rand(); }
      x.inv = x.inv.filter(r => !items.includes(r.id)); w.balance -= coins;
      let row = null, pay = 0;
      if (win) { if (tgt) row = give(me, tgt.id, 'upgrader'); else { pay = tv; w.balance += pay; } }
      s.pity = win || boost ? 0 : Math.min(10, s.pity + 1); s.rolls++; if (win) { s.wins++; s.best = Math.max(s.best, tv); }
      x.upgRolls.unshift({ who: name(me), target: tgt?.id || null, name: tgt?.name || null, rarity: tgt?.rarity || null, value: tv, chance: ch, win, at: now() }); x.upgRolls.length = Math.min(40, x.upgRolls.length);
      d.rounds ||= []; d.rounds.unshift({ uid: me, game: 'upgrader', bet: v, payout: win ? tv : 0, created_at: now() });
      fix(me);
      return out({ win, chance: ch, roll, boost, pity: s.pity, balance: w.balance, value: v, target_value: tv, payout: pay, item: row && view(row) });
    }
    case 'upg_feed': return out(x.upgRolls.filter(r => r.win).slice(0, 12));
    case 'trade_open': {
      if (!a.p_with || a.p_with === me) fail('Magaddal nem cserélhetsz.');
      if (!db.users.some(u => u.id === a.p_with)) fail('Nincs ilyen játékos.');
      const ex = x.trades.find(t => t.status === 'open' && t.a === a.p_with && t.b === me); if (ex) return out(tview(ex));
      x.trades.forEach(t => { if (t.status === 'open' && (t.a === me || t.b === me)) t.status = 'cancelled'; });
      const t = { id: x.tradeSeq++, a: me, b: a.p_with, a_coins: 0, b_coins: 0, a_items: [], b_items: [], a_ok: false, b_ok: false, ver: 0, status: 'open', created_at: now(), updated_at: now() };
      x.trades.push(t); return out(tview(t));
    }
    case 'trade_get': {
      const t = x.trades.find(q => q.id === a.p_id && (q.a === me || q.b === me)); if (!t) fail('Nincs ilyen csere.');
      botAct(t); return out(tview(t));
    }
    case 'trade_incoming': return out(x.trades.filter(t => t.b === me && t.status === 'open').map(t => ({ id: t.id, from: t.a, name: name(t.a) })));
    case 'trade_offer': {
      const t = x.trades.find(q => q.id === a.p_id && (q.a === me || q.b === me)); if (!t) fail('Nincs ilyen csere.');
      if (t.status !== 'open') fail('Ez a csere már lezárult.');
      const items = a.p_items || [], coins = Math.floor(a.p_coins || 0);
      if (coins < 0) fail('Érvénytelen összeg.'); if (items.length > 12) fail('Legfeljebb 12 tárgyat ajánlhatsz.');
      if (!items.every(i => x.inv.some(r => r.id === i && r.user_id === me && !item(r.item_id)?.owner_only))) fail('Valamelyik tárgy nincs meg neked (vagy nem cserélhető).');
      if (coins > wal(me).balance) fail('Nincs ennyi coinod.');
      const side = t.a === me ? 'a' : 'b'; t[side + '_coins'] = coins; t[side + '_items'] = items; t.a_ok = t.b_ok = false; t.ver++; t.updated_at = now();
      return out(tview(t));
    }
    case 'trade_cancel': { const t = x.trades.find(q => q.id === a.p_id && (q.a === me || q.b === me)); if (!t) fail('Nincs ilyen csere.'); if (t.status === 'open') t.status = 'cancelled'; return out(tview(t)); }
    case 'trade_accept': {
      const t = x.trades.find(q => q.id === a.p_id && (q.a === me || q.b === me)); if (!t) fail('Nincs ilyen csere.');
      if (t.status !== 'open') fail('Ez a csere már lezárult.');
      if (t.ver !== a.p_ver) fail('Az ajánlat közben megváltozott — nézd át újra.');
      t[t.a === me ? 'a_ok' : 'b_ok'] = true; t.updated_at = now();
      exec(t); botAct(t);
      return out(tview(t));
    }
  }
  return undefined;
}

// a bolt (av3d_*) a leltárból dolgozik — a régi demó-tulajdon átkerül
export function migrateOwned(x) {
  x.inv ||= []; x.invSeq ||= 1;
  if (x.invMigrated) return;
  for (const [uid, ids] of Object.entries(x.av3dOwned || {})) for (const id of ids) if (!x.inv.some(r => r.user_id === uid && r.item_id === id)) x.inv.push({ id: x.invSeq++, user_id: uid, item_id: id, origin: 'shop', created_at: now() });
  x.invMigrated = true;
}
