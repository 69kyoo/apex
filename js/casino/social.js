// =====================================================================
//  KASZINÓ · KÖZÖSSÉG — profilkártya, kozmetika (avatar) bolt, troll bolt.
//  Ugyanazokat az adatbázis-függvényeket használja, mint a chat oldal.
// =====================================================================
import { api, huError } from '../backend.js';
import { $, esc, toast, sfx, setBalance } from './core.js';
import { nameHtml, badgeOf, frameCls, bannerCls, openShop, ownerCardHtml, isOwner } from '../cosmetics.js';
import { cardTierCls, cardTierStyle, cardLevelHtml } from '../levels.js';
import { EFFECTS } from '../troll.js';
import { cropImage } from '../cropper.js';
import { miiInner, openMiiStudio } from '../mii.js';
import { profileStats, openCompare } from '../stats.js';
import { openSettings } from './settings.js';

export const dname = p => p?.display_name || p?.username || 'Törölt felhasználó';
const initials = n => (String(n || '').match(/[\p{L}\p{N}]+/gu) || ['?']).map(w => Array.from(w)[0]).slice(0, 2).join('').toUpperCase();
const coin = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');

// avatar a saját keretével (kozmetika)
export function avatarHtml(p, cls = 'av') {
  const n = dname(p), fx = frameCls(p), uc = `--uc:${esc(p?.color || '#7c5cff')}`;
  const mi = miiInner(p);   // Mini-én figura, ha profilképként be van kapcsolva (026)
  if (mi) return `<span class="${cls} has-mii${fx}" style="${uc}" title="${esc(n)}">${mi}</span>`;
  if (p?.avatar_url) return `<span class="${cls} has-img${fx}" style="${uc}" title="${esc(n)}"><img src="${esc(p.avatar_url)}" alt="" loading="lazy" decoding="async"></span>`;
  return `<span class="${cls}${fx}" style="background:${esc(p?.color || '#7c5cff')};${uc}" title="${esc(n)}">${esc(initials(n))}</span>`;
}

let ctx = null;            // { me, openPay, openDm, getOnline }
let usersP = null;
const cache = new Map();
export const allUsers = () => (usersP ??= api.users().then(l => { l.forEach(u => cache.set(u.id, u)); return l; }).catch(() => []));
export async function profileOf(id) {
  if (!id) return null;
  if (id === ctx?.me.id) return ctx.me;
  if (cache.has(id)) return cache.get(id);
  const p = await api.profile(id).catch(() => null);
  if (p) cache.set(id, p);
  return p;
}
async function byName(username) { return (await allUsers()).find(u => u.username === username) || null; }

// ---------------------------------------------------------------- modális ablak (a kozmetika bolt is ezt várja: #modal, .modal-box, #modalBody)
function shell() {
  let m = document.getElementById('modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'modal'; m.className = 'modal cz-sheet'; m.setAttribute('role', 'dialog');
    m.innerHTML = '<div class="modal-box"><button class="x" type="button" aria-label="Bezárás">×</button><div id="modalBody"></div></div>';
    m.addEventListener('click', e => { if (e.target === m || e.target.closest('.x')) closeSheet(); });
    document.body.append(m);
  }
  return m;
}
function closeSheet() { const m = document.getElementById('modal'); if (m) { m.classList.add('out'); setTimeout(() => m.remove(), 220); } }
addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('modal')) closeSheet(); });
function sheet(html) {
  const m = shell();
  m.querySelector('.modal-box').classList.remove('wide', 'shop-wide', 'pe-wide');
  $('#modalBody').innerHTML = html;
  return m;
}
const chime = () => sfx.win?.();
const toastAdapter = (html, a, b) => toast(html, typeof a === 'string' ? a : (b || ''), typeof a === 'number' ? a : 3200);

// =====================================================================
//  PROFILKÁRTYA
// =====================================================================
const pcard = Object.assign(document.createElement('div'), { className: 'pcard', hidden: true });
document.body.append(pcard);
export function hideCard() { pcard.hidden = true; }

