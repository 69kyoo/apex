// =====================================================================
//  SESZTÁK BÁCSI — a kaszinó házigazdája (rajzfilmes karikatúra, SVG)
//  Hangulatok: idle · smug (kezét dörzsöli) · shock (elsápad, izzad) ·
//  sleep (elbóbiskol) · cheer (ugrál). Reagál a nyerésre/vesztésre
//  (window 'cz:result'), a játékváltásra, a tétlenségre és a bökésre.
//  A figura 3D (bacsi3d.js, Blenderben modellezve); WebGL nélkül vagy
//  csökkentett mozgásnál marad ez a 2D-s rajz. Hangosan is beszél
//  (voice.js, ElevenLabs-hangsorok), a szája a hangra mozog.
// =====================================================================
import * as voice from './voice.js?v=1';
import { mountBacsi3D } from './bacsi3d.js?v=1';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.dataset.motion === 'off';
let uid = 0;

// ---------------------------------------------------------------- a figura
export function bacsiSvg(size = 120) {
  const u = 'bc' + (++uid);
  return `<svg class="bc-svg" viewBox="0 0 200 230" width="${size}" height="${size * 1.15}" aria-hidden="true">
  <defs>
    <pattern id="${u}k" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#7a1726"/><rect width="7" height="7" fill="#9c2234"/><rect x="7" y="7" width="7" height="7" fill="#9c2234"/><path d="M0 3.5H14M3.5 0V14" stroke="#f2c14e" stroke-width=".7" opacity=".55"/></pattern>
    <radialGradient id="${u}s" cx=".42" cy=".35" r=".7"><stop offset="0" stop-color="#ffdcbf"/><stop offset=".7" stop-color="#f0b48c"/><stop offset="1" stop-color="#d98d68"/></radialGradient>
    <radialGradient id="${u}n" cx=".35" cy=".3"><stop offset="0" stop-color="#ff9a8a"/><stop offset="1" stop-color="#d8384a"/></radialGradient>
    <linearGradient id="${u}g" x1="0" x2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".5" stop-color="#f2c14e"/><stop offset="1" stop-color="#a8761f"/></linearGradient>
  </defs>
  <g class="bc-all">
    <!-- törzs: kockás mellény, ing, csokornyakkendő, óralánc -->
    <g class="bc-body">
      <path d="M28 230 C30 176 58 158 100 158 C142 158 170 176 172 230Z" fill="#1c1426" stroke="#0b0710" stroke-width="3"/>
      <path d="M46 230 C50 186 72 166 100 166 C128 166 150 186 154 230Z" fill="url(#${u}k)" stroke="#0b0710" stroke-width="3"/>
      <path d="M84 166 L100 200 L116 166Z" fill="#fff8ec" stroke="#0b0710" stroke-width="2.5"/>
      <path d="M100 168 l-15 -7 v15z M100 168 l15 -7 v15z" fill="#c2263d" stroke="#0b0710" stroke-width="2.5" stroke-linejoin="round"/><circle cx="100" cy="168" r="4" fill="#8e1426" stroke="#0b0710" stroke-width="2"/>
      <circle cx="100" cy="208" r="3" fill="url(#${u}g)" stroke="#0b0710" stroke-width="1.5"/><circle cx="100" cy="222" r="3" fill="url(#${u}g)" stroke="#0b0710" stroke-width="1.5"/>
      <path d="M100 210 Q122 224 138 206" fill="none" stroke="url(#${u}g)" stroke-width="3" stroke-dasharray="3 2"/><circle cx="139" cy="204" r="6" fill="url(#${u}g)" stroke="#0b0710" stroke-width="2"/>
    </g>
    <!-- fej -->
    <g class="bc-head">
      <ellipse cx="46" cy="100" rx="11" ry="14" fill="url(#${u}s)" stroke="#0b0710" stroke-width="3"/>
      <ellipse cx="154" cy="100" rx="11" ry="14" fill="url(#${u}s)" stroke="#0b0710" stroke-width="3"/>
      <path d="M50 92 C50 56 72 44 100 44 C128 44 150 56 150 92 C150 128 136 156 100 158 C64 156 50 128 50 92Z" fill="url(#${u}s)" stroke="#0b0710" stroke-width="3.2"/>
      <ellipse cx="68" cy="118" rx="10" ry="6" fill="#ff7d7d" opacity=".45"/><ellipse cx="132" cy="118" rx="10" ry="6" fill="#ff7d7d" opacity=".45"/>
      <path d="M52 86 C46 70 50 62 56 60 M148 86 C154 70 150 62 144 60" fill="none" stroke="#f4f1f8" stroke-width="7" stroke-linecap="round"/>
      <!-- szemek -->
      <g class="bc-eyes">
        <ellipse cx="80" cy="90" rx="11" ry="12" fill="#fff" stroke="#0b0710" stroke-width="2.5"/>
        <ellipse cx="120" cy="90" rx="11" ry="12" fill="#fff" stroke="#0b0710" stroke-width="2.5"/>
        <g class="bc-pupils"><circle cx="81" cy="92" r="5" fill="#1a1020"/><circle cx="121" cy="92" r="5" fill="#1a1020"/><circle cx="83" cy="90" r="1.6" fill="#fff"/><circle cx="123" cy="90" r="1.6" fill="#fff"/></g>
        <g class="bc-lids"><path d="M68 90 a12 12 0 0 1 24 0Z" fill="url(#${u}s)" stroke="#0b0710" stroke-width="2.5"/><path d="M108 90 a12 12 0 0 1 24 0Z" fill="url(#${u}s)" stroke="#0b0710" stroke-width="2.5"/></g>
      </g>
      <g class="bc-brows"><path d="M64 74 Q78 64 94 72 Q80 70 66 80Z" fill="#f4f1f8" stroke="#0b0710" stroke-width="2.5" stroke-linejoin="round"/><path d="M136 74 Q122 64 106 72 Q120 70 134 80Z" fill="#f4f1f8" stroke="#0b0710" stroke-width="2.5" stroke-linejoin="round"/></g>
      <!-- szájak (bajusz alatt) -->
      <g class="bc-mouth">
        <path class="m-idle" d="M88 134 Q100 140 112 134" fill="none" stroke="#5a1420" stroke-width="3.5" stroke-linecap="round"/>
        <path class="m-smug" d="M84 132 Q100 148 118 130 Q102 138 84 132Z" fill="#5a1420" stroke="#0b0710" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse class="m-shock" cx="100" cy="138" rx="9" ry="12" fill="#3a0a14" stroke="#0b0710" stroke-width="2.5"/>
        <path class="m-cheer" d="M82 130 Q100 158 118 130Z" fill="#3a0a14" stroke="#0b0710" stroke-width="2.5" stroke-linejoin="round"/>
        <path class="m-sleep" d="M92 136 Q100 133 108 136" fill="none" stroke="#5a1420" stroke-width="3" stroke-linecap="round"/>
      </g>
      <!-- orr + hatalmas bajusz -->
      <ellipse cx="100" cy="108" rx="12" ry="11" fill="url(#${u}n)" stroke="#0b0710" stroke-width="3"/><ellipse cx="96" cy="104" rx="3.5" ry="2.5" fill="#fff" opacity=".7"/>
      <path class="bc-stache" d="M100 116 C88 112 74 114 64 122 C54 130 42 128 34 116 C34 132 48 142 64 136 C78 132 88 128 100 126 C112 128 122 132 136 136 C152 142 166 132 166 116 C158 128 146 130 136 122 C126 114 112 112 100 116Z" fill="#fbfaff" stroke="#0b0710" stroke-width="3" stroke-linejoin="round"/>
      <path d="M70 124 q6 -3 12 -2 M118 122 q6 -1 12 2" stroke="#c9c4d8" stroke-width="2" fill="none" stroke-linecap="round"/>
      <!-- szivar -->
      <g class="bc-cigar"><rect x="112" y="128" width="36" height="9" rx="3" fill="#7a4a24" stroke="#0b0710" stroke-width="2.5" transform="rotate(-8 112 132)"/><rect x="118" y="127" width="6" height="9" fill="#c2263d" transform="rotate(-8 112 132)"/><circle class="bc-ember" cx="148" cy="127" r="4" fill="#ff7a2a"/>
        <g class="bc-smoke"><circle cx="150" cy="118" r="4" fill="#d9d4e6"/><circle cx="156" cy="108" r="5" fill="#d9d4e6"/><circle cx="152" cy="96" r="6" fill="#d9d4e6"/></g></g>
      <path class="bc-sweat" d="M146 66 q-7 12 0 16 q7 -4 0 -16Z" fill="#8fd8ff" stroke="#0b0710" stroke-width="2"/>
      <!-- kapitánysapka -->
      <g class="bc-cap">
        <path d="M52 62 C52 34 76 20 100 20 C124 20 148 34 148 62Z" fill="#fbfaff" stroke="#0b0710" stroke-width="3.2"/>
        <path d="M50 60 H150 V72 H50Z" fill="#1d2a4a" stroke="#0b0710" stroke-width="3"/>
        <path d="M54 72 Q100 90 146 72 Q100 80 54 72Z" fill="#0b0710"/>
        <path d="M58 60 Q100 52 142 60" stroke="url(#${u}g)" stroke-width="3" fill="none"/>
        <g transform="translate(100 40)"><circle r="11" fill="url(#${u}g)" stroke="#0b0710" stroke-width="2.5"/><path d="M0 -6 V6 M-5 2 Q0 8 5 2 M-3 -3 H3" stroke="#0b0710" stroke-width="2" fill="none" stroke-linecap="round"/></g>
      </g>
      <text class="bc-zzz" x="150" y="40" font-family="Luckiest Guy, Outfit, sans-serif" font-size="22" fill="#fff4dc" stroke="#0b0710" stroke-width="1.2">z<tspan dx="2" dy="-10" font-size="28">Z</tspan></text>
    </g>
    <!-- kezek (pecsétgyűrűvel) -->
    <g class="bc-hands">
      <g class="bc-hl"><circle cx="82" cy="196" r="14" fill="url(#${u}s)" stroke="#0b0710" stroke-width="3"/><path d="M74 190 q8 -4 16 0" stroke="#0b0710" stroke-width="2" fill="none"/></g>
      <g class="bc-hr"><circle cx="118" cy="196" r="14" fill="url(#${u}s)" stroke="#0b0710" stroke-width="3"/><rect x="110" y="186" width="9" height="7" rx="2" fill="url(#${u}g)" stroke="#0b0710" stroke-width="1.6"/></g>
    </g>
  </g></svg>`;
}

