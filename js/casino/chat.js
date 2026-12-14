// =====================================================================
//  KASZINÓ CHAT — lebegő, elrejthető chatdoboz két füllel:
//   · Közös: nyilvános chat a 'kaszino' csatornán
//   · Privát: kétszemélyes üzenetek (022_direct_messages.sql)
// =====================================================================
import { api } from '../backend.js';
import { blinkTab } from '../tabblink.js';
import { esc, toast, sfx, reduce } from './core.js';
import { nameHtml, badgeOf } from '../cosmetics.js';
import { avatarHtml, dname, allUsers, profileOf } from './social.js?v=5';
import { parseImg, imgHtml, previewText, sendImageFlow, wireImageInput } from '../media.js';
import { channelReceipts, dmTick, dmSummary, watchBottom, reallyVisible, atBottom } from '../receipts.js?v=6';
import { parseReply, quoteHtml, jumpTo, replyBar } from '../reply.js?v=1';
const hasCenter = () => !!document.getElementById('ncBell');   // a központi értesítések kezelik a felugró ablakot és a hangot

const CH = 'kaszino';
const KEY = 'apex-cz-chat';
const QUICK = ['🎰', '💰', '🔥', '🍀', '😭', '🚀', '👑', '💎'];

const hhmm = t => new Date(t).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
const when = t => {
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return hhmm(t);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return d.toDateString() === y.toDateString() ? 'tegnap' : d.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
};
const av = (p, extra = '') => p?.id ? `<button type="button" class="cc-avb${extra}" data-uid="${esc(p.id)}" aria-label="${esc(dname(p))} profilja">${avatarHtml(p, 'cc-av')}</button>` : `<span class="cc-avb${extra}">${avatarHtml(p, 'cc-av')}</span>`;
const SEND_SVG = '<svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-2.5-6.5z" fill="currentColor"/></svg>';

