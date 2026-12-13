// =====================================================================
//  3D avatar — katalógus: ingyenes beállítások, kiegészítők leírása.
//  Az árak és a tulajdonjog a SZERVEREN dőlnek el (030_avatar3d.sql);
//  itt csak a megjelenítéshez kellő szöveg és ikon van.
// =====================================================================
import { WEAPON_ITEMS, WEAPON_ICON } from './arsenal.js';

export const DEFAULT_AV = { gender: 'm', skin: '#e2ad8a', hair: 'short', hairColor: '#6b4a2f', facial: 'none',
  hat: null, face: null, neck: null, back: null, hand: null, feet: null, aura: null, pet: null, look: null };

export const SKINS = ['#f6d3bd', '#eec1a1', '#e2ad8a', '#d29a74', '#b97b55', '#9a6040', '#7a4a30', '#553222'];
export const HAIR_COLORS = ['#1c1a1a', '#3b2a20', '#6b4a2f', '#8a5a34', '#c99a5b', '#e2c27a', '#b5512b', '#9a9a9f', '#f2f2f2', '#ff5fb7', '#4f7cff', '#35e0a1'];
export const HAIRS = [['short', 'Oldalválaszték'], ['buzz', 'Gépi'], ['long', 'Hosszú'], ['bun', 'Konty'], ['bald', 'Kopasz']];
export const FACIALS = [['none', 'Nincs'], ['beard', 'Szakáll']];

export const SLOTS = [
  ['hat', 'Fejfedő', '👑'], ['face', 'Arc', '🕶️'], ['neck', 'Nyak', '📿'], ['back', 'Hát', '🪽'],
  ['hand', 'Kézben', '⚔️'], ['feet', 'Láb', '🚀'], ['aura', 'Aura', '🔥'], ['pet', 'Kísérő', '🦆'], ['emote', 'Emote', '👋'], ['dance', 'Tánc', '💃'], ['look', 'Különleges', '🖋️']];
// ezek nem viselhetők: ha megvan, használhatod a csarnokban (emote-kerék: B)
export const ACTION_SLOTS = ['emote', 'dance'];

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
  'back:cape': { icon: '🦸', desc: 'Bíbor bársonypalást aranyszegéllyel. Futás közben lobog.' },
  'back:jetpack': { icon: '🚀', desc: 'Két tartályos rakétahátizsák. Ugrásnál lángcsóvát lövell.' },
  'back:wings_angel': { icon: '🪽', desc: 'Hatalmas fehér tollszárnyak, csapkodnak a levegőben.' },
  'back:wings_dragon': { icon: '🐉', desc: 'Lila hártyás sárkányszárnyak csontvázzal.' },
  'hand:iron': { icon: '🔫', desc: 'Színarany pákapisztoly, a végén izzó heggyel.' },
  'hand:saber': { icon: '🗡️', desc: 'Vörösen izzó, zümmögő lézerkard.' },
  'feet:rocket': { icon: '👢', desc: 'Krómozott rakétacsizma neon csíkkal, ugrásnál lángol.' },
  'aura:sparkle': { icon: '✨', desc: 'Körülötted csillogó szikrák lebegnek.' },
  'aura:fire': { icon: '🔥', desc: 'Lángok csapnak fel körülötted.' },
  'aura:lightning': { icon: '⚡', desc: 'Villámok cikáznak a tested körül.' },
  'aura:money': { icon: '💸', desc: 'Folyamatosan hullik rólad a pénz és az arany. A legdrágább kiegészítő.' },
  'pet:duck': { icon: '🦆', desc: 'Lebegő gumikacsa, mindenhova követ.' },
  'pet:drone': { icon: '🛸', desc: 'Neon rotoros forrasztó drón, körülötted kering.' },
  'look:owner': { icon: '⌚', desc: 'Arany karóra a csuklón. Csak az oldal tulajdonosáé.' },
  // karácsonyi kizárólagos tárgyak — ajándékdobozból, Upgraderből, cserével
  'hat:elf': { icon: '🧝', desc: 'Zöld manósapka csilingelő aranycsengővel.', xmas: true },
  'neck:scarf': { icon: '🧣', desc: 'Piros-fehér csíkos kötött sál, két lelógó véggel.', xmas: true },
  'hat:santa': { icon: '🎅', desc: 'Bolyhos Mikulássapka, a végén pomponnal.', xmas: true },
  'hand:candycane': { icon: '🍭', desc: 'Óriás piros-fehér cukorbot a kezedben.', xmas: true },
  'hat:antlers': { icon: '🦌', desc: 'Rénszarvas-agancs és világító piros orr, mint Rudolfnak.', xmas: true },
  'back:giftsack': { icon: '🎁', desc: 'Ajándékokkal teli zsák a hátadon.', xmas: true },
  'pet:snowman': { icon: '⛄', desc: 'Kis hóember cilinderben, mindenhova elkísér.', xmas: true },
  'dance:jingle': { icon: '🔔', desc: 'Karácsonyi szökdelős tánc csengőrázással.', xmas: true },
  'aura:aurora': { icon: '🌌', desc: 'Hullámzó északi fény-függöny körülötted. A legritkább tárgy.', xmas: true },
  // új aurák
  'aura:snow': { icon: '❄️', desc: 'Saját kis hófelhő a fejed fölött, belőle szállingózik a hó.' },
  'aura:hearts': { icon: '💕', desc: 'Szívecskék lebegnek fel körülötted.' },
  'aura:galaxy': { icon: '🪐', desc: 'Csillaggyűrűk keringenek körülötted, mint egy kis galaxis.' },
  // emote-ok
  'emote:wave': { icon: '👋', desc: 'Lelkes integetés.' },
  'emote:clap': { icon: '👏', desc: 'Tapsolás — gratulálj a nagy nyerőknek!' },
  'emote:salute': { icon: '🫡', desc: 'Katonás tisztelgés.' },
  'emote:bow': { icon: '🙇', desc: 'Udvarias meghajlás.' },
  'emote:cheer': { icon: '🙌', desc: 'Ugrálós ujjongás, kezek a magasban.' },
  'emote:heart': { icon: '🫶', desc: 'Szív formálása a kezekkel.' },
  'emote:facepalm': { icon: '🤦', desc: 'Amikor a 91-es megint füstöl.' },
  // táncok
  'dance:bounce': { icon: '🎧', desc: 'Laza hip-hop ringatózás.' },
  'dance:disco': { icon: '🪩', desc: 'Hetvenes évekbeli diszkóláz, ujj az ég felé.' },
  'dance:robot': { icon: '🤖', desc: 'Szaggatott robottánc.' },
  'dance:floss': { icon: '🧵', desc: 'A híres floss — karlengetés a csípő előtt és mögött.' },
  'dance:jacks': { icon: '🤸', desc: 'Terpeszugrás, mint a tornaórán.' },
};

