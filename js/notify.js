// =====================================================================
//  KÖZPONTI ÉRTESÍTÉSEK (025_notifications_reads_stats.sql)
//  Egy közös értesítési központ az egész oldalnak: Apex chat, Kaszi chat,
//  privát üzenetek, coin utalás, admin jóváírás, rendszerüzenetek.
//
//   · harang gomb + olvasatlan számláló (a lap címében is)
//   · lenyíló központ: előzmények, szűrők, olvasott/olvasatlan, beállítások
//   · valós idejű érkezés (Realtime), felugró értesítés (toast)
//   · több fül szinkronban (BroadcastChannel), egy értesítés csak egy fülön
//     ugrik fel, és ott sem, ahol épp azt a beszélgetést nézed
//   · húzással: jobbra = olvasott, balra = elrejtés (nem törlés)
// =====================================================================
import { blinkTab, setRealTitle } from './tabblink.js';
import { swipe, elastic, burst, ago, esc } from './ui/fx.js';

const ICON = { dm: '✉️', chat: '💬', mention: '@', pay: '🪙', coins: '👑', system: '📣', avatar: '🧑‍🎨', kudos: '🙏', guestbook: '📖' };
const SRC_LABEL = { apex: 'Apex chat', kaszi: 'Kaszi chat', dm: 'Privát', casino: 'Kaszinó', system: 'Rendszer' };
const FILTERS = [['all', 'Mind'], ['unread', 'Olvasatlan'], ['chat', 'Chat'], ['casino', 'Kaszinó']];
const TAB_ID = Math.random().toString(36).slice(2);

/**
 * @param {{api:any, me:any, host:Element, before?:Element|null, skin?:'casino'|'app'|'vault',
 *          navigate?:(link:string, n:any)=>boolean|Promise<boolean>, isViewing?:(link:string)=>boolean}} o
 */
