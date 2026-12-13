// =====================================================================
//  DEMÓ mód: a 025–027 migrációk függvényeinek böngészős megfelelője
//  (értesítések, olvasottság, aktivitás, statisztika, Mini-én, Vault).
//  Csak akkor fut, ha nincs Supabase beállítva; élesben minden az
//  adatbázisban dől el. Ugyanazokat a szabályokat követi.
// =====================================================================
const CZ = 'apex-casino-demo';
const GAMES = ['plinko', 'roulette', 'wheel', 'crash', 'avia', 'blackjack', 'mines', 'stocks', 'chicken', 'slot', 'heist'];
const isGame = g => GAMES.includes(g);
const cz = () => { try { return JSON.parse(localStorage.getItem(CZ)) || {}; } catch { return {}; } };
const czSave = d => localStorage.setItem(CZ, JSON.stringify(d));
const now = () => new Date().toISOString();
import { invRpc, migrateOwned } from './inv-demo.js';
import { WEAPON_ITEMS } from './avatar3d/arsenal.js';
const fail = m => { throw new Error(m); };
const pv = c => String(c || '').startsWith('[img]') ? (c.includes('\n') ? '📷 ' + c.split('\n')[1].slice(0, 100) : '📷 Kép') : String(c || '').replace(/\s+/g, ' ').trim().slice(0, 140);

let C = null;   // { load, save, emit, meId, deco, roles }
export function bind(ctx) { C = ctx; return API; }

function X(db) {
  db.ext ||= {};
  const x = db.ext;
  x.seq ||= 1; x.notifs ||= []; x.reads ||= {}; x.activity ||= {}; x.settings ||= {};
  x.owned ||= {}; x.purchases ||= []; x.games ||= {}; x.bans ||= {}; x.errors ||= [];
  return x;
}
const rankOf = (db, id) => C.deco(db.users.find(u => u.id === id))?.rank || 0;
const isAdmin = db => rankOf(db, C.meId()) >= 9;
const requireAdmin = db => { if (!isAdmin(db)) fail('Nincs jogosultságod ehhez (csak adminisztrátor).'); };
const uname = (db, id) => { const u = db.users.find(x => x.id === id); return u ? (u.display_name || u.username) : 'Valaki'; };
const setting = (db, uid, scope, key) => X(db).settings[uid]?.[scope]?.[key];
const note = (db, action, detail, target = null) => { db.log ||= []; db.log.unshift({ id: Date.now() + Math.random(), actor: C.meId(), action, detail, target, created_at: now() }); };

// demó szereplők kaszinó-előzményei (hogy legyen kivel összehasonlítani)
function seedBots(db) {
  const d = cz(); if (d.botSeeded) return;
  d.w ||= {}; d.rounds ||= [];
  const bots = db.users.filter(u => !u.pw);
  const r = (a, b) => a + Math.floor(Math.random() * (b - a));
  for (const [i, u] of bots.entries()) {
    d.w[u.id] ||= { balance: [48200, 12900, 3120, 256000][i % 4], streak: i, last_daily: null, won_total: 0 };
    for (let k = 0; k < 24 + i * 9; k++) {
      const g = GAMES[(k * (i + 3)) % GAMES.length], bet = [50, 100, 250, 500, 1000][k % 5] * (i + 1), win = Math.random() < .46;
      d.rounds.push({ uid: u.id, game: g, bet, payout: win ? Math.floor(bet * (1.2 + Math.random() * (k % 9 === 0 ? 30 : 2.5))) : Math.floor(bet * Math.random() * .6), created_at: new Date(Date.now() - r(60e3, 6 * 864e5)).toISOString() });
    }
  }
  d.rounds.sort((a, b) => b.created_at.localeCompare(a.created_at));
  d.botSeeded = true; czSave(d);
  const x = X(db); bots.forEach((u, i) => { x.activity[u.id] ||= new Date(Date.now() - [2, 40, 1500, 3000][i % 4] * 60e3).toISOString(); });
}

// ---------------------------------------------------------------- értesítés
function notify(db, user, kind, source, title, body, link, actor = null, group = null, meta = {}) {
  if (!user) return;
  if (String(setting(db, user, 'notify', kind)) === 'false') return;
  const x = X(db);
  let n = group ? x.notifs.find(o => o.user_id === user && o.group_key === group && !o.read_at) : null;
  let op = 'UPDATE';
  if (n) Object.assign(n, { count: n.count + 1, title, body, actor, meta: { ...n.meta, ...meta }, dismissed: false, updated_at: now() });
  else { n = { id: x.seq++, user_id: user, kind, source, title, body, link, actor, group_key: group, meta, count: 1, read_at: null, dismissed: false, created_at: now(), updated_at: now() }; x.notifs.unshift(n); op = 'INSERT'; }
  x.notifs = x.notifs.slice(0, 400);
  C.emit({ type: 'rt', table: 'notifications', op, row: { ...n }, to: user });
}
const enrich = (db, n) => { const u = db.users.find(x => x.id === n.actor); return { ...n, actor_name: u ? (u.display_name || u.username) : null, actor_color: u?.color, actor_avatar: u?.avatar_url || null }; };
function readWhere(db, uid, pred) {
  let n = 0;
  for (const o of X(db).notifs) if (o.user_id === uid && !o.read_at && pred(o)) { o.read_at = now(); o.updated_at = now(); n++; C.emit({ type: 'rt', table: 'notifications', op: 'UPDATE', row: { ...o }, to: uid }); }
  return n;
}

