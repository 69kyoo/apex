// =====================================================================
//  Kaszinó — oldal: belépés-ellenőrzés, háttér, lobbi, napi bónusz, útválasztás
// =====================================================================
import { api } from '../backend.js';
import { $, call, setBalance, balance, onBalance, toast, sfx, coinBurst, fmt, fmtX, esc, reduce, sleep } from './core.js';
import { mountXpPill, levelWatcher, openLadder, progress as lvProgress, tierOf as lvTier, reward as lvReward } from '../levels.js';
import { payModal, transfersCard, checkInbox, freespinSection, freespinModal, startCountdowns } from './extras.js';
import { questSections, questWatcher, ACH } from './quests.js';
import { mountChat } from './chat.js?v=11';
import { mountBigWins, bigWinsSection } from './bigwins.js';
import { mountSocial, openCosmShop, openTrollShop, openProfileEditor, avatarHtml, showCard } from './social.js?v=5';
import * as S from './settings.js';
import { mountThemes } from './themes.js';
import { mountVault3D } from './vault3d.js';
import { openThemeGallery, themeTeaserHtml } from './themegallery.js';
import { mountClaudeMonitor } from './claudemonitor.js';
import { mountNotifications, heartbeat, errorReporter } from '../notify.js?v=4';
import { openCompare } from '../stats.js?v=2';
import { getFxLevel, burst } from '../ui/fx.js';
import { mountBacsi, bacsiSvg, animateBacsi, QUIPS as BQ } from './bacsi.js?v=4';
import { mountBacsi3D, preload as preloadBacsi3D } from './bacsi3d.js?v=1';
import * as voice from './voice.js?v=1';
import { initCommunity, openHub, lobbyStrip, openGuestbook } from '../community/hub.js?v=1';

const GAMES = {
  asztal:    { title: 'Közös Blackjack', sub: 'Ülj le a többiekkel egy asztalhoz, és játsszatok egyszerre, élőben.', load: () => import('./games/bjtable.js?v=1') },
  battle:    { title: 'Case Battle',     sub: 'Nyiss ládákat a többiek ellen — aki a legtöbbet nyitja, mindent visz!', load: () => import('./games/battle.js') },
  coinflip:  { title: 'Coinflip',        sub: 'Fej vagy írás egy igazi 100 forintossal. Coin vagy tárgy a tét — a győztes visz mindent.', load: () => import('./games/coinflip.js') },
  upgrader:  { title: 'Upgrader',        sub: 'Tedd fel a coinod vagy tárgyaidat, és upgradeld valami nagyobbra!', load: () => import('./games/upgrader.js') },
  plinko:    { title: 'Vagyon-Plinko',   sub: 'Ejtsd le a golyót, és nézd, hova gurul a közös pénz.',              load: () => import('./games/plinko.js') },
  wheel:     { title: 'Káosz Kerék',     sub: 'Szerencsekerék-show négy bónuszjátékkal.',        load: () => import('./games/wheel.js') },
  crash:     { title: 'Kassza Crash',    sub: 'Száll a szorzó. Szállj ki, mielőtt lezuhan.',     load: () => import('./games/crash.js') },
  avia:      { title: 'Jacht Pilóta',    sub: 'Gyűjts szorzókat, és tedd le a gépet a jachtra.',  load: () => import('./games/avia.js') },
  roulette:  { title: 'Közös Rulett',    sub: 'Európai rulett, egy nullával. Mindenki a pirosra!',                   load: () => import('./games/roulette.js') },
  blackjack: { title: 'Blackjack',       sub: 'Győzd le az osztót 21 alatt.',                    load: () => import('./games/blackjack.js') },
  mines:     { title: 'Aknamező',        sub: 'Gyémántot keress, ne aknát. Szállj ki időben!',    load: () => import('./games/mines.js') },
  stocks:    { title: 'Seszták Tőzsde',  sub: 'Vegyél SSZT-t, és add el a csúcson. Volatilitással.', load: () => import('./games/stocks.js') },
  chicken:   { title: 'Csirke a sztrádán', sub: 'Sávról sávra nő a szorzó – ha nem ütik el.',     load: () => import('./games/chicken.js') },
  slot:      { title: 'Arany Hetes',     sub: 'Klasszikus gyümölcsös gép, 10 nyerővonal.',        load: () => import('./games/slot.js') },
  heist:     { title: 'Kasszafúró',      sub: 'Betörős nyerőgép: dinamit, betörő, pénzeszsákok.', load: () => import('./games/heist.js') },
};