export function cardHtml(p, { preview = false } = {}) {
  const banner = p.banner_color || p.color || '#7c5cff';
  const since = p.created_at ? new Date(p.created_at).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const self = p.id === ctx?.me.id;
  const on = (ctx?.getOnline?.() || []).find(x => x.id === p.id);
  return `<div class="pc-banner${bannerCls(p)}" style="background:linear-gradient(135deg, ${esc(banner)}, ${esc(p.color || banner)})"></div>
${ownerCardHtml(p)}
    <div class="pc-body">
      ${avatarHtml(p, 'pc-av')}
      ${on && !preview ? `<span class="pc-on ${on.where === 'casino' ? 'cas' : ''}">${on.where === 'casino' ? `🎰 ${esc(on.game || 'Kaszinóban')}` : '● Online'}</span>` : ''}
      <div class="pc-name">${nameHtml(p, dname(p))}${badgeOf(p)}${p.rank >= 9 && !isOwner(p) ? ' <span title="Adminisztrátor">👑</span>' : ''}</div>
      <div class="pc-handle">@${esc(p.username)}</div>
      <div class="pc-tags">${p.role_label ? `<span class="badge" style="background:${esc(p.role_color || '#555')}">${esc(p.role_label)}</span>` : ''}${p.title ? `<span class="title-chip">${esc(p.title)}</span>` : ''}</div>
      ${p.status_emoji || p.status_text ? `<div class="pc-status">${esc(p.status_emoji || '💬')} ${esc(p.status_text || '')}</div>` : ''}
      ${p.bio ? `<div class="pc-sec"><h5>Bemutatkozás</h5><p>${esc(p.bio).replace(/\n/g, '<br>')}</p></div>` : ''}
      ${cardLevelHtml(p, self && !preview)}
      ${preview ? '' : `<div class="pc-stats" data-pst="${esc(p.id)}"></div>`}
      ${since ? `<div class="pc-sec"><h5>Apex tag</h5><p>${since} óta</p></div>` : ''}
      ${preview ? '' : `<div class="pc-act">${self
        ? '<button data-pc="edit" class="pri">✏️ Profilom</button><button data-pc="mini" title="Mini-én stúdió">🧑‍🎨</button><button data-pc="shop" title="Avatar bolt">✨</button>'
        : '<button data-pc="dm" class="pri">💬 Üzenet</button><button data-pc="pay" title="Coin küldése">🪙</button><button data-pc="troll" title="Trollkodás coinért">😈</button>'}</div>`}
    </div>`;
}

export async function showCard(id, anchor) {
  const p = await profileOf(id);
  if (!p) return toast('Ez a felhasználó már nem létezik.', 'err');
  pcard.innerHTML = cardHtml(p);
  pcard.className = 'pcard' + cardTierCls(p); pcard.style.cssText = cardTierStyle(p);
  pcard.dataset.uid = id;
  // valódi statisztika: aktivitás, legnagyobb nyerés, egyenleg (025: profile_extra)
  pcard.querySelector('[data-pst]')?.append(profileStats(api, id, { onCompare: id === ctx.me.id ? null : uid => { hideCard(); openCompare({ api, me: ctx.me, target: uid, toast, skin: 'casino' }); } }));
  pcard.hidden = false;
  pcard.classList.remove('in'); void pcard.offsetWidth; pcard.classList.add('in');
  const r = anchor.getBoundingClientRect(), w = pcard.offsetWidth, h = pcard.offsetHeight;
  let left = r.right + 12; if (left + w > innerWidth - 8) left = Math.max(8, r.left - w - 12);
  if (innerWidth < 560) left = (innerWidth - w) / 2;
  pcard.style.left = left + 'px';
  pcard.style.top = Math.max(8, Math.min(r.top - 20, innerHeight - h - 8)) + 'px';
}
pcard.addEventListener('click', e => {
  const a = e.target.closest('[data-pc]')?.dataset.pc; if (!a) return;
  const id = pcard.dataset.uid;
  hideCard();
  if (a === 'shop') openCosmShop();
  if (a === 'mini') openMini();
  if (a === 'edit') openProfileEditor();
  if (a === 'dm') ctx.openDm(id);
  if (a === 'pay') ctx.openPay(id);
  if (a === 'troll') openTrollShop(id);
});
// bárhol a kaszinóban: data-uid / data-uname elemre kattintva megnyílik a kártya
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-uid],[data-uname]');
  if (el && !el.closest('.pcard')) {
    e.preventDefault(); e.stopPropagation();
    const id = el.dataset.uid || (await byName(el.dataset.uname))?.id;
    if (id) showCard(id, el);
    return;
  }
  if (!e.target.closest('.pcard')) hideCard();
}, true);
addEventListener('scroll', hideCard, { passive: true });
addEventListener('keydown', e => { if (e.key === 'Escape') hideCard(); });