// ---------------------------------------------------------------- beszólások
export const QUIPS = {
  win: [
    'Na-na-na. Ez véletlen volt, fiam.', 'Ezt most visszaírom a füzetembe…', 'Hé! Az az én jachtom üzemanyaga volt!',
    'Jó, jó. Most az egyszer.', 'Ne szokj hozzá, fiacskám.', 'Hívjátok a könyvelőmet. Gyorsan.',
    'Ki fényezte ilyen szerencsésre ezt a gépet?!', 'Nyertél. Gratulálok. Fáj.', 'Ezt a nyereményt a lelkemből tépted ki.',
    'Rendben. De a borravalót én kérem.', 'Szép. Most add vissza, csak viccelek. Vagy mégsem.', 'Ennyiből egy evezőt se veszel a jachtomhoz.',
    'Na, ugye milyen jó itt nálam? Maradj még.',
  ],
  lose: [
    'Köszönöm a hozzájárulást a közös kasszához!', 'Ez a coin már a jachton pihen.', 'Ne búsulj, fiam, a pénz jó helyre került. Hozzám.',
    'Ó, de kár. Na jó, nem kár.', 'Még egyet? A szerencse mindjárt fordul. Talán.', 'Látod, a ház mindig nyer. Én vagyok a ház.',
    'Egy újabb tégla a páncélteremben.', 'Ezt a megtakarítások közé tesszük.', 'Ügyes volt. Nekem.',
    'Szivarra egy kicsit még hiányzott, köszi.', 'Ugye nem sírsz? A villában nem szabad.', 'Nyugi, a veszteség jót tesz a jellemnek. Az enyémnek a nyereség.',
    'Holnap is gyere, fiam!',
  ],
  bigwin: [
    'NEEE! A JACHTOM!', 'Valaki hozzon egy pohár vizet… meg egy legyezőt!', 'Ez nem lehet igaz. Ez NEM LEHET IGAZ!',
    'Uram atyám, a villa felújítás…', 'Leülök. Le kell ülnöm.', 'Szólj, ha végeztél a kifosztásommal!',
    'Erről nem beszélünk a családi vacsorán.', 'Hívom az inasomat, hozza a sóhajtós széket.',
  ],
  poke: [
    'Ne bökdöss, fiam, nem vagyok nyerőgép.', 'Mi az? Kölcsön? Szó se lehet róla.', 'Szivart? A sajátomat se adom.',
    'Tudod, mennyibe került ez a sapka?', 'A mellényt Bécsben varrták. Nem kérdezted, de mondom.', 'Jachtot láttál már belülről? Én igen. Naponta.',
    'Pörgess, ne engem nézz!', 'Ha megint megbökdösöl, emelem a tétet. Mindenkinek.',
  ],
  idle: [
    'Zzz… közös kassza… zzz…', 'Hrr… negyvenkét láb… hrr…', 'Zzz… a páncélterem kulcsa… a párna alatt…',
  ],
  wake: ['Hm? Nem aludtam! Csak a számokat ellenőriztem.', 'Ébren vagyok! Mennyit nyertél? Ugye semmit?', 'Á, itt vagy. Pörgess, fiam.'],
  enter: {
    lobby: ['Isten hozott a villámban! Ne nyúlj semmihez, ami arany.', 'Üdv a Seszták-villában! A bejárati díjat már levontam. Vicc. Talán.', 'Na, fiam, merre kezdjük? Én a rulettet javaslom. Nekem jól megy.', 'Kezeket a zsebedből, a pénzt a kasszába!'],
    battle: ['Ládacsata! Mindenki nyit, én meg örülök.', 'A ládákat a padlásomról hoztam. Állítólag.', 'Aki a legtöbbet nyitja, mindent visz. Mint én, minden nap.'],
    coinflip: ['Fej vagy írás? Az én pénzemen mindkét oldalon én vagyok.', 'Ez egy igazi százas. Az utolsó, amit kiadtam.', 'Dobj, fiam! A gravitáció nem az én oldalamon áll. Most.'],
    upgrader: ['Upgrade? Én is így lettem jachtos.', 'Kis tét, nagy álom. Ismerős.', 'Minél nagyobbat akarsz, annál kisebb a mutató. Ez az élet rendje.'],
    plinko: ['Ejtsd le, és figyeld, hova gurul a vagyonom.', 'Minden szög egy kis befektetés.', 'Pling-plang, csörög a kassza.'],
    wheel: ['A Káosz Kerék! Én pörgetem, te izgulsz.', 'Ha megáll a bónuszon, elájulok.', 'Pörög, mint a hírem a sajtóban.'],
    crash: ['Száll a szorzó, mint a jachtom ára.', 'Ki kell szállni időben. Ezt tőlem tanuld.', 'Le fog zuhanni. Mindig lezuhan. Nekem nem.'],
    avia: ['Tedd le a gépet a jachtra! A fedélzetet frissen lakkoztattam.', 'Ha a vízbe mész, a mentőmellényt kifizeted.', 'Pilótának készültem. Aztán jobb ötletem lett.'],
    roulette: ['Mindenki a pirosra! Én a zöldre. Mindig a zöldre.', 'Európai rulett, egy nullával. A nulla én vagyok.', 'Gurul a golyó, gurul a pénz.'],
    blackjack: ['Huszonegy. Vagy amennyit mondok.', 'Az osztó a keresztfiam. Szigorúan szabályosan oszt.', 'Lapot? Én egész paklit kérnék.'],
    mines: ['Gyémánt a jachtra, akna neked.', 'Óvatosan lépj, a parketta olasz.', 'Lépj csak bátran, fiam. Én innen nézem, biztonságos távolságból.'],
    stocks: ['Seszták Tőzsde! Vegyél SSZT-t, és ne kérdezz.', 'Az árfolyam fel-le jár, mint én a jacht lépcsőjén.', 'Ha zuhan, vegyél. Ha emelkedik, add el nekem.'],
    chicken: ['A csirke átmegy az úton. Vagy nem.', 'Ezt a csirkét a jachton akarták sütni.', 'Sávról sávra, mint a karrierem.'],
    slot: ['Arany Hetes! Hét jacht, hét villa, hét szivar.', 'Húzd meg a kart, fiam, én már kifizettem a villanyszámlát.', 'Három hetes? Az én születésnapom.'],
    heist: ['Kasszafúró? A saját kasszámat? Merész.', 'Dinamit a villámban? Remélem, hoztál takarítót is.', 'Ez csak játék, fiam. Az igazi széfem kódja: 1-2-3-4. Vicc!'],
  },
};

