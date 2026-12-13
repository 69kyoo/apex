// =====================================================================
//  ARZENÁL — fegyver-skinek (kés, pisztoly, AWP) és a ládák tartalma.
//  Egyetlen forrás: ebből készül a 032-es migráció tárgylistája és
//  ládatartalma (tools/gen032.mjs), a demó, a kaszinó és a csarnok is
//  ezt olvassa. Az árak és a sorsolás élesben a SZERVEREN dőlnek el.
// =====================================================================

// [id, név, ár, ritkaság]
export const WEAPON_ITEMS = [
  ['knife:huntsman_ginger', 'Vadászkés | Mézeskalács', 300000, 'epic'],
  ['knife:flip_frost', 'Flip-kés | Jégvirág', 420000, 'epic'],
  ['knife:karambit_candy', 'Karambit | Cukorbot', 650000, 'legendary'],
  ['knife:bayonet_gold', 'Bajonett | Színarany', 900000, 'legendary'],
  ['knife:butterfly_aurora', 'Pillangókés | Északi fény', 1800000, 'mythic'],
  ['knife:karambit_ruby', 'Karambit | Rubinszív', 2500000, 'mythic'],
  ['pistol:tinsel', 'Pisztoly | Girland', 8000, 'common'],
  ['pistol:snowcamo', 'Pisztoly | Hóterep', 15000, 'common'],
  ['pistol:redgold', 'Pisztoly | Bíbor-arany', 45000, 'rare'],
  ['pistol:neon', 'Pisztoly | Neon kaszinó', 90000, 'epic'],
  ['pistol:royal', 'Pisztoly | Royal Flush', 240000, 'legendary'],
  ['awp:gingerbread', 'AWP | Mézeskalács', 20000, 'common'],
  ['awp:frost', 'AWP | Fagy', 60000, 'rare'],
  ['awp:candy', 'AWP | Cukorka', 110000, 'epic'],
  ['awp:jackpot', 'AWP | Jackpot', 380000, 'legendary'],
  ['awp:aurora', 'AWP | Sarki fény', 1500000, 'mythic'],
].map(([id, name, price, rarity]) => ({ id, slot: id.split(':')[0], name, price, rarity, shop: false }));

export const WEAPON_SLOTS = ['knife', 'pistol', 'awp'];
export const WEAPON_ICON = { knife: '🔪', pistol: '🔫', awp: '🎯' };
export const WEAPON_SLOT_NAME = { knife: 'Kés', pistol: 'Pisztoly', awp: 'AWP' };

// a kés formája a skin nevéből jön (az alapkés: „Gyári kés")
export const KNIFE_MODEL = { huntsman_ginger: 'huntsman', flip_frost: 'flip', karambit_candy: 'karambit', bayonet_gold: 'bayonet', butterfly_aurora: 'butterfly', karambit_ruby: 'karambit' };

// kinézet: alap szín, második szín, minta, fémesség, izzás
// minta: solid | stripes | camo | gradient | grid | suits | snow | marble | candy | gold
export const SKIN_LOOK = {
  default: { a: '#3a3f47', b: '#1d2026', pat: 'solid', metal: .55, glow: null },
  huntsman_ginger: { a: '#b7743c', b: '#f4efe6', pat: 'snow', metal: .1, glow: null },
  flip_frost: { a: '#bfe8ff', b: '#5aa7e0', pat: 'marble', metal: .6, glow: '#9fe2ff' },
  karambit_candy: { a: '#ffffff', b: '#e8344e', pat: 'candy', metal: .2, glow: null },
  bayonet_gold: { a: '#ffd36b', b: '#b8860b', pat: 'gold', metal: 1, glow: '#ffcf5a' },
  butterfly_aurora: { a: '#2de0c8', b: '#8f7bff', pat: 'gradient', metal: .7, glow: '#7dffcf' },
  karambit_ruby: { a: '#ff1f4b', b: '#5a0010', pat: 'marble', metal: .85, glow: '#ff4f6d' },
  tinsel: { a: '#1f7a44', b: '#ffc93c', pat: 'stripes', metal: .3, glow: null },
  snowcamo: { a: '#e9eef2', b: '#8a96a3', pat: 'camo', metal: .1, glow: null },
  redgold: { a: '#a3122a', b: '#ffcf5a', pat: 'gradient', metal: .7, glow: null },
  neon: { a: '#16112a', b: '#ff4fa3', pat: 'grid', metal: .3, glow: '#ff4fa3' },
  royal: { a: '#0e0b1a', b: '#ffcf5a', pat: 'suits', metal: .5, glow: '#ffcf5a' },
  gingerbread: { a: '#a8652f', b: '#fff4e0', pat: 'snow', metal: .05, glow: null },
  frost: { a: '#d9f2ff', b: '#4f8fd6', pat: 'marble', metal: .5, glow: null },
  candy: { a: '#ff7ab8', b: '#7de3ff', pat: 'candy', metal: .2, glow: null },
  jackpot: { a: '#1a0f05', b: '#ffcf5a', pat: 'suits', metal: .8, glow: '#ffc93c' },
  aurora: { a: '#0b2a3a', b: '#3ef0c8', pat: 'gradient', metal: .6, glow: '#7dffcf' },
};
export const skinKey = id => (id ? String(id).split(':').pop() : 'default');