export function mountChat(me, { getOnline } = {}) {
  const root = document.createElement('div');
  root.className = 'cc';
  root.innerHTML = `
    <section class="cc-panel" id="ccPanel" role="dialog" aria-label="Kaszinó chat" aria-hidden="true">
      <div class="cc-glow" aria-hidden="true"></div>
      <header class="cc-head">
        <div class="cc-title"><span class="cc-ic" aria-hidden="true">🎰</span><div><b>Kaszinó chat</b><small><i class="cc-live"></i><span id="ccOnline">csatlakozás…</span></small></div></div>
        <button class="cc-x" type="button" aria-label="Chat elrejtése" title="Elrejtés (Esc)"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </header>
      <nav class="cc-tabs" role="tablist">
        <button type="button" role="tab" data-tab="pub" aria-selected="true">🎰 Közös <b class="cc-tn" id="ccPubN" hidden></b></button>
        <button type="button" role="tab" data-tab="dm" aria-selected="false">✉️ Privát <b class="cc-tn" id="ccDmN" hidden></b></button>
        <i class="cc-tabind" aria-hidden="true"></i>
      </nav>
      <div class="cc-views">
        <div class="cc-view pub" role="tabpanel">
          <ol class="cc-list" id="ccList" aria-live="polite"><li class="cc-empty">Betöltés…</li></ol>
          <div class="cc-typing" id="ccTyping" aria-live="polite"></div>
          <div class="cc-quick">${QUICK.map(e => `<button type="button" data-e="${e}" aria-label="${e} beszúrása">${e}</button>`).join('')}</div>
          <form class="cc-form" id="ccPubForm" autocomplete="off">
            <button type="button" class="cc-att" id="ccAtt" title="Kép küldése (vagy Ctrl+V, vagy húzd ide)" aria-label="Kép küldése">📷</button>
            <input id="ccInput" type="text" maxlength="500" placeholder="Írj valamit a kaszinónak…" aria-label="Üzenet a közös chatbe">
            <button class="cc-send" type="submit" aria-label="Küldés">${SEND_SVG}</button>
          </form>
        </div>
        <div class="cc-view dm" role="tabpanel">
          <div class="cc-threads">
            <div class="cc-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
              <input id="ccFind" type="search" placeholder="Kinek írnál? Keress név szerint…" aria-label="Keresés a tagok között" autocomplete="off"></div>
            <ul class="cc-tl" id="ccTl"><li class="cc-empty">Betöltés…</li></ul>
          </div>
          <div class="cc-conv" aria-hidden="true">
            <div class="cc-chead">
              <button class="cc-back" type="button" aria-label="Vissza a beszélgetésekhez"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <div class="cc-cwho" id="ccWho"></div>
            </div>
            <ol class="cc-list" id="ccDmList" aria-live="polite"></ol>
            <form class="cc-form" id="ccDmForm" autocomplete="off">
              <button type="button" class="cc-att" id="ccDmAtt" title="Kép küldése" aria-label="Kép küldése">📷</button>
              <input id="ccDmInput" type="text" maxlength="1000" placeholder="Privát üzenet…" aria-label="Privát üzenet">
              <button class="cc-send" type="submit" aria-label="Küldés">${SEND_SVG}</button>
            </form>
          </div>
        </div>
      </div>
    </section>
    <div class="cc-peek" id="ccPeek" aria-hidden="true"></div>
    <button class="cc-fab" id="ccFab" type="button" aria-label="Kaszinó chat megnyitása" aria-expanded="false" aria-controls="ccPanel">
      <span class="cc-ring" aria-hidden="true"></span>
      <svg class="cc-bubble" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" fill="currentColor"/><circle cx="8.5" cy="9.6" r="1.3" fill="#1a1240"/><circle cx="12" cy="9.6" r="1.3" fill="#1a1240"/><circle cx="15.5" cy="9.6" r="1.3" fill="#1a1240"/></svg>
      <svg class="cc-close" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>
      <b class="cc-badge" id="ccBadge" hidden>0</b>
    </button>`;
  document.body.append(root);

  const q = s => root.querySelector(s);
  const panel = q('.cc-panel'), list = q('#ccList'), fab = q('#ccFab'), badge = q('#ccBadge');
  const input = q('#ccInput'), typingEl = q('#ccTyping'), onlineEl = q('#ccOnline'), peek = q('#ccPeek');
  const tl = q('#ccTl'), find = q('#ccFind'), conv = q('.cc-conv'), dmList = q('#ccDmList'), dmInput = q('#ccDmInput'), who = q('#ccWho');
  // fókuszáláskor a böngésző ne görgesse oldalra a panelt
  panel.addEventListener('scroll', () => { panel.scrollLeft = 0; panel.scrollTop = 0; });
  q('.cc-views').addEventListener('scroll', e => { e.currentTarget.scrollLeft = 0; });
  const seen = new Set(), dmSeen = new Set(), typers = new Map(), threads = new Map();
  let open = false, tab = 'pub', peer = null, pubUnread = 0, lastUser = null, lastAt = 0, dmLastUser = null, dmLastAt = 0;
  let peekTimer = 0, typingSent = 0, room = null;
  // ---------------------------------------------------------------- olvasási visszajelzés (025)
  const names = new Map([[me.id, dname(me)]]);
  allUsers().then(l => l.forEach(u => names.set(u.id, dname(u))));
  const readCbs = new Set();
  const rc = channelReceipts({ api, me, nameOf: id => names.get(id) || 'Valaki', onChange: ch => { if (ch === CH) paintPubReceipts(); }, onRead: ch => readCbs.forEach(f => f('ch:' + ch)) });
  rc.load(CH);
  const lastPubId = () => Math.max(0, ...[...list.querySelectorAll('.cc-msg[data-id]')].map(li => Number(li.dataset.id)).filter(Number.isFinite));
  function tryReadPub() { if (open && tab === 'pub' && reallyVisible(list) && atBottom(list)) { const id = lastPubId(); if (id) rc.mark(CH, id); } }
  function paintPubReceipts() {
    const mine = [...list.querySelectorAll('.cc-msg.me[data-id]')];
    list.querySelectorAll('.rc-line').forEach(x => x.remove());
    mine.forEach((li, i) => { const slot = li.querySelector('.cc-rc'); if (slot) slot.innerHTML = ''; });
    const last = mine.at(-1);
    if (last) last.querySelector('.cc-body')?.insertAdjacentHTML('beforeend', `<div class="rc-line">${rc.summary(CH, Number(last.dataset.id))}</div>`);
  }
  const dmMsgs = new Map();
  function paintDmReceipts() {
    dmList.querySelectorAll('.rc-line').forEach(x => x.remove());
    const mine = [...dmList.querySelectorAll('.cc-msg.me[data-id]')];
    mine.forEach((li, i) => { const slot = li.querySelector('.cc-rc'), m = dmMsgs.get(Number(li.dataset.id)); if (slot && m) slot.innerHTML = ''; });
    const last = mine.at(-1), m = last && dmMsgs.get(Number(last.dataset.id));
    if (m) last.querySelector('.cc-body')?.insertAdjacentHTML('beforeend', `<div class="rc-line">${dmSummary(m)}</div>`);
  }

  // ---------------------------------------------------------------- nyitás / zárás, fülek
  function setOpen(v, { focus = true } = {}) {
    open = v;
    root.classList.toggle('open', v);
    panel.setAttribute('aria-hidden', String(!v));
    fab.setAttribute('aria-expanded', String(v));
    fab.setAttribute('aria-label', v ? 'Kaszinó chat elrejtése' : 'Kaszinó chat megnyitása');
    localStorage.setItem(KEY, v ? '1' : '0');
    if (v) {
      hidePeek();
      if (tab === 'pub') { pubUnread = 0; requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; setTimeout(tryReadPub, 350); }); }
      if (tab === 'dm' && peer) setTimeout(() => markRead(peer), 350);
      counts();
      if (focus && matchMedia('(pointer:fine)').matches) setTimeout(() => (tab === 'pub' ? input : peer ? dmInput : find).focus({ preventScroll: true }), 260);
    } else document.activeElement?.blur?.();
    sfx.tick?.(v ? 1.25 : .85);
  }
  function setTab(t) {
    tab = t;
    root.classList.toggle('dm', t === 'dm');
    root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    if (t === 'pub') { pubUnread = 0; requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; setTimeout(tryReadPub, 350); }); }
    if (t === 'dm') { if (peer) setTimeout(() => markRead(peer), 350); else renderThreads(); }
    counts();
    sfx.tick?.(1.1);
  }
  fab.addEventListener('click', () => setOpen(!open));
  q('.cc-x').addEventListener('click', () => setOpen(false));
  q('.cc-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b && b.dataset.tab !== tab) setTab(b.dataset.tab); });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !open || document.getElementById('modal') || document.querySelector('.modal')) return;
    if (tab === 'dm' && peer) closeConv(); else setOpen(false);
  });

  const dmUnread = () => [...threads.values()].reduce((s, t) => s + (t.unread || 0), 0);
  function setNum(el, n) { el.hidden = !n; el.textContent = n > 99 ? '99+' : n; }
  function counts() {
    const d = dmUnread(), total = pubUnread + d;
    setNum(q('#ccPubN'), pubUnread); setNum(q('#ccDmN'), d);
    const was = badge.textContent;
    setNum(badge, total);
    if (total && String(total) !== was) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }
  }
  function hidePeek() { clearTimeout(peekTimer); peek.classList.remove('show'); }
  function showPeek(p, text, dm) {
    peek.innerHTML = `${avatarHtml(p, 'cc-av')}<div><b style="color:${esc(p?.color || '#ffc93c')}">${dm ? '✉️ ' : ''}${esc(dname(p))}</b><p>${esc(previewText(text))}</p></div>`;
    peek.dataset.peer = dm ? p?.id || '' : '';
    peek.classList.remove('show'); void peek.offsetWidth; peek.classList.add('show');
    clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 4200);
  }
  peek.addEventListener('click', () => { const id = peek.dataset.peer; setOpen(true); id ? openDm(id) : setTab('pub'); });
  function nudge() { fab.classList.remove('wiggle'); void fab.offsetWidth; fab.classList.add('wiggle'); }

  // ---------------------------------------------------------------- ↩ válasz (reply.js)
  const pubReply = replyBar(q('#ccPubForm'), input), dmReply = replyBar(q('#ccDmForm'), dmInput);
  for (const [l, r] of [[list, pubReply], [dmList, dmReply]]) l.addEventListener('click', e => {
    const rq = e.target.closest('[data-rq]'); if (rq) { if (!jumpTo(l, rq.dataset.rq)) toast('Az eredeti üzenet már nincs betöltve.'); return; }
    const li = e.target.closest('[data-reply]')?.closest('.cc-msg'); if (!li?._m) return;
    if (li._u) r.set({ id: li._m.id, user: li._u, content: li._m.content });
  });

  // ---------------------------------------------------------------- üzenet-sor (közös és privát is)
  function msgRow(m, { mine, prof, cont, animate }) {
    const li = document.createElement('li');
    li.className = `cc-msg${mine ? ' me' : ''}${cont ? ' cont' : ''}${animate && !reduce ? ' pop' : ''}`;
    li.dataset.id = m.id; li._m = m; li._u = prof?.username;
    const rp = parseReply(m.content), txt = rp ? rp.rest : m.content;
    li.innerHTML = `${cont ? '<span class="cc-avb ghost"></span>' : av(prof)}
      <div class="cc-body">${cont ? '' : `<div class="cc-meta"><b${prof?.id ? ` data-uid="${esc(prof.id)}"` : ''}>${nameHtml(prof || {}, dname(prof))}</b>${badgeOf(prof || {})}${prof?.role_label && !mine ? `<em>${esc(prof.role_label)}</em>` : ''}<time>${hhmm(m.created_at)}</time></div>`}
      ${rp ? quoteHtml(rp) : ''}${(im => im ? `<div class="cc-bub img">${imgHtml(im.url)}${im.caption ? `<span class="mcap">${esc(im.caption)}</span>` : ''}</div>` : `<p class="cc-bub">${esc(txt)}</p>`)(parseImg(txt))}${mine ? '<span class="cc-rc"></span>' : ''}</div>
      <button type="button" class="rq-btn" data-reply title="Válasz" aria-label="Válasz erre az üzenetre">↩</button>`;
    return li;
  }
  function scrollIn(el, mine, animate) {
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (near || mine) el.scrollTo({ top: el.scrollHeight, behavior: animate && !reduce ? 'smooth' : 'auto' });
  }

  // ---------------------------------------------------------------- KÖZÖS
  function addPub(m, animate = true) {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    list.querySelector('.cc-empty')?.remove();
    let li;
    if (!m.user_id) { li = document.createElement('li'); li.className = 'cc-msg sys' + (animate && !reduce ? ' pop' : ''); li.innerHTML = `<p>${esc(m.content)}</p>`; lastUser = null; }
    else {
      const t = new Date(m.created_at).getTime(), cont = m.user_id === lastUser && t - lastAt < 3 * 60e3;
      lastUser = m.user_id; lastAt = t;
      li = msgRow(m, { mine: m.user_id === me.id, prof: m.user_id === me.id ? me : m.profile, cont, animate });
    }
    list.append(li);
    while (list.children.length > 120) list.firstElementChild.remove();
    scrollIn(list, m.user_id === me.id, animate);
    if (m.user_id === me.id || animate) paintPubReceipts();
    if (animate && m.user_id !== me.id) {
      clearTyper(m.user_id);
      if (!(open && tab === 'pub')) { pubUnread++; counts(); if (!open) { nudge(); if (!hasCenter()) showPeek(m.profile, m.content, false); } }
      else setTimeout(tryReadPub, 400);
      if (!hasCenter()) sfx.peg?.();
    }
  }
  (async () => {
    try {
      const rows = await api.messages(CH, 60);
      list.innerHTML = rows.length ? '' : '<li class="cc-empty"><span>🃏</span>Még csend van. Köszönj be elsőként!</li>';
      rows.forEach(m => addPub(m, false));
      list.scrollTop = list.scrollHeight;
      paintPubReceipts();
    } catch {
      list.innerHTML = '<li class="cc-empty"><span>⚠️</span>A kaszinó chat még nincs bekapcsolva.</li>';
    }
  })();
  api.live({
    onMessage: m => { if (m.channel_id === CH) { addPub(m); if (m.user_id !== me.id) blinkTab(); } },
    onDelete: id => { const li = list.querySelector(`[data-id="${CSS.escape(String(id))}"]`); if (li) { li.classList.add('gone'); setTimeout(() => li.remove(), 320); } },
  });

  const muteMsg = err => /row-level|security|policy/i.test(err?.message || '') ? '🤐 Most le vagy némítva, nem írhatsz.' : 'Nem sikerült elküldeni. Próbáld újra.';
  q('#ccPubForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus({ preventScroll: true }); return; }
    input.value = ''; burst(e.target);
    try { await api.send(CH, pubReply.wrap(text.slice(0, 500), 600)); }
    catch (err) { input.value = text; toast(muteMsg(err), 'err'); }
  });
  q('.cc-quick').addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    const s = input.selectionStart ?? input.value.length;
    input.value = (input.value.slice(0, s) + b.dataset.e + input.value.slice(input.selectionEnd ?? s)).slice(0, 500);
    input.focus({ preventScroll: true }); input.setSelectionRange(s + b.dataset.e.length, s + b.dataset.e.length);
    b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
  });
  input.addEventListener('input', () => {
    const t = Date.now();
    if (input.value && t - typingSent > 2500) { typingSent = t; room?.typing(CH); }
  });

  // ---------------------------------------------------------------- PRIVÁT
  const onlineOf = id => (getOnline?.() || []).find(p => p.id === id);
  const statusHtml = id => { const o = onlineOf(id); return o ? `<span class="cc-st ${o.where === 'casino' ? 'cas' : 'on'}">${o.where === 'casino' ? `🎰 ${esc(o.game || 'Kaszinóban')}` : '● Online'}</span>` : '<span class="cc-st">Offline</span>'; };

  async function loadThreads() {
    try {
      const rows = await api.dm.threads();
      threads.clear(); rows.forEach(t => threads.set(t.peer, t));
      counts(); if (tab === 'dm' && !peer) renderThreads();
    } catch { tl.innerHTML = '<li class="cc-empty"><span>⚠️</span>A privát üzenetek még nincsenek bekapcsolva.</li>'; threads.clear(); }
  }
  async function renderThreads() {
    const users = await allUsers(), f = find.value.trim().toLowerCase();
    const match = u => !f || [dname(u), u.username, u.role_label].some(x => x?.toLowerCase().includes(f));
    const ts = [...threads.values()].sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)));
    const withT = new Set(ts.map(t => t.peer));
    const rowsT = (await Promise.all(ts.map(async t => ({ t, u: users.find(x => x.id === t.peer) || await profileOf(t.peer) })))).filter(x => x.u && match(x.u));
    const rest = users.filter(u => u.id !== me.id && !withT.has(u.id) && match(u))
      .sort((a, b) => !!onlineOf(b.id) - !!onlineOf(a.id) || dname(a).localeCompare(dname(b), 'hu'));
    const item = (u, t, i) => `<li style="--d:${Math.min(i, 12) * 30}ms"><button type="button" class="cc-th${t?.unread ? ' new' : ''}" data-peer="${esc(u.id)}">
        <span class="cc-avw">${avatarHtml(u, 'cc-av')}${onlineOf(u.id) ? `<i class="${onlineOf(u.id).where === 'casino' ? 'cas' : ''}"></i>` : ''}</span>
        <span class="cc-tt"><b>${nameHtml(u, dname(u))}</b><small>${t ? `${t.last_from_me ? 'Te: ' : ''}${esc(previewText(t.last_content))}` : esc(onlineOf(u.id)?.where === 'casino' ? `🎰 ${onlineOf(u.id).game || 'Kaszinóban'}` : u.role_label || '')}</small></span>
        ${t ? `<span class="cc-tm"><time>${when(t.last_at)}</time>${t.unread ? `<b>${t.unread}</b>` : ''}</span>` : '<span class="cc-tm"><em>Írj neki</em></span>'}
      </button></li>`;
    let i = 0;
    tl.innerHTML = (rowsT.length ? `<li class="cc-sep">Beszélgetések</li>${rowsT.map(x => item(x.u, x.t, i++)).join('')}` : '')
      + (rest.length ? `<li class="cc-sep">${f ? 'Találatok' : 'Új beszélgetés'}</li>${rest.map(u => item(u, null, i++)).join('')}` : '')
      || `<li class="cc-empty"><span>🔍</span>${f ? 'Nincs ilyen nevű tag.' : 'Még nincs kinek írni.'}</li>`;
  }
  find.addEventListener('input', () => renderThreads());
  tl.addEventListener('click', e => { const b = e.target.closest('[data-peer]'); if (b) openDm(b.dataset.peer); });

  async function openConv(id) {
    peer = id; dmSeen.clear(); dmLastUser = null; dmReply.clear();
    const p = await profileOf(id); cacheProf = p;
    who.innerHTML = `${av(p)}<div><b data-uid="${esc(id)}">${nameHtml(p || {}, dname(p))}</b>${statusHtml(id)}</div>`;
    root.classList.add('conv'); conv.setAttribute('aria-hidden', 'false');
    dmList.innerHTML = '<li class="cc-empty">Betöltés…</li>';
    try {
      const rows = await api.dm.history(id, 80);
      if (peer !== id) return;
      dmList.innerHTML = rows.length ? '' : `<li class="cc-empty"><span>👋</span>Itt kezdődik a privát beszélgetésetek ${esc(dname(p))} nevű taggal. Csak ti ketten látjátok.</li>`;
      rows.forEach(m => addDmRow(m, false));
      dmList.scrollTop = dmList.scrollHeight;
      paintDmReceipts();
      markRead(id);
    } catch { dmList.innerHTML = '<li class="cc-empty"><span>⚠️</span>A privát üzenetek még nincsenek bekapcsolva.</li>'; }
    if (open && matchMedia('(pointer:fine)').matches) setTimeout(() => dmInput.focus({ preventScroll: true }), 200);
  }
  function closeConv() {
    peer = null; root.classList.remove('conv'); conv.setAttribute('aria-hidden', 'true');
    renderThreads(); find.focus({ preventScroll: true });
  }
  q('.cc-back').addEventListener('click', closeConv);

  function addDmRow(m, animate) {
    if (dmSeen.has(m.id)) return;
    dmSeen.add(m.id);
    dmList.querySelector('.cc-empty')?.remove();
    const mine = m.sender === me.id, t = new Date(m.created_at).getTime(), cont = m.sender === dmLastUser && t - dmLastAt < 3 * 60e3;
    dmLastUser = m.sender; dmLastAt = t;
    const prof = mine ? me : null;
    const li = msgRow(m, { mine, prof: prof || cacheProf, cont, animate });
    dmMsgs.set(m.id, m);
    dmList.append(li);
    scrollIn(dmList, mine, animate);
    if (mine) paintDmReceipts();
  }
  let cacheProf = null;
  // csak akkor „Látta”, ha a beszélgetés tényleg a szeme előtt van (nem elég, hogy online)
  async function markRead(id) {
    if (!(open && tab === 'dm' && peer === id && reallyVisible(dmList))) { pendingRead = id; return; }
    pendingRead = null;
    const t = threads.get(id);
    if (t?.unread) { t.unread = 0; counts(); }
    api.dm.read(id).then(() => readCbs.forEach(f => f('dm:' + id))).catch(() => {});
  }
  let pendingRead = null;
  const retry = () => { if (pendingRead) markRead(pendingRead); tryReadPub(); };
  addEventListener('focus', () => setTimeout(retry, 250));
  document.addEventListener('visibilitychange', () => setTimeout(retry, 250));
  watchBottom(list, tryReadPub);
  async function onDm(m) {
    const mine = m.sender === me.id, other = mine ? m.recipient : m.sender;
    const t = threads.get(other) || { peer: other, unread: 0 };
    Object.assign(t, { last_content: m.content, last_at: m.created_at, last_from_me: mine });
    const viewing = open && tab === 'dm' && peer === other;
    if (!mine && !viewing) t.unread = (t.unread || 0) + 1;
    threads.set(other, t);
    if (peer === other) { addDmRow(m, true); if (viewing && !mine) markRead(other); }
    else if (tab === 'dm' && !peer) renderThreads();
    counts();
    if (!mine) blinkTab();
    if (!mine && !viewing) {
      const p = await profileOf(other);
      nudge(); if (!hasCenter() && (!open || tab !== 'dm')) showPeek(p, m.content, true);
      if (!hasCenter()) sfx.win?.();
    }
  }
  function onDmRead(m) {
    if (!dmMsgs.has(m.id)) return;
    dmMsgs.set(m.id, { ...dmMsgs.get(m.id), read_at: m.read_at });
    paintDmReceipts();
    dmList.querySelector('.rc-line .rc-sum')?.classList.add('rc-bump');
  }
  q('#ccDmForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = dmInput.value.trim();
    if (!text || !peer) { dmInput.focus({ preventScroll: true }); return; }
    dmInput.value = ''; burst(e.target);
    try {
      const m = await api.dm.send(peer, dmReply.wrap(text.slice(0, 1000), 1000));
      if (m) onDm(m);
    } catch (err) { dmInput.value = text; toast(muteMsg(err), 'err'); }
  });

  // ---------------------------------------------------------------- képküldés (024_chat_images.sql)
  function sendImg(file) {
    if (tab === 'dm') {
      if (!peer) { toast('Előbb válaszd ki, kinek küldöd a képet.', ''); return; }
      const to = peer;
      sendImageFlow(file, async c => { const m = await api.dm.send(to, c); if (m) onDm(m); },
        { theme: 'casino', caption: dmInput.value, maxCaption: 800, title: `Kép neki: ${dname(cacheProf)}`, onDone: () => { dmInput.value = ''; } });
    } else {
      sendImageFlow(file, c => api.send(CH, c), { theme: 'casino', caption: input.value, maxCaption: 400, title: 'Kép a közös chatbe', onDone: () => { input.value = ''; } });
    }
  }
  wireImageInput({ button: q('#ccAtt'), paste: [input], onFile: f => { setTab('pub'); sendImg(f); } });
  wireImageInput({ button: q('#ccDmAtt'), paste: [dmInput], onFile: sendImg });
  wireImageInput({ drop: panel, onFile: sendImg });

  async function openDm(id) {
    if (!id || id === me.id) return;
    cacheProf = await profileOf(id);
    if (!open) setOpen(true, { focus: false });
    if (tab !== 'dm') setTab('dm');
    await openConv(id);
  }

  loadThreads();
  api.dm.live(m => onDm(m), m => onDmRead(m));

  // ---------------------------------------------------------------- szikraeső a küldés gombból
  function burst(formEl) {
    if (reduce) return;
    const btn = formEl.querySelector('.cc-send'), r = btn.getBoundingClientRect();
    btn.classList.remove('fire'); void btn.offsetWidth; btn.classList.add('fire');
    const cols = ['#ffc93c', '#ff4fa3', '#3ef0c8', '#7c5cff', '#fff'];
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.className = 'cc-spark';
      const a = Math.PI + (Math.random() - .5) * 2.4, d = 30 + Math.random() * 46;
      s.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${cols[i % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 18}px`;
      document.body.append(s);
      setTimeout(() => s.remove(), 750);
    }
  }

  // ---------------------------------------------------------------- jelenlét és gépelés
  function renderTyping() {
    const names = [...typers.values()].map(t => t.display_name || t.username);
    typingEl.innerHTML = names.length ? `<span>${esc(names.slice(0, 2).join(', '))}${names.length > 2 ? ` +${names.length - 2}` : ''} ír</span><i></i><i></i><i></i>` : '';
    typingEl.classList.toggle('on', !!names.length);
  }
  function clearTyper(id) { const t = typers.get(id); if (t) { clearTimeout(t.timer); typers.delete(id); renderTyping(); } }

  return {
    attach(r) { room = r; },
    presence(listIn) {
      const uniq = [...new Map(listIn.filter(Boolean).map(p => [p.id, p])).values()];
      onlineEl.textContent = `${uniq.filter(p => p.where === 'casino').length} a kaszinóban · ${uniq.length} online`;
      if (peer) { const s = who.querySelector('.cc-st'); if (s) s.outerHTML = statusHtml(peer); }
    },
    typing(t) {
      if (t.id === me.id || t.channel !== CH) return;
      clearTyper(t.id);
      typers.set(t.id, { ...t, timer: setTimeout(() => clearTyper(t.id), 3500) });
      renderTyping();
    },
    openDm,
    openPub({ focus = true } = {}) { if (!open) setOpen(true, { focus }); if (tab !== 'pub') setTab('pub'); },
    // értesítési központ: ezt a beszélgetést épp nézi-e (akkor nincs felugró ablak)
    isViewing(link) {
      if (!open || document.visibilityState !== 'visible') return false;
      if (link === 'ch:' + CH) return tab === 'pub' && atBottom(list, 200);
      if (link?.startsWith('dm:')) return tab === 'dm' && peer === link.slice(3);
      return false;
    },
    onRead(f) { readCbs.add(f); },
    restore() { if (localStorage.getItem(KEY) === '1') setOpen(true, { focus: false }); },
  };
}
