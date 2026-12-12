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

export const SIGNUPS_CLOSED_MSG = 'Új fiókot most nem lehet létrehozni. Ha kell, szólj az adminisztrátornak.';

const HU_ERRORS = [
  [/regisztráció jelenleg le van zárva/i, SIGNUPS_CLOSED_MSG],
  [/could not find the function public\.casino_(pay|transfers_list|inbox|freespin)|function public\.casino_(pay|transfers_list|inbox|freespin).* does not exist/i, 'Az utalás és az ingyen pörgetés adatbázisa még nincs beállítva (supabase/migrations/010_pay_freespin.sql).'],
  [/could not find the function public\.casino|function public\.casino_\w+.* does not exist/i, 'A kaszinó adatbázisa még nincs beállítva (supabase/migrations/005_casino.sql).'],
  [/invalid login credentials/i, 'Hibás belépési adatok. Ellenőrizd a felhasználónevet és a jelszót.'],
  [/already registered|already exists/i, 'Ez a felhasználónév már foglalt.'],
  [/email not confirmed/i, 'A fiók még nincs aktiválva. Szólj az adminisztrátornak.'],
  [/password should be at least/i, 'A jelszó túl rövid.'],
  [/rate limit|too many/i, 'Túl sok próbálkozás. Várj egy percet, és próbáld újra.'],
  [/database error saving new user/i, 'Ez a felhasználónév már foglalt.'],
  [/failed to fetch|network/i, 'Nem érem el a szervert. Ellenőrizd az internetkapcsolatot.'],
  [/row-level security/i, 'Ezt most nem teheted meg. Lehet, hogy le vagy némítva. 🤐'],
  [/megjelenített nevet nem használhatod/i, 'Ezt a megjelenített nevet nem használhatod (más felhasználó neve, vagy foglalt szó).'],
  [/érvénytelen profilkép/i, 'Érvénytelen profilkép.'],
  [/could not find the function public\.level_|function public\.level_\w+.* does not exist/i, 'A szintrendszer adatbázisa még nincs beállítva (supabase/migrations/012_levels.sql).'],
  [/could not find the function public\.cosm_|function public\.cosm_\w+.* does not exist/i, 'A kozmetika bolt adatbázisa még nincs beállítva (supabase/migrations/011_cosmetics.sql).'],
  [/could not find the function public\.troll_|function public\.troll_\w+.* does not exist/i, 'A troll bolt adatbázisa még nincs beállítva (supabase/migrations/009_troll_shop.sql).'],
  [/bucket not found/i, 'A profilképek tárolója még nincs beállítva (supabase/migrations/008_profile_custom.sql).'],
  [/column .*(display_name|avatar_url|bio|status_|banner_color).* does not exist|could not find the '(display_name|avatar_url|bio|status_\w+|banner_color)' column/i, 'A profil-testreszabás adatbázisa még nincs beállítva (supabase/migrations/008_profile_custom.sql).'],
  [/exceeded the maximum allowed size|payload too large/i, 'A kép túl nagy.'],
  [/invalid email|unable to validate email/i, 'Ez a felhasználónév nem használható. Csak betű, szám, pont, kötőjel és aláhúzás lehet benne.'],
];
// a chat képek csak ebből a tárolóból jelenhetnek meg (024_chat_images.sql)
export const CHAT_IMG_PREFIX = SUPABASE_URL ? `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/public/chat-images/` : 'data:image/';
export function huError(err) {
  const msg = (err && (err.message || err.error_description || String(err))) || 'Ismeretlen hiba';
  for (const [re, hu] of HU_ERRORS) if (re.test(msg)) return hu;
  return msg;
}