// ---------------------------------------------------------------- ládák
// súly = esély (összeg 100 000 körül); a várható érték kb. az ár 88–92%-a
export const CASES = [
  { id: 'gingerbread', name: 'Mézeskalács láda', price: 12000, color: '#c77a3a', icon: '🍪',
    items: [['emote:wave', 25559], ['emote:clap', 15673], ['pistol:tinsel', 15673], ['emote:salute', 10725], ['hat:elf', 7867], ['emote:bow', 6053], ['neck:scarf', 5383], ['pistol:snowcamo', 5383], ['awp:gingerbread', 3301], ['hat:santa', 1863], ['face:shades', 1657], ['pistol:redgold', 832], ['knife:huntsman_ginger', 33]] },
  { id: 'snowflake', name: 'Hópehely láda', price: 22500, color: '#5fb7ff', icon: '❄️',
    items: [['emote:salute', 26353], ['hat:elf', 19685], ['neck:scarf', 13775], ['emote:cheer', 10289], ['emote:heart', 6494], ['hat:santa', 5074], ['hand:candycane', 4098], ['dance:bounce', 3551], ['aura:sparkle', 2868], ['pistol:redgold', 2375], ['aura:snow', 2007], ['awp:frost', 1499], ['hat:antlers', 1049], ['pistol:neon', 784], ['knife:flip_frost', 67], ['knife:karambit_candy', 33]] },
  { id: 'giftsack', name: 'Ajándékzsák', price: 85000, color: '#e8344e', icon: '🎁',
    items: [['dance:bounce', 23219], ['aura:snow', 13599], ['awp:frost', 10345], ['back:katana', 8209], ['hat:antlers', 7402], ['face:visor', 6719], ['pistol:neon', 5631], ['back:giftsack', 5192], ['awp:candy', 4167], ['neck:chain', 3657], ['dance:floss', 3657], ['pet:snowman', 2902], ['aura:hearts', 2902], ['pistol:royal', 1293], ['knife:huntsman_ginger', 925], ['knife:bayonet_gold', 178]] },
  { id: 'jackpot', name: 'Arany jackpot láda', price: 250000, color: '#ffc93c', icon: '👑',
    items: [['neck:chain', 14267], ['pet:snowman', 11498], ['back:cape', 10439], ['pet:drone', 9537], ['hat:horns', 8087], ['face:mask', 6978], ['pistol:royal', 5406], ['hat:crown', 5106], ['hand:saber', 5106], ['feet:rocket', 3956], ['dance:jingle', 3614], ['aura:fire', 3188], ['back:jetpack', 3188], ['awp:jackpot', 2841], ['knife:flip_frost', 2470], ['aura:galaxy', 2242], ['knife:karambit_candy', 1340], ['aura:money', 416], ['knife:butterfly_aurora', 322]] },
  { id: 'aurora', name: 'Északi fény láda', price: 650000, color: '#3ef0c8', icon: '🌌',
    items: [['dance:jingle', 13068], ['aura:fire', 11735], ['awp:jackpot', 10633], ['hat:halo', 9998], ['knife:flip_frost', 9429], ['aura:galaxy', 8680], ['aura:lightning', 7649], ['back:wings_angel', 6146], ['knife:karambit_candy', 5583], ['back:wings_dragon', 3778], ['knife:bayonet_gold', 3778], ['aura:aurora', 2675], ['awp:aurora', 2047], ['aura:money', 2047], ['knife:butterfly_aurora', 1645], ['knife:karambit_ruby', 1109]] },
];

// ---------------------------------------------------------------- fegyver-statisztika (csarnok, aréna)
export const GUNS = {
  knife: { name: 'Kés', dmg: 34, heavy: 65, back: 180, rate: .42, heavyRate: 1.0, range: 1.9, ammo: Infinity, mag: Infinity, speed: 1 },
  pistol: { name: 'Pisztoly', dmg: 35, head: 4, rate: .17, range: 80, mag: 12, ammo: 24, reload: 2.2, spread: .006, moveSpread: .045, airSpread: .12, recoil: .022, speed: .96 },
  awp: { name: 'AWP', dmg: 115, head: 4, rate: 1.45, range: 200, mag: 5, ammo: 30, reload: 3.6, spread: .0005, moveSpread: .12, airSpread: .4, unscoped: .09, recoil: .09, speed: .8, scopeSpeed: .4 },
};
