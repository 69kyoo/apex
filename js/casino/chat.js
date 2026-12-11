// =====================================================================
//  KASZINÓ CHAT — lebegő, elrejthető nyilvános chatdoboz.
//  A meglévő üzenet-rendszert használja, a 'kaszino' csatornán.
// =====================================================================
import { api } from '../backend.js';
import { esc, toast, sfx, reduce } from './core.js';

const CH = 'kaszino';
const KEY = 'apex-cz-chat';
const QUICK = ['🎰', '💰', '🔥', '🍀', '😭', '🚀', '👑', '💎'];

const dname = p => p?.display_name || p?.username || 'Rendszer';
const initials = n => String(n).split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const hhmm = t => new Date(t).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
const avatar = p => p?.avatar_url
  ? `<span class="cc-av" style="--uc:${esc(p.color || '#7c5cff')}"><img src="${esc(p.avatar_url)}" alt="" loading="lazy"></span>`
  : `<span class="cc-av" style="--uc:${esc(p?.color || '#7c5cff')};background:${esc(p?.color || '#7c5cff')}">${esc(initials(dname(p)))}</span>`;

export function mountChat(me) {
  const root = document.createElement('div');
  root.className = 'cc';
  root.innerHTML = `
    <section class="cc-panel" id="ccPanel" role="dialog" aria-label="Kaszinó chat" aria-hidden="true">
      <div class="cc-glow" aria-hidden="true"></div>
      <header class="cc-head">
        <div class="cc-title"><span class="cc-ic" aria-hidden="true">🎰</span><div><b>Kaszinó chat</b><small><i class="cc-live"></i><span id="ccOnline">csatlakozás…</span></small></div></div>
        <button class="cc-x" type="button" aria-label="Chat elrejtése" title="Elrejtés (Esc)"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </header>
      <ol class="cc-list" id="ccList" aria-live="polite"><li class="cc-empty">Betöltés…</li></ol>
      <div class="cc-typing" id="ccTyping" aria-live="polite"></div>
      <div class="cc-quick">${QUICK.map(e => `<button type="button" data-e="${e}" aria-label="${e} beszúrása">${e}</button>`).join('')}</div>
      <form class="cc-form" autocomplete="off">
        <input id="ccInput" type="text" maxlength="500" placeholder="Írj valamit a kaszinónak…" aria-label="Üzenet">
        <button class="cc-send" type="submit" aria-label="Küldés"><svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-2.5-6.5z" fill="currentColor"/></svg></button>
      </form>
    </section>
    <div class="cc-peek" id="ccPeek" aria-hidden="true"></div>
    <button class="cc-fab" id="ccFab" type="button" aria-label="Kaszinó chat megnyitása" aria-expanded="false" aria-controls="ccPanel">
      <span class="cc-ring" aria-hidden="true"></span>
      <svg class="cc-bubble" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" fill="currentColor"/><circle cx="8.5" cy="9.6" r="1.3" fill="#1a1240"/><circle cx="12" cy="9.6" r="1.3" fill="#1a1240"/><circle cx="15.5" cy="9.6" r="1.3" fill="#1a1240"/></svg>
      <svg class="cc-close" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>
      <b class="cc-badge" id="ccBadge" hidden>0</b>
    </button>`;
  document.body.append(root);

  const panel = root.querySelector('.cc-panel'), list = root.querySelector('#ccList'), fab = root.querySelector('#ccFab');
  const badge = root.querySelector('#ccBadge'), input = root.querySelector('#ccInput'), form = root.querySelector('.cc-form');
  const typingEl = root.querySelector('#ccTyping'), onlineEl = root.querySelector('#ccOnline'), peek = root.querySelector('#ccPeek');
  const seen = new Set();
  let open = false, unread = 0, lastUser = null, lastAt = 0, peekTimer = 0, typingSent = 0;
  const typers = new Map();
  let room = null;

  // ---------------------------------------------------------------- nyitás / zárás
  function setOpen(v, { focus = true } = {}) {
    open = v;
    root.classList.toggle('open', v);
    panel.setAttribute('aria-hidden', String(!v));
    fab.setAttribute('aria-expanded', String(v));
    fab.setAttribute('aria-label', v ? 'Kaszinó chat elrejtése' : 'Kaszinó chat megnyitása');
    localStorage.setItem(KEY, v ? '1' : '0');
    if (v) {
      unread = 0; renderBadge(); hidePeek();
      requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
      if (focus && matchMedia('(pointer:fine)').matches) setTimeout(() => input.focus(), 260);
    } else input.blur();
    sfx.tick?.(v ? 1.25 : .85);
  }
  fab.addEventListener('click', () => setOpen(!open));
  root.querySelector('.cc-x').addEventListener('click', () => setOpen(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('.modal')) setOpen(false); });

  function renderBadge() {
    badge.hidden = !unread;
    badge.textContent = unread > 99 ? '99+' : unread;
    if (unread) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }
  }
  function hidePeek() { clearTimeout(peekTimer); peek.classList.remove('show'); }
  function showPeek(m) {
    peek.innerHTML = `${avatar(m.profile)}<div><b style="color:${esc(m.profile?.color || '#ffc93c')}">${esc(dname(m.profile))}</b><p>${esc(m.content)}</p></div>`;
    peek.classList.remove('show'); void peek.offsetWidth; peek.classList.add('show');
    clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 4200);
  }
  peek.addEventListener('click', () => setOpen(true));

  // ---------------------------------------------------------------- üzenetek
  function row(m, animate) {
    const mine = m.user_id === me.id, sys = !m.user_id;
    const t = new Date(m.created_at).getTime();
    const cont = !sys && m.user_id === lastUser && t - lastAt < 3 * 60e3;
    lastUser = sys ? null : m.user_id; lastAt = t;
    const li = document.createElement('li');
    li.className = `cc-msg${mine ? ' me' : ''}${sys ? ' sys' : ''}${cont ? ' cont' : ''}${animate && !reduce ? ' pop' : ''}`;
    li.dataset.id = m.id;
    if (sys) li.innerHTML = `<p>${esc(m.content)}</p>`;
    else li.innerHTML = `${cont ? '<span class="cc-av ghost"></span>' : avatar(m.profile)}
      <div class="cc-body">${cont ? '' : `<div class="cc-meta"><b style="color:${esc(m.profile?.color || '#c9bfff')}">${esc(dname(m.profile))}</b>${m.profile?.role_label ? `<em>${esc(m.profile.role_label)}</em>` : ''}<time>${hhmm(m.created_at)}</time></div>`}
      <p class="cc-bub">${esc(m.content)}</p></div>`;
    return li;
  }
  function add(m, animate = true) {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    list.querySelector('.cc-empty')?.remove();
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    const li = row(m, animate);
    list.append(li);
    while (list.children.length > 120) list.firstElementChild.remove();
    if (near || m.user_id === me.id) list.scrollTo({ top: list.scrollHeight, behavior: animate && !reduce ? 'smooth' : 'auto' });
    if (animate && m.user_id !== me.id) {
      clearTyper(m.user_id);
      if (!open) { unread++; renderBadge(); fab.classList.remove('wiggle'); void fab.offsetWidth; fab.classList.add('wiggle'); showPeek(m); }
      sfx.peg?.();
    }
  }

  (async () => {
    try {
      const rows = await api.messages(CH, 60);
      list.innerHTML = rows.length ? '' : '<li class="cc-empty"><span>🃏</span>Még csend van. Köszönj be elsőként!</li>';
      rows.forEach(m => add(m, false));
      list.scrollTop = list.scrollHeight;
    } catch {
      list.innerHTML = '<li class="cc-empty"><span>⚠️</span>A kaszinó chat még nincs bekapcsolva.</li>';
    }
  })();

  api.live({
    onMessage: m => { if (m.channel_id === CH) add(m); },
    onDelete: id => { const li = list.querySelector(`[data-id="${CSS.escape(String(id))}"]`); if (li) { li.classList.add('gone'); setTimeout(() => li.remove(), 320); } },
  });

  // ---------------------------------------------------------------- küldés
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    input.value = '';
    burst();
    try { await api.send(CH, text.slice(0, 500)); }
    catch (err) {
      input.value = text;
      toast(/row-level|security|policy/i.test(err?.message || '') ? '🤐 Most le vagy némítva, nem írhatsz.' : 'Nem sikerült elküldeni. Próbáld újra.', 'err');
    }
  });
  root.querySelector('.cc-quick').addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    const s = input.selectionStart ?? input.value.length;
    input.value = (input.value.slice(0, s) + b.dataset.e + input.value.slice(input.selectionEnd ?? s)).slice(0, 500);
    input.focus(); input.setSelectionRange(s + b.dataset.e.length, s + b.dataset.e.length);
    b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
  });
  input.addEventListener('input', () => {
    const t = Date.now();
    if (input.value && t - typingSent > 2500) { typingSent = t; room?.typing(CH); }
  });

  // kis szikraeső a küldés gombból
  function burst() {
    if (reduce) return;
    const btn = root.querySelector('.cc-send'), r = btn.getBoundingClientRect();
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

  // ---------------------------------------------------------------- jelenlét és gépelés (a kaszinó szobából)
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
      const cas = uniq.filter(p => p.where === 'casino').length;
      onlineEl.textContent = `${cas} a kaszinóban · ${uniq.length} online`;
    },
    typing(t) {
      if (t.id === me.id || t.channel !== CH) return;
      clearTyper(t.id);
      typers.set(t.id, { ...t, timer: setTimeout(() => clearTyper(t.id), 3500) });
      renderTyping();
    },
    restore() { if (localStorage.getItem(KEY) === '1') setOpen(true, { focus: false }); },
  };
}