const ART = {
  asztal: `<svg viewBox="0 0 260 150"><defs><radialGradient id="bjtF" cx=".5" cy=".2" r=".9"><stop offset="0" stop-color="#1f8a5b"/><stop offset="1" stop-color="#0b3d27"/></radialGradient></defs><path d="M18 40 Q130 -6 242 40 L222 136 Q130 150 38 136Z" fill="url(#bjtF)" stroke="#c99a3c" stroke-width="5"/><path d="M48 58 Q130 26 212 58" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1.6" stroke-dasharray="4 4"/>${[[62, 104, -14], [98, 114, -6], [134, 118, 2], [170, 114, 8], [204, 104, 14]].map(([x, y, r], i) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-11" y="-15" width="22" height="30" rx="3" fill="#f8f6ee" stroke="#16201c" stroke-width="1"/><text x="0" y="5" font-size="13" text-anchor="middle" fill="${i % 2 ? '#c0322a' : '#16201c'}" font-family="sans-serif">${['♠', '♥', '♣', '♦', '♠'][i]}</text><circle cy="22" r="6" fill="${['#ffc93c', '#ff5b6e', '#4fc3ff', '#c77dff', '#3ddc97'][i]}" stroke="#fff" stroke-width="1.5"/></g>`).join('')}<g transform="translate(130 46)"><rect x="-26" y="-16" width="22" height="30" rx="3" fill="#f8f6ee"/><text x="-15" y="4" font-size="13" text-anchor="middle" fill="#16201c" font-family="sans-serif">A</text><rect x="4" y="-16" width="22" height="30" rx="3" fill="#a8672b" stroke="#f8f6ee" stroke-width="2"/></g></svg>`,
  battle: `<svg viewBox="0 0 260 150"><g transform="translate(70 80)"><rect x="-34" y="-20" width="68" height="48" rx="8" fill="#e8344e"/><rect x="-38" y="-30" width="76" height="16" rx="6" fill="#ff6b84"/><rect x="-5" y="-30" width="10" height="58" fill="#ffe27a"/><animateTransform attributeName="transform" type="translate" values="70 80;70 74;70 80" dur="1.6s" repeatCount="indefinite"/></g><text x="130" y="88" text-anchor="middle" font-family="Outfit" font-weight="900" font-size="26" fill="#ffc93c">VS</text><g transform="translate(190 80)"><rect x="-34" y="-20" width="68" height="48" rx="8" fill="#1fa463"/><rect x="-38" y="-30" width="76" height="16" rx="6" fill="#3ef08a"/><rect x="-5" y="-30" width="10" height="58" fill="#ffe27a"/><animateTransform attributeName="transform" type="translate" values="190 80;190 74;190 80" dur="1.6s" begin=".8s" repeatCount="indefinite"/></g><text x="40" y="36" font-size="22">❄</text><text x="210" y="138" font-size="20">🎁</text></svg>`,
  coinflip: `<svg viewBox="0 0 260 150"><defs><radialGradient id="cfg" cx=".4" cy=".35"><stop offset="0" stop-color="#fff0b8"/><stop offset=".55" stop-color="#e2b54a"/><stop offset=".62" stop-color="#a87a1e"/><stop offset=".64" stop-color="#e3e7ec"/><stop offset="1" stop-color="#8a9099"/></radialGradient></defs><ellipse cx="130" cy="134" rx="40" ry="6" fill="rgba(0,0,0,.35)"/><g transform="translate(130 70)"><ellipse rx="46" ry="46" fill="url(#cfg)"><animate attributeName="ry" values="46;4;46;4;46" dur="1.4s" repeatCount="indefinite"/></ellipse><animateTransform attributeName="transform" type="translate" values="130 78;130 40;130 78" dur="1.4s" repeatCount="indefinite"/></g><text x="34" y="60" font-family="Outfit" font-weight="900" font-size="18" fill="#ffe27a">FEJ</text><text x="186" y="60" font-family="Outfit" font-weight="900" font-size="18" fill="#7dffcf">ÍRÁS</text></svg>`,
  upgrader: `<svg viewBox="0 0 260 150"><g transform="translate(130 76)"><circle r="56" fill="#140b2e" stroke="rgba(255,79,109,.35)" stroke-width="12"/><circle r="56" fill="none" stroke="#3ef0c8" stroke-width="12" stroke-dasharray="120 400" transform="rotate(-90)"/><g><animateTransform attributeName="transform" type="rotate" values="0;700;720" keyTimes="0;.8;1" dur="3.2s" repeatCount="indefinite"/><path d="M0 -66 l7 18 -7 -4 -7 4z" fill="#ffc93c"/></g><text y="9" text-anchor="middle" fill="#fff" font-family="Outfit" font-weight="900" font-size="24">32%</text></g><text x="28" y="56" font-size="30">🎅</text><text x="200" y="56" font-size="30">🎁</text><text x="30" y="128" font-size="22">❄</text><text x="208" y="130" font-size="22">❄</text></svg>`,
  plinko: `<svg viewBox="0 0 260 150">${Array.from({ length: 5 }, (_, r) => Array.from({ length: r + 3 }, (_, i) => `<circle cx="${130 - (r + 2) * 13 + i * 26}" cy="${28 + r * 22}" r="3.2" fill="#f4f1ff" opacity=".7"/>`).join('')).join('')}<circle cx="143" cy="62" r="8" fill="#3ef0c8"><animate attributeName="cy" values="20;62;84;106;128" dur="2.4s" repeatCount="indefinite"/><animate attributeName="cx" values="130;143;130;143;156" dur="2.4s" repeatCount="indefinite"/></circle></svg>`,
  wheel: `<svg viewBox="0 0 260 150"><g transform="translate(130 82)"><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="14s" repeatCount="indefinite"/>${Array.from({ length: 18 }, (_, i) => { const a = i * 20 * Math.PI / 180, b = (i + 1) * 20 * Math.PI / 180, R = 62; const c = ['#ffc93c', '#4fc3ff', '#7c5cff', '#3ef0c8', '#ff4fa3', '#ff8a3d'][i % 6]; return `<path d="M0 0 L${Math.cos(a) * R} ${Math.sin(a) * R} A${R} ${R} 0 0 1 ${Math.cos(b) * R} ${Math.sin(b) * R}Z" fill="${c}" opacity=".85"/>`; }).join('')}</g><circle r="16" fill="#140f33" stroke="#ffc93c" stroke-width="3"/></g><path d="M130 10 l-8 -2 8 18 8 -18z" fill="#3ef0c8"/></svg>`,
  crash: `<svg viewBox="0 0 260 150"><path d="M20 130 Q140 128 230 30" fill="none" stroke="#3ef0c8" stroke-width="4" stroke-dasharray="300" stroke-dashoffset="300"><animate attributeName="stroke-dashoffset" values="300;0;0" dur="3s" repeatCount="indefinite"/></path><text x="40" y="60" fill="#f4f1ff" font-family="Chakra Petch" font-weight="700" font-size="34">2.48×</text></svg>`,
  avia: `<svg viewBox="0 0 260 150"><path d="M0 120 Q30 112 60 120 T120 120 T180 120 T240 120 T300 120V150H0z" fill="#2a5bd7" opacity=".8"/><rect x="170" y="108" width="70" height="10" rx="3" fill="#f4f1ff" opacity=".8"/><g><animateTransform attributeName="transform" type="translate" values="0 0;150 40;0 0" dur="5s" repeatCount="indefinite"/><path d="M30 40 l34 6 l10 -10 l4 2 l-6 12 l18 3 l-2 5 l-20 -1 l-10 10 l-5 -2 l6 -10 l-28 -6z" fill="#ffc93c"/></g><text x="96" y="40" fill="#3ef0c8" font-family="Chakra Petch" font-weight="700" font-size="20">+5</text></svg>`,
  roulette: `<svg viewBox="0 0 260 150"><g transform="translate(130 76)"><circle r="60" fill="#3a2414"/><g><animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="9s" repeatCount="indefinite"/>${Array.from({ length: 37 }, (_, i) => { const a = i / 37 * Math.PI * 2, b = (i + 1) / 37 * Math.PI * 2; return `<path d="M${Math.cos(a) * 30} ${Math.sin(a) * 30} L${Math.cos(a) * 52} ${Math.sin(a) * 52} A52 52 0 0 1 ${Math.cos(b) * 52} ${Math.sin(b) * 52} L${Math.cos(b) * 30} ${Math.sin(b) * 30}Z" fill="${i === 0 ? '#1e7a4c' : i % 2 ? '#b7322a' : '#18201d'}"/>`; }).join('')}</g><circle r="26" fill="#a8672b"/><circle cx="0" cy="-42" r="4.5" fill="#fff"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="3s" repeatCount="indefinite"/></circle></g></svg>`,
  mines: `<svg viewBox="0 0 260 150">${Array.from({ length: 15 }, (_, i) => { const x = 62 + (i % 5) * 28, y = 30 + Math.floor(i / 5) * 32, gem = [1, 7, 8, 13].includes(i), bomb = i === 11; return `<rect x="${x}" y="${y}" width="24" height="26" rx="6" fill="${gem ? '#1f6b66' : bomb ? '#6b1830' : '#3b2a86'}"/>${gem ? `<text x="${x + 12}" y="${y + 19}" text-anchor="middle" font-size="15">💎</text>` : bomb ? `<text x="${x + 12}" y="${y + 19}" text-anchor="middle" font-size="15">💣</text>` : ''}`; }).join('')}</svg>`,
  stocks: `<svg viewBox="0 0 260 150"><path d="M20 110 L50 96 L70 104 L95 70 L115 82 L140 52 L160 66 L185 34 L205 58 L240 24" fill="none" stroke="#3ef0c8" stroke-width="4" stroke-linejoin="round" stroke-dasharray="320" stroke-dashoffset="320"><animate attributeName="stroke-dashoffset" values="320;0;0" dur="3.2s" repeatCount="indefinite"/></path><text x="24" y="40" fill="#f4f1ff" font-family="Outfit" font-weight="900" font-size="24">SSZT</text><text x="24" y="62" fill="#3ef0c8" font-family="Outfit" font-weight="800" font-size="15">+12,4%</text></svg>`,
  chicken: `<svg viewBox="0 0 260 150"><rect x="0" y="0" width="260" height="150" fill="#1a1638"/>${[60, 110, 160, 210].map(x => `<path d="M${x} 0V150" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-dasharray="14 12"/>`).join('')}<text x="135" y="60" font-size="34" transform="rotate(90 135 50)">🚕<animate attributeName="y" values="-60;190" dur="1.6s" repeatCount="indefinite"/></text><text x="30" y="92" font-size="38" text-anchor="middle">🐔<animate attributeName="x" values="30;85;85;135;135" dur="3s" repeatCount="indefinite"/></text></svg>`,
  slot: `<svg viewBox="0 0 260 150"><rect x="36" y="26" width="188" height="98" rx="16" fill="#e08a12"/><rect x="46" y="36" width="168" height="78" rx="10" fill="#fff"/>${['🍒', '7', '🍒'].map((c, i) => c === '7' ? `<text x="${88 + i * 42}" y="88" text-anchor="middle" font-family="Outfit" font-weight="900" font-style="italic" font-size="44" fill="#d0142f">7</text>` : `<text x="${88 + i * 42}" y="88" text-anchor="middle" font-size="36">${c}</text>`).join('')}<path d="M52 75 H208" stroke="#ffc93c" stroke-width="3" opacity=".8"><animate attributeName="opacity" values=".1;.9;.1" dur="1.2s" repeatCount="indefinite"/></path></svg>`,
  heist: `<svg viewBox="0 0 260 150"><rect x="70" y="18" width="120" height="114" rx="14" fill="#3a4256" stroke="#0b0e16" stroke-width="4"/><circle cx="130" cy="75" r="30" fill="#1a1f2c" stroke="#ffc93c" stroke-width="4"/><g transform="translate(130 75)"><animateTransform attributeName="transform" type="rotate" values="0 130 75;120 130 75;60 130 75;200 130 75" additive="sum" dur="3s" repeatCount="indefinite"/><path d="M0 -22V22M-22 0H22" stroke="#ffc93c" stroke-width="5" stroke-linecap="round"/></g><text x="40" y="128" font-size="34">🦹</text><text x="196" y="56" font-size="26">💰</text><text x="200" y="128" font-size="26">🧨</text></svg>`,
  blackjack: `<svg viewBox="0 0 260 150"><g transform="translate(92 26) rotate(-10)"><rect width="62" height="88" rx="7" fill="#f8f6ee"/><text x="8" y="24" font-family="Chakra Petch" font-weight="700" font-size="20" fill="#16201c">A</text><text x="20" y="62" font-size="30" fill="#16201c">♠</text></g><g transform="translate(130 22) rotate(8)"><rect width="62" height="88" rx="7" fill="#f8f6ee"/><text x="8" y="24" font-family="Chakra Petch" font-weight="700" font-size="20" fill="#c0322a">K</text><text x="20" y="62" font-size="30" fill="#c0322a">♥</text></g></svg>`,
};

// ---------------------------------------------------------------- belépés
const me = await api.me().catch(() => null);
if (!me) { location.replace('index.html'); throw new Error('nincs belépve'); }
const view = $('#view');
// a chat online-listáján látszódjon, hogy épp kaszinózunk (és mit)
let online = [];
const chat = mountChat(me, { getOnline: () => online });
const room = api.room(me, { onPresence: l => { online = l.filter(Boolean); chat.presence(l); }, onTyping: t => chat.typing(t) }, { where: 'casino', game: null });
chat.attach(room);
let state = null, unmount = null;

// ---------------------------------------------------------------- központi értesítések, aktivitás, hibanapló (025, 027)
const notes = mountNotifications({
  api, me, skin: 'casino', host: $('.top-right'), before: $('#tgOpen'),
  isViewing: link => chat.isViewing(link),
  navigate: async link => {
    const [k, v] = (link || '').split(':');
    if (k === 'dm') { chat.openDm(v); return true; }
    if (k === 'ch' && v === 'kaszino') { chat.openPub(); return true; }
    if (k === 'casino') { if (location.hash) location.hash = ''; else { await refresh(); renderLobby(); } return true; }
    if (k === 'avatar') { openCosmShop(); return true; }
    if (k === 'gb') { openGuestbook(v); return true; }
    if (k === 'cm') { openHub('home'); return true; }
    return false;
  },
});
chat.onRead(link => notes?.readLink(link));
heartbeat(api, 'casino');
errorReporter(api, 'casino');
S.onOpenThemes(() => openThemeGallery());
$('#tgOpen').addEventListener('click', () => { sfx.tick(); openThemeGallery(); });
voice.mountAudioButton($('#tgOpen'));
preloadBacsi3D();
$('#csOpen').addEventListener('click', () => { sfx.tick(); S.openSettings(); });
document.querySelector('[data-cmp]')?.addEventListener('click', e => { e.preventDefault(); openCompare({ api, me, toast, skin: 'casino' }); });
// a lobbi Claude-monitora a beállítás szerint ki-be kapcsol
S.on((n, o) => { if (n.claude !== o.claude && !unmount) renderLobby(); });

// ---------------------------------------------------------------- háttér: a választott téma élő jelenete (themes.js)
mountThemes($('#bg'));
S.sync();   // beállítások a szerverről (más eszközön állított téma, hang, effektek…)
(() => {
  const COLS = () => (getComputedStyle(document.body).getPropertyValue('--fx-colors') || '#ff4fa3,#ffc93c,#3ef0c8,#7c5cff').split(',').map(x => x.trim());
  const glow = $('#cglow');
  addEventListener('pointermove', e => {
    document.body.style.setProperty('--mx', e.clientX + 'px'); document.body.style.setProperty('--my', e.clientY + 'px');
    if (e.pointerType === 'mouse') { document.body.classList.add('has-cursor'); glow.style.setProperty('--cx', e.clientX + 'px'); glow.style.setProperty('--cy', e.clientY + 'px'); }
    const hot = e.target.closest?.('button,a,.chip,.fs-card');
    glow.style.setProperty('--cs', hot ? 2.2 : 1);
  });
  addEventListener('pointerleave', () => document.body.classList.remove('has-cursor'));
  // kattintásra kis színes szikra-robbanás (a téma színeiben; effektszint 0-nál nincs)
  addEventListener('pointerdown', e => {
    if (reduce || getFxLevel() === 0 || e.target.closest('.hold')) return;
    const cols = COLS(), n = getFxLevel() === 1 ? 6 : 12;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i'); s.className = 'click-burst';
      const a = Math.random() * 6.28, d = 30 + Math.random() * 50;
      s.style.cssText = `background:${cols[i % cols.length]};--x0:${e.clientX}px;--y0:${e.clientY}px;--x1:${e.clientX + Math.cos(a) * d}px;--y1:${e.clientY + Math.sin(a) * d}px`;
      document.body.append(s); setTimeout(() => s.remove(), 750);
    }
  });
})();

// mágneses gombok: a kurzor felé húzódnak
function magnet(root) {
  if (reduce) return;
  root.querySelectorAll('.btn').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.setProperty('--tx', ((e.clientX - r.left - r.width / 2) * .18).toFixed(1) + 'px'); b.style.setProperty('--ty', ((e.clientY - r.top - r.height / 2) * .25).toFixed(1) + 'px'); });
    b.addEventListener('pointerleave', () => { b.style.setProperty('--tx', '0px'); b.style.setProperty('--ty', '0px'); });
  });
}
// felső menü: görgetés a lobbi szakaszaihoz
async function toLobby(waitQuests) {
  if (location.hash.slice(1)) location.hash = '';
  for (let i = 0; i < 30 && !$('#jatekok'); i++) await sleep(100);
  for (let i = 0; waitQuests && i < 20 && !$('#qSec header'); i++) await sleep(100);
}
document.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', async e => {
  e.preventDefault();
  await toLobby(a.dataset.jump === 'kuldetesek');
  document.getElementById(a.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}));

// ---------------------------------------------------------------- szintrendszer (012_levels.sql)
// Nyerés után (nő az egyenleg) lekérjük az XP-t: lebegő +XP, töltődő sáv, szintlépésnél ünneplés.
const xpPill = mountXpPill($('.top-right'), {
  onClick: async () => { sfx.tick(); openLadder(lv.state, await api.casino('level_top').catch(() => [])); },
});
$('.top-right').insertBefore(xpPill.el, $('#wallet'));
const lv = levelWatcher({ fetch: () => api.casino('level_pending').catch(() => null), pill: xpPill, onBalance: b => setBalance(b) });
let lvTimer = 0, qTimer = 0, lastBal = null;
onBalance(v => {
  if (lastBal != null && v > lastBal) { clearTimeout(lvTimer); lvTimer = setTimeout(() => lv.check(), 900); }
  if (lastBal != null && lastBal >= 10 && v < 10) setTimeout(() => toast('<b>💸 Elfogyott a coinod?</b><br>A lobbiban megpörgetheted a Csődkereket, vagy várd meg a következő ingyen pörgetést.', 'win', 6000), 1500);
  if (lastBal != null && v !== lastBal) { clearTimeout(qTimer); qTimer = setTimeout(() => qw.check().then(s => s && paintQuests(s)), 1400); }
  lastBal = v;
});

// ---------------------------------------------------------------- küldetések + achievementek (014_quests.sql)
const qw = questWatcher({ badge: $('#qBtn') });
function paintQuests(s) {
  if (!s || !$('#qSec')) return;
  questSections($('#qSec'), $('#achSec'), s, { onClaimed: r => { qw.set(r.state); paintQuests(r.state); } });
}
$('#qBtn').addEventListener('click', async () => {
  sfx.tick();
  await toLobby(true);
  const ready = document.querySelector('.qpanel .ready, .q-chest.ready') ? 'kuldetesek' : 'achik';
  document.getElementById(ready)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// ---------------------------------------------------------------- állapot + napi bónusz
async function refresh() {
  try { state = await call('casino_state'); } catch { return null; }
  setBalance(state.balance, { instant: !refresh.done }); refresh.done = true;
  const btn = $('#dailyBtn');
  btn.hidden = !state.daily_ready;
  $('#dailyTxt').textContent = `Napi bónusz +${fmt(state.daily_amount)}`;
  $('#fsBtn').hidden = !Object.values(state.freespins || {}).some(f => f.ready);
  return state;
}
async function claimDaily(fromEl) {
  try {
    const r = await call('casino_daily');
    sfx.big(); coinBurst(fromEl || $('#dailyBtn'), r.amount); setTimeout(() => setBalance(r.balance), 600);
    toast(`<b>+${fmt(r.amount)} coin</b> napi bónusz. Sorozat: ${r.streak}. nap.`);
    await refresh(); if (!unmount) renderLobby();
  } catch {}
}
function dailyModal() {
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Napi bónusz');
  const day = Math.min(7, (state.streak || 0) + 1);
  m.innerHTML = `<div class="modal-box"><span class="coin"></span><h2>Napi bónusz</h2>
    <p>${state.streak ? `Ez a(z) ${day}. napod sorban. Minden nap többet kapsz, a 7. naptól a maximumot.` : 'Lépj be minden nap: a sorozattal nő a bónusz.'}</p>
    <div class="amt">+${fmt(state.daily_amount)}</div>
    <button class="go" type="button">Felveszem</button></div>`;
  document.body.append(m);
  const go = m.querySelector('.go'); go.focus();
  go.addEventListener('click', async () => { go.disabled = true; await claimDaily(m.querySelector('.coin')); m.remove(); });
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  addEventListener('keydown', function k(e) { if (e.key === 'Escape') { m.remove(); removeEventListener('keydown', k); } });
}
$('#dailyBtn').addEventListener('click', dailyModal);

// ---------------------------------------------------------------- utalás + ingyen pörgetés
const openPay = to => payModal({ me, to, onDone: async () => { await refresh(); if (!unmount) renderLobby(); } });
$('#payBtn').addEventListener('click', () => openPay());
mountBigWins({ me });
mountSocial({ me, openPay, openDm: id => chat.openDm(id), getOnline: () => online, onProfile: () => room.retrack() });
// Közösségi tér (033): heti cél, jackpot, verseny, csapatok, aukció, szülinap, bemutató
initCommunity({ api, me, skin: 'casino', toast: (h, k) => toast(h, k || '', 4200), setBalance: v => setBalance(v), showCard, goTable: () => { location.hash = 'asztal'; } });
document.querySelectorAll('[data-cm-open]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); openHub(b.dataset.cmOpen || 'home'); }));
document.querySelectorAll('[data-shop]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); b.dataset.shop === 'troll' ? openTrollShop() : b.dataset.shop === 'profile' ? openProfileEditor() : openCosmShop(); }));
function openSpin(kind) {
  if (!state?.freespins) return;
  freespinModal(kind, state.freespins, { onDone: async () => { await refresh(); if (!unmount) renderLobby(); } });
}
$('#fsBtn').addEventListener('click', () => {
  const k = ['weekly', 'daily', 'hourly', 'broke'].find(k => state?.freespins?.[k]?.ready);
  if (k) openSpin(k);
});

// ---------------------------------------------------------------- lobbi
const GAME_LABEL = { asztal: 'Közös Blackjack', bjtable: 'Közös Blackjack', battle: 'Case Battle', case: 'Ládanyitás', coinflip: 'Coinflip', upgrader: 'Upgrader', trade: 'Csere', plinko: 'Vagyon-Plinko', wheel: 'Káosz Kerék', crash: 'Kassza Crash', avia: 'Jacht Pilóta', roulette: 'Közös Rulett', blackjack: 'Blackjack', mines: 'Aknamező', stocks: 'Seszták Tőzsde', chicken: 'Csirke a sztrádán', slot: 'Arany Hetes', heist: 'Kasszafúró', daily: 'Napi bónusz', admin: 'Admin jóváírás', gift: 'Ajándék', freespin: 'Ingyen pörgetés', pay_in: 'Kapott utalás', pay_out: 'Küldött utalás', troll: 'Troll bolt', cosm: 'Kozmetika bolt', levelup: 'Szintlépés jutalom', quest: 'Küldetés jutalom', ach: 'Achievement jutalom', vault: 'Seszták-páncélterem' };
const ago = iso => { const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? 'most' : s < 3600 ? `${Math.floor(s / 60)} perce` : s < 86400 ? `${Math.floor(s / 3600)} órája` : new Date(iso).toLocaleDateString('hu-HU'); };

const GAME_COLOR = { asztal: '#3ddc97', battle: '#e8344e', coinflip: '#ffc93c', upgrader: '#ff4f6d', plinko: '#ff4fa3', wheel: '#ffc93c', crash: '#3ef0c8', avia: '#4fc3ff', roulette: '#ff5b6e', blackjack: '#c77dff', mines: '#3ef0c8', stocks: '#b6f24a', chicken: '#ff8a3d', slot: '#ffc93c', heist: '#4fc3ff' };
const GAME_TAG = { asztal: '<span class="tag new">ÚJ 👥 ÉLŐ</span>', battle: '<span class="tag new">ÚJ ⚔️</span>', coinflip: '<span class="tag new">ÚJ 🪙</span>', upgrader: '<span class="tag hot">HOT 🎄</span>', plinko: '<span class="tag hot">HOT</span>', mines: '<span class="tag new">ÚJ</span>', stocks: '<span class="tag new">ÚJ</span>', chicken: '<span class="tag new">ÚJ</span>', slot: '<span class="tag new">ÚJ</span>', heist: '<span class="tag new">ÚJ</span>' };
const GAME_ON = { asztal: 'a Közös Blackjacken', bjtable: 'a Közös Blackjacken', battle: 'a Case Battle-ben', coinflip: 'a Coinflipen', upgrader: 'az Upgraderen', plinko: 'a Vagyon-Plinkón', wheel: 'a Káosz Keréken', crash: 'a Kassza Crashen', avia: 'a Jacht Pilótán', roulette: 'a Közös Ruletten', blackjack: 'a Blackjacken', mines: 'az Aknamezőn', stocks: 'a Seszták Tőzsdén', chicken: 'a sztrádán', slot: 'az Arany Hetesen', heist: 'a Kasszafúrón' };
const winName = w => `<span class="ulink" data-uname="${esc(w.username || '')}">${esc(w.display_name || w.username || 'Valaki')}</span>`;
// a kassza-kártya "Legutóbb nyert" sora
let lastWinKey = '', lastWinTimer = 0;
function paintLastWin(rows) {
  const box = $('#vlast'); if (!box) return;
  const w = rows?.[0];
  if (!w) { box.querySelector('.vl-v').innerHTML = 'Még senki nem nyert. Te lehetsz az első!'; return; }
  const key = w.created_at + w.username;
  const mult = w.bet > 0 ? w.payout / w.bet : 0;
  box.querySelector('.vl-v').innerHTML = `<b style="color:${esc(w.color || '#ffc93c')}">${winName(w)}</b> elpörgetett <em>+${fmt(w.profit)} coint</em> ${GAME_ON[w.game] || ''}${mult >= 2 ? ` <span class="vl-x">${fmtX(mult)}</span>` : ''} <time>${ago(w.created_at)}</time>`;
  if (lastWinKey && key !== lastWinKey) { box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); sfx.chip(); }
  lastWinKey = key;
}
async function loadLastWins() {
  const rows = await api.casino('casino_last_wins', { p_limit: 8 }).catch(() => null);
  if (rows) paintLastWin(rows);
  return rows || [];
}
// napi toplista: te vs. a nap bajnoka
const GAME_SHORT = { battle: 'Battle', coinflip: 'Coinflip', upgrader: 'Upgrader', plinko: 'Plinko', wheel: 'Kerék', crash: 'Crash', avia: 'Jacht', roulette: 'Rulett', blackjack: 'Blackjack', mines: 'Akna', stocks: 'Tőzsde', chicken: 'Csirke', slot: 'Hetes', heist: 'Kasszafúró' };
function paintDaily(t) {
  const box = $('#dSec'); if (!box || !t) return;
  const me = t.me, iAmTop = t.top?.is_me, rival = iAmTop ? t.runner : t.top;
  const nm = u => u ? `<b style="color:${esc(u.color || '#ffc93c')}">${winName(u)}</b>` : '';
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v));
  const rows = [
    { k: 'Legnagyobb nyerés', i: '💰', a: me?.best_win || 0, b: rival?.best_win || 0, f: v => v ? '+' + fmt(v) : '–', g: 'best_game', cls: 'win' },
    { k: 'Legnagyobb bukás', i: '💸', a: me?.worst_loss || 0, b: rival?.worst_loss || 0, f: v => v ? '−' + fmt(v) : '–', g: 'worst_game', cls: 'loss', neutral: true },
    { k: 'Mai egyenleg', i: '📈', a: me?.net || 0, b: rival?.net || 0, f: sgn, cls: 'net', signed: true },
    { k: 'Legnagyobb szorzó', i: '✖️', a: me?.best_mult || 0, b: rival?.best_mult || 0, f: v => v ? fmtX(v) : '–', cls: 'mult' },
    { k: 'Nyert / lejátszott kör', i: '🎲', a: me?.rounds || 0, b: rival?.rounds || 0, f: (v, u) => u ? `${fmt(u.wins)} / ${fmt(v)}` : '0 / 0', cls: 'rounds', neutral: true },
  ];
  const side = (r, v, u, who) => {
    const max = Math.max(Math.abs(r.a), Math.abs(r.b), 1), w = Math.abs(v) / max * 100;
    const other = who === 'a' ? r.b : r.a;
    const lead = !r.neutral && v > other && v > 0;
    const neg = r.signed && v < 0;
    const gm = r.g && u?.[r.g] ? `<small>${GAME_SHORT[u[r.g]] || ''}</small>` : '';
    return `<div class="dv ${who}${lead ? ' lead' : ''}${neg ? ' neg' : ''}"><span class="dn">${r.f(v, u)}${gm}</span><span class="db"><i style="--w:${w.toFixed(1)}%"></i></span></div>`;
  };
  const myCol = me?.color || 'var(--led)';
  box.innerHTML = `
    <div class="dpanel">
      <header class="dhead">
        <div class="dp a"><span class="dav" style="--c:${esc(myCol)}">TE</span><div><b>${me ? winName(me) : 'Te'}</b><small>${me ? `${fmt(me.rounds)} kör ma` : 'Ma még nem játszottál'}</small></div></div>
        <span class="dvs">VS</span>
        <div class="dp b"><div><b>${rival ? nm(rival) : 'Még senki'}</b><small>${rival ? (iAmTop ? '2. helyezett ma' : '👑 a nap bajnoka') : 'Ma még senki nem nyert'}</small></div><span class="dav crown" style="--c:${esc(rival?.color || '#ffc93c')}">${iAmTop ? '2' : '👑'}</span></div>
      </header>
      ${iAmTop ? `<p class="dking">👑 Ma <b>te vagy a nap bajnoka</b> – a legnagyobb nyerés a tiéd. A 2. helyezetthez mérünk.</p>` : ''}
      <div class="drows">${rows.map(r => `<div class="drow ${r.cls}">${side(r, r.a, me, 'a')}<span class="dk"><i>${r.i}</i>${r.k}</span>${side(r, r.b, rival, 'b')}</div>`).join('')}</div>
      <footer class="dfoot"><div>${t.loser ? `💀 A nap nagy bukója: ${nm(t.loser)} <em>−${fmt(t.loser.worst_loss)}</em> egy körben${t.loser.worst_game ? ` ${GAME_ON[t.loser.worst_game] || ''}` : ''}` : '💀 Ma még senki nem bukott nagyot.'}</div><span>${fmt(t.players || 0)} játékos ma · éjfélkor nullázódik</span></footer>
    </div>`;
}
async function loadDaily() {
  const t = await api.casino('casino_daily_top').catch(() => null);
  if (t) paintDaily(t);
}
const words = (txt, from = 0) => txt.split(' ').map((w, i) => `<span class="w" style="--i:${from + i}">${w}</span>`).join(' ');

let stopClaude = null, stopVault3d = null, stopHost = null;
// a lobbi nagy bácsija: pislog, követi a kurzort, időnként új beszólás; bökésre reagál
// 3D-ben (bacsi3d.js), ha lehet; hangosan beszél (voice.js) bökésre, eredményre és az első kattintás után köszön
function mountHeroHost() {
  stopHost?.(); stopHost = null;
  const fig = $('#vhFig'), bub = $('#vhBub'); if (!fig) return;
  const host = fig.closest('.vh-host'), svg = fig.querySelector('svg');
  const stopAnim = animateBacsi(svg);
  const pool = [...BQ.enter.lobby, ...BQ.poke];
  let i = 0, moodT = 0, talkUntil = 0, holdT = 0, fig3d = null, dead = false;
  mountBacsi3D(fig.querySelector('.vh-3d'), { framing: 'full', getMood: () => host.dataset.mood, isTalking: () => Date.now() < talkUntil && !voice.speaking() })
    .then(f => { if (!f) return; if (dead) { f.destroy(); return; } fig3d = f; host.classList.add('has3d'); });
  const say = (txt, mood = 'smug', key = null) => {
    bub.textContent = txt; bub.classList.remove('pop'); void bub.offsetWidth; bub.classList.add('pop');
    host.dataset.mood = mood; talkUntil = Date.now() + Math.min(3500, 300 + txt.length * 55); fig3d?.poke();
    clearTimeout(moodT); moodT = setTimeout(() => { host.dataset.mood = 'idle'; }, 2600);
    if (key) voice.speak(key).then(d => { if (d > 2.4) { clearTimeout(moodT); moodT = setTimeout(() => { host.dataset.mood = 'idle'; }, d * 1000 + 400); } });
  };
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const voiced = cat => { const k = rnd(voice.VOICED[cat]); return [voice.LINES[k], k]; };
  // időnként magától is mond valamit (hang nélkül, csak buborék), de ne vágjon a hangos szövegbe
  const t = setInterval(() => { if (!fig.isConnected) { clearInterval(t); return; } if (voice.speaking() || Date.now() < holdT) return; say(pool[++i % pool.length], ['smug', 'cheer', 'idle'][i % 3]); }, 8000);
  fig.addEventListener('click', () => { sfx.tick(); holdT = Date.now() + 6000; const [txt, k] = voiced('poke'); say(txt, 'cheer', k); });
  const onRes = e => { const d = e.detail || {}; const [txt, k] = voiced(d.big && d.win ? 'bigwin' : d.win ? 'win' : 'lose'); holdT = Date.now() + 6000; say(txt, d.win ? 'shock' : 'smug', k); };
  addEventListener('cz:result', onRes);
  // az első kattintás után (amikor a böngésző már enged hangot) a lobbiban köszön
  if (!voice.isUnlocked()) voice.onUnlock(() => setTimeout(() => {
    if (dead || !fig.isConnected || location.hash.slice(1)) return;
    holdT = Date.now() + 8000; const [txt, k] = voiced('enter'); say(txt, 'cheer', k);
  }, 350));
  setTimeout(() => { host.dataset.mood = 'idle'; }, 2400);
  stopHost = () => { dead = true; fig3d?.destroy(); stopAnim(); clearInterval(t); clearTimeout(moodT); removeEventListener('cz:result', onRes); };
}
// ---------------------------------------------------------------- Seszták bácsi (lent balra)
let bacsi = null;
function syncBacsi() {
  const want = S.get('bacsi') !== false;
  if (want && !bacsi) bacsi = mountBacsi({ getGame: () => location.hash.slice(1) || 'lobby' });
  if (!want && bacsi) { bacsi.destroy(); bacsi = null; }
}
syncBacsi();
S.on((s, prev) => { if (s.bacsi !== prev.bacsi) syncBacsi(); });
// ---------------------------------------------------------------- átjáró a Csarnokba (3D-s társalgó)
// cuki képeslap-gomb: kis csarnok-épület füzérrel, integető figurák, pattogó nyíl
function hallGoHtml() {
  const kid = (x, c, hair, d) => `<g transform="translate(${x} 96)"><g class="hg-kid" style="--d:${d}s">
      <ellipse cx="0" cy="30" rx="13" ry="3.5" fill="rgba(0,0,0,.25)"/>
      <path d="M-11 28 Q-12 8 0 8 Q12 8 11 28Z" fill="${c}" stroke="#16323a" stroke-width="2.2"/>
      <g class="hg-wave"><path d="M10 14 Q19 6 21 -3" stroke="#16323a" stroke-width="6.5" stroke-linecap="round" fill="none"/><path d="M10 14 Q19 6 21 -3" stroke="#ffd6b8" stroke-width="3.8" stroke-linecap="round" fill="none"/></g>
      <circle cx="0" cy="-6" r="15" fill="#ffd6b8" stroke="#16323a" stroke-width="2.2"/>
      <path d="M-15 -8 Q-14 -23 0 -22 Q14 -23 15 -8 Q8 -15 0 -13 Q-8 -15 -15 -8Z" fill="${hair}" stroke="#16323a" stroke-width="2"/>
      <ellipse cx="-5.5" cy="-5" rx="2.6" ry="3.4" fill="#16323a"/><ellipse cx="5.5" cy="-5" rx="2.6" ry="3.4" fill="#16323a"/>
      <circle cx="-4.6" cy="-6.3" r="1" fill="#fff"/><circle cx="6.4" cy="-6.3" r="1" fill="#fff"/>
      <circle cx="-9" cy="0" r="2.6" fill="#ff8fa3" opacity=".7"/><circle cx="9" cy="0" r="2.6" fill="#ff8fa3" opacity=".7"/>
      <path d="M-3.5 2 Q0 6 3.5 2" stroke="#16323a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    </g></g>`;
  const flags = ['#ff6b9a', '#ffd23f', '#5be0c8', '#8f7bff', '#ff9f43', '#ff6b9a', '#5be0c8'];
  const bulbs = Array.from({ length: 9 }, (_, i) => `<circle class="hg-bulb" style="--d:${(i % 3) * .35}s" cx="${22 + i * 18.5}" cy="${30 + Math.sin(i / 8 * Math.PI) * 9}" r="2.8" fill="${flags[i % flags.length]}"/>`).join('');
  return `<a class="hallgo" href="hangout.html" aria-label="Irány a Csarnok: 3D-s társalgó a többiekkel">
    <span class="hg-conf" aria-hidden="true">${['✦', '★', '♥', '✦', '●', '★'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('')}</span>
    <svg class="hg-art" viewBox="0 0 200 140" aria-hidden="true">
      <defs><linearGradient id="hgW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bff6ea"/><stop offset="1" stop-color="#7fd9c6"/></linearGradient>
        <radialGradient id="hgD" cx=".5" cy=".7" r=".8"><stop offset="0" stop-color="#fff6b0"/><stop offset=".6" stop-color="#ffc94d"/><stop offset="1" stop-color="#ff8a3d"/></radialGradient></defs>
      <path d="M14 128 V46 Q14 30 30 26 L100 10 L170 26 Q186 30 186 46 V128Z" fill="url(#hgW)" stroke="#16323a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M14 46 L100 24 L186 46" fill="none" stroke="#16323a" stroke-width="2" opacity=".35"/>
      <path d="M22 30 Q100 52 178 30" fill="none" stroke="#16323a" stroke-width="1.4"/>
      ${flags.map((c, i) => { const x = 30 + i * 22, y = 33 + Math.sin((i + .5) / 7 * Math.PI) * 9; return `<path class="hg-flag" style="--d:${i * .12}s" d="M${x} ${y} l9 1 l-4 11Z" fill="${c}" stroke="#16323a" stroke-width="1.2"/>`; }).join('')}
      <rect x="74" y="62" width="52" height="66" rx="26" ry="24" fill="#16323a"/>
      <rect class="hg-door" x="78" y="66" width="44" height="62" rx="22" ry="20" fill="url(#hgD)"/>
      <rect x="28" y="70" width="30" height="24" rx="7" fill="#ffe9a8" stroke="#16323a" stroke-width="2.4"/><path d="M43 70 V94 M28 82 H58" stroke="#16323a" stroke-width="1.6"/>
      <rect x="142" y="70" width="30" height="24" rx="7" fill="#ffe9a8" stroke="#16323a" stroke-width="2.4"/><path d="M157 70 V94 M142 82 H172" stroke="#16323a" stroke-width="1.6"/>
      <g transform="translate(100 4)"><rect x="-30" y="-2" width="60" height="18" rx="9" fill="#ff6b9a" stroke="#16323a" stroke-width="2.4"/><text x="0" y="11.5" text-anchor="middle" font-family="Luckiest Guy, Outfit, sans-serif" font-size="11" fill="#fff" letter-spacing="1">CSARNOK</text></g>
      ${bulbs}
      ${kid(46, '#5be0c8', '#6b3d22', 0)}${kid(154, '#8f7bff', '#2a2230', .4)}
    </svg>
    <span class="hg-tx">
      <span class="hg-live"><i></i>Most is buli van odaát</span>
      <b>Irány a Csarnok!</b>
      <small>Lógj a többiekkel 3D-ben: sétálj, táncolj, emote-olj, nyiss ládát, és mutasd meg az avatarod.</small>
    </span>
    <span class="hg-go" aria-hidden="true"><span>GYERE!</span><i>➜</i></span>
  </a>`;
}
async function renderLobby() {
  const streak = state?.streak || 0, ready = state?.daily_ready;
  const ls = lv.state, pr = ls ? lvProgress(ls.xp) : null, tier = pr ? lvTier(pr.level) : null;
  view.innerHTML = `
    <section class="vhero" aria-label="Seszták bácsi kaszinója">
      <div class="vh-sign"><span class="vh-bulbs" aria-hidden="true"></span><b>Seszták bácsi</b><span>Kaszinója &amp; Jachtklubja</span><small>alapítva: amikor a jacht még csak 30 méteres volt</small></div>
      <div class="vh-stage">
        <div class="vh-host" data-mood="cheer">
          <div class="vh-bub" id="vhBub">${esc(BQ.enter.lobby[0])}</div>
          <button type="button" class="vh-fig" id="vhFig" aria-label="Seszták bácsi – bökd meg">${bacsiSvg(250)}<span class="vh-3d"></span></button>
          <div class="vh-podium"><span>A HÁZIGAZDA</span></div>
        </div>
        <div class="vh-copy">
          <span class="vh-kicker">${pr ? `${tier.icon} ${tier.name} rang · ${pr.level}. szint` : '🎩 Nyitva éjjel-nappal · a bácsi ritkán alszik'}</span>
          <h1 class="vh-h1">Pörgesd el<br><em>a vagyonát!</em></h1>
          <p class="vh-lead">Seszták bácsi meghívott a villájába. A pezsgő hideg, a csillár arany, a kassza tele. <b>Te csak ne nyúlj semmihez</b> – kivéve a játékokat.</p>
          <div class="vh-cta">
            <a class="vbtn gold" href="#" data-jump2="jatekok">🎰 Beszállok a közösbe</a>
            <a class="vbtn" href="#" data-shop2>🎩 Kiöltözöm (avatar bolt)</a>
          </div>
          <p class="vh-fine">Paródia · csak virtuális coin, valódi pénz nincs a dologban · 18+ · A bácsi sértődékeny, de nem harap.</p>
        </div>
      </div>
    </section>
    <h2 class="sec-h" id="jatekok">Játékok <small>${Object.keys(GAMES).length} játék, egy közös kassza. Válassz, és már pörög is.</small></h2>
    <section class="games" aria-label="Játékok">
      ${Object.entries(GAMES).map(([id, g]) => `<button class="chip" data-game="${id}" style="--gc:${GAME_COLOR[id]}">${GAME_TAG[id] || ''}<span class="art">${ART[id]}</span><span class="txt"><b>${g.title}</b><span>${g.sub}</span></span></button>`).join('')}
    </section>
    <section class="cm-strip" id="cmStrip" aria-label="Közösség: heti cél, jackpot, heti verseny"></section>
    <section class="hero">
      <div>
        <span class="live"><i></i>${pr ? `${tier.icon} ${tier.name} rang · ${pr.level}. szint` : 'Seszták bácsi már ideges'}</span>
        <h1>${words('Közös kaszi,')}<br><span class="gr">${words('Sesztákkal!', 2)}</span></h1>
        <p class="lead">Milyen lenne <em>elpörgetni Seszták vagyonát?</em> Most kiderül.</p>
        <p class="sub">Virtuális coinokkal játszol, valódi pénz nincs a dologban. Minden nap jár bónusz, minden nyeremény XP-t ad, a coinod mind a tizenegy játékban ugyanaz – és a végén közösen nézzük, kié lett a kassza.</p>
        <div class="cta">
          <a class="btn gold" href="#" data-jump2="jatekok">🎰 Beszállok a közösbe</a>
          <a class="btn ghost" href="#" data-shop2>✨ Avatar bolt →</a>
        </div>
      </div>
      <aside class="vault" id="vault">
        <h3>💰 A TE RÉSZED A SESZTÁK-KASSZÁBÓL</h3>
        <b class="big" id="vaultBal">0</b>
        <div class="cap">virtuális coin, amit Seszták bácsi még nem kért vissza${pr ? ` · ${pr.level}. szint` : ''}</div>
        <div class="vbar"><i style="width:${pr ? Math.max(2, pr.pct * 100).toFixed(1) : 2}%"></i></div>
        <div class="vmeta"><span>${pr ? (pr.level >= 1000 ? 'Maximális szint!' : `XP: ${fmt(pr.into)} / ${fmt(pr.need)}`) : 'Nyerj, és szintet lépsz'}</span><span>${pr && pr.level < 100 ? `Következő szint: <b style="color:#ffc93c">+${fmt(lvReward(pr.level + 1))}</b>` : ''}</span></div>
        <div class="vstreak">${Array.from({ length: 7 }, (_, i) => `<i class="${i < streak ? 'on' : ''}${ready && i === Math.min(streak, 6) ? ' next' : ''}"${ready && i === Math.min(streak, 6) ? ' data-daily title="Napi bónusz felvétele"' : ''}>${i + 1}</i>`).join('')}
          <span>${ready ? `Ma: <b>+${fmt(state.daily_amount)}</b>` : `Holnap: <b>+${fmt(state?.daily_amount || 250)}</b>`}</span></div>
        <div class="vlast" id="vlast"><span class="vl-k">🏆 Legutóbb nyert a közösből</span><div class="vl-v">Betöltés…</div></div>
      </aside>
    </section>
    ${hallGoHtml()}
    <section class="pv3d" id="pv3d" aria-label="Seszták-páncélterem (3D)">
      <canvas aria-hidden="true"></canvas>
      <div class="pv-txt">
        <span class="pv-tag">3D · Szigorúan titkos</span>
        <h2>Seszták-páncélterem</h2>
        <p class="pv-closed">Itt tartja Seszták bácsi a „megtakarításait”. Állítólag zárva van.</p>
        <p class="pv-opened">Hoppá. Nyitva felejtette. Senkinek egy szót se.</p>
        <p class="pv-got" hidden></p>
        <button type="button" class="pv-btn" data-pv-open><span class="pv-closed">🔓 Nyisd ki</span><span class="pv-opened">🔒 Csukd be gyorsan</span></button>
      </div>
    </section>
    <section class="fs" id="fsSec" aria-label="Ingyen pörgetések"></section>
    ${themeTeaserHtml()}
    <section class="bw" id="bwSec" aria-label="Kimagasló nyeremények élőben"></section>
    <h2 class="sec-h" id="napi">Napi toplista <small>A mai legjobb nyerésed és legnagyobb bukásod – a nap bajnokához mérve.</small><button type="button" class="cmp-cta" data-cmp2>⚔️ Hasonlíts össze bárkivel</button></h2>
    <section class="dtop" id="dSec" aria-label="Napi toplista"><div class="dpanel"><p class="empty">Betöltés…</p></div></section>
    <h2 class="sec-h" id="kuldetesek">Küldetések <small>Teljesítsd, és vedd fel a jutalmat. Csak a legalább 10 coin tétű körök számítanak.</small></h2>
    <section class="quests" id="qSec" aria-label="Küldetések"><div class="qpanel"><p class="empty">Betöltés…</p></div></section>
    <div class="ticker" aria-label="Ranglista futószalag"><div class="ticker-in" id="ticker"><span>🎰 Betöltés…</span></div></div>
    <section class="board" id="ranglista">
      <div class="card"><h2>🏆 Ranglista</h2><ol class="rank" id="rank"><li class="empty">Betöltés…</li></ol></div>
      <div class="card"><h2>🕒 Az utolsó köreid</h2>${state?.history?.length ? `<ul class="hist">${state.history.map(h => { const d = h.payout - h.bet; return `<li><span>${GAME_LABEL[h.game] || h.game}</span><span class="d ${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))}</span><time>${ago(h.created_at)}</time></li>`; }).join('')}</ul>` : '<p class="empty">Még nem játszottál. Válassz egy játékot fent.</p>'}</div>
      <div class="card" id="trCard"></div>
    </section>
    <h2 class="sec-h" id="achik">Achievementek <small>Egyszer szerezhetők meg, örökre a tieid.</small></h2>
    <section id="achSec" aria-label="Achievementek"></section>
    ${S.get('claude') ? '<h2 class="sec-h" id="claude">Claude használat <small>Élő adat a hivatalos Anthropic Admin API-ból – ha nem elérhető, azt is megmondjuk.</small></h2><section class="cm-wrap" id="cmSec" aria-label="Claude használat-monitor"></section>' : ''}
    <p class="foot">Paródia · Csak virtuális coin, valódi pénz nincs a dologban · 18+</p>`;
  stopClaude?.(); stopClaude = mountClaudeMonitor($('#cmSec'));
  mountHeroHost();
  stopVault3d?.(); stopVault3d = mountVault3D($('#pv3d'));
  view.querySelector('[data-open-themes]')?.addEventListener('click', () => openThemeGallery());
  view.querySelector('[data-cmp2]')?.addEventListener('click', () => openCompare({ api, me, toast, skin: 'casino' }));
  freespinSection($('#fsSec'), state?.freespins, { onSpin: openSpin });
  bigWinsSection($('#bwSec'));
  startCountdowns(async () => { await refresh(); if (!unmount) renderLobby(); });
  transfersCard($('#trCard'), { me, onPay: () => openPay() });
  lobbyStrip($('#cmStrip'));
  magnet(view);
  view.querySelector('[data-jump2]')?.addEventListener('click', e => { e.preventDefault(); $('#jatekok').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  view.querySelector('[data-shop2]')?.addEventListener('click', e => { e.preventDefault(); openCosmShop(); });
  view.querySelector('[data-daily]')?.addEventListener('click', dailyModal);
  loadDaily();
  if (qw.state) paintQuests(qw.state);
  qw.check().then(s => paintQuests(s));
  // egyenleg felpörgetése a kártyán
  const vb = $('#vaultBal'), to = balance(), t0 = performance.now();
  const tick = now => { const k = reduce ? 1 : Math.min(1, (now - t0) / 1400); if (!vb.isConnected) return; vb.textContent = fmt(to * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); setTimeout(() => { if (vb.isConnected) vb.textContent = fmt(balance()); }, 1600);
  // a széf-kártya a kurzor felé dől
  const vault = $('#vault');
  vault.addEventListener('pointermove', e => {
    if (reduce) return;
    const r = vault.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    vault.style.setProperty('--ry', ((x - .5) * 10).toFixed(2) + 'deg'); vault.style.setProperty('--rx', ((.5 - y) * 8).toFixed(2) + 'deg');
    vault.style.setProperty('--gx', x * 100 + '%'); vault.style.setProperty('--gy', y * 100 + '%');
  });
  vault.addEventListener('pointerleave', () => { vault.style.setProperty('--rx', '0deg'); vault.style.setProperty('--ry', '0deg'); });
  // kurzorra dőlő chipek
  view.querySelectorAll('.chip').forEach(c => {
    c.addEventListener('pointermove', e => {
      if (reduce) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--ry', ((x - .5) * 14).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 10).toFixed(2) + 'deg');
      const art = c.querySelector('.art'); art.style.setProperty('--gx', x * 100 + '%'); art.style.setProperty('--gy', y * 130 + '%');
    });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    c.addEventListener('click', () => { sfx.tick(); location.hash = c.dataset.game; });
  });
  try {
    const top = await call('casino_top');
    const rank = $('#rank'); if (!rank) return;
    rank.innerHTML = top.length ? top.map(t => `<li class="${t.username === me.username ? 'me' : ''}"><span class="n ulink" data-uname="${esc(t.username)}">${t.avatar_url ? avatarHtml(t, 'rk-av') : `<i style="background:${esc(t.color || '#5bf0e0')}"></i>`}${esc(t.display_name || t.username)}</span><span class="v">${fmt(t.balance)}</span></li>`).join('') : '<li class="empty">Még senki nem játszott.</li>';
    const lt = await api.casino('level_top').catch(() => []);
    const wins = await loadLastWins();
    const achs = await api.casino('quest_recent_ach').catch(() => []);
    clearInterval(lastWinTimer);
    lastWinTimer = setInterval(() => { if (!$('#vlast')) { clearInterval(lastWinTimer); return; } loadLastWins(); loadDaily(); }, 15000);
    const medal = ['🥇', '🥈', '🥉'];
    const items = [
      ...wins.slice(0, 6).map(w => { const m = w.bet > 0 ? w.payout / w.bet : 0; return m >= 10
        ? `<span>💎 <b style="color:${esc(w.color || '#ffc93c')}">${winName(w)}</b> ${fmtX(m)} szorzó ${GAME_ON[w.game] || ''}: <b>+${fmt(w.profit)}</b></span>`
        : `<span>🎉 <b style="color:${esc(w.color || '#ffc93c')}">${winName(w)}</b> elpörgetett <b>${fmt(w.profit)}</b> coint a Seszták-kasszából ${GAME_ON[w.game] || ''}</span>`; }),
      ...(achs || []).map(a => { const d = ACH.find(x => x.id === a.qid); return d ? `<span>${d.i} <b style="color:${esc(a.color || '#ffc93c')}">${winName(a)}</b> megszerezte: <b>${esc(d.n)}</b></span>` : ''; }),
      ...top.slice(0, 5).map((t, i) => `<span>${medal[i] || '💰'} <b style="color:${esc(t.color || '#ffc93c')}">${esc(t.username)}</b> egyenlege: <b>${fmt(t.balance)}</b> coin</span>`),
      ...(lt || []).slice(0, 5).map(u => `<span>⬢ <b style="color:${esc(u.color || '#ffc93c')}">${esc(u.display_name || u.username)}</b> már <b>${u.level}.</b> szintű</span>`),
      '<span>🛥️ Seszták bácsi épp új jachtot néz – pörgess, amíg lehet!</span>', '<span>🎡 Óránként ingyen pörgetés: Seszták bácsi állja</span>', '<span>💸 Minden elpörgetett coin egy lépés a közös kassza felé</span>', '<span>✨ Animált név, keret, háttér a Kozmetika boltban</span>',
    ];
    const tk = $('#ticker'); if (tk && items.length) tk.innerHTML = items.join('') + items.join('');
  } catch {}
}

// ---------------------------------------------------------------- útválasztás
async function route() {
  unmount?.(); unmount = null; stopClaude?.(); stopClaude = null; stopVault3d?.(); stopVault3d = null; stopHost?.(); stopHost = null;
  const id = location.hash.slice(1), g = GAMES[id];
  document.body.classList.toggle('in-lobby', !g);
  if (g) setTimeout(() => bacsi?.react('enter', { game: id }), 700);
  room.retrack({ game: g?.title || null });
  scrollTo({ top: 0 });
  if (!g) { await refresh(); renderLobby(); document.title = 'Work Instruction - Apex'; return; }
  document.title = 'Work Instruction - Apex';
  const gq = BQ.enter[id] || [];
  view.innerHTML = `<section class="game"><header class="game-head"><h1>${g.title}</h1><p>${g.sub}</p>${gq.length ? `<p class="gh-quip"><i aria-hidden="true">🎩</i>„${esc(gq[Math.floor(Math.random() * gq.length)])}” <span>– Seszták bácsi</span></p>` : ''}</header></section>`;
  const mod = await g.load();
  if (location.hash.slice(1) !== id) return;
  unmount = mod.mount(view.querySelector('.game'), { me, refresh });
}
addEventListener('hashchange', route);
$('#home').addEventListener('click', () => { location.hash = ''; });

await refresh();
await route();
document.body.classList.remove('booting');
const hadLv = !!lv.state;
await lv.check();
if (unmount) qw.check();
if (!hadLv && lv.state && !unmount) renderLobby();
checkInbox();
chat.restore();
const qs = new URLSearchParams(location.search);
const payTo = qs.get('pay');
if ([...qs.keys()].length) history.replaceState(null, '', location.pathname + location.hash);
if (qs.has('chat')) chat.openPub();
if (qs.get('dm')) chat.openDm(qs.get('dm'));
if (qs.has('compare')) openCompare({ api, me, toast, target: qs.get('compare') || null, skin: 'casino' });
if (qs.has('themes')) openThemeGallery();
if (qs.has('cm')) openHub(qs.get('cm') || 'home');
if (qs.get('gb')) openGuestbook(qs.get('gb'));
if (S.get('chatAuto') && !qs.has('chat') && !qs.get('dm')) chat.openPub({ focus: false });
if (payTo) openPay(payTo);
else if (state?.daily_ready) { await sleep(500); dailyModal(); }
if (api.mode === 'demo') toast('Demó mód: a coinok csak ebben a böngészőben tárolódnak.', '', 4200);