export function mountNotifications({ api, me, host, before = null, skin = 'app', navigate, isViewing }) {
  if (!api.rpc) return null;
  const bell = document.createElement('button');
  bell.type = 'button'; bell.className = `nc-bell nc-${skin}`; bell.id = 'ncBell';
  bell.setAttribute('aria-haspopup', 'dialog'); bell.setAttribute('aria-expanded', 'false'); bell.setAttribute('aria-label', 'Értesítések');
  bell.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.2c0 .7-.2 1.4-.6 2L4 16.5h16l-1.4-2.3c-.4-.6-.6-1.3-.6-2V9a6 6 0 0 0-6-6z" fill="currentColor"/><path d="M9.5 19a2.5 2.5 0 0 0 5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><b class="nc-n" hidden>0</b>`;
  host.insertBefore(bell, before);

  const panel = document.createElement('section');
  panel.className = `nc-panel nc-${skin}`; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Értesítési központ');
  panel.innerHTML = `
    <header class="nc-head"><div><b>Értesítések</b><small id="ncSub">Betöltés…</small></div>
      <button type="button" class="nc-ic" data-nc="readall" title="Mind olvasott">✓✓</button>
      <button type="button" class="nc-ic" data-nc="prefs" title="Értesítési beállítások" aria-expanded="false">⚙</button>
      <button type="button" class="nc-ic" data-nc="close" aria-label="Bezárás">×</button></header>
    <nav class="nc-filters" role="tablist">${FILTERS.map(([k, t], i) => `<button type="button" role="tab" data-f="${k}" aria-selected="${i === 0}">${t}</button>`).join('')}</nav>
    <div class="nc-prefs" hidden></div>
    <div class="nc-scroll"><ol class="nc-list" aria-live="polite"><li class="nc-empty">Betöltés…</li></ol></div>
    <footer class="nc-foot">Húzd jobbra: olvasott · balra: elrejtés</footer>`;
  document.body.append(panel);
  const list = panel.querySelector('.nc-list'), sub = panel.querySelector('#ncSub'), prefsBox = panel.querySelector('.nc-prefs');
  elastic(panel.querySelector('.nc-scroll'));

  const toasts = document.createElement('div');
  toasts.className = `nc-toasts nc-${skin}`; toasts.setAttribute('aria-live', 'polite');
  document.body.append(toasts);

  const items = new Map();   // id → értesítés
  let filter = 'all', unread = 0, open = false, loaded = false, more = true, loading = false;
  let prefs = { toast: true, sound: true };
  const bc = 'BroadcastChannel' in self ? new BroadcastChannel('apex-notify-' + me.id) : null;
  let focusedTab = document.hasFocus() ? TAB_ID : null;
  const baseTitle = document.title;

  // ---------------------------------------------------------------- számláló
  function setCount(n) {
    unread = Math.max(0, n | 0);
    const b = bell.querySelector('.nc-n');
    const was = b.textContent;
    b.hidden = !unread; b.textContent = unread > 99 ? '99+' : unread;
    bell.classList.toggle('has', !!unread);
    bell.setAttribute('aria-label', unread ? `Értesítések, ${unread} olvasatlan` : 'Értesítések');
    if (unread && String(unread) !== was) { bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring'); }
    setRealTitle((unread ? `(${unread > 99 ? '99+' : unread}) ` : '') + baseTitle.replace(/^\(\d+\+?\) /, ''));
    sub.textContent = unread ? `${unread} olvasatlan` : 'Minden olvasva ✨';
    listeners.forEach(f => f(unread));
  }
  const listeners = new Set();
  async function recount() { try { const r = await api.rpc('notif_unread'); setCount(r?.total || 0); } catch {} }

  // ---------------------------------------------------------------- lista
  const match = n => filter === 'all' || (filter === 'unread' && !n.read_at)
    || (filter === 'chat' && ['dm', 'chat', 'mention'].includes(n.kind)) || (filter === 'casino' && ['pay', 'coins', 'system', 'avatar'].includes(n.kind));
  function rowHtml(n) {
    const av = n.actor_avatar ? `<span class="nc-av img"><img src="${esc(n.actor_avatar)}" alt="" loading="lazy"></span>`
      : n.actor_name ? `<span class="nc-av" style="--c:${esc(n.actor_color || '#7c5cff')}">${esc((n.actor_name || '?').slice(0, 1).toUpperCase())}</span>` : `<span class="nc-av sys">${ICON[n.kind] || '🔔'}</span>`;
    return `<div class="nc-swipe"><span class="nc-act l">✓ Olvasott</span><span class="nc-act r">Elrejtés</span></div>
      <button type="button" class="nc-row" data-id="${n.id}">
        ${av}<i class="nc-kind k-${esc(n.kind)}" aria-hidden="true">${ICON[n.kind] || '🔔'}</i>
        <span class="nc-tx"><b>${esc(n.title)}${n.count > 1 ? ` <em>×${n.count}</em>` : ''}</b>${n.body ? `<span>${esc(n.body.replace(/^\[re:[^\]]*(\]|$)\s*/, "↩ ").replace(/\[poll:\d+\]\s*/, "📊 "))}</span>` : ''}
          <small>${esc(SRC_LABEL[n.source] || n.source)} · <time datetime="${esc(n.updated_at)}">${ago(n.updated_at)}</time></small></span>
        ${n.read_at ? '' : '<i class="nc-dot" aria-label="olvasatlan"></i>'}
      </button>`;
  }
  function render() {
    const rows = [...items.values()].filter(match).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    if (!rows.length) { list.innerHTML = `<li class="nc-empty"><span>🔕</span>${loaded ? (filter === 'unread' ? 'Nincs olvasatlan értesítésed.' : 'Itt jelennek meg az üzenetek, említések és coin-utalások.') : 'Betöltés…'}</li>`; return; }
    list.innerHTML = rows.map((n, i) => `<li class="nc-item${n.read_at ? '' : ' unread'}" data-id="${n.id}" style="--d:${Math.min(i, 10) * 22}ms">${rowHtml(n)}</li>`).join('')
      + (more && filter !== 'unread' ? '<li class="nc-more"><button type="button" data-nc="more">Korábbiak betöltése</button></li>' : '');
    list.querySelectorAll('.nc-item').forEach(li => wireSwipe(li));
  }
  async function load(before = null) {
    if (loading) return; loading = true;
    try {
      const rows = await api.rpc('notif_list', { p_limit: 40, p_before: before });
      rows.forEach(n => items.set(n.id, n));
      more = rows.length === 40; loaded = true; render();
    } catch (err) { list.innerHTML = `<li class="nc-empty"><span>⚠️</span>${/notif_list|does not exist|could not find/i.test(err?.message || '') ? 'Az értesítések adatbázisa még nincs beállítva (025_notifications_reads_stats.sql).' : 'Nem sikerült betölteni az értesítéseket.'}</li>`; }
    loading = false;
  }

  function wireSwipe(li) {
    const row = li.querySelector('.nc-row'), id = Number(li.dataset.id);
    swipe(row, {
      threshold: 90,
      onMove: d => { row.style.transform = `translateX(${d}px)`; li.classList.toggle('to-read', d > 30); li.classList.toggle('to-hide', d < -30); },
      onEnd: dir => {
        row.style.transition = 'transform .25s'; setTimeout(() => (row.style.transition = ''), 260);
        li.classList.remove('to-read', 'to-hide');
        if (dir > 0) { row.style.transform = ''; markRead([id]); }
        else if (dir < 0) { row.style.transform = 'translateX(-110%)'; li.classList.add('gone'); setTimeout(() => dismiss(id), 220); }
        else row.style.transform = '';
      },
    });
  }

  // ---------------------------------------------------------------- műveletek
  async function markRead(ids, { silent = false } = {}) {
    const fresh = ids.filter(id => items.get(id) && !items.get(id).read_at);
    const total = fresh.reduce((s, id) => s + (items.get(id)?.count || 1), 0);
    fresh.forEach(id => { items.get(id).read_at = new Date().toISOString(); });
    if (fresh.length) { setCount(unread - total); render(); }
    if (!silent) bc?.postMessage({ t: 'read', ids });
    try { await api.rpc('notif_read', { p_ids: ids }); } catch {}
  }
  async function readAll() {
    items.forEach(n => { n.read_at ||= new Date().toISOString(); });
    setCount(0); render(); bc?.postMessage({ t: 'readall' });
    burst(panel.querySelector('[data-nc=readall]'), undefined, { count: 14, shape: 'spark' });
    try { await api.rpc('notif_read_all'); } catch {}
  }
  async function dismiss(id) {
    const n = items.get(id); if (!n) return;
    if (!n.read_at) setCount(unread - (n.count || 1));
    items.delete(id); render(); bc?.postMessage({ t: 'dismiss', id });
    try { await api.rpc('notif_dismiss', { p_id: id }); } catch {}
  }
  // egy beszélgetés megnyitásakor (pl. 'dm:<id>', 'ch:altalanos') a hozzá tartozó értesítések olvasottak
  function readLink(link) {
    const ids = [...items.values()].filter(n => n.link === link && !n.read_at).map(n => n.id);
    if (ids.length) { const total = ids.reduce((s, id) => s + (items.get(id).count || 1), 0); ids.forEach(id => { items.get(id).read_at = new Date().toISOString(); }); setCount(unread - total); render(); }
    setTimeout(recount, 900);
  }
  async function go(n) {
    if (!n.read_at) markRead([n.id]);
    setOpen(false);
    const link = n.link || '';
    if (navigate && await navigate(link, n)) return;
    const [k, v] = link.split(':');
    if (k === 'dm') location.href = 'app.html?dm=' + encodeURIComponent(v);
    else if (k === 'ch') location.href = v === 'kaszino' ? 'casino.html?chat=1' : 'app.html?ch=' + encodeURIComponent(v);
    else if (k === 'casino') location.href = 'casino.html';
    else if (k === 'avatar') location.href = 'casino.html?mini=1';
    else if (k === 'gb') location.href = 'app.html?gb=' + encodeURIComponent(v);
    else if (k === 'cm') location.href = 'app.html?cm=home';
  }

  // ---------------------------------------------------------------- panel
  function place() {
    const r = bell.getBoundingClientRect(), w = Math.min(400, innerWidth - 16);
    panel.style.width = w + 'px';
    panel.style.top = Math.round(r.bottom + 10) + 'px';
    panel.style.left = Math.round(Math.max(8, Math.min(r.right - w, innerWidth - w - 8))) + 'px';
  }
  function setOpen(v) {
    open = v; panel.hidden = !v; bell.setAttribute('aria-expanded', String(v));
    if (v) { place(); panel.classList.remove('in'); void panel.offsetWidth; panel.classList.add('in'); if (!loaded) load(); else render(); }
  }
  bell.addEventListener('click', e => { e.stopPropagation(); setOpen(!open); });
  document.addEventListener('click', e => { if (open && !e.target.closest('.nc-panel,.nc-bell')) setOpen(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) { setOpen(false); bell.focus(); } });
  addEventListener('resize', () => open && place());
  panel.addEventListener('click', e => {
    const a = e.target.closest('[data-nc]')?.dataset.nc;
    if (a === 'close') return setOpen(false);
    if (a === 'readall') return readAll();
    if (a === 'more') { const last = [...items.values()].sort((x, y) => String(x.updated_at).localeCompare(String(y.updated_at)))[0]; return load(last?.updated_at || null); }
    if (a === 'prefs') return togglePrefs();
    const f = e.target.closest('[data-f]');
    if (f) { filter = f.dataset.f; panel.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-selected', String(b === f))); render(); return; }
    const row = e.target.closest('.nc-row');
    if (row) { const n = items.get(Number(row.dataset.id)); if (n) go(n); }
  });

  // ---------------------------------------------------------------- beállítások (user_settings.notify)
  let notifySettings = {};
  async function loadPrefs() {
    try { const s = await api.rpc('settings_get'); notifySettings = s?.notify || {}; } catch {}
    prefs = { toast: notifySettings.toast !== false, sound: notifySettings.sound !== false };
  }
  function togglePrefs() {
    const show = prefsBox.hidden;
    prefsBox.hidden = !show; panel.querySelector('[data-nc=prefs]').setAttribute('aria-expanded', String(show));
    if (!show) return;
    const v = (k, d) => notifySettings[k] ?? d;
    const seg = (k, opts, d) => `<div class="nc-seg" data-k="${k}">${opts.map(([val, t]) => `<button type="button" data-v="${val}" aria-pressed="${String(v(k, d)) === String(val)}">${t}</button>`).join('')}</div>`;
    prefsBox.innerHTML = `
      <label><span>Apex chat</span>${seg('chat', [['all', 'Minden'], ['mentions', 'Csak @'], ['none', 'Ki']], 'all')}</label>
      <label><span>Kaszi chat</span>${seg('kaszi', [['all', 'Minden'], ['mentions', 'Csak @'], ['none', 'Ki']], 'all')}</label>
      <label><span>Privát üzenet</span>${seg('dm', [[true, 'Be'], [false, 'Ki']], true)}</label>
      <label><span>Coin utalás</span>${seg('pay', [[true, 'Be'], [false, 'Ki']], true)}</label>
      <label><span>Felugró ablak</span>${seg('toast', [[true, 'Be'], [false, 'Ki']], true)}</label>
      <label><span>Hang</span>${seg('sound', [[true, 'Be'], [false, 'Ki']], true)}</label>`;
  }
  prefsBox.addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k, raw = b.dataset.v, val = raw === 'true' ? true : raw === 'false' ? false : raw;
    b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    notifySettings = { ...notifySettings, [k]: val };
    prefs = { toast: notifySettings.toast !== false, sound: notifySettings.sound !== false };
    // a kind alapú tiltás a szerveren: notify.<kind> = false (dm, pay); chat/kaszi: 'all' | 'mentions' | 'none'
    const server = { ...notifySettings };
    if (k === 'chat' || k === 'kaszi') server[k] = val;
    try { await api.rpc('settings_set', { p_scope: 'notify', p_value: server }); } catch {}
  });

  // ---------------------------------------------------------------- felugró értesítés
  let ac = null;
  function chime() {
    if (!prefs.sound) return;
    try {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      [880, 1318].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .09; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(.04, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .25); });
    } catch {}
  }
  const shown = new Set();
  function claim(key) {
    // több fül közül csak egy mutatja (a fókuszban lévő; ha egyik sem, az első, amelyik lefoglalja)
    if (shown.has(key)) return false;
    shown.add(key);
    try { const k = 'apex-nt:' + key; if (localStorage.getItem(k)) return false; localStorage.setItem(k, TAB_ID); setTimeout(() => localStorage.removeItem(k), 15000); } catch {}
    return true;
  }
  function toast(n) {
    if (!prefs.toast || document.visibilityState !== 'visible') return;
    if (focusedTab && focusedTab !== TAB_ID && !document.hasFocus()) return;
    if (isViewing?.(n.link)) return;
    if (!claim(`${n.id}:${n.count}`)) return;
    const t = document.createElement('div');
    t.className = 'nc-toast'; t.setAttribute('role', 'status');
    t.innerHTML = `<i class="nc-kind k-${esc(n.kind)}">${ICON[n.kind] || '🔔'}</i><div><b>${esc(n.title)}${n.count > 1 ? ` <em>×${n.count}</em>` : ''}</b>${n.body ? `<span>${esc(n.body.replace(/^\[re:[^\]]*(\]|$)\s*/, "↩ ").replace(/\[poll:\d+\]\s*/, "📊 "))}</span>` : ''}</div><button type="button" class="nc-tx-x" aria-label="Bezárás">×</button><i class="nc-tbar"></i>`;
    toasts.prepend(t);
    while (toasts.children.length > 3) toasts.lastElementChild.remove();
    const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 260); };
    const timer = setTimeout(kill, 5200);
    t.addEventListener('click', e => { clearTimeout(timer); kill(); if (!e.target.closest('.nc-tx-x')) go(n); });
    swipe(t, { onMove: d => { t.style.transform = `translateX(${Math.max(0, d)}px)`; t.style.opacity = 1 - Math.max(0, d) / 240; }, onEnd: dir => { if (dir > 0) { clearTimeout(timer); kill(); } else { t.style.transform = ''; t.style.opacity = ''; } } });
    chime();
  }

  // ---------------------------------------------------------------- valós idő
  api.realtime('notifications', ({ type, row }) => {
    if (!row || row.user_id !== me.id) return;
    const prev = items.get(row.id);
    const merged = { ...prev, ...row, actor_name: prev?.actor_name, actor_color: prev?.actor_color, actor_avatar: prev?.actor_avatar };
    if (row.dismissed) { items.delete(row.id); render(); recount(); return; }
    items.set(row.id, merged);
    const isNew = !row.read_at && (type === 'INSERT' || (prev && (prev.count !== row.count || prev.read_at)) || (!prev && type === 'UPDATE'));
    if (open || loaded) render();
    recount();
    if (isNew) {
      // a szereplő neve a listához (egyszer lekérjük)
      if (row.actor && !merged.actor_name) api.profile?.(row.actor).then(p => { if (!p) return; Object.assign(merged, { actor_name: p.display_name || p.username, actor_color: p.color, actor_avatar: p.avatar_url }); if (open) render(); }).catch(() => {});
      blinkTab();
      if (isViewing?.(row.link)) return;
      toast(merged);
    }
  }, { filter: `user_id=eq.${me.id}` });

  if (bc) bc.onmessage = ({ data }) => {
    if (data.t === 'focus') focusedTab = data.tab;
    if (data.t === 'read') { data.ids.forEach(id => { const n = items.get(id); if (n) n.read_at ||= new Date().toISOString(); }); render(); recount(); }
    if (data.t === 'readall') { items.forEach(n => { n.read_at ||= new Date().toISOString(); }); setCount(0); render(); }
    if (data.t === 'dismiss') { items.delete(data.id); render(); recount(); }
  };
  const announce = () => { focusedTab = TAB_ID; bc?.postMessage({ t: 'focus', tab: TAB_ID }); };
  addEventListener('focus', announce);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { recount(); if (document.hasFocus()) announce(); } });
  if (document.hasFocus()) announce();
  // tartalék: ha a Realtime nem él, percenként frissítünk (csak látható lapon)
  setInterval(() => { if (document.visibilityState === 'visible') recount(); }, 60000);
  setInterval(() => { if (open) list.querySelectorAll('time[datetime]').forEach(t => { t.textContent = ago(t.getAttribute('datetime')); }); }, 30000);

  loadPrefs(); recount();

  return {
    readLink, recount, open: () => setOpen(true),
    onCount(f) { listeners.add(f); f(unread); return () => listeners.delete(f); },
  };
}

// ---------------------------------------------------------------- utolsó aktivitás szívverés (025: touch_presence)
export function heartbeat(api, where) {
  if (!api.rpc) return;
  const beat = () => { if (document.visibilityState === 'visible') api.rpc('touch_presence', { p_where: where }).catch(() => {}); };
  beat();
  setInterval(beat, 120000);
  document.addEventListener('visibilitychange', beat);
  addEventListener('focus', beat);
}

// ---------------------------------------------------------------- kliens hibák naplózása a Vaultba (027)
export function errorReporter(api, page) {
  if (!api.rpc) return;
  let n = 0;
  const send = (message, stack) => { if (n++ > 10) return; api.rpc('log_client_error', { p_page: page, p_message: String(message).slice(0, 500), p_stack: String(stack || '').slice(0, 2000), p_ua: navigator.userAgent.slice(0, 200) }).catch(() => {}); };
  addEventListener('error', e => { if (e.message && !/ResizeObserver/.test(e.message)) send(e.message, e.error?.stack || `${e.filename}:${e.lineno}`); });
  addEventListener('unhandledrejection', e => { const r = e.reason; if (r && !/AbortError|Failed to fetch/i.test(r.message || '')) send(r.message || String(r), r.stack); });
}
