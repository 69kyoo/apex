// =====================================================================
//  Egyszeri bemutató az új közösségi és kaszinós funkciókról.
//  Az Apexben vagy a kaszinóban – ahol előbb jár a felhasználó –
//  egyszer jelenik meg (böngészőnként), utána soha többé.
// =====================================================================
const KEY = 'apex-tour-community-1';

const SLIDES = [
  { i: '🎉', h: 'Újdonságok érkeztek!', p: 'Egy rakás új közösségi és kaszinós funkció került az oldalra. Egy perc, és mindet megmutatjuk. Bármikor kihagyhatod.', w: 'Lapozz a nyilakkal vagy a gombokkal' },
  { i: '🎯', h: 'Közös heti cél', p: 'Minden héten együtt kell lepörgetnetek egy adott számú kört. Ha összejön, mindenki, aki játszott, kap <b>5 000 coint</b> és <b>24 óra dupla XP-t</b>.', w: 'Közösségi tér → Áttekintés', tab: 'home' },
  { i: '📰', h: 'Mi történt mostanában?', p: 'Az új hírfolyamban látod a nagy nyeréseket, achievementeket, szintlépéseket, jackpotokat, aukciókat és az új tagokat.', w: 'Közösségi tér → Áttekintés', tab: 'home' },
  { i: '🏆', h: 'Heti verseny', p: 'Akinek a héten a legnagyobb a nettó nyeresége, az nyer. A dobogósok díja <b>50 000 / 25 000 / 10 000 coin</b>, a győzelem pedig felkerül a profilodra.', w: 'Közösségi tér → Heti verseny', tab: 'tourney' },
  { i: '💰', h: 'Progresszív jackpot', p: 'Minden kör tétjének 1%-át Seszták bácsi a közös kasszába teszi. Bármelyik körrel megütheted az egészet. Minél nagyobb a tét, annál nagyobb az esély.', w: 'Kaszinó lobby', tab: 'home' },
  { i: '🃏', h: 'Közös Blackjack-asztal', p: 'Ülj le a többiekkel egy asztalhoz, és játsszatok egyszerre, élőben. Mindenki látja a másik lapjait. Van sima és VIP asztal is.', w: 'Kaszinó → Közös Blackjack', table: true },
  { i: '👥', h: 'Csapatok', p: 'Alapíts vagy lépj be egy brigádba (max. 6 fő). Van saját csapatchat és heti csapat-ranglista.', w: 'Közösségi tér → Csapatok', tab: 'teams' },
  { i: '🔨', h: 'Aukció és ritka tárgyak', p: 'Minden héten egy csak aukción megszerezhető tárgy. Mellette drága ritkaságok, amik örökre a tieid, és ott virítanak a profilodon.', w: 'Közösségi tér → Aukció & ritkaságok', tab: 'market' },
  { i: '⭐', h: 'Hírességek fala', p: 'Fizess coint, és az üzeneted egy hétig mindenki előtt ragyog. Aki többet fizet, nagyobb betűvel és előrébb kerül.', w: 'Közösségi tér → Hírességek fala', tab: 'fame' },
  { i: '🙏', h: 'Köszi, vendégkönyv, gyűjtemény', p: 'Bárki profilkártyáján adhatsz <b>köszit</b> (naponta 3-at), írhatsz a <b>vendégkönyvébe</b>, és látod az achievementjeit, ritka tárgyait, csapatát.', w: 'Kattints bárki nevére' },
  { i: '🎂', h: 'Születésnap', p: 'Add meg a születésnapod (csak hónap és nap). Aznap konfetti, <b>10 000 coin</b> ajándék, és mindenki látja, hogy ünnepelsz.', w: 'Közösségi tér → Áttekintés', tab: 'home' },
  { i: '📊', h: 'Szavazás a chatben', p: 'Írd be az Apex chatbe:<br><code>/szavazas Hova menjünk ebédelni? | Pizza | Gyros | Menza</code><br>és mindenki egy kattintással szavazhat.', w: 'Apex chat' },
  { i: '📈', h: 'Saját statisztika', p: 'Grafikon az elmúlt 30 napodról, nyerési arány, kedvenc játék, legnagyobb nyerés, és hogy a nap melyik szakában játszol a legtöbbet.', w: 'Közösségi tér → Statisztikám', tab: 'stats' },
  { i: '🚀', h: 'Ennyi! Hol találod?', p: 'Az <b>Apexben</b> a jobb felső menüben: <b>🎉 Közösségi tér</b>. A <b>kaszinóban</b> a felső menüben: <b>Közösség</b>, és a lobby tetején.', w: 'Jó szórakozást!', end: true },
];

