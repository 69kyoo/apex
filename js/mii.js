// =====================================================================
//  MINI-ÉN — saját figura-avatar (026_mini_avatar.sql)
//  Eredeti, játékos, „mini figura” stílus: nagy kerek fej, egyszerű, barátságos
//  arc, vállak a ruhával. Minden rész SVG-ben, ebben a fájlban rajzolva.
// =====================================================================
export const SKIN = { s1: '#fde7d6', s2: '#f7d4b8', s3: '#f0bf98', s4: '#dea476', s5: '#c68b5c', s6: '#a46c45', s7: '#7b4d2e', s8: '#54321d', alien: '#8fdc76', gold: '#e9b949' };
export const HAIR = { black: '#26211f', brown: '#5b3a22', chestnut: '#7d3d20', blonde: '#e9c46b', ginger: '#c9562b', gray: '#9aa0a7', white: '#eef0f3', pink: '#ff7cc2', blue: '#4f8dff', purple: '#9d6cff', neon: '#4dff86', rainbow: 'url(#R)', gold: 'url(#G)' };
export const EYE_COLORS = ['#2b2b33', '#5b3a22', '#2f6fd6', '#2e9b5e', '#7b4fd6', '#c0392b', '#8e8e8e', '#e09b2d'];
export const OUTFIT_COLORS = ['#7c5cff', '#ff4fa3', '#3ef0c8', '#ffc93c', '#4fc3ff', '#ff8a3d', '#2f855a', '#c53030', '#1e293b', '#f4f1ff', '#64748b', '#be185d'];
export const BG = { sky: ['#bfe3ff', '#e9f6ff'], mint: ['#bff3df', '#effdf7'], peach: ['#ffd9c2', '#fff3ea'], night: ['#1d2550', '#3b2f7a'], casino: ['#3a145c', '#7a1f5c'], galaxy: ['#0b0630', '#3a1a6e'] };
export const CATS = [
  ['face', 'Arc', '🙂'], ['skin', 'Bőr', '🎨'], ['hair', 'Haj', '💇'], ['haircolor', 'Hajszín', '🖌️'], ['eyes', 'Szem', '👀'], ['brows', 'Szemöldök', '〰️'],
  ['nose', 'Orr', '👃'], ['mouth', 'Száj', '👄'], ['facial', 'Arcszőrzet', '🧔'], ['glasses', 'Szemüveg', '👓'], ['hat', 'Fejfedő', '🎩'],
  ['outfit', 'Ruha', '👕'], ['special', 'Effekt', '✨'], ['bg', 'Háttér', '🖼️'],
];
export const DEFAULT = { face: 'round', skin: 's3', eyes: 'round', eyeColor: '#2b2b33', brows: 'soft', nose: 'button', mouth: 'smile', hair: 'short', haircolor: 'brown', facial: 'none', glasses: 'none', hat: 'none', outfit: 'tee', outfitColor: '#7c5cff', special: 'none', bg: 'sky', use: false };
export const RARITY = { common: 'Gyakori', rare: 'Ritka', epic: 'Epikus', legendary: 'Legendás', mythic: 'Mitikus' };

let uid = 0;
const shade = (hex, k) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * k)));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(x => x.toString(16).padStart(2, '0')).join('');
};

// ---------------------------------------------------------------- fej
const HEAD = {
  round: 'M60 22c18 0 30 13 30 31 0 20-13 34-30 34S30 73 30 53c0-18 12-31 30-31z',
  oval: 'M60 20c16 0 27 14 27 33 0 21-12 35-27 35S33 74 33 53c0-19 11-33 27-33z',
  square: 'M40 22h40c7 0 11 4 11 11v26c0 17-13 28-31 28S29 76 29 59V33c0-7 4-11 11-11z',
  heart: 'M60 21c19 0 31 11 31 28 0 19-17 38-31 38S29 68 29 49c0-17 12-28 31-28z',
  long: 'M60 18c15 0 25 14 25 34 0 23-11 37-25 37S35 75 35 52c0-20 10-34 25-34z',
  bean: 'M58 21c19-1 32 11 32 29 0 23-14 37-31 37-16 0-28-12-29-30-1-20 10-35 28-36z',
};
const EARS = { round: [30, 90], oval: [33, 87], square: [29, 91], heart: [30, 90], long: [35, 85], bean: [30, 90] };

