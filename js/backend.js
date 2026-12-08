// =====================================================================
//  Apex backend réteg — Supabase, vagy (ha nincs beállítva) helyi DEMÓ mód.
//  Az oldalak csak az `api` objektumot használják, így mindkét mód ugyanúgy működik.
// =====================================================================
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const DEFAULT_ROLES = [
  { key: 'operator',       label: 'Operátor',       rank: 1, color: '#2f855a', self_select: true },
  { key: 'technikus',      label: 'Technikus',      rank: 2, color: '#2b6cb0', self_select: true },
  { key: 'minosegellenor', label: 'Minőségellenőr', rank: 2, color: '#c05621', self_select: true },
  { key: 'folyamatmernok', label: 'Folyamatmérnök', rank: 3, color: '#6b46c1', self_select: true },
  { key: 'csoportvezeto',  label: 'Csoportvezető',  rank: 4, color: '#b7791f', self_select: true },
  { key: 'muszakvezeto',   label: 'Műszakvezető',   rank: 5, color: '#c53030', self_select: true },
  { key: 'admin',          label: 'Adminisztrátor', rank: 9, color: '#1a202c', self_select: false },
];

const HU_ERRORS = [
  [/invalid login credentials/i, 'Hibás belépési adatok. Ellenőrizd a felhasználónevet és a jelszót.'],
  [/already registered|already exists/i, 'Ezzel az e-mail-címmel már van fiók.'],
  [/email not confirmed/i, 'Előbb erősítsd meg az e-mail-címedet (nézd meg a postafiókod).'],
  [/password should be at least/i, 'A jelszó túl rövid.'],
  [/rate limit|too many/i, 'Túl sok próbálkozás. Várj egy percet, és próbáld újra.'],
  [/database error saving new user/i, 'A felhasználónév vagy a törzsszám már foglalt.'],
  [/failed to fetch|network/i, 'Nem érem el a szervert. Ellenőrizd az internetkapcsolatot.'],
  [/invalid email|unable to validate email/i, 'Ez nem tűnik érvényes e-mail-címnek.'],
];
export function huError(err) {
  const msg = (err && (err.message || err.error_description || String(err))) || 'Ismeretlen hiba';
  for (const [re, hu] of HU_ERRORS) if (re.test(msg)) return hu;
  return msg;
}

const configured = Boolean(SUPABASE_URL && SUPABASE_KEY);
export const api = configured ? await makeSupabase() : makeDemo();