// ---------------------------------------------------------------- aktivitás
function bucket(db, id) {
  if (id !== C.meId() && String(setting(db, id, 'privacy', 'show_activity')) === 'false') return { state: 'hidden' };
  const t = X(db).activity[id]; if (!t) return { state: 'unknown' };
  const m = Math.floor((Date.now() - new Date(t)) / 60e3), d0 = new Date(); d0.setHours(0, 0, 0, 0);
  if (m < 3) return { state: 'online' }; if (m < 15) return { state: 'recent' }; if (m < 60) return { state: 'minutes', n: Math.floor(m / 5) * 5 };
  if (new Date(t) >= d0) return { state: 'hours', n: Math.floor(m / 60) };
  const y = new Date(d0); y.setDate(y.getDate() - 1); if (new Date(t) >= y) return { state: 'yesterday' };
  if (m < 10080) return { state: 'days', n: Math.max(2, Math.round((d0 - new Date(t)) / 864e5)) };
  return m < 43200 ? { state: 'weeks', n: Math.floor(m / 10080) } : { state: 'long' };
}

// ---------------------------------------------------------------- statisztika
const hidden = (db, id) => id !== C.meId() && !isAdmin(db) && rankOf(db, id) >= 9;
function stats(db, id) {
  seedBots(db);
  const u = db.users.find(x => x.id === id); if (!u) fail('Nincs ilyen játékos.');
  if (hidden(db, id)) fail('Ennek a játékosnak a statisztikája rejtett.');
  const d = cz(), rs = (d.rounds || []).filter(r => r.uid === id && isGame(r.game) && r.bet > 0), w = d.w?.[id];
  const s = { rounds: rs.length, wins: 0, losses: 0, pushes: 0, won: 0, lost: 0, wagered: 0, best: 0 }, per = {};
  let bw = null;
  for (const r of rs) {
    const dd = r.payout - r.bet; s.wagered += r.bet;
    if (dd > 0) { s.wins++; s.won += dd; if (!bw || dd > bw.amount) bw = { amount: dd, game: r.game, at: r.created_at, mult: Math.round(r.payout / r.bet * 100) / 100 }; }
    else if (dd < 0) { s.losses++; s.lost -= dd; } else s.pushes++;
    s.best = Math.max(s.best, Math.round(r.payout / r.bet * 100) / 100);
    (per[r.game] ||= { game: r.game, rounds: 0, net: 0 }).rounds++; per[r.game].net += dd;
  }
  const games = Object.values(per).sort((a, b) => b.rounds - a.rounds), deco = C.deco(u);
  return { id, username: u.username, display_name: u.display_name || null, color: u.color, avatar_url: u.avatar_url || null, mii: u.mii || null,
    level: deco.level || 1, xp: deco.xp || 0, balance: w?.balance ?? 1000, total_won: s.won, total_lost: s.lost, net: s.won - s.lost, wagered: s.wagered,
    rounds: s.rounds, wins: s.wins, losses: s.losses, pushes: s.pushes, win_rate: s.rounds ? Math.round(s.wins * 1000 / s.rounds) / 10 : 0,
    best_mult: s.best, biggest_win: bw, favorite_game: games[0]?.game || null, games, streak_days: w?.streak || 0,
    first_played: rs.at(-1)?.created_at || null, last_played: rs[0]?.created_at || null, activity: bucket(db, id) };
}

