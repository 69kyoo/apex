// =====================================================================
//  Kozmetika — coinért vehető profil-kinézetek (011_cosmetics.sql)
//  Az árakat és azt, hogy kinek mi van meg, az adatbázis dönti el;
//  itt csak a megjelenés és a feliratok vannak.
// =====================================================================
import { levelChip, isOwner } from './levels.js';
export { isOwner };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const SLOTS = {
  name: { label: 'Animált név', icon: '✍️', hint: 'A neved a chatben, a profilkártyán és a taglistában.' },
  frame: { label: 'Avatar-keret', icon: '⭕', hint: 'Keret és effekt a profilképed körül.' },
  banner: { label: 'Profilháttér', icon: '🌌', hint: 'Animált háttér a profilkártyád tetején.' },
  badge: { label: 'Jelvény', icon: '🏅', hint: 'Kis jelvény a neved mellett.' },
  bubble: { label: 'Üzenet-stílus', icon: '💬', hint: 'Így néznek ki a chatüzeneteid.' },
};
export const RARITY = {
  common: { label: 'Gyakori', color: '#8a98a0' },
  rare: { label: 'Ritka', color: '#3b82f6' },
  epic: { label: 'Epikus', color: '#a855f7' },
  legendary: { label: 'Legendás', color: '#f59e0b' },
  mythic: { label: 'Mitikus', color: '#ef4444' },
};

export const ITEMS = {
  name_neon: ['Neon', 'Lüktető neonfény a saját színedben.'],
  name_rainbow: ['Szivárvány', 'Folyamatosan körbefutó szivárványszínek.'],
  name_ice: ['Jégcsap', 'Fagyos kék csillogás, átfutó jégfénnyel.'],
  name_gold: ['Aranyfüst', 'Csillogó arany, végigsöprő fénycsíkkal.'],
  name_toxic: ['Radioaktív', 'Mérgező zöld, ami vibrál és izzik.'],
  name_wave: ['Hullámzó', 'A betűk egyenként hullámoznak.'],
  name_fire: ['Lángoló', 'Lobogó tűz a betűkben.'],
  name_matrix: ['Mátrix', 'Zöld kódfény, ami néha megremeg.'],
  name_glitch: ['Glitch', 'RGB-csúszás és rángatózó képhiba.'],
  name_galaxy: ['Galaxis', 'Kavargó csillagköd a betűkben.'],
  name_holo: ['Hologram', 'Irizáló hologram, pásztázó fénycsíkkal.'],
  name_royal: ['Királyi', 'Aranybetűk, körülöttük szikrázó csillagok.'],

  frame_copper: ['Rézgyűrű', 'Fényes rézkeret, mint egy friss forrpont.'],
  frame_neon: ['Neongyűrű', 'Lüktető neonkeret a saját színedben.'],
  frame_rainbow: ['Szivárványörvény', 'Körbe-körbe forgó szivárványkeret.'],
  frame_fire: ['Tűzaura', 'Lobogó lángkoszorú a fejed körül.'],
  frame_electric: ['Villámkör', 'Pörgő elektromos ív, villanásokkal.'],
  frame_orbit: ['Bolygópálya', 'Két kis hold kering körülötted.'],
  frame_galaxy: ['Galaxisgyűrű', 'Forgó csillagköd-keret ragyogással.'],
  frame_halo: ['Glória', 'Aranyló glória lebeg a fejed felett.'],
  frame_crown: ['Korona', 'Lebegő korona és aranykeret.'],
  frame_dragon: ['Sárkány', 'Körülötted keringő sárkány, tűzgyűrűben.'],

  banner_sunset: ['Naplemente', 'Lassan hullámzó esti színek.'],
  banner_aurora: ['Sarki fény', 'Táncoló zöld-lila fényfüggöny.'],
  banner_ocean: ['Óceán', 'Egymás után gördülő hullámok.'],
  banner_circuit: ['NYÁK-pálya', 'Áramimpulzusok futnak a vezetősávokon.'],
  banner_stars: ['Csillagos ég', 'Pislákoló csillagok a sötétben.'],
  banner_synth: ['Synthwave', 'Retró napkorong és száguldó neonrács.'],
  banner_lava: ['Lávalámpa', 'Lomhán úszó izzó buborékok.'],
  banner_matrix: ['Kódeső', 'Zuhogó zöld karakterek.'],
  banner_nebula: ['Köd', 'Lassan forgó színes csillagköd.'],
  banner_gold: ['Aranyláz', 'Csillogó aranypor és fénysugarak.'],

  badge_duck: ['Gumikacsa', 'A troll bolt tiszteletbeli kabalája.', '🦆'],
  badge_target: ['Telitalálat', 'Mindig a lényegre.', '🎯'],
  badge_fire: ['Tűzoltó', 'Ahol baj van, ott vagy.', '🔥'],
  badge_bolt: ['Villám', 'Gyorsabb mindenkinél.', '⚡'],
  badge_alien: ['Űrlény', 'Nem e világról való.', '👾'],
  badge_clover: ['Szerencse', 'Négylevelű lóhere.', '🍀'],
  badge_moon: ['Éjjeli bagoly', 'Éjszakás műszak királya.', '🌙'],
  badge_brain: ['Agytröszt', 'Mindenre van ötlete.', '🧠'],
  badge_skull: ['Koponya', 'Félelmetes.', '💀'],
  badge_ghost: ['Szellem', 'Itt van, aztán eltűnik.', '👻'],
  badge_rocket: ['Rakéta', 'Csak felfelé.', '🚀'],
  badge_rainbow: ['Szivárvány', 'Színt visz a napba.', '🌈'],
  badge_unicorn: ['Egyszarvú', 'Ritka, mint a hibátlan panel.', '🦄'],
  badge_diamond: ['Gyémánt', 'Csillogó, megtörhetetlen.', '💎'],
  badge_dragon: ['Sárkány', 'Lángot okád.', '🐉'],
  badge_trophy: ['Bajnok', 'Ragyogó trófea.', '🏆'],
  badge_star: ['Szupersztár', 'Fénylő, forgó csillag.', '🌟'],

  bubble_glow: ['Ragyogás', 'Üzeneteid a saját színedben derengenek.'],
  bubble_frost: ['Dér', 'Jeges, csillogó üzenetbuborék.'],
  bubble_gold: ['Arany', 'Aranyló keret végigfutó fénnyel.'],
  bubble_fire: ['Parázs', 'Izzó, pislákoló szél.'],
  bubble_rainbow: ['Szivárványkeret', 'Körbefutó szivárványszegély.'],
  bubble_cosmic: ['Kozmosz', 'Csillagköd az üzeneteid mögött.'],
};
export const itemName = id => ITEMS[id]?.[0] || id;
export const itemDesc = id => ITEMS[id]?.[1] || '';
export const itemEmoji = id => ITEMS[id]?.[2] || '';

