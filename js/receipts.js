// =====================================================================
//  OLVASÁSI VISSZAJELZÉS („Elküldve” / „Látta”) — 025 migráció
//
//  Csatornák (Apex chat, Kaszi chat): channel_reads vízjel felhasználónként.
//  Egy üzenetet az lát(ott), akinek a vízjele elérte az üzenet azonosítóját.
//  Privát üzenetek: direct_messages.read_at.
//
//  Olvasottnak CSAK akkor jelölünk, ha a beszélgetés ténylegesen látszik:
//  a lap látható, az ablak fókuszban van, és a legutolsó üzenet a képernyőn.
//  Az, hogy valaki online, önmagában nem jelent „Látta”-t.
// =====================================================================
import { esc } from './ui/fx.js';

const hhmm = t => new Date(t).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
const whenFull = t => new Date(t).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// Ki látta: a legutolsó saját üzenet alatt egy kis, egymásra csúszó monogram-sor
// (mint a Messengerben). Rávitt egérre (érintőn koppintásra) fölötte kis kártya nyílik
// a teljes névsorral és az időpontokkal.
const HUES = [168, 200, 262, 320, 24, 46, 140, 290, 350, 100];
const hueOf = n => HUES[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
const ini = n => esc(String(n || '?').trim().charAt(0).toUpperCase() || '?');
const dot = (name, cls = 'rc-d') => `<i class="${cls}" style="--h:${hueOf(name)}" aria-hidden="true">${ini(name)}</i>`;
function seenStack(people) {
  const n = people.length, show = people.slice(-4).reverse();   // a legutóbbi olvasó kerül előre
  const pop = `<span class="rc-pop" role="tooltip"><span class="rc-ph">${TICK2}<b>Látta</b><em>${n}</em></span><span class="rc-pl">${people.slice().reverse().slice(0, 30).map((p, i) => `<span class="rc-pr" style="--i:${Math.min(i, 10)}">${dot(p.name, 'rc-d big')}<b>${esc(p.name)}</b><small>${p.at ? hhmm(p.at) : ''}</small></span>`).join('')}${n > 30 ? `<span class="rc-pr rc-pm">és még ${n - 30}…</span>` : ''}</span></span>`;
  return `<span class="rc-seen" tabindex="0" aria-label="Látta ${n} ember: ${esc(people.map(p => p.name).join(', '))}"><span class="rc-stack">${show.map((p, i) => `<span class="rc-sd" style="--i:${i}">${dot(p.name)}</span>`).join('')}${n > 4 ? `<span class="rc-sd rc-plus" style="--i:4">+${n - 4}</span>` : ''}</span>${pop}</span>`;
}
// A kártya a <body>-ba kerül és ott lebeg: így a görgethető chatlista sosem vágja le.
// Egérrel rávitelre nyílik, érintőn koppintásra; ha fölötte nincs hely, alá nyílik.
if (typeof document !== 'undefined' && !window.__rcFloat) {
  window.__rcFloat = true;
  let cur = null, hideT = 0;
  const box = () => document.getElementById('rcFloat') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'rcFloat', className: 'rc-float' }));
  const place = host => {
    const f = box(), tpl = host.querySelector('.rc-pop'); if (!tpl) return;
    clearTimeout(hideT); cur = host; host.classList.add('rc-on');
    f.innerHTML = tpl.outerHTML; f.className = 'rc-float' + (document.body.classList.contains('night') || host.closest('.cc, .cz-chat') || /casino|hangout/.test(location.pathname) ? ' dark' : '');
    const r = host.getBoundingClientRect(), w = f.offsetWidth, h = f.offsetHeight, m = 8;
    const below = r.top - h - 10 < m;
    const left = Math.max(m, Math.min(innerWidth - w - m, r.right + 4 - w));
    f.style.left = left + 'px'; f.style.top = (below ? r.bottom + 10 : r.top - h - 10) + 'px';
    f.style.setProperty('--ax', Math.max(12, Math.min(w - 12, r.right - 10 - left)) + 'px');
    f.classList.toggle('below', below);
    requestAnimationFrame(() => f.classList.add('show'));
  };
  const hide = (now) => { if (!cur) return; const h = cur; cur = null; h.classList.remove('rc-on', 'rc-open'); const f = box(); f.classList.remove('show'); hideT = setTimeout(() => { if (!cur) f.innerHTML = ''; }, now ? 0 : 250); };
  document.addEventListener('mouseover', e => {
    if (matchMedia('(hover:none)').matches) return;
    const t = e.target.closest?.('.rc-seen');
    if (t && t !== cur) place(t);
    else if (!t && cur && !e.target.closest?.('#rcFloat')) hide();
  });
  document.addEventListener('click', e => {
    const t = e.target.closest?.('.rc-seen');
    if (t) { if (cur === t && t.classList.contains('rc-open')) hide(); else { place(t); t.classList.add('rc-open'); } }
    else if (!e.target.closest?.('#rcFloat')) hide();
  });
  document.addEventListener('focusin', e => { const t = e.target.closest?.('.rc-seen'); if (t) place(t); });
  document.addEventListener('focusout', e => { if (e.target.closest?.('.rc-seen')) hide(); });
  addEventListener('scroll', () => hide(true), true);
  addEventListener('resize', () => hide(true));
}
export const TICK1 = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const TICK2 = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M1.5 8.5l3 3 7-7M7.5 11.5l1 1 8-8.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// látható-e most ténylegesen a beszélgetés
export function reallyVisible(el) {
  if (document.visibilityState !== 'visible' || !document.hasFocus()) return false;
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
}
// a lista alján vagyunk-e (az utolsó üzenet látszik)
export const atBottom = (list, slack = 80) => list.scrollHeight - list.scrollTop - list.clientHeight < slack;