// ---------------------------------------------------------------- Mini-én tételek (ugyanaz a lista, mint a 026-ban)
const MII = `face:round:Kerek:0 face:oval:Ovális:0 face:square:Szögletes:0 face:heart:Szív:0 face:long:Hosszúkás:0 face:bean:Babszem:0
skin:s1:Porcelán:0 skin:s2:Világos:0 skin:s3:Barackos:0 skin:s4:Napbarnított:0 skin:s5:Olíva:0 skin:s6:Mogyoró:0 skin:s7:Kakaó:0 skin:s8:Ében:0 skin:alien:Földönkívüli:8000:rare skin:gold:Aranyszobor:90000:legendary
eyes:dot:Pötty:0 eyes:round:Kerek:0 eyes:happy:Mosolygós:0 eyes:sleepy:Álmos:0 eyes:wink:Kacsintós:0 eyes:lashes:Pillás:0 eyes:star:Csillagszem:3000:rare eyes:heart:Szívszem:3000:rare eyes:cyber:Kiborg:12000:epic eyes:galaxy:Galaxis:40000:legendary
brows:soft:Lágy:0 brows:bold:Vastag:0 brows:angry:Mérges:0 brows:raised:Csodálkozó:0 brows:none:Nincs:0 brows:uni:Összenőtt:1500
nose:dot:Pici:0 nose:button:Pisze:0 nose:long:Hosszú:0 nose:wide:Széles:0 nose:pointy:Hegyes:0 nose:clown:Bohócorr:2500:rare
mouth:smile:Mosoly:0 mouth:grin:Vigyor:0 mouth:open:Nevetés:0 mouth:flat:Komoly:0 mouth:smirk:Félmosoly:0 mouth:tongue:Nyelvöltő:0 mouth:fangs:Vámpírfog:4000:rare mouth:gold:Aranyfog:15000:epic
hair:short:Rövid:0 hair:buzz:Gépi:0 hair:bob:Bubifrizura:0 hair:long:Hosszú:0 hair:ponytail:Lófarok:0 hair:curly:Göndör:0 hair:afro:Afró:0 hair:bald:Kopasz:0 hair:spiky:Tüskés:2000 hair:buns:Kontyok:3000:rare hair:swoop:Emo_frufru:4000:rare hair:mohawk:Irokéz:5000:rare hair:pompadour:Rockabilly:8000:epic hair:flame:Lánghaj:60000:legendary
haircolor:black:Fekete:0 haircolor:brown:Barna:0 haircolor:chestnut:Gesztenye:0 haircolor:blonde:Szőke:0 haircolor:ginger:Vörös:0 haircolor:gray:Ősz:0 haircolor:white:Fehér:0 haircolor:pink:Rózsaszín:2000 haircolor:blue:Kék:2000 haircolor:purple:Lila:2000 haircolor:neon:Neonzöld:5000:rare haircolor:rainbow:Szivárvány:25000:epic haircolor:gold:Színarany:50000:legendary
facial:none:Nincs:0 facial:stubble:Borosta:0 facial:mustache:Bajusz:0 facial:goatee:Kecskeszakáll:0 facial:beard:Szakáll:0 facial:handlebar:Pödrött_bajusz:3000:rare
glasses:none:Nincs:0 glasses:round:Kerek_keret:0 glasses:square:Szögletes_keret:0 glasses:safety:Védőszemüveg:0 glasses:sun:Napszemüveg:2500 glasses:monocle:Monokli:6000:rare glasses:star:Sztárszemüveg:8000:epic glasses:vr:VR_szemüveg:15000:epic
hat:none:Nincs:0 hat:hardhat:Védősisak:0 hat:cap:Baseball_sapka:1500 hat:beanie:Kötött_sapka:1500 hat:party:Partisapka:3000 hat:headphones:Fejhallgató:6000:rare hat:cowboy:Cowboy_kalap:8000:rare hat:tophat:Cilinder:10000:rare hat:wizard:Varázslósüveg:20000:epic hat:crown:Korona:150000:legendary
outfit:tee:Póló:0 outfit:hoodie:Kapucnis:0 outfit:overall:Munkaruha:0 outfit:shirt:Galléros_ing:0 outfit:vest:Láthatósági_mellény:0 outfit:hawaii:Hawaii_ing:6000:rare outfit:suit:Öltöny:12000:rare outfit:tux:Szmoking:30000:epic outfit:cape:Szuperhős_köpeny:45000:epic outfit:armor:Lovagi_páncél:80000:legendary
special:none:Nincs:0 special:sparkle:Csillámpor:10000:rare special:horns:Ördögszarv:20000:epic special:halo:Glória:25000:epic special:aura:Neon_aura:40000:epic special:fire:Lángoló_aura:120000:legendary special:coins:Keringő_coinok:250000:mythic
bg:sky:Égkék:0 bg:mint:Menta:0 bg:peach:Barack:0 bg:night:Éjszaka:3000 bg:casino:Kaszinó:5000:rare bg:galaxy:Galaxis:20000:epic`
  .split(/\s+/).map(s => { const [cat, k, name, price, rarity] = s.split(':'); return { id: `${cat}:${k}`, cat, name: name.replace(/_/g, ' '), price: +price, rarity: rarity || 'common' }; });

// 3D avatar boltja (030_avatar3d.sql demó megfelelője)
const AV3D = `hat:neonears:Neon cicafül:45000:rare hat:tophat:Mágnás cilinder:60000:epic hat:viking:Viking sisak:90000:epic hat:horns:Pokoli szarvak:180000:legendary
hat:crown:Királyi korona:250000:legendary hat:halo:Glória:400000:mythic face:shades:Gengszter napszemüveg:30000:rare face:visor:Kiborg vizor:80000:epic
face:mask:Arany álarc:200000:legendary neck:chain:Arany lánc:120000:epic back:katana:Szamurájkard:70000:epic back:cape:Királyi palást:150000:legendary
back:jetpack:Jetpack:350000:legendary back:wings_angel:Angyalszárny:600000:mythic back:wings_dragon:Sárkányszárny:900000:mythic hand:iron:Arany pákapisztoly:50000:epic
hand:saber:Lézerkard:250000:legendary feet:rocket:Rakétacsizma:300000:legendary aura:sparkle:Csillámfelhő:40000:rare aura:fire:Lángaura:350000:legendary
aura:lightning:Villámaura:500000:mythic aura:money:Pénzeső:1500000:mythic pet:duck:Gumikacsa:35000:rare pet:drone:Forrasztó drón:160000:legendary look:owner:Tulajdonosi kinézet:0:mythic
hat:elf:Manósapka:12000:common:x neck:scarf:Kötött sál:15000:common:x hat:santa:Mikulássapka:28000:rare:x hand:candycane:Óriás cukorbot:32000:rare:x hat:antlers:Rénszarvas-agancs:75000:epic:x
back:giftsack:Mikulás zsákja:95000:epic:x pet:snowman:Hóember kísérő:140000:epic:x dance:jingle:Csengő-tánc:320000:legendary:x aura:aurora:Északi fény:1200000:mythic:x
aura:snow:Hóesés:50000:rare aura:hearts:Szívecskék:140000:epic aura:galaxy:Galaxis:450000:legendary
emote:wave:Integetés:6000:common emote:clap:Taps:8000:common emote:salute:Tisztelgés:10000:common emote:bow:Meghajlás:14000:rare emote:cheer:Ujjongás:18000:rare
emote:heart:Szív a kézzel:24000:rare emote:facepalm:Facepalm:30000:epic dance:bounce:Hip-hop ringatózás:35000:rare dance:disco:Diszkóláz:55000:epic dance:robot:Robot:80000:epic
dance:floss:Floss:120000:legendary dance:jacks:Terpeszugrás:40000:rare`
  .split(/\s+(?=(?:hat|face|neck|back|hand|feet|aura|pet|look|emote|dance):)/).map(t => { const [slot, k, name, price, rarity, ex] = t.trim().split(':'); return { id: `${slot}:${k}`, slot, name, price: +price, rarity, owner_only: slot === 'look', shop: ex !== 'x', tradable: slot !== 'look' }; });