// ---------------------------------------------------------------- megjelenítés
const cx = (p, slot) => { const id = p?.['cx_' + slot]; return id && ITEMS[id] ? id : null; };

// név effekttel (a szöveg már nem escape-elt)
export function nameHtml(p, text) {
  const id = cx(p, 'name'), t = esc(text);
  if (isOwner(p)) return `<span class="nfx name_owner" data-t="${t}">${t}</span>`;
  if (!id) return t;
  const inner = id === 'name_wave' ? Array.from(String(text)).map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('') : t;
  return `<span class="nfx ${id}" data-t="${t}" style="--uc:${esc(p.color || '#3a9d5d')}">${inner}</span>`;
}
export function badgeHtml(p, rarity) {
  const id = cx(p, 'badge'); if (!id) return '';
  return `<span class="bfx ${id} ${rarity ? 'r-' + rarity : ''}" title="${esc(itemName(id))}">${itemEmoji(id)}</span>`;
}
export const frameCls = p => (isOwner(p) ? ' own-frame' : cx(p, 'frame') ? ` frm ${cx(p, 'frame')}` : '');
export const bannerCls = p => (cx(p, 'banner') ? ` bnr ${cx(p, 'banner')}` : '');
export const bubbleCls = p => (isOwner(p) ? ' own-bbl' : cx(p, 'bubble') ? ` bbl ${cx(p, 'bubble')}` : '');