/**
 * Csatorna-olvasottság kezelő.
 * @param {{api:any, me:any, nameOf:(id:string)=>string, onChange?:(channel:string)=>void, onRead?:(channel:string)=>void}} o
 */
export function channelReceipts({ api, me, nameOf, onChange, onRead }) {
  const reads = new Map();        // csatorna → Map(user → {last_read_id, read_at})
  const mine = new Map();         // csatorna → saját vízjel
  const pending = new Map();
  let off = false;   // ha az adatbázis még nincs beállítva (025), nem próbálkozunk újra
  const missing = err => /chat_read|does not exist|could not find|404/i.test(err?.message || '');
  if (!api.rpc) return { load: async () => {}, seen: () => [], mark: () => {}, html: () => '', summary: () => '' };

  async function load(channel) {
    try {
      const rows = await api.rpc('chat_reads', { p_channel: channel });
      reads.set(channel, new Map(rows.map(r => [r.user_id, r])));
      onChange?.(channel);
    } catch (err) { reads.set(channel, new Map()); if (missing(err)) off = true; }
  }
  api.realtime('channel_reads', ({ row }) => {
    if (!row) return;
    if (row.user_id === me.id) { mine.set(row.channel_id, Math.max(mine.get(row.channel_id) || 0, row.last_read_id)); return; }
    const m = reads.get(row.channel_id); if (!m) return;
    const prev = m.get(row.user_id);
    if (!prev || row.last_read_id > prev.last_read_id) { m.set(row.user_id, row); onChange?.(row.channel_id); }
  });

  // olvasottnak jelölés (összevonva, legfeljebb másodpercenként egyszer)
  function mark(channel, lastId) {
    lastId = Number(lastId);
    if (off || !channel || !Number.isFinite(lastId) || lastId <= (mine.get(channel) || 0)) return;
    mine.set(channel, lastId);
    clearTimeout(pending.get(channel));
    pending.set(channel, setTimeout(() => {
      api.rpc('chat_read', { p_channel: channel, p_last_id: lastId }).then(() => onRead?.(channel)).catch(err => { if (missing(err)) off = true; else mine.set(channel, 0); });
    }, 600));
  }
  // kik látták az üzenetet (saját magad nélkül)
  function seen(channel, msgId) {
    const m = reads.get(channel); if (!m) return [];
    return [...m.values()].filter(r => r.last_read_id >= msgId).sort((a, b) => String(a.read_at).localeCompare(String(b.read_at)));
  }
  // pipa a saját üzenet mellé
  function html() { return ''; }
  // összefoglaló sor a legutolsó saját üzenet alá
  function summary(channel, msgId) {
    const s = seen(channel, msgId);
    if (!s.length) return `<span class="rc-sum">${TICK1}Elküldve</span>`;
    return seenStack(s.map(r => ({ name: nameOf(r.user_id), at: r.read_at })));
  }
  return { load, seen, mark, html, summary };
}

// privát üzenet pipa
export function dmTick() { return ''; }
export function dmSummary(m) {
  if (!m) return '';
  return m.read_at ? `<span class="rc-sum seen" title="${esc(whenFull(m.read_at))}">${TICK2}Látta · ${hhmm(m.read_at)}</span>` : `<span class="rc-sum">${TICK1}Elküldve</span>`;
}

/**
 * Figyeli, hogy a lista alja látszik-e; ha igen (és az ablak fókuszban van), meghívja az onVisible-t.
 */
export function watchBottom(list, onVisible) {
  const check = () => { if (reallyVisible(list) && atBottom(list)) onVisible(); };
  list.addEventListener('scroll', () => { clearTimeout(list._rcT); list._rcT = setTimeout(check, 150); }, { passive: true });
  addEventListener('focus', () => setTimeout(check, 200));
  document.addEventListener('visibilitychange', () => setTimeout(check, 200));
  return check;
}