export function maybeTour(ctx) {
  try { if (localStorage.getItem(KEY)) return; } catch { return; }
  setTimeout(() => {
    if (document.querySelector('.cm-ov, .cm-tour')) return setTimeout(() => maybeTour(ctx), 4000);
    openTour(ctx);
  }, 2200);
}

export function openTour({ open, goTable } = {}) {
  try { localStorage.setItem(KEY, new Date().toISOString()); } catch {}
  let i = 0;
  const ov = Object.assign(document.createElement('div'), { className: 'cm-tour' });
  ov.innerHTML = `<div class="ct-box" role="dialog" aria-modal="true" aria-label="Újdonságok bemutatója">
    <button class="ct-skip" type="button">Kihagyom</button>
    <div class="ct-stage"></div>
    <div class="ct-dots">${SLIDES.map((_, n) => `<i data-n="${n}"></i>`).join('')}</div>
    <div class="ct-nav"><button type="button" class="ct-prev">← Vissza</button><button type="button" class="ct-try" hidden>Megnézem</button><button type="button" class="ct-next">Tovább →</button></div>
  </div>`;
  document.body.append(ov);
  const stage = ov.querySelector('.ct-stage'), prev = ov.querySelector('.ct-prev'), next = ov.querySelector('.ct-next'), tryB = ov.querySelector('.ct-try');
  const close = () => { ov.classList.remove('in'); setTimeout(() => ov.remove(), 250); removeEventListener('keydown', key); };
  const paint = dir => {
    const s = SLIDES[i];
    stage.innerHTML = `<div class="ct-slide ${dir || ''}"><div class="ct-ic"><span>${s.i}</span></div><small class="ct-step">${i + 1} / ${SLIDES.length}</small>
      <h2>${s.h}</h2><p>${s.p}</p><span class="ct-where">📍 ${s.w}</span></div>`;
    ov.querySelectorAll('.ct-dots i').forEach((d, n) => d.classList.toggle('on', n === i));
    prev.disabled = i === 0;
    next.textContent = s.end ? 'Megnyitom a Közösségi teret 🎉' : i === 0 ? 'Mutasd! →' : 'Tovább →';
    tryB.hidden = !(s.tab || s.table);
  };
  const go = n => { if (n < 0 || n >= SLIDES.length) return; const d = n > i ? 'fwd' : 'back'; i = n; paint(d); };
  const key = e => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); if (e.key === 'Escape') close(); };
  addEventListener('keydown', key);
  prev.addEventListener('click', () => go(i - 1));
  next.addEventListener('click', () => { if (SLIDES[i].end) { close(); open?.('home'); } else go(i + 1); });
  tryB.addEventListener('click', () => {
    const s = SLIDES[i]; close();
    if (s.table) { if (goTable) goTable(); else location.href = 'casino.html#asztal'; } else open?.(s.tab);
  });
  ov.querySelector('.ct-skip').addEventListener('click', close);
  ov.querySelector('.ct-dots').addEventListener('click', e => { const d = e.target.closest('[data-n]'); if (d) go(+d.dataset.n); });
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  paint();
  requestAnimationFrame(() => ov.classList.add('in'));
}