// jelvény ritkasága animációhoz (a bolt betöltése nélkül is)
const BADGE_RARITY = { badge_ghost: 'rare', badge_rocket: 'rare', badge_rainbow: 'rare', badge_unicorn: 'rare', badge_diamond: 'epic', badge_dragon: 'epic', badge_trophy: 'legendary', badge_star: 'mythic' };
export const ownerChip = p => (isOwner(p) ? '<span class="own-chip" title="Az oldal tulajdonosa"><i>👑</i>Tulajdonos</span>' : '');
export const badgeOf = p => ownerChip(p) + levelChip(p) + badgeHtml(p, BADGE_RARITY[cx(p, 'badge')] || 'common');
// a tulajdonos profilkártyájának extrái: szalag és csillogó szikrák
export const ownerCardHtml = p => (isOwner(p) ? `<div class="own-rib"><span>👑 Az Apex tulajdonosa</span></div><div class="own-sparks" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>` : '');

// =====================================================================
//  BOLT
// =====================================================================
// ctx: { api, me, modal, toast, chime, avatarHtml, cardHtml, huError, onChange }
export async function openShop(ctx, startSlot = 'name') {
  const { api, me, modal, toast, chime, avatarHtml, cardHtml, huError } = ctx;
  modal(`<h2>✨ Kozmetika bolt</h2><p class="lead">Betöltés…</p>`);
  $box().classList.add('wide', 'shop-wide');
  let shop;
  try { shop = await api.cosm.shop(); }
  catch (err) { modal(`<h2>✨ Kozmetika bolt</h2><p class="lead">${esc(huError(err))}</p>`); return; }

  let slot = startSlot, tryOn = null, confirmId = null;
  const owned = () => new Set(shop.owned);
  const has = id => shop.admin || owned().has(id);
  const fmt = n => Math.floor(n).toLocaleString('hu-HU');
  const items = s => shop.items.filter(i => i.slot === s && ITEMS[i.id]);
  const look = () => {
    const p = { ...me };
    for (const k of Object.keys(SLOTS)) p['cx_' + k] = shop.equipped[k] || null;
    if (tryOn) p['cx_' + tryOn.slot] = tryOn.id;
    return p;
  };

  function preview(it) {
    const p = { ...me, cx_name: null, cx_frame: null, cx_banner: null, cx_badge: null, cx_bubble: null, ['cx_' + it.slot]: it.id };
    const n = me.display_name || me.username;
    if (it.slot === 'name') return `<div class="sh-pv pv-name">${nameHtml(p, n)}</div>`;
    if (it.slot === 'frame') return `<div class="sh-pv pv-frame">${avatarHtml({ ...p, id: null }, 'av-m')}</div>`;
    if (it.slot === 'banner') return `<div class="sh-pv pv-banner${bannerCls(p)}"></div>`;
    if (it.slot === 'badge') return `<div class="sh-pv pv-badge"><span class="bfx ${it.id} r-${it.rarity}">${itemEmoji(it.id)}</span></div>`;
    return `<div class="sh-pv pv-bubble"><div class="msg${bubbleCls(p)}" style="--uc:${esc(me.color || '#3a9d5d')}"><div class="mb"><span class="bubble">Sziasztok, kész a panel! ✅</span></div></div></div>`;
  }

  function render() {
    const eq = shop.equipped[slot];
    const nOwned = shop.admin ? shop.items.length : shop.owned.length;
    $('#modalBody').innerHTML = `
      <div class="sh-head">
        <div><h2>✨ Kozmetika bolt</h2>
          <p class="lead">Egyedi, animált kinézetek coinért. Amit megveszel, örökre a tiéd, és bármikor felveheted vagy leveheted.
          ${shop.admin ? '<b class="sh-admin">👑 Adminisztrátorként minden ingyen a tiéd.</b>' : ''}</p></div>
        <div class="sh-wallet"><i class="cz-coin"></i><b id="shBal">${fmt(shop.balance)}</b><a href="casino.html">Coin szerzése →</a></div>
      </div>
      <div class="sh-main">
        <div class="sh-left">
          <div class="sh-tabs" role="tablist">${Object.entries(SLOTS).map(([k, s]) => `<button role="tab" data-slot="${k}" aria-selected="${k === slot}">${s.icon} ${s.label}</button>`).join('')}</div>
          <p class="sh-hint">${SLOTS[slot].hint} ${eq ? `Most rajtad: <b>${esc(itemName(eq))}</b> · <button class="sh-link" data-unequip>Levétel</button>` : 'Most nincs rajtad semmi ebből.'}</p>
          <div class="sh-grid">${items(slot).map(it => {
            const mine = has(it.id), on = eq === it.id, r = RARITY[it.rarity];
            return `<div class="sh-item r-${it.rarity} ${on ? 'on' : ''} ${tryOn?.id === it.id ? 'trying' : ''}" data-id="${it.id}" style="--rc:${r.color}">
              ${preview(it)}
              <div class="sh-txt"><b>${esc(itemName(it.id))}</b><span class="sh-r">${r.label}</span><small>${esc(itemDesc(it.id))}</small></div>
              <div class="sh-btns">
                <button class="sh-try" data-try="${it.id}" title="Felpróbálás az előnézetben">👁</button>
                ${on ? '<button class="sh-act ghost" data-unequip>Levétel</button>'
                  : mine ? `<button class="sh-act eq" data-equip="${it.id}">Felveszem</button>`
                  : `<button class="sh-act buy ${confirmId === it.id ? 'sure' : ''}" data-buy="${it.id}" ${shop.balance < it.price ? 'disabled' : ''}>${confirmId === it.id ? `Biztos? ${fmt(it.price)}` : `<i class="cz-coin"></i>${fmt(it.price)}`}</button>`}
              </div></div>`;
          }).join('')}</div>
        </div>
        <aside class="sh-right">
          <small>Így látnak a többiek${tryOn ? ` <em>(felpróbálva: ${esc(itemName(tryOn.id))})</em>` : ''}</small>
          <div class="pcard static">${cardHtml(look(), { preview: true })}</div>
          <div class="sh-chat"><div class="msg${bubbleCls(look())}" style="--uc:${esc(me.color || '#3a9d5d')}">${avatarHtml({ ...look(), id: null })}<div class="mh"><b>${nameHtml(look(), me.display_name || me.username)}</b>${badgeOf(look())}</div><div class="mb"><span class="bubble">Na, hogy nézek ki? 😎</span></div></div></div>
          <p class="sh-count">${nOwned} / ${shop.items.length} kinézet a tiéd</p>
        </aside>
      </div>`;
  }

  async function act(fn) {
    try { await fn(); } catch (err) { toast(huError(err), 3500, 'err'); }
    render();
  }

  $('#modalBody').onclick = e => {
    const t = e.target.closest('[data-slot],[data-try],[data-buy],[data-equip],[data-unequip]');
    if (!t) return;
    if (t.dataset.slot) { slot = t.dataset.slot; tryOn = null; confirmId = null; return render(); }
    if (t.dataset.try) { const it = shop.items.find(i => i.id === t.dataset.try); tryOn = tryOn?.id === it.id ? null : it; return render(); }
    if (t.dataset.buy) {
      const it = shop.items.find(i => i.id === t.dataset.buy);
      if (confirmId !== it.id) { confirmId = it.id; return render(); }
      confirmId = null;
      return act(async () => {
        const r = await api.cosm.buy(it.id);
        shop.balance = r.balance; shop.owned.push(it.id);
        await api.cosm.equip(it.slot, it.id); shop.equipped[it.slot] = it.id; tryOn = null;
        toast(`✨ <b>${esc(itemName(it.id))}</b> a tiéd, és már rajtad is van!`); chime([523, 659, 784, 1046]);
        ctx.onChange?.(shop.equipped);
      });
    }
    if (t.dataset.equip) {
      const it = shop.items.find(i => i.id === t.dataset.equip);
      return act(async () => { await api.cosm.equip(it.slot, it.id); shop.equipped[it.slot] = it.id; tryOn = null; chime([659, 988]); ctx.onChange?.(shop.equipped); });
    }
    if ('unequip' in t.dataset) return act(async () => { await api.cosm.equip(slot, null); shop.equipped[slot] = null; ctx.onChange?.(shop.equipped); });
  };
  render();
}
const $ = s => document.querySelector(s);
const $box = () => $('#modal .modal-box');