export const RARITY = { common: 'Gyakori', rare: 'Ritka', epic: 'Epikus', legendary: 'Legendás', mythic: 'Mitikus' };
// ingyenes mozdulatok (mindenkinek); a megvett emote-ok és táncok ezek mellé jönnek
// fegyver-skinek (032): kés, pisztoly, AWP — a csarnokban (aréna) használhatók
for (const w of WEAPON_ITEMS) ITEMS[w.id] = { icon: WEAPON_ICON[w.slot], desc: { knife: 'Kés-skin a csarnok arénájába. Belső nézetben a kezedben látszik, F: megvizsgálás.', pistol: 'Pisztoly-skin az arénába. Pontos, gyors, fejlövés ×4.', awp: 'Mesterlövész-puska skin. Jobb klikk: távcső, egy lövés = egy találat.' }[w.slot], weapon: w.slot };

export const EMOTES = [['dance', '🕺', 'Tánc', '1'], ['yes', '👍', 'Igen', '2'], ['no', '🙅', 'Nem', '3'], ['arms', '💪', 'Karba tett kéz', '4'],
  ['talk', '🗣️', 'Magyarázás', '5'], ['punch', '👊', 'Ütés', '6'], ['sit', '🪑', 'Leülés', '7']];
// a megvehető mozdulatok neve az emote-kerékhez
export const ACTION_NAMES = { 'emote:wave': 'Integetés', 'emote:clap': 'Taps', 'emote:salute': 'Tisztelgés', 'emote:bow': 'Meghajlás', 'emote:cheer': 'Ujjongás',
  'emote:heart': 'Szív a kézzel', 'emote:facepalm': 'Facepalm', 'dance:bounce': 'Hip-hop', 'dance:disco': 'Diszkó', 'dance:robot': 'Robot', 'dance:floss': 'Floss',
  'dance:jacks': 'Terpeszugrás', 'dance:jingle': 'Csengő-tánc' };
export const RARITY_COLOR = { common: '#b8c4d6', rare: '#4fa3ff', epic: '#b067ff', legendary: '#ffb02e', mythic: '#ff4f8b' };

export function normAv(av) {
  const a = { ...DEFAULT_AV, ...(av || {}) };
  if (!['m', 'f'].includes(a.gender)) a.gender = 'm';
  // régi (2026.12.13 előtti) frizura- és szakállértékek az új modellekre
  a.hair = { spiky: 'short', curly: 'buzz', mohawk: 'buzz', pony: 'long', bob: 'long' }[a.hair] || a.hair;
  if (a.facial && a.facial !== 'none') a.facial = 'beard';
  return a;
}
export const fmt = n => Number(n || 0).toLocaleString('hu-HU');