// ---------------------------------------------------------------------
//  SUPABASE
// ---------------------------------------------------------------------
async function makeSupabase() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const profileCache = new Map();
  let rolesCache = null;
  const ok = ({ data, error }) => { if (error) throw error; return data; };

  async function roles() {
    if (rolesCache) return rolesCache;
    try { rolesCache = ok(await sb.from('roles').select('*').order('rank')); }
    catch { rolesCache = DEFAULT_ROLES; }
    return rolesCache;
  }
  async function decorate(p) {
    if (!p) return p;
    const r = (await roles()).find(x => x.key === p.role) || DEFAULT_ROLES[0];
    return { ...p, role_label: r.label, role_color: r.color, rank: r.rank };
  }
  async function profile(id) {
    if (!id) return null;
    if (profileCache.has(id)) return profileCache.get(id);
    const p = await decorate(ok(await sb.from('profiles').select('*').eq('id', id).maybeSingle()));
    profileCache.set(id, p);
    return p;
  }

  return {
    mode: 'supabase',
    roles,
    async session() { return ok(await sb.auth.getSession()).session; },
    async signUp({ email, password, username, fullName, employeeId, role }) {
      const avail = ok(await sb.rpc('is_available', { p_username: username, p_employee_id: employeeId }));
      if (!avail.username) throw new Error('Ez a felhasználónév már foglalt.');
      if (!avail.employee_id) throw new Error('Ezzel a törzsszámmal már regisztráltak.');
      const data = ok(await sb.auth.signUp({
        email, password,
        options: { data: { username, full_name: fullName, employee_id: employeeId, role } },
      }));
      return { session: data.session };
    },
    async signIn(ident, password) {
      let email = ident.trim();
      if (!email.includes('@')) {
        email = ok(await sb.rpc('login_email', { ident: email }));
        if (!email) throw new Error('Nincs ilyen felhasználónév vagy törzsszám.');
      }
      ok(await sb.auth.signInWithPassword({ email, password }));
    },
    async signOut() { await sb.auth.signOut(); },
    async me() {
      const s = ok(await sb.auth.getSession()).session;
      if (!s) return null;
      profileCache.delete(s.user.id);
      return profile(s.user.id);
    },
    async updateMe(fields) {
      const s = ok(await sb.auth.getSession()).session;
      ok(await sb.from('profiles').update(fields).eq('id', s.user.id));
      profileCache.delete(s.user.id);
    },
    profile,
    async channels() { return ok(await sb.from('channels').select('*').order('sort')); },
    async messages(channelId, limit = 80) {
      const rows = ok(await sb.from('messages')
        .select('*, message_reactions(emoji,user_id)')
        .eq('channel_id', channelId).order('created_at', { ascending: false }).limit(limit));
      rows.reverse();
      await Promise.all([...new Set(rows.map(r => r.user_id).filter(Boolean))].map(profile));
      return Promise.all(rows.map(async r => ({ ...r, reactions: r.message_reactions || [], profile: await profile(r.user_id) })));
    },
    async send(channelId, content) {
      ok(await sb.from('messages').insert({ channel_id: channelId, content }));
    },
    async remove(id) { ok(await sb.from('messages').delete().eq('id', id)); },
    async react(messageId, emoji, mine) {
      const s = ok(await sb.auth.getSession()).session;
      if (mine) ok(await sb.from('message_reactions').delete().match({ message_id: messageId, user_id: s.user.id, emoji }));
      else ok(await sb.from('message_reactions').insert({ message_id: messageId, emoji }));
    },
    live({ onMessage, onDelete, onReaction }) {
      return sb.channel('apex-db')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async ({ new: m }) => {
          onMessage?.({ ...m, reactions: [], profile: await profile(m.user_id) });
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, ({ old }) => onDelete?.(old.id))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, ({ eventType, new: n, old }) => {
          onReaction?.(eventType === 'DELETE' ? { ...old, removed: true } : n);
        })
        .subscribe();
    },
    room(me, { onPresence, onTyping, onSignal }) {
      const ch = sb.channel('apex-room', { config: { presence: { key: me.id } } });
      ch.on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        onPresence?.(Object.values(state).map(list => list[0]));
      })
        .on('broadcast', { event: 'typing' }, ({ payload }) => onTyping?.(payload))
        .on('broadcast', { event: 'signal' }, ({ payload }) => onSignal?.(payload))
        .subscribe(async status => {
          if (status === 'SUBSCRIBED') await ch.track({ id: me.id, username: me.username, full_name: me.full_name, role_label: me.role_label, color: me.color, at: Date.now() });
        });
      return {
        typing: channel => ch.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, username: me.username, channel } }),
        signal: payload => ch.send({ type: 'broadcast', event: 'signal', payload: { ...payload, from: me.username } }),
      };
    },
    async submitScore(score, game = 'nyomvonal') { ok(await sb.from('highscores').insert({ score, game })); },
    async topScores(game = 'nyomvonal') {
      const rows = ok(await sb.from('highscores').select('score, user_id, created_at').eq('game', game).order('score', { ascending: false }).limit(40));
      const best = new Map();
      for (const r of rows) if (!best.has(r.user_id)) best.set(r.user_id, r);
      return Promise.all([...best.values()].slice(0, 10).map(async r => ({ ...r, profile: await profile(r.user_id) })));
    },
  };
}