// ---------------------------------------------------------------- stílus (témától független alap)
const CSS = `
.bc-svg{overflow:visible;display:block}
.bc-svg .bc-all{transform-origin:100px 230px;animation:bcBob 3.2s ease-in-out infinite}
.bc-svg .bc-head{transform-origin:100px 150px}
.bc-svg .bc-lids{transform-origin:100px 78px;transform:scaleY(0);transition:transform .08s}
.bc-svg.blink .bc-lids{transform:scaleY(1)}
.bc-svg .bc-mouth>*{display:none}
.bc-svg .bc-smoke circle{animation:bcSmoke 2.6s ease-out infinite;opacity:0}
.bc-svg .bc-smoke circle:nth-child(2){animation-delay:.8s}.bc-svg .bc-smoke circle:nth-child(3){animation-delay:1.6s}
.bc-svg .bc-ember{animation:bcEmber 1.8s ease-in-out infinite}
.bc-svg .bc-sweat,.bc-svg .bc-zzz{opacity:0;transition:opacity .3s}
.bc-svg .bc-pupils{transition:transform .15s}
[data-mood="idle"] .m-idle,[data-mood="smug"] .m-smug,[data-mood="shock"] .m-shock,[data-mood="cheer"] .m-cheer,[data-mood="sleep"] .m-sleep{display:block!important}
[data-mood="smug"] .bc-hl{animation:bcRubL .35s ease-in-out infinite alternate}
[data-mood="smug"] .bc-hr{animation:bcRubR .35s ease-in-out infinite alternate}
[data-mood="smug"] .bc-brows{transform:translateY(3px) rotate(0)}
[data-mood="shock"] .bc-all{animation:bcShake .12s linear infinite}
[data-mood="shock"] .bc-head{filter:saturate(.35) brightness(1.12)}
[data-mood="shock"] .bc-sweat{opacity:1;animation:bcDrip 1s ease-in infinite}
[data-mood="shock"] .bc-brows{transform:translateY(-8px)}
[data-mood="shock"] .bc-pupils{transform:scale(.6);transform-origin:100px 92px}
[data-mood="shock"] .bc-cigar{transform:rotate(28deg) translate(4px,10px);transform-origin:112px 132px;transition:transform .2s}
[data-mood="cheer"] .bc-all{animation:bcJump .5s ease-in-out infinite}
[data-mood="sleep"] .bc-head{transform:rotate(-9deg) translateY(4px);transition:transform .8s}
[data-mood="sleep"] .bc-lids{transform:scaleY(1)}
[data-mood="sleep"] .bc-zzz{opacity:1;animation:bcZ 2s ease-in-out infinite}
[data-mood="sleep"] .bc-smoke{display:none}
@keyframes bcBob{50%{transform:translateY(-3px) scaleY(1.01)}}
@keyframes bcSmoke{0%{opacity:0;transform:translate(0,6px) scale(.6)}30%{opacity:.7}100%{opacity:0;transform:translate(8px,-18px) scale(1.5)}}
@keyframes bcEmber{50%{fill:#ffd23a}}
@keyframes bcRubL{to{transform:translate(9px,-3px) rotate(-12deg)}}
@keyframes bcRubR{to{transform:translate(-9px,-1px) rotate(10deg)}}
@keyframes bcShake{25%{transform:translateX(-2px)}75%{transform:translateX(2px)}}
@keyframes bcDrip{from{transform:translateY(0)}to{transform:translateY(16px)}}
@keyframes bcJump{50%{transform:translateY(-12px) rotate(-2deg)}}
@keyframes bcZ{50%{transform:translate(6px,-6px)}}
.bc-svg.still *{animation:none!important}
.bacsi{position:fixed;left:14px;bottom:14px;z-index:60;display:flex;align-items:flex-end;gap:6px;pointer-events:none}
.bacsi[hidden]{display:none}
.bc-3dbox{display:none;position:relative;width:118px;height:150px;margin:-14px -10px -6px}
.bc-3dbox canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.has3d .bc-3dbox{display:block}
.has3d .bc-svg{display:none}
.bacsi.has3d .bc-btn{filter:drop-shadow(0 10px 12px rgba(0,0,0,.5))}
body:not(.in-lobby) .bacsi .bc-3dbox{width:106px;height:136px}
.bc-bub.talk::before{animation:bcTalk .18s ease-in-out infinite alternate}
@keyframes bcTalk{to{transform:translateY(-1px)}}
.bacsi .bc-btn{pointer-events:auto;border:0;background:none;padding:0;cursor:pointer;filter:drop-shadow(0 8px 14px rgba(0,0,0,.55));transition:transform .2s cubic-bezier(.2,.9,.3,1.3)}
.bacsi .bc-btn:hover{transform:scale(1.06) rotate(-2deg)}
.bacsi .bc-btn:active{transform:scale(.94)}
.bc-bub{position:relative;max-width:260px;margin-bottom:62px;padding:10px 14px;border-radius:16px;background:#fff4dc;color:#2a0710;
  font:800 14px/1.3 "Plus Jakarta Sans",system-ui,sans-serif;box-shadow:0 0 0 3px #0b0710,4px 5px 0 3px #0b0710;
  transform-origin:0 100%;transform:scale(.3) translateY(10px);opacity:0;transition:transform .3s cubic-bezier(.2,1.5,.4,1),opacity .2s;pointer-events:auto}
.bc-bub::before{content:"";position:absolute;left:-12px;bottom:10px;border:9px solid transparent;border-right:14px solid #0b0710}
.bc-bub::after{content:"";position:absolute;left:-6px;bottom:12px;border:7px solid transparent;border-right:11px solid #fff4dc}
.bc-bub.on{transform:none;opacity:1}
.bc-bub.big{font:400 20px/1.15 "Luckiest Guy","Outfit",sans-serif;letter-spacing:.02em;background:#ffe27a}
.bc-bub.big::after{border-right-color:#ffe27a}
body:not(.in-lobby) .bacsi .bc-svg{width:74px;height:85px}
body:not(.in-lobby) .bc-bub{margin-bottom:44px}
@media (max-width:700px){.bacsi{left:6px;bottom:6px}.bacsi .bc-svg{width:64px!important;height:74px!important}.bacsi .bc-3dbox{width:80px!important;height:102px!important}.bc-bub{max-width:200px;margin-bottom:40px;font-size:12.5px;padding:8px 11px}.bc-bub.big{font-size:16px}}
`;
function injectCss() { if (document.getElementById('bcCss')) return; const s = document.createElement('style'); s.id = 'bcCss'; s.textContent = CSS; document.head.append(s); }

