// =====================================================================
//  UPGRADER — tegyél fel coint vagy tárgyakat, válassz egy nagyobb célt
//  (szorzó vagy egy konkrét tárgy), és a kerék eldönti, sikerül-e.
//  Esély = 0,94 × feltett érték / cél értéke (a szerver számolja és
//  sorsolja, 031_inventory_trade_upgrader.sql). Ami miatt megéri:
//   • Szerencse-mérő: 10 sikertelen próba után a következő +20% esélyt kap
//   • Karácsonyi tárgyak CSAK innen, ajándékdobozból és cseréből szerezhetők
//   • Napi ajándékdoboz (20 óránként), gyors eladás 70%-ért, élő nyerés-hírfolyam
// =====================================================================
import { api } from '../../backend.js';
import { toast, sfx, fmt, fmtX, esc, sleep, reduce, banner, setBalance, coinBurst, balance } from '../core.js';
import { ITEMS as ITEM_META, RARITY_COLOR } from '../../avatar3d/catalog.js';

const RAR = { common: 'Gyakori', rare: 'Ritka', epic: 'Epikus', legendary: 'Legendás', mythic: 'Mitikus' };
const SLOT_ICON = { hat: '🎩', face: '🕶️', neck: '📿', back: '🎒', hand: '🗡️', feet: '👟', aura: '✨', pet: '🐾', emote: '👋', dance: '💃' };
const MULTS = [1.5, 2, 3, 5, 10, 25, 50];
const icon = it => ITEM_META[it.item || it.id]?.icon || SLOT_ICON[it.slot] || '🎁';
const pct = c => (c * 100).toLocaleString('hu-HU', { maximumFractionDigits: c < .1 ? 2 : 1 }) + '%';

let cssOk = false;
function css() {
  if (cssOk) return; cssOk = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/upgrader.css?v=4'; document.head.append(l);
}

async function rpc(fn, args) {
  try { return await api.rpc(fn, args); }
  catch (e) { if (!e.cancelled) { toast(esc(e.message || 'Hiba történt'), 'err'); sfx.err(); } throw e; }
}

