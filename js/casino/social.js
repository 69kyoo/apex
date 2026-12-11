// =====================================================================
//  KASZINÓ · KÖZÖSSÉG — profilkártya, kozmetika (avatar) bolt, troll bolt.
//  Ugyanazokat az adatbázis-függvényeket használja, mint a chat oldal.
// =====================================================================
import { api, huError } from '../backend.js';
import { $, esc, toast, sfx, setBalance } from './core.js';
import { nameHtml, badgeOf, frameCls, bannerCls, openShop } from '../cosmetics.js';
import { cardTierCls, cardTierStyle, cardLevelHtml } from '../levels.js';
import { EFFECTS } from '../troll.js';

export const dname = p => p?.display_name || p?.username || 'Törölt felhasználó';
const initials = n => (String(n || '').match(/[\p{L}\p{N}]+/gu) || ['?']).map(w => Array.from(w)[0]).slice(0, 2).join('').toUpperCase();
const coin = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');

// avatar a saját keretével (kozmetika)
export function avatarHtml(p, cls = 'av') {
  const n = dname(p), fx = frameCls(p), uc = `--uc:${esc(p?.color || '#7c5cff')}`;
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
  m.querySelector('.modal-box').classList.remove('wide', 'shop-wide');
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
    <div class="pc-body">
      ${avatarHtml(p, 'pc-av')}
      ${on && !preview ? `<span class="pc-on ${on.where === 'casino' ? 'cas' : ''}">${on.where === 'casino' ? `🎰 ${esc(on.game || 'Kaszinóban')}` : '● Online'}</span>` : ''}
      <div class="pc-name">${nameHtml(p, dname(p))}${badgeOf(p)}${p.rank >= 9 ? ' <span title="Adminisztrátor">👑</span>' : ''}</div>
      <div class="pc-handle">@${esc(p.username)}</div>
      <div class="pc-tags">${p.role_label ? `<span class="badge" style="background:${esc(p.role_color || '#555')}">${esc(p.role_label)}</span>` : ''}${p.title ? `<span class="title-chip">${esc(p.title)}</span>` : ''}</div>
      ${p.status_emoji || p.status_text ? `<div class="pc-status">${esc(p.status_emoji || '💬')} ${esc(p.status_text || '')}</div>` : ''}
      ${p.bio ? `<div class="pc-sec"><h5>Bemutatkozás</h5><p>${esc(p.bio).replace(/\n/g, '<br>')}</p></div>` : ''}
      ${cardLevelHtml(p, self && !preview)}
      ${since ? `<div class="pc-sec"><h5>Apex tag</h5><p>${since} óta</p></div>` : ''}
      ${preview ? '' : `<div class="pc-act">${self
        ? '<button data-pc="shop">✨ Avatar bolt</button><a href="app.html" data-pc="edit" title="Profil szerkesztése az Apexben">✏️</a>'
        : '<button data-pc="dm" class="pri">💬 Üzenet</button><button data-pc="pay" title="Coin küldése">🪙</button><button data-pc="troll" title="Trollkodás coinért">😈</button>'}</div>`}
    </div>`;
}

export async function showCard(id, anchor) {
  const p = await profileOf(id);
  if (!p) return toast('Ez a felhasználó már nem létezik.', 'err');
  pcard.innerHTML = cardHtml(p);
  pcard.className = 'pcard' + cardTierCls(p); pcard.style.cssText = cardTierStyle(p);
  pcard.dataset.uid = id;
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
  if (a === 'edit') return;
  const id = pcard.dataset.uid;
  hideCard();
  if (a === 'shop') openCosmShop();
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

export function mountSocial(c) { ctx = c; allUsers(); }