// ---------------------------------------------------------------- élő figura: pislogás, szemkövetés, hangulat
export function animateBacsi(svg, { follow = true } = {}) {
  let blinkT = 0, on = true;
  const blink = () => { if (!on) return; svg.classList.add('blink'); setTimeout(() => svg.classList.remove('blink'), 140); blinkT = setTimeout(blink, 2500 + Math.random() * 3500); };
  if (reduce()) svg.classList.add('still'); else blinkT = setTimeout(blink, 1500);
  const pup = svg.querySelector('.bc-pupils');
  const mv = e => {
    const r = svg.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height * .4;
    const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 300);
    pup.style.transform = `translate(${(dx / d * 4 * k).toFixed(2)}px,${(dy / d * 4 * k).toFixed(2)}px)`;
  };
  if (follow) addEventListener('pointermove', mv, { passive: true });
  return () => { on = false; clearTimeout(blinkT); removeEventListener('pointermove', mv); };
}
export function setMood(svg, mood) { svg.closest('[data-mood]')?.setAttribute('data-mood', mood); }

// ---------------------------------------------------------------- dokk (lent balra)
const pickers = {};
function pick(key, list) {
  const recent = pickers[key] || (pickers[key] = []);
  const pool = list.filter(x => !recent.includes(x));
  const q = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))];
  recent.push(q); while (recent.length > Math.min(4, list.length - 1)) recent.shift();
  return q;
}

