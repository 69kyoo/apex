// =====================================================================
//  PRIVÁT ÜZENETEK az Apex chat oldalon (022_direct_messages.sql)
//  A chat dobozon belül becsúszó panel: beszélgetések + egy beszélgetés.
// =====================================================================
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = t => new Date(t).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
const when = t => {
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return hhmm(t);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return d.toDateString() === y.toDateString() ? 'tegnap' : d.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
};

import { parseImg, imgHtml, previewText, sendImageFlow, wireImageInput } from './media.js';
import { dmTick, dmSummary, reallyVisible } from './receipts.js?v=6';
import { parseReply, quoteHtml, jumpTo, replyBar } from './reply.js?v=1';

// ctx: { api, me, host, button, avatarHtml, nameHtml, dname, showCard, getOnline, toast, chime }
export function mountDm(ctx) {
  const { api, me, host, button, avatarHtml, nameHtml, dname, showCard, getOnline, toast, chime, onRead } = ctx;
  const msgById = new Map();
  let pendingRead = null;
  // „Elküldve” / „Látta” a saját üzeneteken (025)
  function paintTicks() {
    msgs.querySelectorAll('.rc-line').forEach(x => x.remove());
    const mine = [...msgs.querySelectorAll('.dmp-m.me[data-id]')];
    mine.forEach((li, i) => { const m = msgById.get(Number(li.dataset.id)), t = li.querySelector('.dmp-rc'); if (m && t) t.innerHTML = ''; });
    const last = mine.at(-1), m = last && msgById.get(Number(last.dataset.id));
    if (m) last.insertAdjacentHTML('beforeend', `<div class="rc-line">${dmSummary(m)}</div>`);
  }
  const el = document.createElement('div');
  el.className = 'dmp'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <header class="dmp-head"><b>✉️ Privát üzenetek</b><button class="dmp-x" type="button" aria-label="Bezárás">×</button></header>
    <div class="dmp-list">
      <input class="dmp-find" type="search" placeholder="Kinek írnál? Keress név szerint…" aria-label="Keresés a tagok között" autocomplete="off">
      <ul class="dmp-tl"><li class="dmp-empty">Betöltés…</li></ul>
    </div>
    <div class="dmp-conv" aria-hidden="true">
      <div class="dmp-chead"><button class="dmp-back" type="button" aria-label="Vissza">‹</button><div class="dmp-who"></div></div>
      <ol class="dmp-msgs"></ol>
      <form class="dmp-form" autocomplete="off">
        <button type="button" class="att-btn" title="Kép küldése" aria-label="Kép küldése">🖼️</button>
        <input type="text" maxlength="1000" placeholder="Privát üzenet…" aria-label="Privát üzenet">
        <button class="send" type="submit" aria-label="Küldés"><svg viewBox="0 0 24 24"><path d="M3 11.5 21 3l-6.5 18-3-7.5z" fill="currentColor"/></svg></button>
      </form>
    </div>`;
  host.append(el);
  const q = s => el.querySelector(s);
  const tl = q('.dmp-tl'), find = q('.dmp-find'), conv = q('.dmp-conv'), msgs = q('.dmp-msgs'), who = q('.dmp-who'), input = q('.dmp-form input');
  const badge = button.querySelector('b');
  const reply = replyBar(q('.dmp-form'), input);
  msgs.addEventListener('click', e => {
    const rq = e.target.closest('[data-rq]'); if (rq) { if (!jumpTo(msgs, rq.dataset.rq)) toast('Az eredeti üzenet már nincs betöltve.', 2500); return; }
    const rb = e.target.closest('[data-reply]'); if (!rb) return;
    const m = msgById.get(Number(rb.closest('[data-id]')?.dataset.id)); if (!m) return;
    const u = m.sender === me.id ? me : profs.get(m.sender);
    if (u?.username) reply.set({ id: m.id, user: u.username, content: m.content });
  });
  const threads = new Map(), seen = new Set(), profs = new Map();
  let open = false, peer = null, users = null, lastFrom = null, lastAt = 0;

  const prof = async id => {
    if (id === me.id) return me;
    if (profs.has(id)) return profs.get(id);
    const p = await api.profile(id).catch(() => null); if (p) profs.set(id, p); return p;
  };
  const allUsers = async () => (users ??= await api.users().catch(() => []));
  const online = id => (getOnline() || []).find(p => p.id === id);
  const st = id => { const o = online(id); return o ? (o.where === 'casino' ? `🎰 ${esc(o.game || 'Kaszinóban')}` : '● Online') : 'Offline'; };

  function counts() {
    const n = [...threads.values()].reduce((s, t) => s + (t.unread || 0), 0);
    badge.hidden = !n; badge.textContent = n > 99 ? '99+' : n;
    button.classList.toggle('has', !!n);
  }
  function setOpen(v) {
    open = v; el.classList.toggle('open', v); el.setAttribute('aria-hidden', String(!v)); button.setAttribute('aria-pressed', String(v));
    if (v) { if (peer) setTimeout(() => markRead(peer), 350); else renderList(); }
  }
  button.addEventListener('click', () => setOpen(!open));
  q('.dmp-x').addEventListener('click', () => setOpen(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('.modal:not([hidden])')) peer ? back() : setOpen(false); });

  async function loadThreads() {
    try { (await api.dm.threads()).forEach(t => threads.set(t.peer, t)); }
    catch { tl.innerHTML = '<li class="dmp-empty">A privát üzenetek még nincsenek bekapcsolva.</li>'; }
    counts(); if (open && !peer) renderList();
  }
  async function renderList() {
    const list = await allUsers(), f = find.value.trim().toLowerCase();
    const match = u => !f || [dname(u), u.username, u.role_label].some(x => x?.toLowerCase().includes(f));
    const ts = [...threads.values()].sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)));
    const withT = new Set(ts.map(t => t.peer));
    const rowsT = (await Promise.all(ts.map(async t => ({ t, u: list.find(x => x.id === t.peer) || await prof(t.peer) })))).filter(x => x.u && match(x.u));
    const rest = list.filter(u => u.id !== me.id && !withT.has(u.id) && match(u)).sort((a, b) => !!online(b.id) - !!online(a.id) || dname(a).localeCompare(dname(b), 'hu'));
    let i = 0;
    const item = (u, t) => `<li style="--d:${Math.min(i++, 12) * 25}ms"><button type="button" class="dmp-th${t?.unread ? ' new' : ''}" data-peer="${esc(u.id)}">
      <span class="dmp-av">${avatarHtml({ ...u, id: null }, 'av-m')}${online(u.id) ? `<i class="${online(u.id).where === 'casino' ? 'cas' : ''}"></i>` : ''}</span>
      <span class="dmp-tt"><b>${nameHtml(u, dname(u))}</b><small>${t ? `${t.last_from_me ? 'Te: ' : ''}${esc(previewText(t.last_content))}` : esc(online(u.id) ? st(u.id).replace(/<[^>]+>/g, '') : u.role_label || '')}</small></span>
      <span class="dmp-tm">${t ? `<time>${when(t.last_at)}</time>${t.unread ? `<b>${t.unread}</b>` : ''}` : '<em>Írj neki</em>'}</span></button></li>`;
    tl.innerHTML = (rowsT.length ? `<li class="dmp-sep">Beszélgetések</li>${rowsT.map(x => item(x.u, x.t)).join('')}` : '')
      + (rest.length ? `<li class="dmp-sep">${f ? 'Találatok' : 'Új beszélgetés'}</li>${rest.map(u => item(u, null)).join('')}` : '')
      || `<li class="dmp-empty">${f ? 'Nincs ilyen nevű tag.' : 'Még nincs kinek írni.'}</li>`;
  }
  find.addEventListener('input', renderList);
  tl.addEventListener('click', e => { const b = e.target.closest('[data-peer]'); if (b) openConv(b.dataset.peer); });

  function row(m, animate) {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    msgs.querySelector('.dmp-empty')?.remove();
    const mine = m.sender === me.id, t = new Date(m.created_at).getTime(), cont = m.sender === lastFrom && t - lastAt < 3 * 60e3;
    lastFrom = m.sender; lastAt = t;
    const li = document.createElement('li');
    li.className = `dmp-m${mine ? ' me' : ''}${cont ? ' cont' : ''}${animate ? ' dmnew' : ''}`;
    li.dataset.id = m.id; msgById.set(m.id, m);
    const rp = parseReply(m.content), txt = rp ? rp.rest : m.content;
    li.innerHTML = `${cont ? '' : `<small>${mine ? 'Te' : esc(dname(profs.get(peer)))} · ${hhmm(m.created_at)}</small>`}${rp ? quoteHtml(rp) : ''}${(im => im ? `<div class="dmp-img">${imgHtml(im.url)}${im.caption ? `<p>${esc(im.caption)}</p>` : ''}</div>` : `<p>${esc(txt)}</p>`)(parseImg(txt))}<button type="button" class="rq-btn" data-reply title="Válasz" aria-label="Válasz erre az üzenetre">↩</button>${mine ? '<span class="dmp-rc"></span>' : ''}`;
    const near = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 120;
    msgs.append(li);
    if (near || mine) msgs.scrollTo({ top: msgs.scrollHeight, behavior: animate ? 'smooth' : 'auto' });
    if (mine) paintTicks();
  }
  async function openConv(id) {
    peer = id; seen.clear(); lastFrom = null; reply.clear();
    const p = await prof(id);
    who.innerHTML = `<button type="button" class="dmp-wb" data-card="${esc(id)}">${avatarHtml({ ...p, id: null }, 'av-s')}<span><b>${nameHtml(p || {}, dname(p))}</b><small>${st(id)}</small></span></button>`;
    el.classList.add('conv'); conv.setAttribute('aria-hidden', 'false');
    msgs.innerHTML = '<li class="dmp-empty">Betöltés…</li>';
    try {
      const rows = await api.dm.history(id, 80);
      if (peer !== id) return;
      msgs.innerHTML = rows.length ? '' : `<li class="dmp-empty">👋 Itt kezdődik a privát beszélgetésetek. Csak ti ketten látjátok.</li>`;
      rows.forEach(m => row(m, false));
      msgs.scrollTop = msgs.scrollHeight;
      paintTicks();
      markRead(id);
    } catch { msgs.innerHTML = '<li class="dmp-empty">A privát üzenetek még nincsenek bekapcsolva.</li>'; }
    setTimeout(() => input.focus({ preventScroll: true }), 250);
  }
  function back() { peer = null; el.classList.remove('conv'); conv.setAttribute('aria-hidden', 'true'); renderList(); }
  q('.dmp-back').addEventListener('click', back);
  who.addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (b) { e.stopPropagation(); showCard(b.dataset.card, b); } });

  // csak akkor „Látta”, ha a beszélgetés tényleg látszik (nem elég, hogy online)
  function markRead(id) {
    if (!(open && peer === id && reallyVisible(msgs))) { pendingRead = id; return; }
    pendingRead = null;
    const t = threads.get(id); if (t?.unread) { t.unread = 0; counts(); }
    api.dm.read(id).then(() => onRead?.('dm:' + id)).catch(() => {});
  }
  const retry = () => { if (pendingRead) setTimeout(() => markRead(pendingRead), 200); };
  addEventListener('focus', retry); document.addEventListener('visibilitychange', retry);
  async function onDm(m) {
    const mine = m.sender === me.id, other = mine ? m.recipient : m.sender;
    const t = threads.get(other) || { peer: other, unread: 0 };
    Object.assign(t, { last_content: m.content, last_at: m.created_at, last_from_me: mine });
    const viewing = open && peer === other;
    if (!mine && !viewing) t.unread = (t.unread || 0) + 1;
    threads.set(other, t);
    if (peer === other) { row(m, true); if (viewing && !mine) markRead(other); }
    else if (open && !peer) renderList();
    counts();
    if (!mine && !viewing) {
      const p = await prof(other);
      button.classList.remove('ring'); void button.offsetWidth; button.classList.add('ring');
      const pv = previewText(m.content);
      // ha van központi értesítés (025), az ugrik fel – különben a régi jelzés
      if (!document.getElementById('ncBell')) { toast(`✉️ <b>${esc(dname(p))}</b>: ${esc(pv.length > 80 ? pv.slice(0, 80) + '…' : pv)}`, 4000); chime?.([784, 1046]); }
    }
  }
  q('.dmp-form').addEventListener('submit', async e => {
    e.preventDefault();
    const text = input.value.trim(); if (!text || !peer) return;
    input.value = '';
    try { const m = await api.dm.send(peer, reply.wrap(text.slice(0, 1000), 1000)); if (m) onDm(m); }
    catch (err) { input.value = text; toast(/row-level|security|policy/i.test(err?.message || '') ? '🤐 Most le vagy némítva, nem írhatsz.' : 'Nem sikerült elküldeni.', 3000, 'err'); }
  });

  function sendImage(file) {
    if (!peer) { toast('Előbb válaszd ki, kinek küldöd a képet.', 2600); return; }
    const to = peer, p = profs.get(to);
    sendImageFlow(file, async c => { const m = await api.dm.send(to, c); if (m) onDm(m); },
      { caption: input.value, maxCaption: 800, title: `Kép neki: ${dname(p)}`, onDone: () => { input.value = ''; } });
  }
  wireImageInput({ button: q('.dmp-form .att-btn'), paste: [input], onFile: sendImage });

  loadThreads();
  api.dm.live(onDm, m => { if (msgById.has(m.id)) { msgById.set(m.id, { ...msgById.get(m.id), read_at: m.read_at }); paintTicks(); msgs.querySelector('.rc-line .rc-sum')?.classList.add('rc-bump'); } });

  return {
    isOpen: () => open,
    isViewing: id => open && peer === id && document.visibilityState === 'visible',
    sendImage,
    async open(id) { if (!id || id === me.id) return; setOpen(true); await openConv(id); },
    refreshStatus() { if (peer) { const s = who.querySelector('small'); if (s) s.innerHTML = st(peer); } },
  };
}