AV3D.push(...WEAPON_ITEMS.map(w => ({ ...w, owner_only: false, tradable: true })));
const AV3D_DEFAULT = () => ({ gender: 'm', skin: '#e2ad8a', hair: 'short', hairColor: '#6b4a2f', facial: 'none', hat: null, face: null, neck: null, back: null, hand: null, feet: null, aura: null, pet: null, look: null });
const isOwnerU = u => !!(u?.is_owner || u?.username === 'R');
const MII_DEFAULT = c => ({ face: 'round', skin: 's3', eyes: 'round', eyeColor: '#2b2b33', brows: 'soft', nose: 'button', mouth: 'smile', hair: 'short', haircolor: 'brown', facial: 'none', glasses: 'none', hat: 'none', outfit: 'tee', outfitColor: c || '#7c5cff', special: 'none', bg: 'sky', use: false });

// ---------------------------------------------------------------- Vault
const SINGLE = { casino_plinko: 'plinko', casino_roulette: 'roulette', casino_wheel: 'wheel', casino_avia: 'avia', casino_slot: 'slot', casino_heist: 'heist',
  casino_bj_start: 'blackjack', casino_mines_start: 'mines', casino_chicken_start: 'chicken', casino_crash_start: 'crash', casino_stocks_start: 'stocks' };
const betOf = (fn, a) => a.p_bet ?? (Array.isArray(a.p_bets) ? a.p_bets.reduce((s, b) => s + (+b.amount || 0), 0) : 0);