// =====================================================================
//  KOZMETIKA (AVATAR) BOLT
// =====================================================================
export function openCosmShop(slot) {
  hideCard();
  shell().classList.add('cz-shop');
  openShop({
    api, me: ctx.me, modal: sheet, toast: toastAdapter, chime, avatarHtml: (p, cls) => avatarHtml(p, cls), cardHtml, huError,
    onChange: async eq => {
      for (const [k, v] of Object.entries(eq)) ctx.me['cx_' + k] = v || null;
      api.forget(ctx.me.id);
      const bal = document.querySelector('#shBal')?.textContent;
      if (bal) setBalance(Number(bal.replace(/\D/g, '')));
      ctx.onProfile?.();
    },
  }, slot);
}

// =====================================================================
//  TROLL BOLT
// =====================================================================
export async function openTrollShop(targetId = null) {
  hideCard();
  const m = sheet('<h2>😈 Troll bolt</h2><p class="lead">Betöltés…</p>');
  m.classList.add('cz-shop');
  m.querySelector('.modal-box').classList.add('wide');
  let shop, users;
  try { [shop, users] = await Promise.all([api.troll.shop(), allUsers()]); }
  catch (err) { $('#modalBody').innerHTML = `<h2>😈 Troll bolt</h2><p class="lead">${esc(huError(err))}</p>`; return; }
  const me = ctx.me;
  const onIds = new Set((ctx.getOnline?.() || []).map(p => p.id));
  const others = users.filter(u => u.id !== me.id).sort((a, b) => onIds.has(b.id) - onIds.has(a.id) || dname(a).localeCompare(dname(b), 'hu'));
  let target = others.some(u => u.id === targetId) ? targetId : (others.find(u => onIds.has(u.id)) || others[0])?.id || null;
  const fxList = EFFECTS.filter(fx => shop.prices[fx.key]).sort((a, b) => shop.prices[a.key].price - shop.prices[b.key].price);
  const shielded = id => shop.shields?.[id] && new Date(shop.shields[id]) > new Date();
  const left = id => Math.max(1, Math.ceil((new Date(shop.shields[id]) - Date.now()) / 60e3));
  const priceTag = k => shop.admin ? '<span class="free">ingyen</span>' : `<i class="cz-coin"></i>${coin(shop.prices[k].price)}`;

  const draw = () => {
    const t = users.find(u => u.id === target);
    $('#modalBody').innerHTML = `<div class="ts-head"><h2>😈 Troll bolt</h2>
        <div class="ts-bal">${shop.admin ? '👑 Admin vagy: nálad minden <b>ingyenes</b>.' : `<i class="cz-coin"></i><b>${coin(shop.balance)}</b>`}</div></div>
      <p class="lead">Költsd a nyereményed arra, hogy valakinek „feldobd” a napját. A hatást a chat oldalon látja.</p>
      <div class="ts-tgt">
        <label>🎯 Kit trollkodsz?
          <select id="tsTgt">${others.map(u => `<option value="${esc(u.id)}" ${u.id === target ? 'selected' : ''}>${onIds.has(u.id) ? '🟢 ' : ''}${esc(dname(u))}${u.display_name ? ` (@${esc(u.username)})` : ''}${shielded(u.id) ? ' 🛡️' : ''}</option>`).join('')}</select>
        </label>
        ${t ? `<div class="ts-who">${avatarHtml(t, 'av-s')}<span>${nameHtml(t, dname(t))}</span>${shielded(t.id) && !shop.admin ? `<em>🛡️ Pajzs még ${left(t.id)} percig</em>` : !onIds.has(t.id) ? '<em class="off">Most nincs online. Az egyszeri trollokat csak akkor látja, ha épp fent van.</em>' : ''}</div>` : ''}
      </div>
      <div class="ts-grid">${fxList.map((fx, i) => {
        const pr = shop.prices[fx.key], poor = !shop.admin && shop.balance < pr.price;
        return `<div class="ts-card ${poor ? 'poor' : ''}" data-k="${fx.key}" style="--d:${i * 35}ms">
          <div class="ts-ico">${fx.icon}</div><b>${esc(fx.name)}</b><p>${esc(fx.desc.replace(/ \d+ perc\.?$/, ''))}${pr.minutes ? ` <i>${pr.minutes} perc</i>` : ''}</p>
          ${fx.param?.options ? `<select data-p="${fx.param.name}">${fx.param.options.map(o => `<option>${o}</option>`).join('')}</select>` : ''}
          ${fx.param && !fx.param.options ? `<input data-p="${fx.param.name}" placeholder="${esc(fx.param.placeholder || '')}" maxlength="40">` : ''}
          <button class="ts-buy" type="button" ${poor ? 'disabled' : ''}>${priceTag(fx.key)}</button></div>`;
      }).join('')}</div>
      <h3 class="ts-h">🛡️ Magadnak</h3>
      <div class="ts-self">
        ${shop.prices.shield ? `<div class="ts-card self" data-k="shield"><div class="ts-ico">🛡️</div><b>Védőpajzs</b><p>${shop.prices.shield.minutes} percig senki nem trollkodhat téged (csak az admin).${shielded(me.id) ? ` <i>Most aktív még ${left(me.id)} percig, ez hozzáadódik.</i>` : ''}</p><button class="ts-buy" type="button" ${!shop.admin && shop.balance < shop.prices.shield.price ? 'disabled' : ''}>${priceTag('shield')}</button></div>` : ''}
        ${shop.prices.cleanse ? `<div class="ts-card self" data-k="cleanse"><div class="ts-ico">🧯</div><b>Tisztítás</b><p>Leveszi rólad az összes perces trollt (Comic Sans, UwU, kalóz…).</p><button class="ts-buy" type="button" ${!shop.admin && shop.balance < shop.prices.cleanse.price ? 'disabled' : ''}>${priceTag('cleanse')}</button></div>` : ''}
      </div>`;
    $('#tsTgt').onchange = e => { target = e.target.value; draw(); };
  };
  draw();

  let armed = null, armTimer;
  $('#modalBody').onclick = async e => {
    const btn = e.target.closest('.ts-buy'); if (!btn || btn.disabled) return;
    const card = btn.closest('.ts-card'), kind = card.dataset.k;
    const self = kind === 'shield' || kind === 'cleanse';
    if (!self && !target) return toast('Válassz célpontot.', 'err');
    // két lépés: első koppintás = „Biztos?”, második = vásárlás
    if (armed !== btn) {
      if (armed) { armed.innerHTML = armed.dataset.label; armed.classList.remove('armed'); }
      btn.dataset.label = btn.innerHTML; btn.innerHTML = 'Megveszem! ✔'; btn.classList.add('armed'); armed = btn;
      clearTimeout(armTimer); armTimer = setTimeout(() => { if (armed === btn) { btn.innerHTML = btn.dataset.label; btn.classList.remove('armed'); armed = null; } }, 3000);
      return;
    }
    armed = null; clearTimeout(armTimer);
    const payload = {};
    card.querySelectorAll('[data-p]').forEach(el => payload[el.dataset.p] = el.value.trim());
    btn.disabled = true; btn.innerHTML = '…';
    try {
      const r = await api.troll.buy(kind, self ? null : target, payload);
      shop.balance = r.balance; setBalance(r.balance);
      if (r.shield_until) shop.shields = { ...shop.shields, [me.id]: r.shield_until };
      const fx = EFFECTS.find(f => f.key === kind), t = users.find(u => u.id === target);
      const label = kind === 'shield' ? '🛡️ Védőpajzs bekapcsolva.' : kind === 'cleanse' ? '🧯 Megtisztultál. Minden perces troll lekerült rólad.' : `${fx.icon} <b>${esc(fx.name)}</b> elküldve neki: <b>${esc(dname(t))}</b>`;
      toast(label + (r.price ? ` (−${coin(r.price)} coin)` : ''), 'win', 3500); sfx.win?.();
      card.classList.add('sent'); setTimeout(draw, 650);
    } catch (err) { toast(esc(huError(err)), 'err', 4000); draw(); }
  };
}