// ---------------------------------------------------------------------
//  DEMÓ (localStorage + BroadcastChannel, több fülön is "élő")
// ---------------------------------------------------------------------
function makeDemo() {
  const KEY = 'apex-demo-db', SKEY = 'apex-demo-session';
  const bus = 'BroadcastChannel' in self ? new BroadcastChannel('apex-demo') : null;
  const listeners = new Set();
  bus && (bus.onmessage = e => listeners.forEach(fn => fn(e.data)));
  const emit = ev => { bus?.postMessage(ev); listeners.forEach(fn => fn(ev)); };

  const now = Date.now(), min = 60e3;
  const seed = () => ({
    seq: 100,
    users: [
      { id: 'u-bela',  username: 'kovacs.bela',  full_name: 'Kovács Béla',  employee_id: '100231', email: 'bela@demo', role: 'csoportvezeto', color: '#b7791f', pw: null },
      { id: 'u-anna',  username: 'szabo.anna',   full_name: 'Szabó Anna',   employee_id: '100544', email: 'anna@demo', role: 'minosegellenor', color: '#c05621', pw: null },
      { id: 'u-tomi',  username: 'nagy.tamas',   full_name: 'Nagy Tamás',   employee_id: '101002', email: 'tomi@demo', role: 'operator', color: '#2b6cb0', pw: null },
      { id: 'u-erika', username: 'toth.erika',   full_name: 'Tóth Erika',   employee_id: '100017', email: 'erika@demo', role: 'muszakvezeto', color: '#c53030', pw: null },
    ],
    messages: [
      { id: 1, channel_id: 'altalanos', user_id: null, content: 'Üdv az Apexben! Írj **/help**-et a parancsokért. Az alkatrész-azonosítókra (pl. C951, U12) kattintva megmutatom őket a rajzon.', created_at: new Date(now - 300 * min).toISOString() },
      { id: 2, channel_id: 'altalanos', user_id: 'u-erika', content: 'Jó reggelt mindenkinek! Ma a LF003638117 munkaszám fut a 91-esen.', created_at: new Date(now - 95 * min).toISOString() },
      { id: 3, channel_id: 'altalanos', user_id: 'u-tomi', content: 'Reggelt! A kávégép megint nem ad tejet ☕', created_at: new Date(now - 90 * min).toISOString() },
      { id: 4, channel_id: 'altalanos', user_id: 'u-anna', content: 'A C951 környékén láttam egy forraszgolyót az előző panelen, figyeljetek rá.', created_at: new Date(now - 41 * min).toISOString() },
      { id: 5, channel_id: 'altalanos', user_id: 'u-bela', content: 'Köszi Anna. Szelektív után vizuálisan nézzük meg a J2-t is.', created_at: new Date(now - 38 * min).toISOString() },
      { id: 6, channel_id: '91-szelektiv', user_id: null, content: 'A mai keret: **SK-2207-14**. Ellenőrizd a csatlakozó (J2) forraszfelületét a cián zónában.', created_at: new Date(now - 280 * min).toISOString() },
      { id: 7, channel_id: '100-fa', user_id: null, content: 'Végszerelés: a polaritásjelölt alkatrészeket (piros) kettős ellenőrzéssel szereld.', created_at: new Date(now - 280 * min).toISOString() },
      { id: 8, channel_id: 'minoseg', user_id: null, content: 'Hibát találtál? Írd ide a munkaszámot (pl. LF003638117) és az azonosítót.', created_at: new Date(now - 280 * min).toISOString() },
      { id: 9, channel_id: 'muszakatadas', user_id: null, content: 'Az MVR fülön kitöltött ellenőrzések ide érkeznek.', created_at: new Date(now - 280 * min).toISOString() },
      { id: 10, channel_id: 'vezetoi', user_id: null, content: 'Ezt a csatornát csak csoportvezetőtől felfelé látjátok. 🤫', created_at: new Date(now - 280 * min).toISOString() },
    ],
    reactions: [{ message_id: 4, user_id: 'u-bela', emoji: '👀' }, { message_id: 3, user_id: 'u-anna', emoji: '😂' }],
    scores: [{ user_id: 'u-tomi', score: 340, created_at: new Date(now - 2e8).toISOString() }, { user_id: 'u-anna', score: 210, created_at: new Date(now - 3e8).toISOString() }],
  });
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); } };
  const save = db => localStorage.setItem(KEY, JSON.stringify(db));
  if (!localStorage.getItem(KEY)) save(seed());

  const CHANNELS = [
    { id: 'altalanos', name: 'általános', description: 'Mindenkinek, mindenről', min_rank: 0 },
    { id: '91-szelektiv', name: '91-szelektív', description: 'Szelektív forrasztó állomás', min_rank: 0 },
    { id: '100-fa', name: '100-fa', description: 'Végszerelés (Final Assembly)', min_rank: 0 },
    { id: 'minoseg', name: 'minőség', description: 'Hibák, eltérések, visszajelzések', min_rank: 0 },
    { id: 'muszakatadas', name: 'műszakátadás', description: 'Átadás-átvétel, MVR bejegyzések', min_rank: 0 },
    { id: 'vezetoi', name: 'vezetői', description: 'Csak csoportvezetőtől felfelé', min_rank: 4 },
  ];
  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('apex:' + s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const deco = u => {
    if (!u) return null;
    const r = DEFAULT_ROLES.find(x => x.key === u.role) || DEFAULT_ROLES[0];
    const { pw, ...rest } = u;
    return { ...rest, organization: 'Debrecen Mfg', role_label: r.label, role_color: r.color, rank: r.rank };
  };
  const meId = () => localStorage.getItem(SKEY);
  const full = (db, m) => ({ ...m, profile: deco(db.users.find(u => u.id === m.user_id)), reactions: db.reactions.filter(r => r.message_id === m.id) });

  // Demóban a "kollégák" időnként válaszolnak, hogy élőnek tűnjön
  const BOT_LINES = {
    'u-bela': ['Rendben, köszi!', 'Mindjárt ránézek.', 'A J2 csatlakozónál figyeljetek a hidakra.', 'Szuper munka ma, srácok 👍'],
    'u-anna': ['Rögzítettem a minőségi naplóba.', 'Küldd át a munkaszámot is, kérlek.', 'Ez így megfelel ✅', 'A C823 polaritását nézd meg kétszer.'],
    'u-tomi': ['Oké, megvan.', 'Valaki hozott sütit? 🍪', 'A 91-es már melegszik.', 'Haha, ez jó 😄'],
    'u-erika': ['Műszakátadás 13:45-kor a pultnál.', 'Köszönöm mindenkinek!', 'Kérlek, töltsétek ki az MVR-t műszak végén.'],
  };
  function botReply(channelId) {
    if (Math.random() < .45) return;
    const ids = Object.keys(BOT_LINES), id = ids[Math.floor(Math.random() * ids.length)];
    const lines = BOT_LINES[id], text = lines[Math.floor(Math.random() * lines.length)];
    setTimeout(() => emit({ type: 'typing', payload: { id, username: id.slice(2), channel: channelId } }), 900);
    setTimeout(() => {
      const db = load(); const m = { id: ++db.seq, channel_id: channelId, user_id: id, content: text, created_at: new Date().toISOString() };
      db.messages.push(m); save(db); emit({ type: 'insert', m: full(db, m) });
    }, 2600 + Math.random() * 2500);
  }

  return {
    mode: 'demo',
    async roles() { return DEFAULT_ROLES; },
    async session() { return meId() ? { user: { id: meId() } } : null; },
    async signUp({ email, password, username, fullName, employeeId, role }) {
      const db = load();
      if (db.users.some(u => u.username.toLowerCase() === username.toLowerCase())) throw new Error('Ez a felhasználónév már foglalt.');
      if (db.users.some(u => u.employee_id === employeeId)) throw new Error('Ezzel a törzsszámmal már regisztráltak.');
      if (db.users.some(u => u.email.toLowerCase() === email.toLowerCase())) throw new Error('Ezzel az e-mail-címmel már van fiók.');
      const r = DEFAULT_ROLES.find(x => x.key === role && x.self_select) ? role : 'operator';
      const u = { id: 'u-' + crypto.randomUUID(), username, full_name: fullName, employee_id: employeeId, email, role: r, color: ['#2f855a', '#2b6cb0', '#6b46c1', '#0f766e', '#be185d'][Math.floor(Math.random() * 5)], pw: await sha(password) };
      db.users.push(u); save(db); localStorage.setItem(SKEY, u.id);
      return { session: { user: { id: u.id } } };
    },
    async signIn(ident, password) {
      const db = load(), i = ident.trim().toLowerCase();
      const u = db.users.find(x => x.username.toLowerCase() === i || x.employee_id === i || x.email.toLowerCase() === i);
      if (!u || !u.pw || u.pw !== await sha(password)) throw new Error('Hibás belépési adatok. Ellenőrizd a felhasználónevet és a jelszót.');
      localStorage.setItem(SKEY, u.id);
    },
    async signOut() { localStorage.removeItem(SKEY); },
    async me() { return deco(load().users.find(u => u.id === meId())); },
    async updateMe(fields) { const db = load(); Object.assign(db.users.find(u => u.id === meId()), fields); save(db); },
    async profile(id) { return deco(load().users.find(u => u.id === id)); },
    async channels() { const me = deco(load().users.find(u => u.id === meId())); return CHANNELS.filter(c => c.min_rank <= (me?.rank || 0)); },
    async messages(channelId, limit = 80) { const db = load(); return db.messages.filter(m => m.channel_id === channelId).slice(-limit).map(m => full(db, m)); },
    async send(channelId, content) {
      const db = load(); const m = { id: ++db.seq, channel_id: channelId, user_id: meId(), content, created_at: new Date().toISOString() };
      db.messages.push(m); save(db); emit({ type: 'insert', m: full(db, m) });
      if (!content.startsWith('/')) botReply(channelId);
    },
    async remove(id) { const db = load(); db.messages = db.messages.filter(m => m.id !== id); save(db); emit({ type: 'delete', id }); },
    async react(messageId, emoji, mine) {
      const db = load(), r = { message_id: messageId, user_id: meId(), emoji };
      if (mine) db.reactions = db.reactions.filter(x => !(x.message_id === messageId && x.user_id === r.user_id && x.emoji === emoji));
      else db.reactions.push(r);
      save(db); emit({ type: 'reaction', r: mine ? { ...r, removed: true } : r });
    },
    live({ onMessage, onDelete, onReaction }) {
      const fn = ev => {
        if (ev.type === 'insert') onMessage?.(ev.m);
        if (ev.type === 'delete') onDelete?.(ev.id);
        if (ev.type === 'reaction') onReaction?.(ev.r);
      };
      listeners.add(fn);
      return { unsubscribe: () => listeners.delete(fn) };
    },
    room(me, { onPresence, onTyping, onSignal }) {
      const peers = new Map();
      const bots = load().users.filter(u => !u.pw).slice(0, 3).map(deco);
      const sync = () => {
        const t = Date.now();
        for (const [k, v] of peers) if (t - v.at > 7000) peers.delete(k);
        onPresence?.([me, ...bots, ...[...peers.values()].filter(p => p.id !== me.id)]);
      };
      const beat = () => emit({ type: 'presence', p: { id: me.id, username: me.username, full_name: me.full_name, role_label: me.role_label, color: me.color, at: Date.now() } });
      listeners.add(ev => {
        if (ev.type === 'presence') { peers.set(ev.p.id, ev.p); sync(); }
        if (ev.type === 'typing') onTyping?.(ev.payload);
        if (ev.type === 'signal') onSignal?.(ev.payload);
      });
      beat(); sync(); setInterval(() => { beat(); sync(); }, 3000);
      return {
        typing: channel => emit({ type: 'typing', payload: { id: me.id, username: me.username, channel } }),
        signal: payload => emit({ type: 'signal', payload: { ...payload, from: me.username } }),
      };
    },
    async submitScore(score) { const db = load(); db.scores.push({ user_id: meId(), score, created_at: new Date().toISOString() }); save(db); },
    async topScores() {
      const db = load(), best = new Map();
      for (const s of [...db.scores].sort((a, b) => b.score - a.score)) if (!best.has(s.user_id)) best.set(s.user_id, s);
      return [...best.values()].slice(0, 10).map(s => ({ ...s, profile: deco(db.users.find(u => u.id === s.user_id)) }));
    },
  };
}
