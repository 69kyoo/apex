// =====================================================================
//  3D avatar — katalógus: ingyenes beállítások, kiegészítők leírása.
//  Az árak és a tulajdonjog a SZERVEREN dőlnek el (030_avatar3d.sql);
//  itt csak a megjelenítéshez kellő szöveg és ikon van.
// =====================================================================
export const DEFAULT_AV = { gender: 'm', skin: '#e2ad8a', hair: 'short', hairColor: '#6b4a2f', facial: 'none',
  hat: null, face: null, neck: null, back: null, hand: null, feet: null, aura: null, pet: null, look: null };

export const SKINS = ['#f6d3bd', '#eec1a1', '#e2ad8a', '#d29a74', '#b97b55', '#9a6040', '#7a4a30', '#553222'];
export const HAIR_COLORS = ['#1c1a1a', '#3b2a20', '#6b4a2f', '#8a5a34', '#c99a5b', '#e2c27a', '#b5512b', '#9a9a9f', '#f2f2f2', '#ff5fb7', '#4f7cff', '#35e0a1'];
export const HAIRS = [['short', 'Oldalválaszték'], ['buzz', 'Gépi'], ['long', 'Hosszú'], ['bun', 'Konty'], ['bald', 'Kopasz']];
export const FACIALS = [['none', 'Nincs'], ['beard', 'Szakáll']];

export const SLOTS = [
  ['hat', 'Fejfedő', '👑'], ['face', 'Arc', '🕶️'], ['neck', 'Nyak', '📿'], ['back', 'Hát', '🪽'],
  ['hand', 'Kézben', '⚔️'], ['feet', 'Láb', '🚀'], ['aura', 'Aura', '🔥'], ['pet', 'Kísérő', '🦆'], ['look', 'Különleges', '🖋️']];

// leírás + extra képesség a csarnokban (perk)
export const ITEMS = {
  'hat:neonears': { icon: '🐱', desc: 'Rózsaszínen izzó cicafülek. A sötétben is látszanak.' },
  'hat:tophat': { icon: '🎩', desc: 'Lazán félrebillentve, rubinszalaggal. A gyár bárója.' },
  'hat:viking': { icon: '🪖', desc: 'Elefántcsont szarvakkal. Valhalla a 91-es sor mögött kezdődik.' },
  'hat:horns': { icon: '😈', desc: 'Vörösen parázsló szarvak. Mindenki tudni fogja, ki húzta ki a kábelt.' },
  'hat:crown': { icon: '👑', desc: 'Színarany, rubinnal, zafírral és smaragddal. Uralkodj a csarnokon.' },
  'hat:halo': { icon: '😇', desc: 'Lebegő, ragyogó glória. Fényt vet a fejed fölé.' },
  'face:shades': { icon: '🕶️', desc: 'Aranykeretes, tükrös. A minőségellenőr sem lát a szemedbe.' },
  'face:visor': { icon: '🥽', desc: 'Neonkék kiborg vizor. AOI-vizsgálat szemmel.' },
  'face:mask': { icon: '🎭', desc: 'Arany álarc rubinokkal. Titokzatos milliárdos-hangulat.' },
  'neck:chain': { icon: '📿', desc: 'Vastag aranylánc rubin $ medállal.' },
  'back:katana': { icon: '🗡️', desc: 'Szamurájkard a hátadon, ferdén átvetve.' },
  'back:cape': { icon: '🦸', desc: 'Bíbor bársonypalást aranyszegéllyel. Futás közben lobog.', perk: 'Lobogó palást' },
  'back:jetpack': { icon: '🚀', desc: 'Két tartályos rakétahátizsák lángcsóvával.', perk: 'Space nyomva tartva: repülés' },
  'back:wings_angel': { icon: '🪽', desc: 'Hatalmas fehér tollszárnyak, csapkodnak a levegőben.', perk: 'Space a levegőben: siklás' },
  'back:wings_dragon': { icon: '🐉', desc: 'Lila hártyás sárkányszárnyak csontvázzal.', perk: 'Space a levegőben: siklás + dupla ugrás' },
  'hand:iron': { icon: '🔫', desc: 'Színarany pákapisztoly, a végén izzó heggyel.' },
  'hand:saber': { icon: '🗡️', desc: 'Vörösen izzó, zümmögő lézerkard.' },
  'feet:rocket': { icon: '👢', desc: 'Krómozott rakétacsizma neon csíkkal.', perk: 'Dupla ugrás' },
  'aura:sparkle': { icon: '✨', desc: 'Körülötted csillogó szikrák lebegnek.' },
  'aura:fire': { icon: '🔥', desc: 'Lángok csapnak fel körülötted.' },
  'aura:lightning': { icon: '⚡', desc: 'Villámok cikáznak a tested körül.' },
  'aura:money': { icon: '💸', desc: 'Folyamatosan hullik rólad a pénz és az arany. A legdrágább kiegészítő.' },
  'pet:duck': { icon: '🦆', desc: 'Lebegő gumikacsa, mindenhova követ.' },
  'pet:drone': { icon: '🛸', desc: 'Neon rotoros forrasztó drón, körülötted kering.' },
  'look:owner': { icon: '⌚', desc: 'Arany karóra a csuklón. Csak az oldal tulajdonosáé.' },
};

export const RARITY = { common: 'Gyakori', rare: 'Ritka', epic: 'Epikus', legendary: 'Legendás', mythic: 'Mitikus' };
export const EMOTES = [['dance', '🕺', 'Tánc', '1'], ['yes', '👍', 'Igen', '2'], ['no', '🙅', 'Nem', '3'], ['arms', '💪', 'Karba tett kéz', '4'],
  ['talk', '🗣️', 'Magyarázás', '5'], ['punch', '👊', 'Ütés', '6'], ['sit', '🪑', 'Leülés', '7']];

export function normAv(av) {
  const a = { ...DEFAULT_AV, ...(av || {}) };
  if (!['m', 'f'].includes(a.gender)) a.gender = 'm';
  // régi (2026.12.13 előtti) frizura- és szakállértékek az új modellekre
  a.hair = { spiky: 'short', curly: 'buzz', mohawk: 'buzz', pony: 'long', bob: 'long' }[a.hair] || a.hair;
  if (a.facial && a.facial !== 'none') a.facial = 'beard';
  return a;
}
export const fmt = n => Number(n || 0).toLocaleString('hu-HU');