// =====================================================================
//  SAJÁT PROFIL SZERKESZTÉSE (ugyanazok a mezők, mint az Apexben)
// =====================================================================
const STATUS_PICKS = [['🎰', 'Kaszinózom'], ['🍀', 'Szerencsés napom van'], ['☕', 'Kávészünet'], ['🔧', 'Javítok valamit'], ['🍔', 'Ebédelek'], ['🎧', 'Fókuszban'], ['😴', 'Fáradt vagyok'], ['🏠', 'Szabadnapos'], ['🔥', 'Tűzoltás']];
const BANNERS = ['#7c5cff', '#ff4fa3', '#ffc93c', '#3ef0c8', '#4fc3ff', '#ff8a3d', '#2f855a', '#be185d', '#c53030', '#1a202c'];
const COLORS = ['#7c5cff', '#ff4fa3', '#e0a100', '#16b894', '#2b8fd6', '#e8692a', '#2f855a', '#c53030', '#6b46c1', '#475569'];

export function openProfileEditor() {
  hideCard(); closeMeMenu();
  const me = ctx.me;
  const draft = {
    display_name: me.display_name || '', bio: me.bio || '', status_emoji: me.status_emoji || '', status_text: me.status_text || '',
    color: me.color || '#7c5cff', banner_color: me.banner_color || '', avatar_url: me.avatar_url || null,
  };
  let newAvatar = null, previewUrl = null, dirty = false;
  const view = () => ({ ...me, ...draft, display_name: draft.display_name.trim() || null, avatar_url: previewUrl || draft.avatar_url });
  const m = sheet(`<h2>✏️ Profilom</h2><p class="lead">Ezt látják rólad a többiek a kaszinóban és az Apex chatben is. Belépni továbbra is a <b>@${esc(me.username)}</b> névvel tudsz.</p>
    <div class="pe">
      <div class="pe-prev"><small>Így látnak a többiek</small><div class="pcard static" id="pePrev"></div></div>
      <form class="pe-form" id="peForm" autocomplete="off">
        <section class="pe-sec">
          <h4>Profilkép</h4>
          <div class="pe-av-row">
            <label class="pe-avbox" title="Új kép feltöltése"><span id="peAv"></span><i>📷</i><input type="file" id="peFile" accept="image/*" hidden></label>
            <div class="pe-av-btns">
              <label class="pe-btn">📷 Kép feltöltése<input type="file" id="peFile2" accept="image/*" hidden></label>
              <button type="button" class="pe-btn ghost" id="peRecrop" hidden>✂️ Újravágás</button>
              <button type="button" class="pe-btn ghost" id="peNoAv">🗑️ Kép eltávolítása</button>
              <small>Kiválasztás után körbevághatod. Max. 25 MB.</small>
            </div>
          </div>
        </section>
        <section class="pe-sec">
          <label class="pe-f"><span class="pe-l">Megjelenített név <small><span id="peDnN">0</span>/32</small></span>
            <input name="display_name" maxlength="32" placeholder="${esc(me.username)}" value="${esc(draft.display_name)}"></label>
        </section>
        <section class="pe-sec">
          <div class="pe-f"><span class="pe-l">Státusz <small>a neved mellett látszik</small></span>
            <div class="pe-status"><input name="status_emoji" maxlength="8" placeholder="💬" value="${esc(draft.status_emoji)}" class="pe-emo" aria-label="Státusz emoji"><input name="status_text" maxlength="60" placeholder="Mit csinálsz most?" value="${esc(draft.status_text)}" aria-label="Státusz szöveg"><button type="button" class="pe-x" id="peStX" title="Státusz törlése">✕</button></div>
            <div class="pe-picks">${STATUS_PICKS.map(([e, t]) => `<button type="button" data-st="${e}|${esc(t)}" title="${esc(t)}">${e}<span>${esc(t)}</span></button>`).join('')}</div>
          </div>
        </section>
        <section class="pe-sec">
          <label class="pe-f"><span class="pe-l">Bemutatkozás <small><span id="peBioN">0</span>/160</small></span>
            <textarea name="bio" maxlength="160" rows="3" placeholder="Pár szó magadról: melyik soron vagy, mi a kedvenc játékod…">${esc(draft.bio)}</textarea></label>
        </section>
        <section class="pe-sec">
          <div class="pe-f"><span class="pe-l">Saját szín <small>a neved és a profilképed színe</small></span>
            <div class="pe-sw" id="peCol">${COLORS.map(c => `<button type="button" data-col="${c}" style="background:${c}" aria-label="Szín ${c}"></button>`).join('')}<label class="pe-pick" title="Egyedi szín">🎨<input type="color" name="color" value="${esc(draft.color)}"></label></div>
          </div>
          <div class="pe-f"><span class="pe-l">Kártya háttérszíne</span>
            <div class="pe-sw">${BANNERS.map(c => `<button type="button" data-bn="${c}" style="background:${c}" aria-label="Háttér ${c}"></button>`).join('')}<button type="button" data-bn="" class="auto" title="Ugyanaz, mint a saját szín">A</button></div>
          </div>
        </section>
        <section class="pe-sec pe-cosm">
          <div><b>✨ Animált név, keret, háttér, jelvény</b><small>Ezeket az Avatar boltban veheted meg és veheted fel.</small></div>
          <button type="button" class="pe-btn" id="peShop">Avatar bolt →</button>
        </section>
        <div class="pe-foot"><span id="peMsg"></span><button type="button" class="pe-btn ghost" id="peCancel">Mégse</button><button type="submit" class="pe-save">💾 Mentés</button></div>
      </form>
    </div>`);
  m.querySelector('.modal-box').classList.add('pe-wide');
  const f = $('#peForm'), prev = $('#pePrev');
  const paint = () => {
    const v = view();
    $('#peAv').innerHTML = avatarHtml(v, 'pe-av');
    prev.innerHTML = cardHtml(v, { preview: true });
    prev.className = 'pcard static' + cardTierCls(v); prev.style.cssText = cardTierStyle(v);
    $('#peDnN').textContent = draft.display_name.length;
    $('#peBioN').textContent = draft.bio.length;
    $('#peNoAv').hidden = !(previewUrl || draft.avatar_url);
    f.querySelectorAll('[data-bn]').forEach(b => b.classList.toggle('on', b.dataset.bn === draft.banner_color));
    f.querySelectorAll('[data-col]').forEach(b => b.classList.toggle('on', b.dataset.col.toLowerCase() === draft.color.toLowerCase()));
    f.querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === `${draft.status_emoji}|${draft.status_text}`));
  };
  const bump = () => { prev.classList.remove('bump'); void prev.offsetWidth; prev.classList.add('bump'); };
  paint();
  f.addEventListener('input', e => { if (e.target.name && e.target.name in draft) { draft[e.target.name] = e.target.value; dirty = true; paint(); } });
  f.addEventListener('click', e => {
    const st = e.target.closest('[data-st]');
    if (st) { [draft.status_emoji, draft.status_text] = st.dataset.st.split('|'); f.status_emoji.value = draft.status_emoji; f.status_text.value = draft.status_text; dirty = true; paint(); bump(); }
    const bn = e.target.closest('[data-bn]'); if (bn) { draft.banner_color = bn.dataset.bn; dirty = true; paint(); bump(); }
    const col = e.target.closest('[data-col]'); if (col) { draft.color = col.dataset.col; f.color.value = col.dataset.col; dirty = true; paint(); bump(); }
  });
  $('#peStX').onclick = () => { draft.status_emoji = draft.status_text = ''; f.status_emoji.value = f.status_text.value = ''; dirty = true; paint(); };
  let lastFile = null;
  const cropFrom = async file => {
    try {
      const b = await cropImage(file, { theme: 'casino' }); if (!b) return;
      lastFile = file; newAvatar = b; $('#peRecrop').hidden = false;
      if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(newAvatar); dirty = true; paint(); bump();
      $('#peAv').animate([{ transform: 'scale(.6) rotate(-20deg)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.3)' });
    } catch (err) { toast(esc(huError(err)), 'err'); }
  };
  const onFile = e => { const file = e.target.files[0]; e.target.value = ''; if (file) cropFrom(file); };
  $('#peRecrop').onclick = () => lastFile && cropFrom(lastFile);
  $('#peFile').onchange = onFile; $('#peFile2').onchange = onFile;
  $('#peNoAv').onclick = () => { newAvatar = null; previewUrl = null; lastFile = null; $('#peRecrop').hidden = true; draft.avatar_url = null; dirty = true; paint(); bump(); };
  $('#peCancel').onclick = () => closeSheet();
  $('#peShop').onclick = () => {
    if (dirty && !confirm('A profilodon el nem mentett változtatások vannak. Átmész mentés nélkül az Avatar boltba?')) return;
    openCosmShop();
  };
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('.pe-save'), msg = $('#peMsg');
    btn.disabled = true; msg.textContent = 'Mentés…';
    try {
      const fields = {
        display_name: draft.display_name.trim() || null, bio: draft.bio.trim() || null,
        status_emoji: draft.status_emoji.trim() || null, status_text: draft.status_text.trim() || null,
        color: draft.color, banner_color: draft.banner_color || null, avatar_url: draft.avatar_url,
      };
      if (newAvatar) { msg.textContent = 'Kép feltöltése…'; fields.avatar_url = await api.uploadAvatar(newAvatar); }
      else if (!draft.avatar_url && me.avatar_url) await api.removeAvatar();
      await api.updateMe(fields);
      Object.assign(me, fields);
      api.forget(me.id); cache.delete(me.id); usersP = null;
      paintMe(); ctx.onProfile?.();
      closeSheet();
      toast('Profil elmentve. ✨', 'win'); sfx.win?.();
    } catch (err) { msg.textContent = huError(err); btn.disabled = false; }
  });
}

