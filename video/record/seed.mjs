// Felvételi seed: a js/backend.js demó seed() alakja + az `apex.demo` admin felhasználó.
import { createHash } from 'node:crypto';

export const DEMO_USER = 'apex.demo';
export const DEMO_PASSWORD = 'apex-demo';
export const sha = s => createHash('sha256').update('apex:' + s).digest('hex'); // = backend.js sha()

// A kaszinó demó toastja (js/casino/main.js) a `.cz-toast` elemek egyike; csak ezt rejtjük
// (a harness MutationObserverrel), a #modePill és .demo-badge CSS-sel is elrejthető.
export const HIDE_CSS = `
#modePill, .demo-badge { display: none !important; }
.cz-toast[data-demo-hidden] { display: none !important; }
`;

// js/levels.js képlete (a modul böngésző-API-t használ, Node-ban nem importálható)
const need = l => Math.round(150 * Math.pow(Math.max(l, 1), 1.5) / 10) * 10;
const xpAtLevel = (level, frac = 0) => { let x = 0; for (let l = 1; l < level; l++) x += need(l); return x + Math.floor(need(level) * frac); };

export function seedState() {
  const now = Date.now(), min = 60e3;
  const iso = m => new Date(now - m * min).toISOString();
  const msg = (id, channel_id, user_id, content, m) => ({ id, channel_id, user_id, content, created_at: iso(m) });
  const db = {
    seq: 100,
    users: [
      { id: 'u-bela',  username: 'kovacs.bela', role: 'csoportvezeto',  color: '#b7791f', pw: null },
      { id: 'u-anna',  username: 'szabo.anna',  role: 'minosegellenor', color: '#c05621', pw: null },
      { id: 'u-tomi',  username: 'nagy.tamas',  role: 'operator',       color: '#2b6cb0', pw: null },
      { id: 'u-erika', username: 'toth.erika',  role: 'muszakvezeto',   color: '#c53030', pw: null },
      { id: 'u-me',    username: DEMO_USER,     role: 'admin',          color: '#e3a15e', pw: sha(DEMO_PASSWORD) },
    ],
    messages: [
      msg(1, 'altalanos', null, 'Üdv az Apexben! Írj **/help**-et a parancsokért. Az alkatrész-azonosítókra (pl. C951, U12) kattintva megmutatom őket a rajzon.', 300),
      msg(2, 'altalanos', 'u-erika', 'Jó reggelt mindenkinek! Ma a LF003638117 munkaszám fut a 91-esen.', 95),
      msg(3, 'altalanos', 'u-tomi', 'Reggelt! A kávégép megint nem ad tejet ☕', 90),
      msg(4, 'altalanos', 'u-anna', 'A C951 környékén láttam egy forraszgolyót az előző panelen, figyeljetek rá.', 41),
      msg(5, 'altalanos', 'u-bela', 'Köszi Anna. Szelektív után vizuálisan nézzük meg a J2-t is.', 38),
      msg(11, 'altalanos', 'u-tomi', 'A 91-es szelektív kész, a keret mehet tovább a végszerelésre.', 24),
      msg(12, 'altalanos', 'u-anna', 'Ellenőriztem a J2-t: forrasztás rendben, hidak nincsenek ✅', 17),
      msg(13, 'altalanos', 'u-erika', 'Műszakátadás 13:45-kor a pultnál, kérlek, mindenki töltse ki az MVR-t.', 9),
      msg(6, '91-szelektiv', null, 'A mai keret: **SK-2207-14**. Ellenőrizd a csatlakozó (J2) forraszfelületét a cián zónában.', 280),
      msg(7, '100-fa', null, 'Végszerelés: a polaritásjelölt alkatrészeket (piros) kettős ellenőrzéssel szereld.', 280),
      msg(8, 'minoseg', null, 'Hibát találtál? Írd ide a munkaszámot (pl. LF003638117) és az azonosítót.', 280),
      msg(9, 'muszakatadas', null, 'Az MVR fülön kitöltött ellenőrzések ide érkeznek.', 280),
      msg(10, 'vezetoi', null, 'Ezt a csatornát csak csoportvezetőtől felfelé látjátok. 🤫', 280),
    ],
    reactions: [{ message_id: 4, user_id: 'u-bela', emoji: '👀' }, { message_id: 3, user_id: 'u-anna', emoji: '😂' }, { message_id: 12, user_id: 'u-bela', emoji: '👍' }],
    channels: null, events: [], log: [],
    scores: [{ user_id: 'u-tomi', score: 340, created_at: new Date(now - 2e8).toISOString() }, { user_id: 'u-anna', score: 210, created_at: new Date(now - 3e8).toISOString() }],
  };
  const casino = { w: { 'u-me': { balance: 48250, streak: 0, last_daily: null, won_total: 0 } }, rounds: [], live: {}, lv: { 'u-me': { xp: xpAtLevel(37, 0.4), level: 37, events: [] } } };
  return { db, session: 'u-me', casino };
}
