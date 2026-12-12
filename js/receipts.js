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
  function html(channel, msgId) {
    const s = seen(channel, msgId);
    const title = s.length ? `Látta: ${s.map(r => `${nameOf(r.user_id)} (${hhmm(r.read_at)})`).join(', ')}` : 'Elküldve';
    return `<span class="rc ${s.length ? 'seen' : 'sent'}" title="${esc(title)}" aria-label="${esc(title)}">${s.length ? TICK2 : TICK1}</span>`;
  }
  // összefoglaló sor a legutolsó saját üzenet alá
  function summary(channel, msgId) {
    const s = seen(channel, msgId);
    if (!s.length) return `<span class="rc-sum">${TICK1} Elküldve</span>`;
    const names = s.map(r => nameOf(r.user_id));
    const txt = names.length <= 3 ? names.join(', ') : `${names.slice(0, 2).join(', ')} és még ${names.length - 2}`;
    return `<span class="rc-sum seen" title="${esc(s.map(r => `${nameOf(r.user_id)} · ${whenFull(r.read_at)}`).join('\n'))}">${TICK2} Látta: ${esc(txt)}</span>`;
  }
  return { load, seen, mark, html, summary };
}

// privát üzenet pipa
export function dmTick(m) {
  if (!m) return '';
  const t = m.read_at ? `Látta: ${whenFull(m.read_at)}` : 'Elküldve';
  return `<span class="rc ${m.read_at ? 'seen' : 'sent'}" title="${esc(t)}" aria-label="${esc(t)}">${m.read_at ? TICK2 : TICK1}</span>`;
}
export function dmSummary(m) {
  if (!m) return '';
  return m.read_at ? `<span class="rc-sum seen">${TICK2} Látta ${hhmm(m.read_at)}</span>` : `<span class="rc-sum">${TICK1} Elküldve</span>`;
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