export function mount(root) {
  css();
  root.classList.add('upg-game');
  root.insertAdjacentHTML('beforeend', `
  <div class="upg">
    <div class="upg-snow" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${6 + (i * 7) % 9}s;--dl:-${(i * 13) % 11}s;--s:${.5 + (i % 5) * .25}"></i>`).join('')}</div>
    <section class="upg-main">
      <div class="upg-side upg-in">
        <h3>Feltét</h3>
        <div class="upg-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-m="coin">🪙 Coin</button><button type="button" role="tab" aria-selected="false" data-m="item">🎁 Tárgyak</button></div>
        <div class="upg-coin">
          <div class="upg-big"><input id="upgCoins" type="number" min="100" step="100" value="${Number(localStorage.getItem('apex-upg-coins')) || 1000}" aria-label="Feltett coin"><span>coin</span></div>
          <div class="upg-quick"><button type="button" data-q=".5">½</button><button type="button" data-q="2">2×</button><button type="button" data-q="1000">1k</button><button type="button" data-q="10000">10k</button><button type="button" data-q="max">Max</button></div>
        </div>
        <div class="upg-picked" hidden><p class="upg-hint">Válassz tárgyakat lent a leltáradból (max. 10).</p><div class="upg-chips"></div></div>
        <div class="upg-val">Érték: <b id="upgV">0</b></div>
      </div>
      <div class="upg-wheel">
        <svg viewBox="0 0 220 220" aria-hidden="true">
          <defs>
            <linearGradient id="upgWin" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#7dffcf"/><stop offset="1" stop-color="#18c98a"/></linearGradient>
            <filter id="upgGlow"><feGaussianBlur stdDeviation="3"/></filter>
          </defs>
          <circle cx="110" cy="110" r="92" class="upg-track"/>
          <circle cx="110" cy="110" r="92" class="upg-arc" id="upgArc" pathLength="1000" stroke-dasharray="0 1000" transform="rotate(-90 110 110)"/>
          <circle cx="110" cy="110" r="92" class="upg-arc glow" id="upgArcG" pathLength="1000" stroke-dasharray="0 1000" transform="rotate(-90 110 110)" filter="url(#upgGlow)"/>
          ${Array.from({ length: 60 }, (_, i) => `<line x1="110" y1="${i % 5 ? 10 : 6}" x2="110" y2="14" class="upg-tick" transform="rotate(${i * 6} 110 110)"/>`).join('')}
          <g id="upgNeedle" transform="rotate(0 110 110)"><path d="M110 8 L117 30 L110 26 L103 30 Z" class="upg-needle"/></g>
        </svg>
        <div class="upg-center">
          <div class="upg-chance" id="upgCh">–</div>
          <div class="upg-chl">esély</div>
          <div class="upg-res" id="upgRes"></div>
        </div>
        <div class="upg-lights" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="--a:${i * 22.5}deg;--i:${i}"></i>`).join('')}</div>
      </div>
      <div class="upg-side upg-out">
        <h3>Cél</h3>
        <div class="upg-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-t="mult">✖ Szorzó</button><button type="button" role="tab" aria-selected="false" data-t="item">💎 Tárgy</button></div>
        <div class="upg-mults">${MULTS.map(m => `<button type="button" data-x="${m}" aria-pressed="${m === 2}">${fmtX(m)}</button>`).join('')}</div>
        <div class="upg-range"><input id="upgX" type="range" min="1.2" max="100" step=".1" value="2" aria-label="Szorzó"><b id="upgXv">2×</b></div>
        <div class="upg-target" hidden><button type="button" class="upg-tcard empty" id="upgT">Válassz célt a listából ↓</button></div>
        <div class="upg-val">Nyerés: <b id="upgTV">0</b></div>
      </div>
    </section>
    <div class="upg-go-row">
      <div class="upg-pity" title="10 sikertelen próba után a következő +20% esélyt kap">
        <span>🍀 Szerencse-mérő</span><div class="bar"><i id="upgPity"></i></div><b id="upgPityN">0/10</b>
      </div>
      <button class="go upg-go" type="button" id="upgGo">UPGRADE!</button>
      <button class="upg-gift" type="button" id="upgGift"><span class="box">🎁</span><span><b>Napi ajándék</b><small id="upgGiftT">Nyisd ki!</small></span></button>
    </div>
    <section class="upg-lower">
      <div class="upg-panel">
        <header><h3>🎒 Leltárad</h3><span class="upg-stat" id="upgStat"></span><button type="button" class="mini" id="upgSell" disabled>Kijelöltek eladása</button></header>
        <div class="upg-inv" id="upgInv"><p class="upg-empty">Betöltés…</p></div>
      </div>
      <div class="upg-panel">
        <header><h3>🎯 Célpontok</h3><div class="upg-filter">${['all', 'xmas', 'hat', 'aura', 'dance', 'emote', 'pet', 'back', 'hand'].map((f, i) => `<button type="button" data-f="${f}" aria-pressed="${!i}">${{ all: 'Mind', xmas: '🎄 Karácsony', hat: '🎩', aura: '✨', dance: '💃', emote: '👋', pet: '🐾', back: '🎒', hand: '🗡️' }[f]}</button>`).join('')}</div></header>
        <div class="upg-cat" id="upgCat"></div>
      </div>
      <div class="upg-panel upg-feedp">
        <header><h3>🔔 Friss nyerések</h3></header>
        <ul class="upg-feed" id="upgFeed"></ul>
        <p class="note">Karácsonyi kizárólagos tárgyak (🎄) a boltban nem kaphatók: csak Upgraderrel, ajándékdobozból vagy cserével szerezheted meg őket. A csarnokban <kbd>E</kbd>-vel cserélhetsz a többiekkel.</p>
      </div>
    </section>
  </div>`);

  const $ = s => root.querySelector(s);
  const S = { mode: 'coin', tmode: 'mult', mult: 2, picked: new Set(), target: null, sell: new Set(), data: null, busy: false, filter: 'all', rot: 0 };
  const coinsIn = $('#upgCoins');

  function value() {
    if (S.mode === 'coin') return Math.max(0, Math.floor(Number(coinsIn.value) || 0));
    return (S.data?.items || []).filter(i => S.picked.has(i.id)).reduce((s, i) => s + i.value, 0);
  }
  function targetValue(v) { return S.tmode === 'mult' ? Math.floor(v * S.mult) : (S.target?.value || 0); }
  function chance() {
    const v = value(), tv = targetValue(v);
    if (!v || !tv) return null;
    let c = .94 * v / tv;
    if ((S.data?.pity || 0) >= 10) c = Math.min(.85, c * 1.2);
    return c;
  }
  function setArc(c, color) {
    const L = Math.max(0, Math.min(1, c || 0)) * 1000;
    for (const id of ['#upgArc', '#upgArcG']) { const a = $(id); a.setAttribute('stroke-dasharray', `${L} ${1000 - L}`); a.style.stroke = color || ''; }
  }
  function update() {
    const v = value(), tv = targetValue(v), c = chance();
    $('#upgV').textContent = fmt(v); $('#upgTV').textContent = fmt(tv);
    const bad = c == null ? 'Adj meg értéket' : v < 100 ? 'Min. 100 coin' : c > .8 && !((S.data?.pity || 0) >= 10 && .94 * v / tv <= .8) ? 'Túl kicsi ugrás' : c < .005 ? 'Túl nagy ugrás' : '';
    $('#upgCh').textContent = c == null ? '–' : c > .99 ? '>99%' : pct(c);
    $('#upgCh').classList.toggle('bad', !!bad);
    $('#upgRes').textContent = bad;
    $('#upgRes').className = 'upg-res' + (bad ? ' warn' : '');
    if (!S.busy) setArc(c, null);
    const go = $('#upgGo');
    go.disabled = S.busy || !!bad || (S.mode === 'item' && !S.picked.size) || (S.mode === 'coin' && v > balance());
    go.textContent = S.busy ? 'Pörög…' : S.mode === 'coin' && v > balance() ? 'Nincs elég coinod' : S.mode === 'item' && !S.picked.size ? 'Válassz tárgyat a leltárból' : S.tmode === 'item' && !S.target ? 'Válassz cél-tárgyat' : bad ? bad + (bad === 'Túl kicsi ugrás' ? ' (max. 80%)' : '') : `UPGRADE! · ${pct(c)}`;
    const p = S.data?.pity || 0;
    $('#upgPity').style.width = p * 10 + '%'; $('#upgPityN').textContent = p >= 10 ? '🍀 +20% esély!' : `${p}/10`;
    $('.upg-pity').classList.toggle('full', p >= 10);
    renderTarget();
  }
  function chip(it, extra = '') {
    const col = RARITY_COLOR[it.rarity] || '#fff';
    return `<div class="upg-item r-${it.rarity}${extra}" style="--rc:${col}" data-id="${it.id}" title="${esc(it.name)} · ${RAR[it.rarity] || ''}">
      <span class="ic">${icon(it)}</span><span class="nm">${esc(it.name)}</span><span class="vl">${fmt(it.value)}</span>${it.shop === false || ITEM_META[it.item || it.id]?.xmas ? '<span class="x">🎄</span>' : ''}</div>`;
  }
  function renderTarget() {
    const t = $('#upgT');
    if (!S.target) { t.className = 'upg-tcard empty'; t.innerHTML = 'Válassz célt a listából ↓'; return; }
    t.className = `upg-tcard r-${S.target.rarity}`; t.style.setProperty('--rc', RARITY_COLOR[S.target.rarity]);
    t.innerHTML = `<span class="ic">${icon(S.target)}</span><b>${esc(S.target.name)}</b><small>${RAR[S.target.rarity]} · ${fmt(S.target.value)} coin</small>`;
  }
  function renderInv() {
    const items = S.data?.items || [];
    const box = $('#upgInv');
    if (!items.length) { box.innerHTML = '<p class="upg-empty">Még üres a leltárad. Nyisd ki a napi ajándékot, vagy upgradelj coinból egy tárgyra! 🎁</p>'; }
    else box.innerHTML = items.map(it => chip(it, (S.picked.has(it.id) ? ' picked' : '') + (S.sell.has(it.id) ? ' sell' : '') + (it.tradable === false ? ' locked' : ''))).join('');
    const tot = items.reduce((s, i) => s + i.value, 0);
    $('#upgStat').textContent = `${items.length} tárgy · ${fmt(tot)} coin érték`;
    const sv = items.filter(i => S.sell.has(i.id)).reduce((s, i) => s + Math.floor(i.value * .7), 0);
    $('#upgSell').disabled = !S.sell.size; $('#upgSell').textContent = S.sell.size ? `Eladás: +${fmt(sv)} coin` : 'Jobb klikk: eladásra jelöl';
    $('.upg-chips').innerHTML = items.filter(i => S.picked.has(i.id)).map(i => chip(i)).join('') || '';
  }
  function renderCat() {
    const v = value();
    let list = (S.data?.catalog || []).filter(c => S.filter === 'all' ? true : S.filter === 'xmas' ? !c.shop : c.slot === S.filter);
    $('#upgCat').innerHTML = list.map(c => {
      const ch = v ? .94 * v / c.value : 0, ok = ch <= .8 && ch >= .005;
      return chip(c, (S.target?.id === c.id ? ' picked' : '') + (ok ? '' : ' dim')).replace('</div>', `<span class="ch">${v ? pct(Math.min(1, ch)) : ''}</span></div>`);
    }).join('');
  }
  function renderFeed(rows) {
    $('#upgFeed').innerHTML = (rows || []).map(r => `<li style="--rc:${RARITY_COLOR[r.rarity] || '#ffc93c'}"><b>${esc(r.who)}</b> ${r.name ? `megszerezte: <span class="it">${ITEM_META[r.target]?.icon || '🎁'} ${esc(r.name)}</span>` : `nyert <span class="it">${fmt(r.value)} coint</span>`} <small>${pct(r.chance)}</small></li>`).join('') || '<li class="nil">Még senki nem nyert ma – légy te az első! ✨</li>';
  }
  function giftTimer() {
    const b = $('#upgGift'), n = S.data?.gift_next ? Date.parse(S.data.gift_next) - Date.now() : 0;
    b.classList.toggle('ready', n <= 0); b.disabled = n > 0;
    $('#upgGiftT').textContent = n > 0 ? `${Math.floor(n / 3600e3)} ó ${Math.floor(n / 60e3) % 60} p múlva` : 'Nyisd ki!';
  }
  async function load() {
    try { S.data = await rpc('inv_list'); setBalance(S.data.balance); } catch { return; }
    for (const id of [...S.picked]) if (!S.data.items.some(i => i.id === id)) S.picked.delete(id);
    for (const id of [...S.sell]) if (!S.data.items.some(i => i.id === id)) S.sell.delete(id);
    if (S.target) S.target = S.data.catalog.find(c => c.id === S.target.id) || null;
    renderInv(); renderCat(); update(); giftTimer();
    rpc('upg_feed').then(renderFeed).catch(() => {});
  }

  // ---------------- vezérlők
  root.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => {
    S.mode = b.dataset.m; root.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-selected', x === b));
    $('.upg-coin').hidden = S.mode !== 'coin'; $('.upg-picked').hidden = S.mode !== 'item'; sfx.tick(); renderCat(); update();
  }));
  root.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
    S.tmode = b.dataset.t; root.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-selected', x === b));
    $('.upg-mults').hidden = $('.upg-range').hidden = S.tmode !== 'mult'; $('.upg-target').hidden = S.tmode !== 'item'; sfx.tick(); update();
  }));
  const setMult = m => { S.mult = Math.round(Math.max(1.2, Math.min(100, m)) * 10) / 10; $('#upgX').value = S.mult; $('#upgXv').textContent = fmtX(S.mult); root.querySelectorAll('[data-x]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.x === S.mult)); update(); };
  root.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => { setMult(+b.dataset.x); sfx.tick(); }));
  $('#upgX').addEventListener('input', e => setMult(+e.target.value));
  coinsIn.addEventListener('input', () => { localStorage.setItem('apex-upg-coins', coinsIn.value); renderCat(); update(); });
  root.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => {
    const q = b.dataset.q, v = value();
    coinsIn.value = Math.max(100, Math.floor(q === 'max' ? balance() : q === '.5' ? v / 2 : q === '2' ? v * 2 : v + Number(q)));
    coinsIn.dispatchEvent(new Event('input')); sfx.tick();
  }));
  root.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { S.filter = b.dataset.f; root.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderCat(); sfx.tick(); }));
  $('#upgInv').addEventListener('click', e => {
    const el = e.target.closest('[data-id]'); if (!el || S.busy) return; const id = +el.dataset.id;
    if (S.picked.has(id)) S.picked.delete(id); else { if (S.picked.size >= 10) return toast('Legfeljebb 10 tárgyat tehetsz fel.', 'err'); S.picked.add(id); S.sell.delete(id); }
    if (S.mode !== 'item') root.querySelector('[data-m="item"]').click();
    sfx.chip(); renderInv(); renderCat(); update();
  });
  $('#upgInv').addEventListener('contextmenu', e => {
    const el = e.target.closest('[data-id]'); if (!el) return; e.preventDefault(); const id = +el.dataset.id;
    if (S.sell.has(id)) S.sell.delete(id); else { S.sell.add(id); S.picked.delete(id); }
    sfx.tick(); renderInv(); update();
  });
  $('#upgCat').addEventListener('click', e => {
    const el = e.target.closest('[data-id]'); if (!el || S.busy) return;
    S.target = S.data.catalog.find(c => c.id === el.dataset.id);
    if (S.tmode !== 'item') root.querySelector('[data-t="item"]').click();
    sfx.chip(); renderCat(); update();
  });
  $('#upgSell').addEventListener('click', async () => {
    if (!S.sell.size) return;
    const ids = [...S.sell];
    try { const r = await rpc('inv_sell', { p_ids: ids }); S.sell.clear(); toast(`💰 ${r.sold} tárgy eladva: +${fmt(r.gain)} coin`); coinBurst($('#upgSell'), r.gain); sfx.win(); await load(); } catch {}
  });
  $('#upgGift').addEventListener('click', openGift);

  // ---------------- pörgetés
  async function roll() {
    if (S.busy) return;
    const c0 = chance(), v = value();
    const args = { p_coins: S.mode === 'coin' ? v : 0, p_items: S.mode === 'item' ? [...S.picked] : [], p_target: S.tmode === 'item' ? S.target?.id : null, p_mult: S.tmode === 'mult' ? S.mult : null, p_idem: crypto.randomUUID() };
    S.busy = true; update(); sfx.chip();
    let r;
    try { r = await rpc('upg_roll', args); } catch { S.busy = false; update(); return; }
    if (S.mode === 'coin') setBalance(r.balance - (r.payout || 0));
    // a felrakott tárgyak „beszívódnak"
    root.querySelectorAll('.upg-chips .upg-item').forEach((el, i) => el.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.2) translateX(200px)', opacity: 0 }], { duration: 500, delay: i * 60, fill: 'forwards', easing: 'ease-in' }));
    setArc(r.chance, null);
    if (r.boost) toast('🍀 A szerencse-mérő betelt: +20% esély erre a pörgetésre!');
    // tű: legalább 3 kör, aztán megáll a sorsolt helyen (a zöld ív a kör eleje 0..esély)
    const needle = $('#upgNeedle'), end = S.rot + 360 * (reduce ? 0 : 4) + ((r.roll * 360) - (S.rot % 360) + 360) % 360;
    const dur = reduce ? 10 : 4200, t0 = performance.now(), from = S.rot, wheel = $('.upg-wheel');
    wheel.classList.add('spin');
    let lastTick = 0;
    await new Promise(res => {
      const f = now => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        S.rot = from + (end - from) * e; needle.setAttribute('transform', `rotate(${S.rot} 110 110)`);
        const seg = Math.floor(S.rot / 12); if (seg !== lastTick) { lastTick = seg; sfx.tick(1 + (S.rot % 360) / 720); }
        const inWin = (S.rot % 360) / 360 < r.chance; wheel.classList.toggle('over', inWin);
        if (k < 1) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
    wheel.classList.remove('spin', 'over');
    S.rot %= 360;
    wheel.classList.add(r.win ? 'won' : 'lost'); setTimeout(() => wheel.classList.remove('won', 'lost'), 2400);
    if (r.win) {
      setArc(r.chance, 'url(#upgWin)');
      $('#upgRes').textContent = 'SIKER!'; $('#upgRes').className = 'upg-res win';
      if (r.item) { banner($('.upg-wheel'), true, `${icon(r.item)} ${esc(r.item.name)}`, `${RAR[r.item.rarity]} tárgy a leltáradba!`); sfx.big(); confetti(r.item.rarity); }
      else { banner($('.upg-wheel'), true, fmtX(r.target_value / r.value), `+${fmt(r.payout)} coin`); sfx.win(); coinBurst($('.upg-wheel'), r.payout); if (r.target_value / r.value >= 5) confetti('legendary'); }
      setTimeout(() => setBalance(r.balance), 650);
    } else {
      $('#upgRes').textContent = 'Majdnem…'; $('#upgRes').className = 'upg-res lose';
      banner($('.upg-wheel'), false, 'Nem jött össze', r.pity >= 10 ? '🍀 A következő +20% esélyt kap!' : `Szerencse-mérő: ${r.pity}/10`); sfx.lose();
      setBalance(r.balance);
    }
    S.picked.clear();
    await sleep(reduce ? 0 : 900);
    S.busy = false; await load();
  }
  $('#upgGo').addEventListener('click', roll);
  const onKey = e => { if (e.code === 'Space' && !e.target.closest('input,textarea')) { e.preventDefault(); if (!$('#upgGo').disabled) roll(); } };
  addEventListener('keydown', onKey);

  // ---------------- ajándékdoboz
  async function openGift() {
    if ($('#upgGift').disabled) return;
    const m = document.createElement('div'); m.className = 'upg-gm';
    m.innerHTML = `<div class="upg-gbox"><div class="lid">🎀</div><div class="body"></div><p>Kattints a dobozra!</p></div>`;
    document.body.append(m); sfx.chip();
    const box = m.querySelector('.upg-gbox');
    let opened = false;
    const close = () => { m.classList.add('out'); setTimeout(() => m.remove(), 300); };
    m.addEventListener('click', async e => {
      if (opened) { if (e.target === m || e.target.closest('.close')) close(); return; }
      if (!e.target.closest('.upg-gbox')) return close();
      opened = true; box.classList.add('shake');
      let r; try { r = await rpc('gift_open'); } catch { close(); return; }
      await sleep(reduce ? 0 : 900);
      box.classList.remove('shake'); box.classList.add('open'); sfx.big();
      const rc = r.item ? RARITY_COLOR[r.item.rarity] : '#ffc93c';
      box.style.setProperty('--rc', rc);
      box.querySelector('p').innerHTML = r.item
        ? `<span class="prize">${icon(r.item)}</span><b>${esc(r.item.name)}</b><small style="color:${rc}">${RAR[r.item.rarity]}${ITEM_META[r.item.item]?.xmas ? ' · 🎄 karácsonyi különlegesség' : ''}</small><button type="button" class="go close">Szuper!</button>`
        : `<span class="prize">🪙</span><b>+${fmt(r.coins)} coin</b><small>Holnap újra jöhetsz!</small><button type="button" class="go close">Köszi!</button>`;
      confetti(r.item?.rarity || 'rare');
      if (r.coins) { setBalance(r.balance); }
      load();
    });
  }

  // ---------------- konfetti / hópelyhek nyeréskor
  function confetti(rarity) {
    if (reduce) return;
    const n = { common: 30, rare: 50, epic: 80, legendary: 120, mythic: 160 }[rarity] || 50, col = RARITY_COLOR[rarity] || '#ffc93c';
    const fx = document.getElementById('fx') || document.body;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i'); s.className = 'upg-conf';
      s.textContent = ['❄', '✦', '★', '❅', '🎄', '✨'][i % 6];
      s.style.color = [col, '#fff', '#ffc93c', '#ff4f6d', '#3ef0c8'][i % 5];
      s.style.left = 50 + (Math.random() - .5) * 30 + 'vw'; s.style.top = '40vh';
      fx.append(s);
      const a = Math.random() * Math.PI * 2, d = 200 + Math.random() * 400;
      s.animate([{ transform: 'translate(0,0) scale(.4) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 150}px) scale(1.2) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: .5 },
        { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d + 400}px) scale(.8) rotate(${Math.random() * 1080}deg)`, opacity: 0 }], { duration: 1800 + Math.random() * 1200, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => s.remove();
    }
  }

  const timer = setInterval(giftTimer, 30000);
  const feedT = setInterval(() => rpc('upg_feed').then(renderFeed).catch(() => {}), 20000);
  load();
  return () => { removeEventListener('keydown', onKey); clearInterval(timer); clearInterval(feedT); root.classList.remove('upg-game'); };
}