// ---------------------------------------------------------------- fejléc: saját profil gomb + menü (telefonon ez a fő menü)
let meBtn = null;
const meMenu = Object.assign(document.createElement('div'), { className: 'me-menu', hidden: true });
meMenu.setAttribute('role', 'menu');
document.body.append(meMenu);
function closeMeMenu() { if (!meMenu.hidden) { meMenu.hidden = true; meBtn?.setAttribute('aria-expanded', 'false'); } }
function paintMe() {
  if (!meBtn) return;
  const me = ctx.me;
  meBtn.innerHTML = `${avatarHtml(me, 'av-s')}<span class="me-n">${nameHtml(me, dname(me))}</span><i aria-hidden="true">▾</i>`;
}
function openMeMenu() {
  const me = ctx.me;
  meMenu.innerHTML = `<div class="mm-head">${avatarHtml(me, 'av-m')}<span><b>${nameHtml(me, dname(me))}</b><small>@${esc(me.username)}</small>${me.status_text || me.status_emoji ? `<em>${esc(me.status_emoji || '💬')} ${esc(me.status_text || '')}</em>` : ''}</span></div>
    <div class="mm-sec">Profil</div>
    <button role="menuitem" data-mm="edit"><i>✏️</i>Profilom szerkesztése</button>
    <button role="menuitem" data-mm="card"><i>🪪</i>Profilkártyám</button>
    ${document.querySelector('.top-right>.lv-pill:not([hidden])') ? `<button role="menuitem" data-mm="lv"><i>🏅</i>Szintek és rangok<span class="mm-lv">${esc(document.querySelector('.lv-pill-n b')?.textContent || '')}</span></button>` : ''}
    <button role="menuitem" data-mm="mini"><i>🧑‍🎨</i>Mini-én stúdió</button>
    <a role="menuitem" class="mm-in" href="avatar.html"><i>🧍</i>3D avatarom</a>
    <div class="mm-sec">Boltok és közösség</div>
    <button role="menuitem" data-mm="cosm"><i>✨</i>Avatar bolt</button>
    <button role="menuitem" data-mm="troll"><i>😈</i>Troll bolt</button>
    <button role="menuitem" data-mm="pay"><i>💸</i>Coin küldése valakinek</button>
    <button role="menuitem" data-mm="cmp"><i>⚔️</i>Összehasonlítás</button>
    <div class="mm-sec">Kinézet és beállítások</div>
    <button role="menuitem" data-mm="themes"><i>🎨</i>Téma-galéria</button>
    <button role="menuitem" data-mm="settings"><i>⚙</i>Beállítások</button>
    ${me.rank >= 9 ? '<a role="menuitem" class="mm-in" href="vault.html"><i>🛡️</i>Admin Vault</a>' : ''}
    <a role="menuitem" href="app.html"><i>←</i>Vissza az Apexbe</a>`;
  meMenu.hidden = false; meBtn.setAttribute('aria-expanded', 'true');
  const r = meBtn.getBoundingClientRect();
  meMenu.style.top = (r.bottom + 8) + 'px';
  meMenu.style.right = Math.max(8, innerWidth - r.right) + 'px';
  meMenu.classList.remove('in'); void meMenu.offsetWidth; meMenu.classList.add('in');
}
meMenu.addEventListener('click', e => {
  const a = e.target.closest('[data-mm]')?.dataset.mm; if (!a) return;
  closeMeMenu();
  if (a === 'edit') openProfileEditor();
  if (a === 'card') showCard(ctx.me.id, meBtn);
  if (a === 'lv') document.querySelector('.top-right>.lv-pill')?.click();
  if (a === 'cosm') openCosmShop();
  if (a === 'troll') openTrollShop();
  if (a === 'mini') openMini();
  if (a === 'cmp') openCompare({ api, me: ctx.me, toast, skin: 'casino' });
  if (a === 'settings') openSettings();
  if (a === 'pay') document.getElementById('payBtn')?.click();
  if (a === 'themes') import('./themegallery.js').then(m => m.openThemeGallery());
});
document.addEventListener('click', e => { if (!e.target.closest('.me-menu,#meBtn')) closeMeMenu(); });
addEventListener('keydown', e => { if (e.key === 'Escape') closeMeMenu(); });
addEventListener('resize', closeMeMenu);

// =====================================================================
//  MINI-ÉN STÚDIÓ (026)
// =====================================================================
export function openMini() {
  hideCard(); closeMeMenu();
  openMiiStudio({ api, me: ctx.me, toast: (h, k) => toast(h, k || ''), theme: 'casino',
    onBalance: b => setBalance(b),
    onSaved: m => { ctx.me.mii = m; api.forget(ctx.me.id); cache.delete(ctx.me.id); usersP = null; paintMe(); ctx.onProfile?.(); } });
}

export function mountSocial(c) {
  ctx = c; allUsers();
  meBtn = document.getElementById('meBtn');
  if (meBtn) { paintMe(); meBtn.addEventListener('click', e => { e.stopPropagation(); meMenu.hidden ? openMeMenu() : closeMeMenu(); }); }
}