const API = {
  async edge() { return { demo: true, configured: false }; },
  onMessage(m) {
    const db = C.load(), ch = db.channels.find(c => c.id === m.channel_id); if (!ch || !m.user_id) return;
    const src = ch.id === 'kaszino' ? 'kaszi' : 'apex', nm = uname(db, m.user_id);
    for (const u of db.users) {
      if (u.id === m.user_id || rankOf(db, u.id) < ch.min_rank) continue;
      if (new RegExp(`(^|[^A-Za-z0-9._-])@${u.username.replace(/\./g, '\\.')}($|[^A-Za-z0-9._-])`, 'i').test(m.content)) notify(db, u.id, 'mention', src, `${nm} megemlített · #${ch.name}`, pv(m.content), 'ch:' + ch.id, m.user_id, null, { channel: ch.id, msg: m.id });
      else if ((setting(db, u.id, 'notify', src === 'kaszi' ? 'kaszi' : 'chat') ?? 'all') === 'all') notify(db, u.id, 'chat', src, '#' + ch.name, `${nm}: ${pv(m.content)}`, 'ch:' + ch.id, m.user_id, 'ch:' + ch.id, { channel: ch.id, msg: m.id });
    }
    C.save(db);
  },
  onDm(m) { const db = C.load(); notify(db, m.recipient, 'dm', 'dm', `${uname(db, m.sender)} privát üzenetet küldött`, pv(m.content), 'dm:' + m.sender, m.sender, 'dm:' + m.sender, { msg: m.id }); C.save(db); },
  readLink(link) { const db = C.load(); readWhere(db, C.meId(), o => o.link === link); C.save(db); },
  guard(fn, args) {
    const game = SINGLE[fn]; if (!game) return;
    const db = C.load(), x = X(db), ban = x.bans[C.meId()];
    if (ban && new Date(ban.until) > new Date()) fail(`Ki vagy tiltva a kaszinóból eddig: ${new Date(ban.until).toLocaleString('hu-HU')}.${ban.reason ? ' Indok: ' + ban.reason : ''}`);
    const g = x.games[game] || {}, bet = betOf(fn, args);
    if (g.enabled === false) fail('Ez a játék most karbantartás miatt szünetel.');
    if (g.min_bet && bet < g.min_bet) fail(`Ennél a játéknál a minimális tét ${g.min_bet} coin.`);
    if (g.max_bet && bet > g.max_bet) fail(`Ennél a játéknál a maximális tét ${g.max_bet} coin.`);
  },
  afterCasino(fn, args) {
    if (fn === 'casino_pay') { const db = C.load(); notify(db, args.p_to, 'pay', 'casino', `🪙 ${uname(db, C.meId())} coint küldött neked`, `${Number(args.p_amount).toLocaleString('hu-HU')} coin${args.p_note ? ` · „${args.p_note}”` : ''}`, 'casino', C.meId()); C.save(db); }
  },
  async rpc(fn, a = {}) {
    const db = C.load(), x = X(db), me = C.meId();
    const out = (v, save = false) => { if (save) C.save(db); return structuredClone(v); };
    switch (fn) {
      // ---- beállítások, aktivitás
      case 'settings_get': return out({ casino: {}, notify: {}, privacy: {}, ...(x.settings[me] || {}) });
      case 'settings_set': { if (!['casino', 'notify', 'privacy'].includes(a.p_scope)) fail('Ismeretlen beállítás-csoport.'); (x.settings[me] ||= {})[a.p_scope] = a.p_value; return out({ casino: {}, notify: {}, privacy: {}, ...x.settings[me] }, true); }
      case 'touch_presence': x.activity[me] = now(); return out(null, true);
      case 'activity_bucket': return bucket(db, a.p_user);
      // ---- értesítések
      case 'notif_list': return out(x.notifs.filter(n => n.user_id === me && !n.dismissed && (!a.p_before || n.updated_at < a.p_before)).sort((p, q) => q.updated_at.localeCompare(p.updated_at)).slice(0, a.p_limit || 40).map(n => enrich(db, n)));
      case 'notif_unread': { const l = x.notifs.filter(n => n.user_id === me && !n.read_at && !n.dismissed), by = {}; l.forEach(n => by[n.source] = (by[n.source] || 0) + n.count); return { total: l.reduce((s, n) => s + n.count, 0), by_source: by }; }
      case 'notif_read': return out(readWhere(db, me, o => a.p_ids.includes(o.id)), true);
      case 'notif_read_all': return out(readWhere(db, me, () => true), true);
      case 'notif_read_link': return out(readWhere(db, me, o => o.link === a.p_link), true);
      case 'notif_dismiss': { const n = x.notifs.find(o => o.id === a.p_id && o.user_id === me); if (n) { n.dismissed = true; n.read_at ||= now(); } return out(null, true); }
      // ---- csatorna olvasottság
      case 'chat_read': {
        const ch = db.channels.find(c => c.id === a.p_channel); if (!ch || ch.min_rank > rankOf(db, me)) fail('Nincs ilyen csatorna.');
        const v = Math.max(0, ...db.messages.filter(m => m.channel_id === ch.id && m.id <= a.p_last_id).map(m => m.id));
        const k = `${me}|${ch.id}`, prev = x.reads[k];
        if (!prev || v > prev.last_read_id) { x.reads[k] = { user_id: me, channel_id: ch.id, last_read_id: v, read_at: now() }; C.emit({ type: 'rt', table: 'channel_reads', op: prev ? 'UPDATE' : 'INSERT', row: x.reads[k] }); }
        readWhere(db, me, o => o.link === 'ch:' + ch.id && (o.meta?.msg || 0) <= v);
        return out({ channel: ch.id, last_read_id: v }, true);
      }
      case 'chat_reads': return out(Object.values(x.reads).filter(r => r.channel_id === a.p_channel && r.user_id !== me));
      case 'chat_unread': { const r = {}; for (const c of db.channels) { if (c.min_rank > rankOf(db, me)) continue; const lr = x.reads[`${me}|${c.id}`]?.last_read_id ?? Infinity; const n = db.messages.filter(m => m.channel_id === c.id && m.user_id && m.user_id !== me && m.id > lr).length; if (n) r[c.id] = Math.min(99, n); } return r; }
      // ---- statisztika
      case 'player_stats': return out(stats(db, a.p_user), true);
      case 'player_list': { seedBots(db); const q = (a.p_query || '').trim().toLowerCase(), d = cz(); return out(db.users.filter(u => !hidden(db, u.id) && (!q || u.username.toLowerCase().includes(q) || (u.display_name || '').toLowerCase().includes(q))).map(u => ({ id: u.id, username: u.username, display_name: u.display_name || null, color: u.color, avatar_url: u.avatar_url || null, mii: u.mii || null, level: C.deco(u).level || 1, balance: d.w?.[u.id]?.balance ?? 1000, rounds: (d.rounds || []).filter(r => r.uid === u.id && isGame(r.game)).length })).sort((p, q2) => q2.balance - p.balance).slice(0, a.p_limit || 50)); }
      case 'profile_extra': { seedBots(db); if (hidden(db, a.p_user)) return { hidden: true, activity: bucket(db, a.p_user) }; const s = stats(db, a.p_user); return out({ activity: s.activity, balance: s.balance, rounds: s.rounds, biggest_win: s.biggest_win }); }
      // ---- Mini-én
      case 'mii_shop': { const u = db.users.find(v => v.id === me), d = cz(); return out({ balance: d.w?.[me]?.balance ?? 1000, admin: isAdmin(db), items: MII, owned: x.owned[me] || [], mii: u.mii || MII_DEFAULT(u.color), history: x.purchases.filter(p => p.user_id === me).slice(0, 30).map(p => ({ item: p.item_id, price: p.price, at: p.created_at })) }); }
      case 'mii_buy': {
        if (!a.p_idem) fail('Hiányzó vásárlás-azonosító.');
        const prev = x.purchases.find(p => p.user_id === me && p.idem === a.p_idem); const d = cz(); d.w ||= {}; const w = d.w[me] ||= { balance: 1000, streak: 0, won_total: 0 };
        if (prev) return { balance: w.balance, item: prev.item_id, price: prev.price, repeat: true };
        const it = MII.find(i => i.id === a.p_item); if (!it) fail('Ilyen tétel nincs a boltban.'); if (!it.price) fail('Ez ingyenes, csak válaszd ki.');
        if (isAdmin(db)) fail('Adminisztrátorként minden rész ingyen a tiéd, csak válaszd ki. 👑');
        const own = x.owned[me] ||= []; if (own.includes(it.id)) fail('Ez már a tiéd.');
        if (w.balance < it.price) fail(`Nincs elég coinod. Ez ${it.price} coinba kerül.`);
        w.balance -= it.price; d.rounds ||= []; d.rounds.unshift({ uid: me, game: 'mii', bet: it.price, payout: 0, created_at: now() }); czSave(d);
        own.push(it.id); x.purchases.unshift({ user_id: me, item_id: it.id, price: it.price, idem: a.p_idem, created_at: now() });
        return out({ balance: w.balance, item: it.id, price: it.price, repeat: false }, true);
      }
      case 'mii_save': {
        const m = a.p_mii, clean = {}, adm = isAdmin(db), own = x.owned[me] || [];
        for (const c of ['face', 'skin', 'eyes', 'brows', 'nose', 'mouth', 'hair', 'haircolor', 'facial', 'glasses', 'hat', 'outfit', 'special', 'bg']) {
          const it = MII.find(i => i.id === `${c}:${m[c]}`); if (!it) fail('Ismeretlen rész: ' + c);
          if (it.price && !adm && !own.includes(it.id)) fail('Ezt még meg kell venned: ' + it.name);
          clean[c] = m[c];
        }
        for (const k of ['eyeColor', 'outfitColor']) { if (!/^#[0-9a-f]{6}$/i.test(m[k] || '')) fail('Érvénytelen szín.'); clean[k] = m[k].toLowerCase(); }
        clean.use = !!m.use; db.users.find(u => u.id === me).mii = clean;
        return out(clean, true);
      }
      case 'log_client_error': x.errors.unshift({ id: Date.now(), user_id: me, page: a.p_page, message: a.p_message, created_at: now() }); x.errors = x.errors.slice(0, 50); return out(null, true);
      // ---- Vault
      case 'vault_overview': {
        requireAdmin(db); seedBots(db);
        const d = cz(), day = Date.now() - 864e5, rs = (d.rounds || []).filter(r => new Date(r.created_at) > day && isGame(r.game));
        const games = GAMES.map(g => { const l = rs.filter(r => r.game === g), w = l.reduce((s, r) => s + r.bet, 0), p = l.reduce((s, r) => s + r.payout, 0); const c = x.games[g] || {}; return { game: g, enabled: c.enabled !== false, min_bet: c.min_bet || 1, max_bet: c.max_bet || null, rounds: l.length, wagered: w, paid: p, players: new Set(l.map(r => r.uid)).size, rtp: w ? Math.round(p * 1000 / w) / 10 : null }; }).sort((p, q) => q.rounds - p.rounds);
        const best = rs.filter(r => r.payout > r.bet).sort((p, q) => (q.payout - q.bet) - (p.payout - p.bet))[0];
        return out({ users: db.users.length, active_15m: Object.values(x.activity).filter(t => Date.now() - new Date(t) < 9e5).length, active_24h: Object.values(x.activity).filter(t => new Date(t) > day).length,
          supply: Object.values(d.w || {}).reduce((s, w) => s + w.balance, 0), wallets: Object.keys(d.w || {}).length, rounds_24h: rs.length, wagered_24h: rs.reduce((s, r) => s + r.bet, 0), paid_24h: rs.reduce((s, r) => s + r.payout, 0),
          players_24h: new Set(rs.map(r => r.uid)).size, messages_24h: db.messages.filter(m => new Date(m.created_at) > day).length, errors_24h: x.errors.length, notifs_24h: x.notifs.length,
          banned: Object.values(x.bans).filter(b => new Date(b.until) > new Date()).length, rigged: Object.keys(d.rig || {}).length,
          biggest_24h: best ? { username: db.users.find(u => u.id === best.uid)?.username, game: best.game, bet: best.bet, payout: best.payout, profit: best.payout - best.bet, created_at: best.created_at } : null,
          games, rtp_all: {}, hours: Array.from({ length: 24 }, (_, h) => { const l = rs.filter(r => Math.floor((Date.now() - new Date(r.created_at)) / 36e5) === 23 - h); return { h, rounds: l.length, wagered: l.reduce((s, r) => s + r.bet, 0) }; }),
          log: (db.log || []).slice(0, 8).map(l => ({ ...l, actor: db.users.find(u => u.id === l.actor)?.username })) });
      }
      case 'vault_users': {
        requireAdmin(db); seedBots(db); const d = cz(), q = (a.p_query || '').toLowerCase();
        return out(db.users.filter(u => !q || u.username.toLowerCase().includes(q)).map(u => ({ ...C.deco(u), balance: d.w?.[u.id]?.balance ?? 1000, last_seen_at: x.activity[u.id] || null, casino_banned_until: x.bans[u.id]?.until || null, casino_ban_reason: x.bans[u.id]?.reason || null, rig: d.rig?.[u.id] || null, rounds: (d.rounds || []).filter(r => r.uid === u.id && isGame(r.game)).length })).sort((p, q2) => q2.balance - p.balance));
      }
      case 'vault_user': {
        requireAdmin(db); const u = db.users.find(v => v.id === a.p_user); if (!u) fail('Nincs ilyen felhasználó.'); const d = cz();
        return out({ profile: { ...C.deco(u), casino_banned_until: x.bans[u.id]?.until || null }, stats: stats(db, u.id), wallet: d.w?.[u.id] || null, activity: { last_seen_at: x.activity[u.id] || null }, rig: d.rig?.[u.id] || null,
          history: (d.rounds || []).filter(r => r.uid === u.id).slice(0, 120).map((r, i) => ({ id: i, game: r.game, bet: r.bet, payout: r.payout, delta: r.payout - r.bet, created_at: r.created_at })),
          transfers: [], purchases: x.purchases.filter(p => p.user_id === u.id).map(p => ({ item_id: p.item_id, price: p.price, created_at: p.created_at })),
          messages: { channel: db.messages.filter(m => m.user_id === u.id).length, dm: (db.dms || []).filter(m => m.sender === u.id).length }, log: (db.log || []).filter(l => l.target === u.id || String(l.detail).includes(u.username)).map(l => ({ ...l, actor: db.users.find(v => v.id === l.actor)?.username })) });
      }
      case 'vault_economy': {
        requireAdmin(db); const d = cz(), wk = Date.now() - 7 * 864e5, nr = (d.rounds || []).filter(r => !isGame(r.game) && new Date(r.created_at) > wk), flows = {};
        nr.forEach(r => { const f = flows[r.game] ||= { kind: r.game, n: 0, inflow: 0, outflow: 0, net: 0 }; f.n++; f.inflow += r.payout; f.outflow += r.bet; f.net += r.payout - r.bet; });
        const bal = Object.values(d.w || {}).map(w => w.balance).sort((p, q) => p - q), buckets = [0, 0, 0, 0, 0, 0];
        bal.forEach(b => buckets[b < 1e3 ? 0 : b < 1e4 ? 1 : b < 1e5 ? 2 : b < 1e6 ? 3 : b < 1e7 ? 4 : 5]++);
        return out({ supply: bal.reduce((s, b) => s + b, 0), median: bal[Math.floor(bal.length / 2)] || 0, distribution: buckets.map((n, b) => ({ bucket: b, n })).filter(v => v.n), flows: Object.values(flows),
          games_net_7d: (d.rounds || []).filter(r => isGame(r.game) && new Date(r.created_at) > wk).reduce((s, r) => s + r.bet - r.payout, 0), transfers_7d: { n: 0, sum: 0 },
          feed: (d.rounds || []).filter(r => !isGame(r.game)).slice(0, 80).map((r, i) => ({ type: 'round', id: i, username: db.users.find(u => u.id === r.uid)?.username || r.uid, kind: r.game, delta: r.payout - r.bet, created_at: r.created_at })),
          cosmetics: { mii_sold: x.purchases.length, mii_revenue: x.purchases.reduce((s, p) => s + p.price, 0), mii_top: [], cosm_sold: 0, cosm_revenue: 0, mii_users: db.users.filter(u => u.mii?.use).length },
          duplicates: { transfers: [], rounds: [] } });
      }
      case 'vault_monitor': {
        requireAdmin(db); const d = cz(), by = {}; x.notifs.forEach(n => by[n.kind] = (by[n.kind] || 0) + 1);
        return out({ rounds: (d.rounds || []).slice(0, 60).map((r, i) => ({ id: i, username: db.users.find(u => u.id === r.uid)?.username || r.uid, color: db.users.find(u => u.id === r.uid)?.color, game: r.game, bet: r.bet, payout: r.payout, created_at: r.created_at })),
          events: (db.events || []).slice(-40).reverse().map(e => ({ kind: e.kind, created_at: e.created_at, target: db.users.find(u => u.id === e.target)?.username })),
          errors: x.errors.map(e => ({ ...e, username: db.users.find(u => u.id === e.user_id)?.username })), notifications: { by_kind: by, unread: x.notifs.filter(n => !n.read_at).length, read_rate: x.notifs.length ? Math.round(x.notifs.filter(n => n.read_at).length * 1000 / x.notifs.length) / 10 : null },
          active: Object.entries(x.activity).filter(([, t]) => Date.now() - new Date(t) < 18e5).map(([id, t]) => ({ ...C.deco(db.users.find(u => u.id === id) || { id }), last_seen_at: t })),
          log: (db.log || []).slice(0, 120).map(l => ({ ...l, actor: db.users.find(u => u.id === l.actor)?.username, target: db.users.find(u => u.id === l.target)?.username })) });
      }
      case 'vault_game_set': {
        requireAdmin(db); if (!GAMES.includes(a.p_game)) fail('Ismeretlen játék.');
        if ((a.p_min ?? 1) < 1) fail('A minimális tét legalább 1.'); if (a.p_max != null && a.p_max < (a.p_min ?? 1)) fail('A maximális tét nem lehet kisebb a minimálisnál.');
        x.games[a.p_game] = { enabled: a.p_enabled !== false, min_bet: a.p_min || 1, max_bet: a.p_max ?? null, note: a.p_note || null };
        note(db, 'játék beállítás', `${a.p_game}: ${a.p_enabled === false ? 'KI' : 'be'}, tét ${a.p_min || 1}–${a.p_max ?? '∞'}`);
        return out({ game: a.p_game, ...x.games[a.p_game] }, true);
      }
      case 'vault_ban': {
        requireAdmin(db); if (a.p_user === me && a.p_minutes > 0) fail('Saját magadat nem tilthatod ki.');
        const until = a.p_minutes > 0 ? new Date(Date.now() + a.p_minutes * 6e4).toISOString() : null;
        if (until) x.bans[a.p_user] = { until, reason: a.p_reason || null }; else delete x.bans[a.p_user];
        note(db, until ? 'kaszinó kitiltás' : 'kitiltás feloldva', `${uname(db, a.p_user)}${until ? ` (${a.p_minutes} perc${a.p_reason ? ', ' + a.p_reason : ''})` : ''}`, a.p_user);
        notify(db, a.p_user, 'system', 'system', until ? '⛔ Ideiglenesen ki vagy tiltva a kaszinóból' : '✅ Újra játszhatsz a kaszinóban', until ? `Eddig: ${new Date(until).toLocaleString('hu-HU')}` : null, 'casino');
        return out({ user: a.p_user, until }, true);
      }
      case 'vault_broadcast': { requireAdmin(db); const ids = a.p_user ? [a.p_user] : db.users.map(u => u.id); ids.forEach(id => notify(db, id, 'system', 'system', '📣 ' + a.p_title, a.p_body || null, null, me)); note(db, 'rendszerértesítés', `${a.p_user ? uname(db, a.p_user) : 'mindenki'}: ${a.p_title}`, a.p_user); return out(ids.length, true); }
      // ---- 3D avatar
      case 'av3d_shop': { const u = db.users.find(v => v.id === me), d = cz(); migrateOwned(x); const mine = x.inv.filter(r => r.user_id === me), counts = {}; mine.forEach(r => counts[r.item_id] = (counts[r.item_id] || 0) + 1);
        return out({ balance: d.w?.[me]?.balance ?? 1000, admin: isAdmin(db), owner: isOwnerU(u), items: AV3D, owned: Object.keys(counts), counts, av: u.av3d || AV3D_DEFAULT() }, true); }
      case 'av3d_buy': {
        if (!a.p_idem) fail('Hiányzó vásárlás-azonosító.');
        x.av3dOwned ||= {}; x.av3dBuys ||= [];
        const prev = x.av3dBuys.find(p => p.user_id === me && p.idem === a.p_idem); const d = cz(); d.w ||= {}; const w = d.w[me] ||= { balance: 1000, streak: 0, won_total: 0 };
        if (prev) return { balance: w.balance, item: prev.item_id, price: prev.price, repeat: true };
        const it = AV3D.find(i => i.id === a.p_item); if (!it) fail('Ilyen tétel nincs a boltban.');
        if (it.owner_only) fail('Ez csak az oldal tulajdonosáé.'); if (!it.price) fail('Ez ingyenes, csak válaszd ki.');
        if (it.shop === false) fail('Ez a tárgy nem kapható a boltban: ajándékdobozból, az Upgraderben vagy cserével szerezheted meg. 🎁');
        if (isAdmin(db)) fail('Adminisztrátorként minden kiegészítő ingyen a tiéd, csak válaszd ki. 👑');
        migrateOwned(x); const own = x.av3dOwned[me] ||= []; if (x.inv.some(r => r.user_id === me && r.item_id === it.id)) fail('Ez már a tiéd.');
        if (w.balance < it.price) fail(`Nincs elég coinod. Ez ${it.price} coinba kerül.`);
        w.balance -= it.price; d.rounds ||= []; d.rounds.unshift({ uid: me, game: 'av3d', bet: it.price, payout: 0, created_at: now() }); czSave(d);
        own.push(it.id); x.inv.push({ id: x.invSeq++, user_id: me, item_id: it.id, origin: 'shop', created_at: now() }); x.av3dBuys.unshift({ user_id: me, item_id: it.id, price: it.price, idem: a.p_idem, created_at: now() });
        return out({ balance: w.balance, item: it.id, price: it.price, repeat: false }, true);
      }
      case 'av3d_save': {
        migrateOwned(x); const v = a.p_av || {}, u = db.users.find(q => q.id === me), adm = isAdmin(db), own = x.inv.filter(r => r.user_id === me).map(r => r.item_id);
        if (!['m', 'f'].includes(v.gender)) fail('Érvénytelen nem.');
        if (!['short', 'buzz', 'spiky', 'pony', 'bob', 'long', 'curly', 'bun', 'mohawk', 'bald'].includes(v.hair)) fail('Ismeretlen frizura.');
        if (!['none', 'stubble', 'goatee', 'beard', 'mustache'].includes(v.facial)) fail('Ismeretlen arcszőrzet.');
        if (!/^#[0-9a-f]{6}$/i.test(v.skin || '') || !/^#[0-9a-f]{6}$/i.test(v.hairColor || '')) fail('Érvénytelen szín.');
        const clean = { gender: v.gender, skin: v.skin.toLowerCase(), hair: v.hair, hairColor: v.hairColor.toLowerCase(), facial: v.facial };
        for (const sl of ['hat', 'face', 'neck', 'back', 'hand', 'feet', 'aura', 'pet', 'look', 'knife', 'pistol', 'awp']) {
          const val = v[sl] || null; clean[sl] = null; if (!val) continue;
          const it = AV3D.find(i => i.id === `${sl}:${val}`); if (!it) fail('Ismeretlen kiegészítő: ' + sl + ':' + val);
          if (it.owner_only && !isOwnerU(u)) fail('Ez csak az oldal tulajdonosáé: ' + it.name);
          if (!it.owner_only && it.price && !adm && !own.includes(it.id)) fail('Ez nincs meg neked: ' + it.name);
          clean[sl] = val;
        }
        u.av3d = clean; return out(clean, true);
      }
      case 'av3d_get': return out(db.users.filter(u => (a.p_ids || []).includes(u.id)).map(u => ({ id: u.id, username: u.username, display_name: u.display_name || null, color: u.color, owner: isOwnerU(u), av: u.av3d || AV3D_DEFAULT() })));
      case 'is_admin': return isAdmin(db);
    }
    if (/^(inv_|gift_|upg_|trade_|case_|battle_|cf_)/.test(fn)) { migrateOwned(x); const r = invRpc(fn, a, { db, x, me, cz, czSave, AV3D, isAdmin }); if (r !== undefined) { C.save(db); return r; } }
    fail(`Ismeretlen függvény (demó): ${fn}`);
  },
};
export { API };   // tesztekhez és a demó horgokhoz
