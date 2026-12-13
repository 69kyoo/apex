// =====================================================================
//  Leltár, csere, Upgrader, ajándékdoboz — DEMÓ megfelelő
//  (031_inventory_trade_upgrader.sql). Csak helyi teszteléshez fut,
//  élesben minden az adatbázisban dől el. A demó-kollégák (jelszó
//  nélküli felhasználók) maguktól ajánlanak és elfogadnak a cserében.
// =====================================================================
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const fail = m => { throw new Error(m); };
const now = () => new Date().toISOString();
const H20 = 20 * 3600e3;

export function invRpc(fn, a, { db, x, me, cz, czSave, AV3D, isAdmin }) {
  x.inv ||= []; x.invSeq ||= 1; x.upg ||= {}; x.trades ||= []; x.tradeSeq ||= 1; x.upgRolls ||= [];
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
    for (const s of ['hat', 'face', 'neck', 'back', 'hand', 'feet', 'aura', 'pet']) {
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
