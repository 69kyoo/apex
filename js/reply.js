// =====================================================================
//  VÁLASZ (reply) az üzenetekre — közös modul (Apex chat, privát
//  üzenetek, kaszinó chat). Adatbázis-változás nélkül: a válasz egy rövid
//  jelöléssel kezdődik:  "[re:<üzenet-id>|@<név>|<idézet>]\n<szöveg>"
//  A @név miatt a megválaszolt ember @említés-értesítést is kap.
// =====================================================================
import { previewText } from './media.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RE = /^\[re:([^|\]\n]{1,40})\|@([A-Za-z0-9._-]{1,24})\|([^\]\n]{0,80})\]\n?/;

export function parseReply(content) {
  const s = String(content ?? ''), m = s.match(RE);
  return m ? { id: m[1], user: m[2], snip: m[3], rest: s.slice(m[0].length) } : null;
}
export const stripReply = content => { const r = parseReply(content); return r ? r.rest : String(content ?? ''); };

// rövid idézet egy üzenetből (képnél „📷 Kép”, a korábbi válasz-jelölés nélkül)
export function snippetOf(content) {
  const t = previewText(stripReply(content)).replace(/^\/me\s+/, '').replace(/[\]|\n\r]+/g, ' ').replace(/@/g, '').replace(/\s+/g, ' ').trim();
  return t.length > 60 ? t.slice(0, 59) + '…' : t;
}
export const replyPrefix = ({ id, user, content }) => `[re:${id}|@${user}|${snippetOf(content)}]\n`;

// az idézet-doboz az üzenet fölött (kattintásra odaugrik az eredetihez)
export const quoteHtml = r =>
  `<button type="button" class="rq" data-rq="${esc(r.id)}" title="Ugrás az eredeti üzenethez"><b>↩ @${esc(r.user)}</b><span>${esc(r.snip || '…')}</span></button>`;

// odagörget az eredeti üzenethez, és felvillantja
export function jumpTo(list, id) {
  const el = list.querySelector(`[data-id="${CSS.escape(String(id))}"]`);
  if (!el) return false;
  el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  el.classList.remove('rq-flash'); void el.offsetWidth; el.classList.add('rq-flash');
  setTimeout(() => el.classList.remove('rq-flash'), 1800);
  return true;
}

// „Válasz neki: …” sáv a beviteli mező fölött
export function replyBar(form, input) {
  const bar = document.createElement('div');
  bar.className = 'rbar'; bar.hidden = true;
  form.before(bar);
  let cur = null;
  const api = {
    get active() { return !!cur; },
    set(r) {
      cur = r;
      bar.innerHTML = `<i aria-hidden="true">↩</i><div><b>Válasz neki: @${esc(r.user)}</b><span>${esc(snippetOf(r.content) || '…')}</span></div><button type="button" class="rbar-x" aria-label="Válasz megszakítása" title="Mégse (Esc)">✕</button>`;
      bar.hidden = false;
      input.focus({ preventScroll: true });
    },
    clear() { cur = null; bar.hidden = true; bar.innerHTML = ''; },
    // a küldendő szöveg elé teszi a jelölést (max = a teljes üzenet hossza)
    wrap(text, max = 2000) {
      if (!cur) return text;
      const p = replyPrefix(cur);
      api.clear();
      return p + String(text).slice(0, Math.max(1, max - p.length));
    },
  };
  bar.addEventListener('click', e => { if (e.target.closest('.rbar-x')) { api.clear(); input.focus({ preventScroll: true }); } });
  input.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { e.stopPropagation(); api.clear(); } });
  return api;
}