function eyes(t, c, s) {
  const L = 48, R = 72, Y = 54;
  const both = f => f(L, 1) + f(R, -1);
  switch (t) {
    case 'dot': return both(x => `<circle class="eye" cx="${x}" cy="${Y}" r="2.6" fill="${c}"/>`);
    case 'happy': return both(x => `<path d="M${x - 4.5} ${Y + 1.5}q4.5-5 9 0" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`);
    case 'sleepy': return both(x => `<path d="M${x - 4.5} ${Y}q4.5 3.5 9 0" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M${x - 5} ${Y - 2}h10" stroke="${shade(s, .8)}" stroke-width="1.6" stroke-linecap="round"/>`);
    case 'wink': return `<g class="eye"><ellipse cx="${L}" cy="${Y}" rx="3.6" ry="4.4" fill="${c}"/><circle cx="${L + 1.2}" cy="${Y - 1.6}" r="1.2" fill="#fff"/></g><path d="M${R - 4.5} ${Y + 1}q4.5-4 9 0" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
    case 'lashes': return both((x, d) => `<g class="eye"><ellipse cx="${x}" cy="${Y}" rx="3.8" ry="4.6" fill="${c}"/><circle cx="${x + 1.2}" cy="${Y - 1.6}" r="1.3" fill="#fff"/></g><path d="M${x - 4 * d} ${Y - 3}l${-2.5 * d} -2.5M${x - 1.5 * d} ${Y - 4.4}l${-1.3 * d} -3" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>`);
    case 'star': return both(x => `<path class="eye" d="M${x} ${Y - 5.5}l1.6 3.6 3.9.4-2.9 2.6.9 3.9-3.5-2-3.5 2 .9-3.9-2.9-2.6 3.9-.4z" fill="#ffc93c" stroke="${c}" stroke-width=".8"/>`);
    case 'heart': return both(x => `<path class="eye" d="M${x} ${Y + 4}c-5-3.2-6-6.8-3.6-8.6 1.6-1.2 3 0 3.6 1 .6-1 2-2.2 3.6-1 2.4 1.8 1.4 5.4-3.6 8.6z" fill="#ff4f7b"/>`);
    case 'cyber': return `<g class="eye"><ellipse cx="${L}" cy="${Y}" rx="3.6" ry="4.4" fill="${c}"/><circle cx="${L + 1.2}" cy="${Y - 1.6}" r="1.2" fill="#fff"/></g><rect x="${R - 6}" y="${Y - 5}" width="12" height="10" rx="3" fill="#1e293b"/><circle cx="${R}" cy="${Y}" r="3" fill="#ff2e4d"><animate attributeName="opacity" values="1;.35;1" dur="1.6s" repeatCount="indefinite"/></circle><path d="M${R + 6} ${Y - 2}h6" stroke="#94a3b8" stroke-width="1.4"/>`;
    case 'galaxy': return both(x => `<g class="eye"><ellipse cx="${x}" cy="${Y}" rx="4.4" ry="5" fill="url(#X${'$'})"/><circle cx="${x + 1.4}" cy="${Y - 1.8}" r="1.3" fill="#fff"/><circle cx="${x - 1.5}" cy="${Y + 1.5}" r=".6" fill="#fff"/></g>`);
    default: return both(x => `<g class="eye"><ellipse cx="${x}" cy="${Y}" rx="3.8" ry="4.6" fill="${c}"/><circle cx="${x + 1.3}" cy="${Y - 1.7}" r="1.4" fill="#fff"/></g>`);
  }
}
function brows(t, c) {
  const Y = 45;
  switch (t) {
    case 'none': return '';
    case 'bold': return `<path d="M42 ${Y}q6-3.5 11 0M67 ${Y}q5-3.5 11 0" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/>`;
    case 'angry': return `<path d="M42 ${Y - 3}l11 4M78 ${Y - 3}l-11 4" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>`;
    case 'raised': return `<path d="M42 ${Y - 2}q6-6 11-1M67 ${Y - 3}q5-5 11 1" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'uni': return `<path d="M42 ${Y}q9-4 18 -1q9-3 18 1" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    default: return `<path d="M43 ${Y}q5-2.6 10-.5M67 ${Y - .5}q5-2.1 10 .5" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`;
  }
}
function nose(t, s) {
  const d = shade(s, .78);
  switch (t) {
    case 'dot': return `<circle cx="60" cy="62" r="1.4" fill="${d}"/>`;
    case 'long': return `<path d="M60 55q-1 7-3.5 9.5q2.5 1.6 5.5.4" fill="none" stroke="${d}" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'wide': return `<path d="M55 63q5 3.5 10 0" fill="none" stroke="${d}" stroke-width="2" stroke-linecap="round"/><circle cx="56" cy="62" r="1" fill="${d}"/><circle cx="64" cy="62" r="1" fill="${d}"/>`;
    case 'pointy': return `<path d="M60 56l-3.6 7.6h6" fill="none" stroke="${d}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`;
    case 'clown': return `<circle cx="60" cy="62" r="5.2" fill="#ff2e4d"/><circle cx="58.2" cy="60.2" r="1.6" fill="#fff" opacity=".7"/>`;
    default: return `<path d="M57 62.5q3 2.2 6 0" fill="none" stroke="${d}" stroke-width="2" stroke-linecap="round"/>`;
  }
}
function mouth(t) {
  const M = '#7a2e2e', Y = 71;
  switch (t) {
    case 'grin': return `<path d="M51 ${Y - 1}q9 9 18 0z" fill="#fff" stroke="${M}" stroke-width="1.8" stroke-linejoin="round"/>`;
    case 'open': return `<path d="M52 ${Y - 1}q8 11 16 0z" fill="${M}"/><path d="M55 ${Y + 3}q5 3 10 0" fill="#ff8aa0"/>`;
    case 'flat': return `<path d="M54 ${Y + 1}h12" stroke="${M}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'smirk': return `<path d="M53 ${Y + 1}q7 2 13-3" fill="none" stroke="${M}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'tongue': return `<path d="M52 ${Y - 1}q8 8 16 0" fill="none" stroke="${M}" stroke-width="2.2" stroke-linecap="round"/><path d="M58 ${Y + 2}q2 6 5 0" fill="#ff7b93"/>`;
    case 'fangs': return `<path d="M52 ${Y - 1}q8 8 16 0" fill="${M}"/><path d="M54.5 ${Y}l1.5 3.5 1.5-3.2M63 ${Y}l1.5 3.5 1.5-3.5" fill="#fff"/>`;
    case 'gold': return `<path d="M51 ${Y - 1}q9 9 18 0z" fill="#fff" stroke="${M}" stroke-width="1.8" stroke-linejoin="round"/><rect x="61" y="${Y - 1}" width="3.4" height="3.2" fill="#ffc93c"/>`;
    default: return `<path d="M53 ${Y}q7 6 14 0" fill="none" stroke="${M}" stroke-width="2.2" stroke-linecap="round"/>`;
  }
}
function facial(t, c) {
  switch (t) {
    case 'stubble': return `<path d="M38 66q22 26 44 0q-2 18-22 21-20-3-22-21z" fill="${c}" opacity=".22"/>`;
    case 'mustache': return `<path d="M50 67q5-4 10-1q5-3 10 1q-3 3-10 1q-7 2-10-1z" fill="${c}"/>`;
    case 'goatee': return `<path d="M54 76q6 9 12 0q-1 6-6 7-5-1-6-7z" fill="${c}"/><path d="M51 67q5-3 9-1q4-2 9 1q-4 2-9 1q-5 1-9-1z" fill="${c}"/>`;
    case 'beard': return `<path d="M33 58q3 30 27 31q24-1 27-31q-3 14-12 16q-6-6-15-5q-9-1-15 5q-9-2-12-16z" fill="${c}"/><path d="M53 72q7 4 14 0" fill="none" stroke="#7a2e2e" stroke-width="2" stroke-linecap="round"/>`;
    case 'handlebar': return `<path d="M60 66q-8-2-13 2q-4 3-6-1q1 6 7 4q7-1 12-3q5 2 12 3q6 2 7-4q-2 4-6 1q-5-4-13-2z" fill="${c}"/>`;
    default: return '';
  }
}
function hairBack(t, c) {
  switch (t) {
    case 'long': return `<path d="M28 50q-2 34 6 44h52q8-10 6-44z" fill="${c}"/>`;
    case 'ponytail': return `<path d="M86 40q16 6 10 34q-3 8-8 6q6-18-4-30z" fill="${c}"/>`;
    case 'bob': return `<path d="M27 52q-1 22 7 28h52q8-6 7-28z" fill="${c}"/>`;
    case 'curly': return `<g fill="${c}">${[[30, 60], [28, 72], [34, 82], [90, 60], [92, 72], [86, 82]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8"/>`).join('')}</g>`;
    case 'afro': return `<circle cx="60" cy="46" r="40" fill="${c}"/>`;
    default: return '';
  }
}
function hairFront(t, c) {
  const h = shade(c.startsWith('#') ? c : '#888888', 1.25);
  switch (t) {
    case 'bald': return `<path d="M44 27q8-4 16-4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".35"/>`;
    case 'buzz': return `<path d="M31 46q1-26 29-26t29 26q-6-12-29-14Q37 34 31 46z" fill="${c}" opacity=".85"/>`;
    case 'bob': case 'long': return `<path d="M29 54q-2-34 31-35 33 1 31 35-4-14-13-19-8 8-36 6-9 4-13 13z" fill="${c}"/><path d="M44 26q10-4 20-3" stroke="${h}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".6"/>`;
    case 'ponytail': return `<path d="M30 48q0-30 30-30 30 0 30 30-10-16-30-15-20-1-30 15z" fill="${c}"/><circle cx="88" cy="38" r="4" fill="#ff4fa3"/>`;
    case 'curly': return `<g fill="${c}">${[[36, 34], [46, 25], [58, 22], [70, 24], [80, 31], [87, 42], [32, 46]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</g>`;
    case 'afro': return `<path d="M33 47q6-12 27-12t27 12q-2-20-27-22-25 2-27 22z" fill="${shade(c.startsWith('#') ? c : '#555555', .85)}"/>`;
    case 'spiky': return `<path d="M30 48l2-14-6-6 10 1 2-12 8 9 6-13 6 12 8-11 3 13 10-6-3 11 9 1-7 7 3 12q-10-14-30-14t-30 14z" fill="${c}"/>`;
    case 'buns': return `<circle cx="36" cy="24" r="10" fill="${c}"/><circle cx="84" cy="24" r="10" fill="${c}"/><path d="M30 48q0-29 30-29t30 29q-12-14-30-14t-30 14z" fill="${c}"/>`;
    case 'swoop': return `<path d="M29 52q-1-33 31-33 26 0 31 20-14-5-30 3-14 7-32 10z" fill="${c}"/><path d="M60 22q-14 8-24 24" stroke="${h}" stroke-width="2.4" fill="none" opacity=".5"/>`;
    case 'mohawk': return `<path d="M52 12q8-6 16 0l-1 34h-14z" fill="${c}"/><path d="M33 47q3-14 27-17 24 3 27 17q-6-8-27-9-21 1-27 9z" fill="${c}" opacity=".35"/>`;
    case 'pompadour': return `<path d="M30 48q-4-20 10-28 12-8 30-4 20 4 20 24 0 6-2 9-8-14-28-12-22 0-30 11z" fill="${c}"/><path d="M44 22q14-6 28 0" stroke="${h}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/>`;
    case 'flame': return `<path class="mii-flame" d="M30 48q-6-18 4-26 0 8 6 8-2-14 10-22 0 10 6 12 2-12 14-14-4 8 2 14 8-6 14-2-6 6 0 12 8 4 4 18-10-15-30-14-20 0-30 14z" fill="url(#F)"/>`;
    default: return `<path d="M30 48q0-30 30-30 30 0 30 30-6-10-18-12-6 7-24 4-13 1-18 8z" fill="${c}"/><path d="M44 25q10-5 22-2" stroke="${h}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".55"/>`;
  }
}
function glasses(t) {
  switch (t) {
    case 'round': return `<g fill="none" stroke="#2b2b33" stroke-width="2"><circle cx="48" cy="54" r="7.5"/><circle cx="72" cy="54" r="7.5"/><path d="M55.5 54h9M40.5 52l-9-2M79.5 52l9-2"/></g>`;
    case 'square': return `<g fill="none" stroke="#2b2b33" stroke-width="2.2"><rect x="39" y="48" width="18" height="12" rx="3"/><rect x="63" y="48" width="18" height="12" rx="3"/><path d="M57 54h6M39 52l-8-2M81 52l8-2"/></g>`;
    case 'safety': return `<path d="M36 47h48q3 0 3 3v6q0 6-7 6H63l-3-3-3 3H40q-7 0-7-6v-6q0-3 3-3z" fill="#bfe9ff" fill-opacity=".45" stroke="#f59e0b" stroke-width="2"/>`;
    case 'sun': return `<g><path d="M38 49h20v6q0 7-10 7t-10-7zM62 49h20v6q0 7-10 7t-10-7z" fill="#111827"/><path d="M58 51h4M38 50l-7-2M82 50l7-2" stroke="#111827" stroke-width="2.2"/><path d="M42 51l4 0" stroke="#fff" stroke-width="1.6" opacity=".6"/></g>`;
    case 'monocle': return `<circle cx="72" cy="54" r="7.5" fill="#dbeafe" fill-opacity=".35" stroke="#c9a227" stroke-width="2.2"/><path d="M78 60q4 12-2 24" stroke="#c9a227" stroke-width="1.2" fill="none"/>`;
    case 'star': return `<g fill="#ff4fa3" stroke="#fff" stroke-width="1.2">${[48, 72].map(x => `<path d="M${x} 44l3.2 6.6 7.3.8-5.4 5 1.5 7.2-6.6-3.6-6.6 3.6 1.5-7.2-5.4-5 7.3-.8z"/>`).join('')}</g>`;
    case 'vr': return `<rect x="34" y="45" width="52" height="17" rx="8" fill="#1e1b4b"/><rect x="37" y="48" width="46" height="11" rx="5.5" fill="url(#V)"/><path d="M34 52h-4M86 52h4" stroke="#1e1b4b" stroke-width="3"/>`;
    default: return '';
  }
}
function hat(t, c) {
  switch (t) {
    case 'hardhat': return `<path d="M30 40q0-22 30-22t30 22z" fill="#ffc300"/><rect x="24" y="38" width="72" height="6" rx="3" fill="#f0a500"/><path d="M56 19h8v10h-8z" fill="#ffd84d"/>`;
    case 'cap': return `<path d="M31 40q0-22 29-22t29 22z" fill="${c}"/><path d="M60 38q30-2 40 6-10 2-40-1z" fill="${shade(c, .75)}"/><circle cx="60" cy="19" r="2.4" fill="${shade(c, .7)}"/>`;
    case 'beanie': return `<path d="M30 42q0-26 30-26t30 26z" fill="${c}"/><rect x="28" y="36" width="64" height="9" rx="4.5" fill="${shade(c, .8)}"/><circle cx="60" cy="14" r="6" fill="#fff"/>`;
    case 'party': return `<path d="M50 30l12-26 10 26z" fill="#ff4fa3"/><path d="M54 22l14-4M52 27l18-5" stroke="#ffc93c" stroke-width="2.4"/><circle cx="62" cy="4" r="3.4" fill="#3ef0c8"/>`;
    case 'headphones': return `<path d="M28 54q0-36 32-36t32 36" fill="none" stroke="#1e293b" stroke-width="4.5"/><rect x="22" y="48" width="11" height="18" rx="5" fill="${c}"/><rect x="87" y="48" width="11" height="18" rx="5" fill="${c}"/>`;
    case 'cowboy': return `<path d="M18 38q42 10 84 0-6 8-42 9-36-1-42-9z" fill="#8b5a2b"/><path d="M38 38q2-22 22-22t22 22q-22 4-44 0z" fill="#a0692f"/><path d="M38 34q22 4 44 0" stroke="#5c3a1a" stroke-width="2.6"/>`;
    case 'tophat': return `<rect x="42" y="2" width="36" height="32" rx="3" fill="#111827"/><rect x="42" y="26" width="36" height="5" fill="#be185d"/><ellipse cx="60" cy="35" rx="28" ry="5" fill="#111827"/>`;
    case 'wizard': return `<path d="M60 0q-8 18-24 38h50q-10-14-26-38z" fill="#4c1d95"/><ellipse cx="60" cy="38" rx="30" ry="5" fill="#5b21b6"/><g fill="#ffc93c"><circle cx="58" cy="18" r="1.6"/><circle cx="66" cy="28" r="1.3"/><circle cx="52" cy="30" r="1.1"/></g>`;
    case 'crown': return `<path d="M38 34l-2-20 12 10 12-16 12 16 12-10-2 20z" fill="url(#G)" stroke="#a16207" stroke-width="1.4" stroke-linejoin="round"/><circle cx="60" cy="25" r="2.6" fill="#ff2e4d"/><circle cx="47" cy="28" r="1.8" fill="#3ef0c8"/><circle cx="73" cy="28" r="1.8" fill="#4fc3ff"/>`;
    default: return '';
  }
}
function outfit(t, c, skin) {
  const d = shade(c, .78), body = 'M22 120q0-26 38-28 38 2 38 28z';
  const neck = `<path d="M52 82h16v10q-8 5-16 0z" fill="${shade(skin.startsWith('#') ? skin : '#e9b949', .9)}"/>`;
  switch (t) {
    case 'hoodie': return neck + `<path d="${body}" fill="${c}"/><path d="M44 94q16 12 32 0" fill="none" stroke="${d}" stroke-width="3"/><path d="M57 100v12M63 100v12" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'overall': return neck + `<path d="${body}" fill="#e5e7eb"/><path d="M40 120v-22h40v22z" fill="${c}"/><path d="M44 99l-4-6M76 99l4-6" stroke="${d}" stroke-width="3"/><circle cx="44" cy="102" r="1.8" fill="#ffc93c"/><circle cx="76" cy="102" r="1.8" fill="#ffc93c"/>`;
    case 'shirt': return neck + `<path d="${body}" fill="${c}"/><path d="M50 92l10 9 10-9-4-3-6 6-6-6z" fill="#fff"/><path d="M60 101v19" stroke="${d}" stroke-width="1.4" stroke-dasharray="1 4" stroke-linecap="round"/>`;
    case 'vest': return neck + `<path d="${body}" fill="#475569"/><path d="M34 120q0-20 18-26l8 26zM86 120q0-20-18-26l-8 26z" fill="#ff7a00"/><path d="M36 108h18M66 108h18" stroke="#e5e7eb" stroke-width="3"/>`;
    case 'hawaii': return neck + `<path d="${body}" fill="${c}"/><g fill="#fff" opacity=".85">${[[36, 106], [52, 112], [74, 104], [86, 114], [64, 116]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('')}</g><path d="M50 92l10 8 10-8" fill="none" stroke="#fff" stroke-width="2"/>`;
    case 'suit': return neck + `<path d="${body}" fill="#1f2937"/><path d="M52 92l8 12 8-12z" fill="#fff"/><path d="M58 96h4l1 10-3 4-3-4z" fill="${c}"/><path d="M46 92l14 24M74 92l-14 24" stroke="#111827" stroke-width="2"/>`;
    case 'tux': return neck + `<path d="${body}" fill="#0b0b12"/><path d="M50 92l10 22 10-22z" fill="#fff"/><path d="M53 95l7 3 7-3-7 4z" fill="#111" /><circle cx="60" cy="106" r="1" fill="#111"/><circle cx="60" cy="111" r="1" fill="#111"/>`;
    case 'cape': return `<path d="M18 120q4-36 42-38 38 2 42 38z" fill="#b91c1c"/>` + neck + `<path d="${body}" fill="${c}"/><path d="M52 104l8-7 8 7-8 8z" fill="#ffc93c"/>`;
    case 'armor': return neck + `<path d="${body}" fill="url(#A)"/><path d="M38 102q22-8 44 0M42 112q18-6 36 0" stroke="#64748b" stroke-width="1.6" fill="none"/><circle cx="60" cy="104" r="4" fill="#ffc93c" stroke="#a16207"/>`;
    default: return neck + `<path d="${body}" fill="${c}"/><path d="M50 92q10 7 20 0" fill="none" stroke="${d}" stroke-width="2.4"/>`;
  }
}
function specialBack(t) {
  switch (t) {
    case 'aura': return `<circle class="mii-pulse" cx="60" cy="58" r="44" fill="none" stroke="#3ef0c8" stroke-width="3" opacity=".7"/><circle class="mii-pulse d2" cx="60" cy="58" r="50" fill="none" stroke="#ff4fa3" stroke-width="2" opacity=".5"/>`;
    case 'fire': return `<path class="mii-flame" d="M20 110q-6-40 16-62-2 16 8 20 0-28 16-44 2 22 12 26 8-18 22-22-8 20 4 36 10-8 14-4-6 14 2 26 6 16-2 24z" fill="url(#F)" opacity=".85"/>`;
    case 'halo': return `<ellipse class="mii-float" cx="60" cy="12" rx="20" ry="5" fill="none" stroke="#ffe27a" stroke-width="3.4"/>`;
    default: return '';
  }
}
function specialFront(t) {
  switch (t) {
    case 'sparkle': return `<g class="mii-twinkle" fill="#fff">${[[22, 30, 3], [98, 24, 2.4], [92, 78, 2], [26, 86, 2.4], [104, 52, 1.6]].map(([x, y, r]) => `<path d="M${x} ${y - r * 2}l${r * .5} ${r * 1.5} ${r * 1.5} ${r * .5}-${r * 1.5} ${r * .5}-${r * .5} ${r * 1.5}-${r * .5}-${r * 1.5}-${r * 1.5}-${r * .5} ${r * 1.5}-${r * .5}z"/>`).join('')}</g>`;
    case 'horns': return `<path d="M36 30q-10-10-6-22 6 10 14 14zM84 30q10-10 6-22-6 10-14 14z" fill="#dc2626"/>`;
    case 'coins': return `<g class="mii-orbit">${[0, 1, 2, 3].map(i => `<g transform="rotate(${i * 90} 60 58)"><circle cx="60" cy="8" r="5.5" fill="url(#G)" stroke="#a16207" stroke-width="1"/><text x="60" y="10.5" font-size="6" text-anchor="middle" font-weight="900" fill="#7c4a03">A</text></g>`).join('')}</g>`;
    default: return '';
  }
}

/**
 * SVG figura. o.live = animált (pislogás, lebegés), o.bg = háttérrel.
 */
export function miiSvg(cfg, { size = 64, bg = true, live = false, title = '' } = {}) {
  const c = { ...DEFAULT, ...(cfg || {}) };
  const id = 'm' + (++uid);
  const skin = SKIN[c.skin] || SKIN.s3, skinFill = c.skin === 'gold' ? `url(#G${id})` : skin;
  const hc = (HAIR[c.haircolor] || HAIR.brown).replace('url(#R)', `url(#R${id})`).replace('url(#G)', `url(#G${id})`);
  const hcSolid = HAIR[c.haircolor]?.startsWith('#') ? HAIR[c.haircolor] : c.haircolor === 'gold' ? '#d4a017' : '#9d6cff';
  const [b1, b2] = BG[c.bg] || BG.sky;
  const [ex1, ex2] = EARS[c.face] || EARS.round;
  const fix = s => s.replace(/url\(#([GRFVAX])\$?\)/g, (m, k) => `url(#${k}${id})`);
  const parts = [
    bg ? `<rect width="120" height="120" rx="26" fill="url(#B${id})"/>${c.bg === 'galaxy' || c.bg === 'night' ? `<g fill="#fff" opacity=".7"><circle cx="18" cy="20" r="1"/><circle cx="100" cy="16" r="1.4"/><circle cx="92" cy="40" r=".8"/><circle cx="14" cy="60" r=".9"/><circle cx="104" cy="70" r="1"/></g>` : ''}${c.bg === 'casino' ? `<g fill="#ffc93c" opacity=".35" font-size="14" font-weight="900"><text x="10" y="24">♠</text><text x="96" y="30">♥</text><text x="100" y="96">♦</text></g>` : ''}` : '',
    specialBack(c.special),
    outfit(c.outfit, c.outfitColor, skin),
    hairBack(c.hair, hc),
    `<g class="mii-head">`,
    `<ellipse cx="${ex1}" cy="58" rx="5" ry="7" fill="${skinFill}"/><ellipse cx="${ex2}" cy="58" rx="5" ry="7" fill="${skinFill}"/>`,
    `<path d="${HEAD[c.face] || HEAD.round}" fill="${skinFill}"/>`,
    `<ellipse cx="45" cy="65" rx="5" ry="3" fill="#ff7b93" opacity=".28"/><ellipse cx="75" cy="65" rx="5" ry="3" fill="#ff7b93" opacity=".28"/>`,
    `<path d="${HEAD[c.face] || HEAD.round}" fill="url(#S${id})"/>`,
    eyes(c.eyes, c.eyeColor, skin).replaceAll('X$', 'X' + id),
    brows(c.brows, c.haircolor === 'rainbow' || c.haircolor === 'gold' ? hcSolid : hc),
    nose(c.nose, skin.startsWith('#') ? skin : '#e9b949'),
    mouth(c.mouth),
    facial(c.facial, c.haircolor === 'rainbow' || c.haircolor === 'gold' ? hcSolid : hc),
    hairFront(c.hair, hc),
    glasses(c.glasses),
    hat(c.hat, c.outfitColor),
    `</g>`,
    specialFront(c.special),
  ].join('');
  const defs = `<defs>
    <linearGradient id="B${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient>
    <radialGradient id="S${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></radialGradient>
    <linearGradient id="G${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset=".45" stop-color="#ffc93c"/><stop offset="1" stop-color="#b7791f"/></linearGradient>
    <linearGradient id="R${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff4f7b"/><stop offset=".25" stop-color="#ffc93c"/><stop offset=".5" stop-color="#3ef0c8"/><stop offset=".75" stop-color="#4f8dff"/><stop offset="1" stop-color="#b06bff"/>${live ? '<animateTransform attributeName="gradientTransform" type="translate" values="-1 0;1 0;-1 0" dur="6s" repeatCount="indefinite"/>' : ''}</linearGradient>
    <linearGradient id="F${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff3d00"/><stop offset=".55" stop-color="#ff9800"/><stop offset="1" stop-color="#ffe27a"/></linearGradient>
    <linearGradient id="V${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3ef0c8"/><stop offset="1" stop-color="#7c5cff"/></linearGradient>
    <linearGradient id="A${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2e8f0"/><stop offset="1" stop-color="#94a3b8"/></linearGradient>
    <radialGradient id="X${id}"><stop offset="0" stop-color="#ff4fa3"/><stop offset=".5" stop-color="#7c5cff"/><stop offset="1" stop-color="#0b0630"/></radialGradient>
  </defs>`;
  return `<svg class="mii${live ? ' live' : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="${title ? title.replace(/"/g, '') + ' figurája' : 'Mini-én figura'}">${defs}${fix(parts)}</svg>`;
}

// a profil figurája, ha be van kapcsolva „profilképként” (különben null)
export const miiOf = p => (p?.mii && p.mii.use) ? p.mii : null;
export function miiInner(p, size = 64) { const m = miiOf(p); return m ? miiSvg(m, { size, title: p.display_name || p.username || '' }) : null; }

// ---------------------------------------------------------------- MINI-ÉN STÚDIÓ (szerkesztő + bolt + leltár)
/**
 * @param {{api:any, me:any, toast:(html:string, kind?:string)=>void, onSaved?:(mii:object)=>void, onBalance?:(b:number)=>void, theme?:'casino'|'app'}} ctx
 */
export async function openMiiStudio(ctx) {
  const { api, me, toast } = ctx;
  const { holdToConfirm, burst, countUp, swipe, elastic, esc } = await import('./ui/fx.js');
  document.querySelector('.mii-studio')?.remove();
  const root = document.createElement('div');
  root.className = `mii-studio ${ctx.theme === 'app' ? 'app' : ''}`; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Mini-én stúdió');
  root.innerHTML = `<div class="ms-box"><div class="ms-load">Mini-én stúdió betöltése…</div></div>`;
  document.body.append(root);
  const close = () => { root.classList.add('out'); setTimeout(() => root.remove(), 260); removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  root.addEventListener('click', e => { if (e.target === root) close(); });

  let shop;
  try { shop = await api.rpc('mii_shop'); }
  catch (err) {
    root.querySelector('.ms-box').innerHTML = `<div class="ms-load">⚠️ ${/mii_shop|does not exist|could not find/i.test(err?.message || '') ? 'A Mini-én adatbázisa még nincs beállítva (supabase/migrations/026_mini_avatar.sql).' : esc(err?.message || 'Hiba')}<br><button type="button" class="ms-btn" data-x>Bezárás</button></div>`;
    root.querySelector('[data-x]').onclick = close; return;
  }
  const items = shop.items, byId = new Map(items.map(i => [i.id, i]));
  const owned = new Set(shop.owned);
  const saved = { ...DEFAULT, ...(shop.mii || {}) };
  let draft = { ...saved }, cat = 'face', tab = 'edit', balance = shop.balance;
  const history = [];
  const isOwned = id => { const it = byId.get(id); return !it || it.price === 0 || owned.has(id) || shop.admin; };
  const locked = () => CATS.map(([k]) => `${k}:${draft[k]}`).filter(id => !isOwned(id));

  root.querySelector('.ms-box').innerHTML = `
    <header class="ms-head"><div><b>🧑‍🎨 Mini-én stúdió</b><small>Készítsd el a saját kis figurádat – a profilodon, a chatben és a ranglistán is ez látszik majd.</small></div>
      <div class="ms-bal"><i class="ms-coin"></i><b id="msBal">0</b></div><button type="button" class="ms-x" aria-label="Bezárás">×</button></header>
    <nav class="ms-tabs" role="tablist"><button type="button" data-tab="edit" aria-selected="true">✏️ Szerkesztő</button><button type="button" data-tab="inv" aria-selected="false">🎒 Leltár</button><button type="button" data-tab="hist" aria-selected="false">🧾 Vásárlások</button></nav>
    <div class="ms-main">
      <section class="ms-stage">
        <div class="ms-pv" id="msPv"></div>
        <div class="ms-name">${esc(me.display_name || me.username)}</div>
        <div class="ms-tools">
          <button type="button" class="ms-btn ghost" data-act="undo" title="Visszavonás">↶</button>
          <button type="button" class="ms-btn ghost" data-act="rand" title="Véletlen figura (csak ingyenes és saját részekből)">🎲 Véletlen</button>
          <button type="button" class="ms-btn ghost" data-act="reset" title="Vissza a mentetthez">⟲</button>
        </div>
        <label class="ms-use"><input type="checkbox" id="msUse"> <span>Használd profilképként<small>A chatben, a profilkártyán és a ranglistán is a figurád látszik.</small></span></label>
        <div class="ms-cart" id="msCart" hidden></div>
        <button type="button" class="ms-save" id="msSave">💾 Mentés</button>
      </section>
      <section class="ms-panel">
        <div class="ms-cats" id="msCats" role="tablist">${CATS.map(([k, t, i]) => `<button type="button" data-cat="${k}" aria-selected="${k === cat}"><span>${i}</span>${t}</button>`).join('')}</div>
        <div class="ms-scroll" id="msScroll"><div class="ms-grid" id="msGrid"></div></div>
      </section>
    </div>`;
  const $ = s => root.querySelector(s);
  const pv = $('#msPv'), grid = $('#msGrid');
  countUp($('#msBal'), balance, { from: 0 });
  root.querySelector('.ms-x').onclick = close;
  elastic($('#msScroll')); elastic($('#msCats'));

  function paintPreview(pop) {
    pv.innerHTML = miiSvg(draft, { size: 220, live: true, title: me.display_name || me.username });
    if (pop) { pv.classList.remove('pop'); void pv.offsetWidth; pv.classList.add('pop'); }
    $('#msUse').checked = !!draft.use;
    const lk = locked();
    const total = lk.reduce((s, id) => s + byId.get(id).price, 0);
    const cart = $('#msCart');
    cart.hidden = !lk.length;
    cart.innerHTML = lk.length ? `<b>🛒 Még nem a tiéd:</b>${lk.map(id => { const it = byId.get(id); return `<div class="ms-ci r-${it.rarity}"><span>${esc(it.name)} <em>${RARITY[it.rarity]}</em></span><button type="button" class="ms-buy" data-buy="${id}"><i class="ms-coin"></i>${it.price.toLocaleString('hu-HU')}</button></div>`; }).join('')}<small>Összesen ${total.toLocaleString('hu-HU')} coin. A vásárláshoz tartsd nyomva a gombot.</small>` : '';
    cart.querySelectorAll('[data-buy]').forEach(b => wireBuy(b));
    const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
    $('#msSave').disabled = !dirty || lk.length > 0;
    $('#msSave').textContent = lk.length ? '🔒 Előbb vedd meg a zárolt részeket' : dirty ? '💾 Mentés' : '✓ Elmentve';
  }
  function thumbCfg(k, v) { const c = { ...draft, [k]: v }; if (k === 'hat' && v !== 'none' && c.hair === 'mohawk') c.hair = 'short'; return c; }
  function paintGrid() {
    const opts = items.filter(i => i.cat === cat);
    grid.innerHTML = opts.map((it, i) => {
      const v = it.id.split(':')[1], on = draft[cat] === v, own = isOwned(it.id);
      return `<button type="button" class="ms-opt${on ? ' on' : ''}${own ? '' : ' lock'} r-${it.rarity}" data-v="${v}" style="--d:${i * 18}ms" title="${esc(it.name)}${own ? '' : ` · ${it.price.toLocaleString('hu-HU')} coin`}">
        ${miiSvg(thumbCfg(cat, v), { size: 76, bg: cat === 'bg' })}
        <span class="ms-on">${esc(it.name)}</span>${own ? '' : `<span class="ms-price"><i class="ms-coin"></i>${it.price >= 1000 ? Math.round(it.price / 1000) + 'k' : it.price}</span>`}${it.rarity !== 'common' ? `<span class="ms-rar">${RARITY[it.rarity]}</span>` : ''}</button>`;
    }).join('');
    // színek a szem és a ruha kategóriánál
    if (cat === 'eyes' || cat === 'outfit') {
      const key = cat === 'eyes' ? 'eyeColor' : 'outfitColor', pal = cat === 'eyes' ? EYE_COLORS : OUTFIT_COLORS;
      grid.insertAdjacentHTML('afterbegin', `<div class="ms-colors"><span>${cat === 'eyes' ? 'Szemszín' : 'Ruha színe'}</span>${pal.map(c => `<button type="button" data-col="${key}|${c}" style="background:${c}" aria-label="${c}" class="${draft[key] === c ? 'on' : ''}"></button>`).join('')}</div>`);
    }
  }
  function set(k, v) { if (draft[k] === v) return; history.push({ ...draft }); if (history.length > 40) history.shift(); draft = { ...draft, [k]: v }; paintPreview(true); paintGrid(); }
  $('#msCats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; root.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-selected', String(x === b))); paintGrid(); $('#msScroll').scrollTop = 0; });
  grid.addEventListener('click', e => {
    const col = e.target.closest('[data-col]'); if (col) { const [k, v] = col.dataset.col.split('|'); set(k, v); return; }
    const b = e.target.closest('[data-v]'); if (!b) return;
    set(cat, b.dataset.v);
    if (b.classList.contains('lock')) toast('🔒 Ez egy próba: a mentéshez meg kell venned.', '');
  });
  // húzással kategóriát váltasz (telefonon)
  swipe($('#msScroll'), { threshold: 80, onEnd: dir => { if (!dir) return; const i = CATS.findIndex(([k]) => k === cat), n = CATS[(i - dir + CATS.length) % CATS.length][0]; root.querySelector(`[data-cat="${n}"]`).click(); root.querySelector(`[data-cat="${n}"]`).scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } });
  $('#msUse').onchange = e => set('use', e.target.checked);
  root.querySelector('[data-act=undo]').onclick = () => { if (history.length) { draft = history.pop(); paintPreview(true); paintGrid(); } };
  root.querySelector('[data-act=reset]').onclick = () => { history.push({ ...draft }); draft = { ...saved }; paintPreview(true); paintGrid(); };
  root.querySelector('[data-act=rand]').onclick = () => {
    history.push({ ...draft });
    const pick = k => { const o = items.filter(i => i.cat === k && isOwned(i.id)); return o[Math.floor(Math.random() * o.length)].id.split(':')[1]; };
    draft = { ...draft, ...Object.fromEntries(CATS.map(([k]) => [k, pick(k)])), eyeColor: EYE_COLORS[Math.floor(Math.random() * EYE_COLORS.length)], outfitColor: OUTFIT_COLORS[Math.floor(Math.random() * OUTFIT_COLORS.length)] };
    if (draft.hat !== 'none' && draft.hair === 'mohawk') draft.hat = 'none';
    paintPreview(true); paintGrid(); burst(pv, undefined, { count: 16, shape: 'star' });
  };

  // vásárlás: nyomva tartással, idempotencia-kulccsal (újrapróbálásnál ugyanaz a kulcs → nincs dupla terhelés)
  const idem = new Map();
  function wireBuy(btn) {
    const id = btn.dataset.buy, it = byId.get(id);
    holdToConfirm(btn, {
      ms: it.price >= 50000 ? 1600 : 1100, hint: `Tartsd nyomva: ${it.name} megvétele ${it.price.toLocaleString('hu-HU')} coinért`,
      onConfirm: async () => {
        if (!idem.has(id)) idem.set(id, crypto.randomUUID());
        btn.disabled = true; btn.innerHTML = '…';
        try {
          const r = await api.rpc('mii_buy', { p_item: id, p_idem: idem.get(id) });
          idem.delete(id); owned.add(id);
          countUp($('#msBal'), r.balance, { from: balance }); balance = r.balance; ctx.onBalance?.(r.balance);
          burst(pv, undefined, { count: 34, shape: 'coin', colors: ['#ffc93c', '#ffe27a', '#e08a12'] });
          toast(`✨ <b>${esc(it.name)}</b> a tiéd! (−${it.price.toLocaleString('hu-HU')} coin)`, 'win');
          paintPreview(true); paintGrid();
        } catch (err) { btn.disabled = false; toast(esc(err?.message || 'Nem sikerült a vásárlás.'), 'err'); paintPreview(); }
      },
    });
  }
  $('#msSave').onclick = async () => {
    const btn = $('#msSave'); btn.disabled = true; btn.textContent = 'Mentés…';
    try {
      const m = await api.rpc('mii_save', { p_mii: draft });
      Object.assign(saved, m); draft = { ...m }; me.mii = m;
      ctx.onSaved?.(m); paintPreview(); burst(btn, undefined, { count: 20, shape: 'star' });
      toast('🧑‍🎨 A figurád elmentve.', 'win');
    } catch (err) { toast(esc(err?.message || 'Nem sikerült menteni.'), 'err'); paintPreview(); }
  };

  // fülek: leltár, vásárlások
  root.querySelector('.ms-tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab;
    root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    root.querySelector('.ms-main').classList.toggle('alt', tab !== 'edit');
    if (tab === 'edit') { paintGrid(); return; }
    $('#msCats').hidden = true;
    if (tab === 'inv') {
      const mine = items.filter(i => i.price > 0 && (owned.has(i.id) || shop.admin));
      grid.innerHTML = mine.length ? mine.map(it => { const [k, v] = it.id.split(':'); return `<button type="button" class="ms-opt r-${it.rarity}${draft[k] === v ? ' on' : ''}" data-inv="${it.id}">${miiSvg({ ...draft, [k]: v }, { size: 76, bg: k === 'bg' })}<span class="ms-on">${esc(it.name)}</span><span class="ms-rar">${RARITY[it.rarity]}</span></button>`; }).join('') : '<p class="ms-empty">🎒 Még nincs megvett részed. A zárolt (coinos) részeket a szerkesztőben próbálhatod fel.</p>';
    } else {
      grid.innerHTML = shop.history.length ? `<ul class="ms-hist">${shop.history.map(h => `<li><span>${esc(byId.get(h.item)?.name || h.item)}</span><b>−${Number(h.price).toLocaleString('hu-HU')}</b><time>${new Date(h.at).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></li>`).join('')}</ul>` : '<p class="ms-empty">🧾 Még nem vásároltál a Mini-én boltban.</p>';
    }
  });
  grid.addEventListener('click', e => { const b = e.target.closest('[data-inv]'); if (!b) return; const [k, v] = b.dataset.inv.split(':'); set(k, v); root.querySelector('[data-tab=edit]').click(); });
  const tabObs = new MutationObserver(() => { $('#msCats').hidden = tab !== 'edit'; });
  tabObs.observe(root.querySelector('.ms-main'), { attributes: true });

  // a figura a kurzor felé fordul
  pv.addEventListener('pointermove', e => { const r = pv.getBoundingClientRect(); pv.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 18 + 'deg'); pv.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 12 + 'deg'); });
  pv.addEventListener('pointerleave', () => { pv.style.setProperty('--ry', '0deg'); pv.style.setProperty('--rx', '0deg'); });
  pv.addEventListener('click', () => { pv.classList.remove('wave'); void pv.offsetWidth; pv.classList.add('wave'); });
  paintPreview(); paintGrid();
}