// A Supabase belépéshez e-mail-formájú azonosító kell. Ezt a felhasználónévből képezzük;
// nem valódi e-mail-cím, senkitől nem kérjük be, és sehol nem jelenik meg.
const LOGIN_DOMAIN = 'apex.richardatkari.hu';
export const loginId = username => `${username.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

// Az online listába ennyi kerül ki magunkról
const presenceOf = (me, extra = {}) => ({ id: me.id, username: me.username, display_name: me.display_name || null, avatar_url: me.avatar_url || null, role_label: me.role_label, color: me.color, where: 'app', game: null, ...extra, at: Date.now() });
// Egy ember több lapon is fent lehet (chat + kaszinó): egy sorba vonjuk össze; ha bármelyik lapja a kaszinó, kaszinózik
const mergePresence = list => { const c = list.find(x => x?.where === 'casino'); return { ...(list.find(x => x?.where !== 'casino') || list[0]), where: c ? 'casino' : 'app', game: c?.game || null }; };

// Demó mód árlistája (élesben az adatbázis troll_prices táblája számít)
const DEMO_TROLL_PRICES = Object.fromEntries(Object.entries({
  compliment: 50, duck: 150, airhorn: 200, quake: 200, barrel: 200, snow: 200, rain: 250, eyes: 250, medal: 250, invert: 300, tiny: 300,
  disco: 350, flip: 400, mirror: 400, slowmo: 400, gravity: 500, runaway: 500, popups: 500, shout: 600, matrix: 700, call: 800, update: 900, bsod: 1000,
  typo: [800, 2], cursor: [900, 5], comic: [1000, 5], caps: [1200, 5], uwu: [1200, 5], pirate: [1200, 5], yoda: [1200, 5], shield: [1500, 15], cleanse: 600,
}).map(([k, v]) => [k, Array.isArray(v) ? { price: v[0], minutes: v[1] } : { price: v, minutes: null }]));

const configured = Boolean(SUPABASE_URL && SUPABASE_KEY);
// Demó mód kozmetika-árlistája (élesben a cosm_items tábla számít)
const DEMO_COSM = [
  ['name_neon', 'name', 10000, 'rare'], ['name_rainbow', 'name', 15000, 'rare'], ['name_ice', 'name', 20000, 'rare'], ['name_gold', 'name', 25000, 'rare'],
  ['name_toxic', 'name', 30000, 'epic'], ['name_wave', 'name', 40000, 'epic'], ['name_fire', 'name', 50000, 'epic'], ['name_matrix', 'name', 60000, 'epic'],
  ['name_glitch', 'name', 75000, 'epic'], ['name_galaxy', 'name', 150000, 'legendary'], ['name_holo', 'name', 250000, 'legendary'], ['name_royal', 'name', 750000, 'mythic'],
  ['frame_copper', 'frame', 5000, 'common'], ['frame_neon', 'frame', 15000, 'rare'], ['frame_rainbow', 'frame', 30000, 'rare'], ['frame_fire', 'frame', 60000, 'epic'],
  ['frame_electric', 'frame', 80000, 'epic'], ['frame_orbit', 'frame', 120000, 'legendary'], ['frame_galaxy', 'frame', 150000, 'legendary'], ['frame_halo', 'frame', 250000, 'legendary'],
  ['frame_crown', 'frame', 400000, 'mythic'], ['frame_dragon', 'frame', 1000000, 'mythic'],
  ['banner_sunset', 'banner', 10000, 'common'], ['banner_aurora', 'banner', 20000, 'rare'], ['banner_ocean', 'banner', 25000, 'rare'], ['banner_circuit', 'banner', 30000, 'rare'],
  ['banner_stars', 'banner', 40000, 'epic'], ['banner_synth', 'banner', 50000, 'epic'], ['banner_lava', 'banner', 75000, 'epic'], ['banner_matrix', 'banner', 100000, 'legendary'],
  ['banner_nebula', 'banner', 200000, 'legendary'], ['banner_gold', 'banner', 500000, 'mythic'],
  ['badge_duck', 'badge', 2000, 'common'], ['badge_target', 'badge', 3000, 'common'], ['badge_fire', 'badge', 3000, 'common'], ['badge_bolt', 'badge', 3000, 'common'],
  ['badge_alien', 'badge', 5000, 'common'], ['badge_clover', 'badge', 5000, 'common'], ['badge_moon', 'badge', 5000, 'common'], ['badge_brain', 'badge', 6000, 'common'],
  ['badge_skull', 'badge', 7000, 'common'], ['badge_ghost', 'badge', 8000, 'rare'], ['badge_rocket', 'badge', 10000, 'rare'], ['badge_rainbow', 'badge', 12000, 'rare'],
  ['badge_unicorn', 'badge', 15000, 'rare'], ['badge_diamond', 'badge', 25000, 'epic'], ['badge_dragon', 'badge', 50000, 'epic'], ['badge_trophy', 'badge', 100000, 'legendary'],
  ['badge_star', 'badge', 250000, 'mythic'],
  ['bubble_glow', 'bubble', 20000, 'rare'], ['bubble_frost', 'bubble', 30000, 'rare'], ['bubble_gold', 'bubble', 50000, 'epic'], ['bubble_fire', 'bubble', 60000, 'epic'],
  ['bubble_rainbow', 'bubble', 75000, 'legendary'], ['bubble_cosmic', 'bubble', 300000, 'mythic'],
];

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
    // Nyitva van-e a regisztráció (supabase/migrations/004_close_signups.sql).
    // Ha nem sikerül lekérdezni, zártnak vesszük.
    async signupsOpen() {
      try { return ok(await sb.rpc('signups_open')) === true; } catch { return false; }
    },
    // Kaszinó: minden sorsolás az adatbázisban (supabase/migrations/005_casino.sql)
    async casino(fn, args = {}) { return ok(await sb.rpc(fn, args)); },
    // Általános adatbázis-függvény hívás (025–027 migrációk: értesítések, statisztika, Mini-én, Vault)
    async rpc(fn, args = {}) { return ok(await sb.rpc(fn, args)); },
    // Valós idejű táblafigyelés (RLS szerint csak azt kapod meg, amit láthatsz)
    realtime(table, cb, { event = '*', filter } = {}) {
      const ch = sb.channel(`apex-rt-${table}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event, schema: 'public', table, ...(filter ? { filter } : {}) }, p => cb({ type: p.eventType, row: p.new, old: p.old }))
        .subscribe();
      return { unsubscribe: () => sb.removeChannel(ch) };
    },
    // Supabase Edge Function hívása a bejelentkezett felhasználó tokenjével
    async edge(name, { method = 'GET', body } = {}) {
      const s = ok(await sb.auth.getSession()).session;
      const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/${name}`, {
        method, headers: { Authorization: `Bearer ${s?.access_token || ''}`, apikey: SUPABASE_KEY, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { const e = new Error(data.error || data.message || `HTTP ${res.status}`); e.status = res.status; e.data = data; throw e; }
      return data;
    },
    async signUp({ password, username, role }) {
      if (!(await this.signupsOpen())) throw new Error(SIGNUPS_CLOSED_MSG);
      const free = ok(await sb.rpc('is_available', { p_username: username }));
      if (!free) throw new Error('Ez a felhasználónév már foglalt.');
      const data = ok(await sb.auth.signUp({
        email: loginId(username), password,
        options: { data: { username, role } },
      }));
      return { session: data.session };
    },
    async signIn(username, password) {
      ok(await sb.auth.signInWithPassword({ email: loginId(username), password }));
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
    // Profilkép: avatars/<saját id>/<időbélyeg>.webp — a régieket töröljük (supabase/migrations/008_profile_custom.sql)
    async uploadAvatar(blob) {
      const s = ok(await sb.auth.getSession()).session, uid = s.user.id;
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const path = `${uid}/${Date.now()}.${ext}`;
      const st = sb.storage.from('avatars');
      const old = ((await st.list(uid)).data || []).map(f => `${uid}/${f.name}`);
      ok(await st.upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false }));
      if (old.length) await st.remove(old).catch(() => {});
      return st.getPublicUrl(path).data.publicUrl;
    },
    // Chat kép: chat-images/<saját id>/<időbélyeg>-<véletlen>.<kit> (supabase/migrations/024_chat_images.sql)
    async uploadChatImage(blob) {
      const s = ok(await sb.auth.getSession()).session, uid = s.user.id;
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }[blob.type] || 'webp';
      const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const st = sb.storage.from('chat-images');
      ok(await st.upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false }));
      return st.getPublicUrl(path).data.publicUrl;
    },
    async removeAvatar() {
      const s = ok(await sb.auth.getSession()).session, uid = s.user.id, st = sb.storage.from('avatars');
      const old = ((await st.list(uid)).data || []).map(f => `${uid}/${f.name}`);
      if (old.length) await st.remove(old).catch(() => {});
    },
    profile,
    // Mindenki (a troll bolt célpont-listájához)
    async users() { return Promise.all((ok(await sb.from('profiles').select('*').order('username')) || []).map(decorate)); },
    // Troll bolt (supabase/migrations/009_troll_shop.sql)
    troll: {
      shop: async () => ok(await sb.rpc('troll_shop')),
      buy: async (kind, target, payload = {}) => ok(await sb.rpc('troll_buy', { p_kind: kind, p_target: target, p_payload: payload })),
    },
    // Kozmetika bolt (supabase/migrations/011_cosmetics.sql)
    cosm: {
      shop: async () => ok(await sb.rpc('cosm_shop')),
      buy: async item => ok(await sb.rpc('cosm_buy', { p_item: item })),
      equip: async (slot, item) => ok(await sb.rpc('cosm_equip', { p_slot: slot, p_item: item })),
    },
    // Privát üzenetek (supabase/migrations/022_direct_messages.sql)
    dm: {
      threads: async () => ok(await sb.rpc('dm_threads')),
      history: async (peer, limit = 80) => ok(await sb.rpc('dm_history', { p_peer: peer, p_limit: limit })),
      send: async (peer, content) => ok(await sb.from('direct_messages').insert({ recipient: peer, content }).select().single()),
      read: async peer => ok(await sb.rpc('dm_read', { p_peer: peer })),
      // onRead: a „Látta” jelzéshez (025: read_at frissül, amikor a címzett megnyitja a beszélgetést)
      live(onMessage, onRead) {
        return sb.channel('apex-dm-' + Math.random().toString(36).slice(2))
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, ({ new: m }) => onMessage?.(m))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'direct_messages' }, ({ new: m }) => { if (m?.read_at) onRead?.(m); })
          .subscribe();
      },
    },
    forget(id) { id ? profileCache.delete(id) : profileCache.clear(); rolesCache = null; },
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
    // Közös 3D csarnok (hangout.html): jelenlét + gyors helyzet-üzenetek.
    // Csak megjelenítés: pénz, vásárlás, avatar-mentés NEM megy ezen át.
    hangout(me, { onPeers, onMsg } = {}) {
      const ch = sb.channel('apex-hangout', { config: { presence: { key: me.id }, broadcast: { self: false } } });
      ch.on('presence', { event: 'sync' }, () => onPeers?.(Object.keys(ch.presenceState())))
        .on('broadcast', { event: 'hg' }, ({ payload }) => onMsg?.(payload))
        .subscribe(async status => { if (status === 'SUBSCRIBED') await ch.track({ id: me.id, at: Date.now() }); });
      return {
        send: payload => ch.send({ type: 'broadcast', event: 'hg', payload: { ...payload, id: me.id } }),
        leave: () => sb.removeChannel(ch),
      };
    },
    room(me, { onPresence, onTyping, onSignal } = {}, where = {}) {
      let extra = { ...where };
      const ch = sb.channel('apex-room', { config: { presence: { key: me.id } } });
      ch.on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        onPresence?.(Object.values(state).filter(l => l.length).map(mergePresence));
      })
        .on('broadcast', { event: 'typing' }, ({ payload }) => onTyping?.(payload))
        .on('broadcast', { event: 'signal' }, ({ payload }) => onSignal?.(payload))
        .subscribe(async status => {
          if (status === 'SUBSCRIBED') await ch.track(presenceOf(me, extra));
        });
      return {
        typing: channel => ch.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, username: me.username, display_name: me.display_name, channel } }),
        retrack: (e) => { if (e) extra = { ...extra, ...e }; return ch.track(presenceOf(me, extra)); },
        signal: payload => ch.send({ type: 'broadcast', event: 'signal', payload: { ...payload, from: me.username } }),
      };
    },
    events(onEvent) {
      return sb.channel('apex-events')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_events' }, ({ new: e }) => onEvent?.(e))
        .subscribe();
    },
    async banner() {
      const rows = ok(await sb.from('admin_events').select('*').eq('kind', 'banner').order('created_at', { ascending: false }).limit(1));
      return rows[0] || null;
    },
    admin: {
      users: async () => Promise.all((ok(await sb.rpc('admin_users')) || []).map(decorate)),
      stats: async () => ok(await sb.rpc('admin_stats')),
      setRole: async (id, role) => { ok(await sb.rpc('admin_set_role', { p_user: id, p_role: role })); profileCache.delete(id); },
      setTitle: async (id, title) => { ok(await sb.rpc('admin_set_title', { p_user: id, p_title: title || '' })); profileCache.delete(id); },
      mute: async (id, minutes) => { ok(await sb.rpc('admin_mute', { p_user: id, p_minutes: minutes })); profileCache.delete(id); },
      deleteUser: async id => { ok(await sb.rpc('admin_delete_user', { p_user: id })); profileCache.delete(id); },
      saveChannel: async c => ok(await sb.rpc('admin_save_channel', { p_id: c.id, p_name: c.name, p_description: c.description || '', p_min_rank: +c.min_rank || 0, p_sort: +c.sort || 100 })),
      allChannels: async () => ok(await sb.from('channels').select('*').order('sort')),
      deleteChannel: async id => ok(await sb.rpc('admin_delete_channel', { p_id: id })),
      clearChannel: async id => ok(await sb.rpc('admin_clear_channel', { p_id: id })),
      announce: async (channel, text) => ok(await sb.rpc('admin_announce', { p_channel: channel, p_content: text })),
      event: async (kind, target = null, payload = {}) => ok(await sb.rpc('admin_event', { p_kind: kind, p_target: target, p_payload: payload })),
      casinoBalances: async () => ok(await sb.rpc('admin_casino_balances')),
      giveCoins: async (id, amount) => ok(await sb.rpc('admin_casino_give', { p_user: id, p_amount: amount })),
      casinoRigs: async () => ok(await sb.rpc('admin_casino_rigs')),
      setRig: async (id, mode) => ok(await sb.rpc('admin_casino_rig', { p_user: id, p_mode: mode || '' })),
      log: async () => {
        const rows = ok(await sb.from('admin_log').select('*').order('created_at', { ascending: false }).limit(150));
        return Promise.all(rows.map(async r => ({ ...r, actor_name: (await profile(r.actor))?.username || '—' })));
      },
    },
    async submitScore(score, game = 'nyomvonal') { ok(await sb.from('highscores').insert({ score, game })); },
    async topScores(game = 'nyomvonal') {
      // 020 óta szerveroldali lista (adminok nélkül); régi adatbázison a táblából olvas
      const { data: top, error } = await sb.rpc('score_top', { p_game: game });
      if (!error) return Promise.all((top || []).map(async r => ({ ...r, profile: await profile(r.user_id) })));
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
  const KEY = 'apex-demo-db-v2', SKEY = 'apex-demo-session-v2';
  const bus = 'BroadcastChannel' in self ? new BroadcastChannel('apex-demo') : null;
  const listeners = new Set();
  bus && (bus.onmessage = e => listeners.forEach(fn => fn(e.data)));
  const emit = ev => { bus?.postMessage(ev); listeners.forEach(fn => fn(ev)); };
  // 025–027 demó megfelelői (értesítések, olvasottság, statisztika, Mini-én, Vault)
  const extP = import('./demo-ext.js');
  const ext = async () => (await extP).bind({ load: () => load(), save: d => save(d), emit, meId: () => meId(), deco: u => deco(u), roles: DEFAULT_ROLES });

  const now = Date.now(), min = 60e3;
  const seed = () => ({
    seq: 100,
    users: [
      { id: 'u-bela',  username: 'kovacs.bela',  role: 'csoportvezeto', color: '#b7791f', pw: null },
      { id: 'u-anna',  username: 'szabo.anna',   role: 'minosegellenor', color: '#c05621', pw: null },
      { id: 'u-tomi',  username: 'nagy.tamas',   role: 'operator', color: '#2b6cb0', pw: null },
      { id: 'u-erika', username: 'toth.erika',   role: 'muszakvezeto', color: '#c53030', pw: null },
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
    channels: null, events: [], log: [],
    scores: [{ user_id: 'u-tomi', score: 340, created_at: new Date(now - 2e8).toISOString() }, { user_id: 'u-anna', score: 210, created_at: new Date(now - 3e8).toISOString() }],
  });
  const CHANNELS = [
    { id: 'altalanos', name: 'általános', description: 'Mindenkinek, mindenről', min_rank: 0 },
    { id: '91-szelektiv', name: '91-szelektív', description: 'Szelektív forrasztó állomás', min_rank: 0 },
    { id: '100-fa', name: '100-fa', description: 'Végszerelés (Final Assembly)', min_rank: 0 },
    { id: 'minoseg', name: 'minőség', description: 'Hibák, eltérések, visszajelzések', min_rank: 0 },
    { id: 'muszakatadas', name: 'műszakátadás', description: 'Átadás-átvétel, MVR bejegyzések', min_rank: 0 },
    { id: 'vezetoi', name: 'vezetői', description: 'Csak csoportvezetőtől felfelé', min_rank: 4 },
    { id: 'kaszino', name: 'kaszinó', description: 'A kaszinó nyilvános chatje', min_rank: 0 },
  ];
  const load = () => {
    let db; try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { db = seed(); }
    db.channels ||= CHANNELS.map((c, i) => ({ ...c, sort: (i + 1) * 10 }));
    if (!db.channels.some(c => c.id === 'kaszino')) db.channels.push({ ...CHANNELS.at(-1), sort: 9999 });
    db.events ||= []; db.log ||= [];
    return db;
  };
  const save = db => localStorage.setItem(KEY, JSON.stringify(db));
  if (!localStorage.getItem(KEY)) save(seed());

  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('apex:' + s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  // demó szintek a kaszinó-demó tárolójából (élesben a profiles.xp / level oszlop)
  let lvRaw = null, lvMap = {};
  const lvOf = id => {
    const raw = localStorage.getItem('apex-casino-demo');
    if (raw !== lvRaw) { lvRaw = raw; try { lvMap = JSON.parse(raw)?.lv || {}; } catch { lvMap = {}; } }
    const s = lvMap[id]; return s ? { xp: s.xp, level: s.level } : { xp: 0, level: 1 };
  };
  const deco = u => {
    if (!u) return null;
    const r = DEFAULT_ROLES.find(x => x.key === u.role) || DEFAULT_ROLES[0];
    const { pw, ...rest } = u;
    return { title: null, muted_until: null, ...rest, ...lvOf(u.id), organization: 'Debrecen Mfg', role_label: r.label, role_color: r.color, rank: r.rank };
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
      db.messages.push(m); save(db); emit({ type: 'insert', m: full(db, m) }); ext().then(x => x.onMessage(m));
    }, 2600 + Math.random() * 2500);
  }

  return {
    mode: 'demo',
    async roles() { return DEFAULT_ROLES; },
    async session() { return meId() ? { user: { id: meId() } } : null; },
    async signupsOpen() { return true; },
    async casino(fn, args = {}) {
      const x = await ext(); x.guard(fn, args);   // Vault: játék szünetel / téthatár / kitiltás (élesben az adatbázis)
      const r = await (await import('./casino/demo.js')).call(fn, args, meId() || 'me');
      x.afterCasino(fn, args, r);
      return r;
    },
    async rpc(fn, args = {}) { return (await ext()).rpc(fn, args); },
    realtime(table, cb) {
      const fn = ev => { if (ev.type === 'rt' && ev.table === table && (!ev.to || ev.to === meId())) cb({ type: ev.op, row: ev.row, old: ev.old }); };
      listeners.add(fn);
      return { unsubscribe: () => listeners.delete(fn) };
    },
    async edge(name) { return (await ext()).edge(name); },
    async signUp({ password, username, role }) {
      const db = load();
      if (db.users.some(u => u.username.toLowerCase() === username.toLowerCase())) throw new Error('Ez a felhasználónév már foglalt.');
      const r = DEFAULT_ROLES.find(x => x.key === role && x.self_select) ? role : 'operator';
      const u = { id: 'u-' + crypto.randomUUID(), username, role: r, color: ['#2f855a', '#2b6cb0', '#6b46c1', '#0f766e', '#be185d'][Math.floor(Math.random() * 5)], pw: await sha(password) };
      db.users.push(u); save(db); localStorage.setItem(SKEY, u.id);
      return { session: { user: { id: u.id } } };
    },
    async signIn(username, password) {
      const db = load(), i = username.trim().toLowerCase();
      const u = db.users.find(x => x.username.toLowerCase() === i);
      if (!u || !u.pw || u.pw !== await sha(password)) throw new Error('Hibás belépési adatok. Ellenőrizd a felhasználónevet és a jelszót.');
      localStorage.setItem(SKEY, u.id);
    },
    async signOut() { localStorage.removeItem(SKEY); },
    async me() { return deco(load().users.find(u => u.id === meId())); },
    async updateMe(fields) { const db = load(); Object.assign(db.users.find(u => u.id === meId()), fields); save(db); },
    async uploadAvatar(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); }); },
    async removeAvatar() {},
    async uploadChatImage(blob) { await new Promise(r => setTimeout(r, 400)); return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); }); },
    async profile(id) { return deco(load().users.find(u => u.id === id)); },
    async users() { return load().users.map(deco); },
    troll: {
      async shop() {
        const db = load(), me = deco(db.users.find(u => u.id === meId()));
        const st = await (await import('./casino/demo.js')).call('casino_state', {}, meId());
        const t = Date.now(), shields = Object.fromEntries(Object.entries(db.shields || {}).filter(([, v]) => new Date(v) > t));
        return { balance: st.balance, admin: (me?.rank || 0) >= 9, prices: DEMO_TROLL_PRICES, shields };
      },
      async buy(kind, target, payload = {}) {
        const db = load(), me = deco(db.users.find(u => u.id === meId())), adm = (me?.rank || 0) >= 9, pr = DEMO_TROLL_PRICES[kind];
        if (!pr) throw new Error('Ilyen trollkodás nincs a boltban.');
        const self = kind === 'shield' || kind === 'cleanse';
        if (!self && !target) throw new Error('Válassz célpontot.');
        if (!self && target === meId()) throw new Error('Saját magadat nem trollkodhatod. 😅');
        if (!adm && !self && db.shields?.[target] && new Date(db.shields[target]) > Date.now()) throw new Error('Neki most védőpajzsa van. 🛡️ Próbáld később.');
        const casino = await import('./casino/demo.js');
        let balance = (await casino.call('casino_state', {}, meId())).balance;
        if (!adm) { if (balance < pr.price) throw new Error(`Nincs elég coinod. Ez ${pr.price} coinba kerül.`); balance = casino.adminGive([meId()], -pr.price).balance; }
        if (kind === 'shield') { db.shields ||= {}; db.shields[meId()] = new Date(Math.max(Date.now(), new Date(db.shields[meId()] || 0)) + pr.minutes * 6e4).toISOString(); save(db); }
        else {
          const kinds = kind === 'cleanse' ? ['typo', 'cursor', 'comic', 'caps', 'uwu', 'pirate', 'yoda'] : [kind];
          const pay = kind === 'cleanse' ? { minutes: 0, self: true } : { ...(pr.minutes ? { minutes: pr.minutes } : {}), ...(kind === 'rain' ? { emoji: payload.emoji } : {}), ...(kind === 'shout' ? { text: String(payload.text || '').slice(0, 40) } : {}), paid: true, price: adm ? 0 : pr.price };
          for (const k of kinds) { const e = { id: Date.now() + Math.random(), kind: k, target: self ? meId() : target, payload: pay, created_by: meId(), created_at: new Date().toISOString() }; db.events.push(e); emit({ type: 'admin_event', e }); }
          db.events = db.events.slice(-60); save(db);
        }
        return { balance, free: adm, price: adm ? 0 : pr.price, shield_until: db.shields?.[meId()] || null };
      },
    },
    cosm: {
      async shop() {
        const db = load(), u = db.users.find(x => x.id === meId()), adm = (deco(u)?.rank || 0) >= 9;
        const st = await (await import('./casino/demo.js')).call('casino_state', {}, meId());
        return { balance: st.balance, admin: adm, owned: (db.cosm || {})[meId()] || [],
          items: DEMO_COSM.map(([id, slot, price, rarity]) => ({ id, slot, price, rarity })),
          equipped: { name: u.cx_name || null, frame: u.cx_frame || null, banner: u.cx_banner || null, badge: u.cx_badge || null, bubble: u.cx_bubble || null } };
      },
      async buy(item) {
        const db = load(), it = DEMO_COSM.find(x => x[0] === item), adm = (deco(db.users.find(x => x.id === meId()))?.rank || 0) >= 9;
        if (!it) throw new Error('Ilyen tétel nincs a boltban.');
        if (adm) throw new Error('Adminisztrátorként minden kinézet ingyen a tiéd, csak vedd fel. 👑');
        db.cosm ||= {}; const own = db.cosm[meId()] ||= [];
        if (own.includes(item)) throw new Error('Ez már a tiéd.');
        const casino = await import('./casino/demo.js');
        const bal = (await casino.call('casino_state', {}, meId())).balance;
        if (bal < it[2]) throw new Error(`Nincs elég coinod. Ez ${it[2]} coinba kerül.`);
        const r = casino.adminGive([meId()], -it[2]); own.push(item); save(db);
        return { balance: r.balance, item };
      },
      async equip(slot, item) {
        const db = load(), u = db.users.find(x => x.id === meId()), adm = (deco(u)?.rank || 0) >= 9;
        if (item) {
          const it = DEMO_COSM.find(x => x[0] === item);
          if (!it || it[1] !== slot) throw new Error('Ez a tétel nem ide való.');
          if (!adm && !((db.cosm || {})[meId()] || []).includes(item)) throw new Error('Ezt még meg kell venned.');
        }
        u['cx_' + slot] = item || null; save(db);
        return { slot, item };
      },
    },
    dm: (() => {
      const pair = (m, me, peer) => (m.sender === me && m.recipient === peer) || (m.sender === peer && m.recipient === me);
      const put = (db, m) => { db.dms ||= []; db.dms.push(m); save(db); emit({ type: 'dm', m }); ext().then(x => x.onDm(m)); return m; };
      return {
        async threads() {
          const db = load(), me = meId(), by = new Map();
          for (const m of db.dms || []) {
            if (m.sender !== me && m.recipient !== me) continue;
            const peer = m.sender === me ? m.recipient : m.sender, t = by.get(peer) || { peer, unread: 0 };
            Object.assign(t, { last_content: m.content, last_at: m.created_at, last_from_me: m.sender === me });
            if (m.recipient === me && !m.read_at) t.unread++;
            by.set(peer, t);
          }
          return [...by.values()].sort((x, y) => y.last_at.localeCompare(x.last_at));
        },
        async history(peer, limit = 80) { const me = meId(); return (load().dms || []).filter(m => pair(m, me, peer)).slice(-limit); },
        async send(peer, content) {
          const db = load(), u = db.users.find(x => x.id === meId());
          if (u?.muted_until && new Date(u.muted_until) > new Date()) throw new Error('row-level security');
          const m = put(db, { id: ++db.seq, sender: meId(), recipient: peer, content, created_at: new Date().toISOString(), read_at: null });
          // a demó-botok néha visszaírnak
          const bot = db.users.find(x => x.id === peer && !x.pw);
          if (bot && Math.random() < .8) setTimeout(() => {
            const d = load(), lines = ['Szia! 👋', 'Na, mennyit nyertél ma? 😄', 'Épp a rulettnél vagyok, majd írok!', 'Haha, jó! 😂', 'Most nem érek rá, műszak van.', 'Küldj egy kis coint, és megbocsátok. 🪙'];
            put(d, { id: ++d.seq, sender: peer, recipient: meId(), content: lines[Math.floor(Math.random() * lines.length)], created_at: new Date().toISOString(), read_at: null });
          }, 2200 + Math.random() * 2500);
          return m;
        },
        async read(peer) {
          const db = load(), me = meId(), changed = [];
          for (const m of db.dms || []) if (m.recipient === me && m.sender === peer && !m.read_at) { m.read_at = new Date().toISOString(); changed.push(m); }
          save(db); changed.forEach(m => emit({ type: 'dm_read', m }));
          (await ext()).readLink('dm:' + peer);
          return changed.length;
        },
        live(onMessage, onRead) {
          const fn = ev => {
            if (ev.type === 'dm' && (ev.m.sender === meId() || ev.m.recipient === meId())) onMessage?.(ev.m);
            if (ev.type === 'dm_read' && ev.m.sender === meId()) onRead?.(ev.m);
          };
          listeners.add(fn);
          return { unsubscribe: () => listeners.delete(fn) };
        },
      };
    })(),
    forget() {},
    async channels() { const db = load(), me = deco(db.users.find(u => u.id === meId())); return db.channels.filter(c => c.min_rank <= (me?.rank || 0)).sort((a, b) => a.sort - b.sort); },
    async messages(channelId, limit = 80) { const db = load(); return db.messages.filter(m => m.channel_id === channelId).slice(-limit).map(m => full(db, m)); },
    async send(channelId, content) {
      const db = load(), u = db.users.find(x => x.id === meId());
      if (u?.muted_until && new Date(u.muted_until) > new Date()) throw new Error('row-level security');
      const m = { id: ++db.seq, channel_id: channelId, user_id: meId(), content, created_at: new Date().toISOString() };
      db.messages.push(m); save(db); emit({ type: 'insert', m: full(db, m) }); ext().then(x => x.onMessage(m));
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
    hangout(me, { onPeers, onMsg } = {}) {
      const seen = new Map();
      const fn = ev => { if (ev.type === 'hg' && ev.p.id !== me.id) { seen.set(ev.p.id, Date.now()); onMsg?.(ev.p); } };
      listeners.add(fn);
      const beat = () => { const t = Date.now(); for (const [k, v] of seen) if (t - v > 6000) seen.delete(k); onPeers?.([me.id, ...seen.keys()]); };
      const iv = setInterval(beat, 2000); beat();
      return { send: payload => bus?.postMessage({ type: 'hg', p: { ...payload, id: me.id } }), leave: () => { clearInterval(iv); listeners.delete(fn); } };
    },
    room(me, { onPresence, onTyping, onSignal } = {}, where = {}) {
      let extra = { ...where };
      const peers = new Map();
      const bots = load().users.filter(u => !u.pw).slice(0, 3).map(deco);
      const sync = () => {
        const t = Date.now();
        for (const [k, v] of peers) if (t - v.at > 7000) peers.delete(k);
        const by = new Map([[me.id, [presenceOf(me, extra)]]]);
        for (const p of [...bots, ...peers.values()]) by.set(p.id, [...(by.get(p.id) || []), p]);
        onPresence?.([...by.values()].map(mergePresence));
      };
      const beat = () => emit({ type: 'presence', p: presenceOf(me, extra) });
      listeners.add(ev => {
        if (ev.type === 'presence') { peers.set(`${ev.p.id}:${ev.p.where}`, ev.p); sync(); }
        if (ev.type === 'typing') onTyping?.(ev.payload);
        if (ev.type === 'signal') onSignal?.(ev.payload);
      });
      beat(); sync(); setInterval(() => { beat(); sync(); }, 3000);
      return {
        typing: channel => emit({ type: 'typing', payload: { id: me.id, username: me.username, display_name: me.display_name, channel } }),
        retrack: (e) => { if (e) extra = { ...extra, ...e }; beat(); sync(); },
        signal: payload => emit({ type: 'signal', payload: { ...payload, from: me.username } }),
      };
    },
    events(onEvent) {
      const fn = ev => { if (ev.type === 'admin_event' && (!ev.e.target || ev.e.target === meId())) onEvent?.(ev.e); };
      listeners.add(fn);
      return { unsubscribe: () => listeners.delete(fn) };
    },
    async banner() { return [...load().events].reverse().find(e => e.kind === 'banner') || null; },
    admin: (() => {
      const guard = () => { const db = load(), me = deco(db.users.find(u => u.id === meId())); if ((me?.rank || 0) < 9) throw new Error('Nincs jogosultságod ehhez (csak adminisztrátor).'); return db; };
      const note = (db, action, detail) => db.log.unshift({ id: Date.now() + Math.random(), actor: meId(), action, detail, created_at: new Date().toISOString() });
      const fire = (db, kind, target = null, payload = {}) => { const e = { id: Date.now() + Math.random(), kind, target, payload, created_by: meId(), created_at: new Date().toISOString() }; db.events.push(e); db.events = db.events.slice(-60); return e; };
      const uname = (db, id) => db.users.find(u => u.id === id)?.username || 'mindenki';
      const commit = (db, ...evs) => { save(db); evs.filter(Boolean).forEach(e => emit({ type: 'admin_event', e })); };
      return {
        async users() { const db = guard(); return db.users.map(u => ({ ...deco(u), messages: db.messages.filter(m => m.user_id === u.id).length, last_message: db.messages.filter(m => m.user_id === u.id).at(-1)?.created_at || null, created_at: u.created_at || new Date(now - 864e5 * 30).toISOString() })); },
        async stats() {
          const db = guard(), t = Date.now(), day = new Date(); day.setHours(0, 0, 0, 0);
          const cnt = {}; for (const m of db.messages) if (m.user_id) cnt[m.user_id] = (cnt[m.user_id] || 0) + 1;
          return {
            users: db.users.length, messages: db.messages.length, today: db.messages.filter(m => new Date(m.created_at) >= day).length,
            muted: db.users.filter(u => u.muted_until && new Date(u.muted_until) > t).length, events: db.events.length,
            hours: Array.from({ length: 24 }, (_, g) => db.messages.filter(m => { const d = t - new Date(m.created_at); return d < (24 - g) * 36e5 && d >= (23 - g) * 36e5; }).length),
            channels: db.channels.map(c => ({ id: c.id, name: c.name, cnt: db.messages.filter(m => m.channel_id === c.id).length })).sort((a, b) => b.cnt - a.cnt),
            top: Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, c]) => ({ username: uname(db, id), color: db.users.find(u => u.id === id)?.color, cnt: c })),
            roles: DEFAULT_ROLES.map(r => ({ ...r, cnt: db.users.filter(u => u.role === r.key).length })),
          };
        },
        async setRole(id, role) { const db = guard(), u = db.users.find(x => x.id === id); if (role !== 'admin' && u.role === 'admin' && db.users.filter(x => x.role === 'admin').length <= 1) throw new Error('Az utolsó adminisztrátort nem lehet lefokozni.'); u.role = role; note(db, 'beosztás', `${u.username} → ${role}`); commit(db, fire(db, 'profile', null, { id })); },
        async setTitle(id, title) { const db = guard(), u = db.users.find(x => x.id === id); u.title = (title || '').trim().slice(0, 40) || null; note(db, 'címke', `${u.username}: ${u.title || '(törölve)'}`); commit(db, fire(db, 'profile', null, { id })); },
        async mute(id, minutes) { const db = guard(), u = db.users.find(x => x.id === id); if (id === meId() && minutes > 0) throw new Error('Saját magadat nem némíthatod le.'); u.muted_until = minutes > 0 ? new Date(Date.now() + minutes * 6e4).toISOString() : null; note(db, minutes > 0 ? 'némítás' : 'némítás feloldva', u.username); commit(db, fire(db, 'muted', id, { until: u.muted_until, minutes })); },
        async deleteUser(id) { const db = guard(); if (id === meId()) throw new Error('Saját magadat nem törölheted.'); note(db, 'fiók törölve', uname(db, id)); db.users = db.users.filter(u => u.id !== id); db.messages.forEach(m => { if (m.user_id === id) m.user_id = null; }); commit(db); },
        async allChannels() { return load().channels.sort((a, b) => a.sort - b.sort); },
        async saveChannel(c) { const db = guard(), i = db.channels.findIndex(x => x.id === c.id), row = { id: c.id, name: c.name, description: c.description || '', min_rank: +c.min_rank || 0, sort: +c.sort || 100 }; i >= 0 ? db.channels[i] = row : db.channels.push(row); note(db, 'csatorna mentve', '#' + c.id); commit(db, fire(db, 'channels')); },
        async deleteChannel(id) { const db = guard(); if (id === 'altalanos') throw new Error('Az #általános csatorna nem törölhető.'); db.channels = db.channels.filter(c => c.id !== id); db.messages = db.messages.filter(m => m.channel_id !== id); note(db, 'csatorna törölve', '#' + id); commit(db, fire(db, 'channels')); },
        async clearChannel(id) { const db = guard(), n = db.messages.filter(m => m.channel_id === id).length; db.messages = db.messages.filter(m => m.channel_id !== id); const m = { id: ++db.seq, channel_id: id, user_id: null, content: '🧹 Az adminisztrátor kitakarította a csatornát.', created_at: new Date().toISOString() }; db.messages.push(m); note(db, 'csatorna ürítve', `#${id} (${n} üzenet)`); commit(db, fire(db, 'cleared', null, { channel: id })); emit({ type: 'insert', m: full(db, m) }); return n; },
        async announce(channel, text) { const db = guard(), m = { id: ++db.seq, channel_id: channel, user_id: null, content: '📢 ' + text, created_at: new Date().toISOString() }; db.messages.push(m); note(db, 'közlemény', `#${channel}: ${text}`); save(db); emit({ type: 'insert', m: full(db, m) }); },
        async event(kind, target = null, payload = {}) { const db = guard(); note(db, 'esemény: ' + kind, uname(db, target)); commit(db, fire(db, kind, target, payload)); },
        async casinoBalances() { const db = guard(); return (await import('./casino/demo.js')).adminBalances(db.users.map(u => u.id)); },
        async giveCoins(id, amount) { const db = guard(); const r = (await import('./casino/demo.js')).adminGive(id ? [id] : db.users.map(u => u.id), amount); note(db, 'coin', `${uname(db, id)}: ${amount > 0 ? '+' : ''}${amount}`); save(db); return r; },
        async casinoRigs() { guard(); return (await import('./casino/demo.js')).adminRigs(); },
        async setRig(id, mode) { const db = guard(); (await import('./casino/demo.js')).adminSetRig(id, mode); note(db, 'szerencse', `${uname(db, id)}: ${mode === 'win' ? 'mindig nyer' : mode === 'lose' ? 'mindig veszít' : 'normál'}`); save(db); return { user: id, mode: mode || null }; },
        async log() { const db = guard(); return db.log.slice(0, 150).map(r => ({ ...r, actor_name: uname(db, r.actor) })); },
        // csak demóban: a /sudo parancs adminná tesz, hogy ki lehessen próbálni a panelt
        async sudo() { const db = load(), u = db.users.find(x => x.id === meId()); u.role = 'admin'; save(db); },
      };
    })(),
    async submitScore(score) { const db = load(); db.scores.push({ user_id: meId(), score, created_at: new Date().toISOString() }); save(db); },
    async topScores() {
      const db = load(), best = new Map();
      const hidden = new Set(db.users.filter(u => u.role === 'admin').map(u => u.id));
      for (const s of [...db.scores].sort((a, b) => b.score - a.score)) if (!best.has(s.user_id) && !hidden.has(s.user_id)) best.set(s.user_id, s);
      return [...best.values()].slice(0, 10).map(s => ({ ...s, profile: deco(db.users.find(u => u.id === s.user_id)) }));
    },
  };
}