export function mountBacsi({ getGame = () => null } = {}) {
  injectCss();
  const el = document.createElement('div');
  el.className = 'bacsi'; el.dataset.mood = 'idle';
  el.innerHTML = `<button type="button" class="bc-btn" title="Seszták bácsi" aria-label="Seszták bácsi – bökd meg">${bacsiSvg(92)}<span class="bc-3dbox"></span></button><div class="bc-bub" role="status" aria-live="polite"></div>`;
  document.body.append(el);
  const svg = el.querySelector('svg'), bub = el.querySelector('.bc-bub');
  const stopAnim = animateBacsi(svg);
  let lastQuip = 0, moodT = 0, hideT = 0, idleT = 0, asleep = false, talkUntil = 0, dead = false, fig3d = null;
  mountBacsi3D(el.querySelector('.bc-3dbox'), { getMood: () => el.dataset.mood, isTalking: () => Date.now() < talkUntil && !voice.speaking() })
    .then(f => { if (!f) return; if (dead) { f.destroy(); return; } fig3d = f; el.classList.add('has3d'); });
  const mood = (m, ms = 0) => { el.dataset.mood = m; clearTimeout(moodT); if (ms) moodT = setTimeout(() => { el.dataset.mood = asleep ? 'sleep' : 'idle'; }, ms); };
  // a kategóriához tartozó beszólás: ha szól a hang, többnyire a felvett mondatok közül
  const visible = () => !!el.offsetParent && !el.hidden;
  function line(cat, list, pk = cat) {
    const keys = voice.VOICED[cat];
    if (keys && voice.isUnlocked() && visible() && Math.random() < .7) { const k = pick('v' + pk, keys); return { text: voice.LINES[k], key: k }; }
    return { text: pick(pk, list), key: null };
  }
  function say(text, m = 'idle', ms = 4200, { big = false, force = false, key = null } = {}) {
    const now = Date.now();
    if (!force && now - lastQuip < 9000) { if (m !== 'idle') mood(m, 2200); return false; }
    lastQuip = now;
    bub.textContent = text; bub.classList.toggle('big', big);
    bub.classList.remove('on'); void bub.offsetWidth; bub.classList.add('on');
    talkUntil = now + Math.min(3500, 300 + text.length * 55);
    mood(m, ms);
    clearTimeout(hideT); hideT = setTimeout(() => bub.classList.remove('on'), ms);
    if (key && visible()) voice.speak(key).then(d => {
      if (!d) return;
      const keep = d * 1000 + 700;
      if (keep > ms) { clearTimeout(hideT); hideT = setTimeout(() => bub.classList.remove('on'), keep); mood(m, keep); }
    });
    fig3d?.poke?.();
    return true;
  }
  function react(ev, opt = {}) {
    if (asleep && ev !== 'idle') wake();
    const g = opt.game || getGame() || 'lobby';
    const L = (cat, list, pk) => line(cat, list, pk);
    if (ev === 'win') { const q = L('win', QUIPS.win); return say(q.text, 'shock', 3800, { key: q.key }); }
    if (ev === 'lose') { const q = L('lose', QUIPS.lose); return say(q.text, 'smug', 3800, { key: q.key }); }
    if (ev === 'bigwin') { const q = L('bigwin', QUIPS.bigwin, 'big'); return say(q.text, 'shock', 5200, { big: true, force: true, key: q.key }); }
    if (ev === 'poke') { const q = L('poke', QUIPS.poke); return say(q.text, 'cheer', 3200, { force: true, key: q.key }); }
    if (ev === 'enter') {
      const l = QUIPS.enter[g] || QUIPS.enter.lobby;
      const q = g === 'lobby' ? L('enter', l, 'elobby') : { text: pick('e' + g, l), key: null };
      return say(q.text, g === 'lobby' ? 'cheer' : 'smug', 4600, { force: true, key: q.key });
    }
    if (ev === 'idle') { asleep = true; mood('sleep'); const q = L('idle', QUIPS.idle); say(q.text, 'sleep', 5000, { force: true, key: q.key }); el.dataset.mood = 'sleep'; }
  }
  function wake() { asleep = false; mood('cheer', 1400); if (Date.now() - lastQuip > 9000) { const q = line('wake', QUIPS.wake); say(q.text, 'cheer', 3000, { force: true, key: q.key }); } }
  const activity = () => { clearTimeout(idleT); if (asleep) wake(); idleT = setTimeout(() => react('idle'), 90000); };
  const onRes = e => { const d = e.detail || {}; react(d.big && d.win ? 'bigwin' : d.win ? 'win' : 'lose'); };
  el.querySelector('.bc-btn').addEventListener('click', () => react('poke'));
  addEventListener('cz:result', onRes);
  ['pointerdown', 'keydown', 'wheel'].forEach(t => addEventListener(t, activity, { passive: true }));
  activity();
  return {
    el, react, say: (t, m, ms) => say(t, m, ms, { force: true }),
    destroy() { dead = true; fig3d?.destroy(); stopAnim(); clearTimeout(moodT); clearTimeout(hideT); clearTimeout(idleT); removeEventListener('cz:result', onRes); ['pointerdown', 'keydown', 'wheel'].forEach(t => removeEventListener(t, activity)); el.remove(); },
  };
}
export { injectCss as bacsiCss };
