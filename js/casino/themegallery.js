// =====================================================================
//  TÉMA-GALÉRIA — felfedezés, előnézet, aktiválás
//  Minden téma egy lezárt „világ”. Az első megnyitáskor egy feloldó animáció
//  fut (a kártya feltörik, fény árad ki, a téma neve kirajzolódik), utána
//  előnézetben kipróbálható az egész kaszinón, és egy mozdulattal aktiválható.
//  A felfedezett témák és a választott téma a szerveren mentődik (settings).
// =====================================================================
import * as S from './settings.js';
import { THEMES, byId, applyTheme, previewScene } from './themes.js';
import { burst, swipe, esc } from '../ui/fx.js';
import { sfx } from './core.js';

let previewing = null;   // ideiglenesen alkalmazott téma
export function openThemeGallery({ focus } = {}) {
  document.querySelector('.tg')?.remove();
  const disc = () => new Set(S.get('discovered') || ['classic']);
  let idx = Math.max(0, THEMES.findIndex(t => t.id === (focus || S.get('theme'))));
  const el = document.createElement('div');
  el.className = 'tg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Téma-galéria');
  el.innerHTML = `
    <div class="tg-bg"></div>
    <header class="tg-head"><div><b>🎨 Téma-galéria</b><small id="tgCount"></small></div><button type="button" class="tg-x" aria-label="Bezárás">×</button></header>
    <section class="tg-stage" aria-live="polite">
      <div class="tg-screen"><canvas id="tgCvs" aria-hidden="true"></canvas><div class="tg-veil" id="tgVeil"></div><div class="tg-mock" aria-hidden="true"><i></i><i></i><i></i><b></b></div></div>
      <div class="tg-info" id="tgInfo"></div>
    </section>
    <div class="tg-rail" id="tgRail" role="listbox" aria-label="Témák">${THEMES.map((t, i) => `<button type="button" role="option" class="tg-card" data-i="${i}" style="--p:${t.prev}"><span class="tg-cp"></span><span class="tg-cq">?</span><b>${esc(t.name)}</b><small>${esc(t.tag)}</small></button>`).join('')}</div>
    <nav class="tg-nav"><button type="button" class="tg-arrow" data-d="-1" aria-label="Előző téma">‹</button><div class="tg-dots">${THEMES.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div><button type="button" class="tg-arrow" data-d="1" aria-label="Következő téma">›</button></nav>`;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const $ = s => el.querySelector(s);
  let stopPrev = null;

  function paint(anim) {
    const t = THEMES[idx], d = disc(), known = d.has(t.id), cur = S.get('theme') === t.id;
    $('#tgCount').textContent = `${d.size} / ${THEMES.length} világ felfedezve`;
    el.querySelectorAll('.tg-card').forEach((c, i) => { c.classList.toggle('on', i === idx); c.classList.toggle('sealed', !d.has(THEMES[i].id)); c.classList.toggle('active', S.get('theme') === THEMES[i].id); c.setAttribute('aria-selected', String(i === idx)); });
    el.querySelectorAll('.tg-dots i').forEach((x, i) => x.classList.toggle('on', i === idx));
    $('.tg-screen').style.setProperty('--p', t.prev);
    $('.tg-screen').classList.toggle('sealed', !known);
    $('#tgVeil').innerHTML = known ? '' : `<div class="tg-seal"><span>🔒</span><b>Felfedezetlen világ</b><small>${esc(t.tag)}</small></div>`;
    $('#tgInfo').innerHTML = known
      ? `<span class="tg-tag">${esc(t.tag)}</span><h2>${esc(t.name)}</h2><p>${esc(t.desc)}</p>
         <div class="tg-sw">${t.fx.map(c => `<i style="background:${c}"></i>`).join('')}</div>
         <div class="tg-act">${cur ? '<span class="tg-cur">✓ Ez az aktív témád</span>' : `<button type="button" class="tg-btn ghost" data-a="preview">👁 Előnézet az egész kaszinón</button><button type="button" class="tg-btn" data-a="use">Aktiválás</button>`}</div>`
      : `<span class="tg-tag">???</span><h2 class="tg-hidden">${esc(t.name).replace(/\S/g, '•')}</h2><p>Egy új vizuális világ vár mögötte: saját színek, fények, részecskék és mozgás.</p>
         <div class="tg-act"><button type="button" class="tg-btn reveal" data-a="reveal">✨ Felfedezés</button></div>`;
    stopPrev?.(); stopPrev = null;
    if (known) stopPrev = previewScene($('#tgCvs'), t.id);
    else { const c = $('#tgCvs'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); }
    $(`.tg-card[data-i="${idx}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: anim ? 'smooth' : 'auto' });
  }
  const go = d => { idx = (idx + d + THEMES.length) % THEMES.length; sfx.tick(1 + d * .05); paint(true); };

  // feloldás: a pecsét megreped, fény árad ki, a név kirajzolódik
  async function reveal() {
    const t = THEMES[idx], scr = $('.tg-screen');
    scr.classList.add('cracking'); sfx.whoosh();
    await new Promise(r => setTimeout(r, 650));
    S.set({ discovered: [...disc(), t.id] });
    scr.classList.remove('cracking'); scr.classList.add('revealed');
    const r = scr.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { count: 60, colors: t.fx, speed: 9, shape: 'star', life: 1300 });
    setTimeout(() => burst(r.left + r.width / 2, r.top + r.height / 2, { count: 30, colors: t.fx, speed: 5, shape: 'spark' }), 180);
    sfx.big();
    paint();
    const h = $('#tgInfo h2'); if (h) { h.classList.add('type'); h.style.setProperty('--n', t.name.length); }
    setTimeout(() => scr.classList.remove('revealed'), 1400);
  }
  function preview() {
    const t = THEMES[idx];
    previewing = t.id; applyTheme(t.id, { origin: centerOf($('[data-a=preview]')) });
    close(false);
    document.querySelector('.tg-pbar')?.remove();
    const bar = document.createElement('div');
    bar.className = 'tg-pbar'; bar.setAttribute('role', 'status');
    bar.innerHTML = `<span>👁 Előnézet: <b>${esc(t.name)}</b></span><button type="button" data-b="use">Aktiválás</button><button type="button" data-b="back">Vissza a galériába</button><button type="button" data-b="cancel" aria-label="Előnézet vége">×</button>`;
    document.body.append(bar);
    bar.onclick = e => {
      const b = e.target.closest('[data-b]')?.dataset.b; if (!b) return;
      bar.remove();
      if (b === 'use') { previewing = null; S.set({ theme: t.id }); celebrate(t); }
      else { applyTheme(S.get('theme'), { origin: centerOf(e.target) }); previewing = null; if (b === 'back') openThemeGallery({ focus: t.id }); }
    };
  }
  function use(btn) {
    const t = THEMES[idx];
    applyTheme(t.id, { origin: centerOf(btn) });
    S.set({ theme: t.id }, {});
    celebrate(t); paint();
  }
  function celebrate(t) { burst(innerWidth / 2, innerHeight * .35, { count: 46, colors: t.fx, speed: 8, shape: 'star', life: 1400 }); sfx.win(); }
  const centerOf = b => { const r = b?.getBoundingClientRect?.(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };

  function close(revert = true) {
    stopPrev?.(); el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 320); removeEventListener('keydown', key);
    if (revert && previewing) { applyTheme(S.get('theme')); previewing = null; }
  }
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'Enter' && e.target === document.body) { const a = $('[data-a]'); a?.click(); } };
  addEventListener('keydown', key);
  $('.tg-x').onclick = () => close();
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'reveal') reveal(); if (a === 'preview') preview(); if (a === 'use') use(e.target);
    const c = e.target.closest('.tg-card'); if (c) { idx = +c.dataset.i; sfx.tick(); paint(true); }
    const ar = e.target.closest('[data-d]'); if (ar) go(+ar.dataset.d);
    const dot = e.target.closest('.tg-dots i'); if (dot) { idx = +dot.dataset.i; paint(true); }
  });
  swipe($('.tg-stage'), { threshold: 60, onMove: d => { $('.tg-screen').style.transform = `translateX(${d * .35}px) rotateY(${d * .03}deg)`; }, onEnd: dir => { $('.tg-screen').style.transform = ''; if (dir) go(-dir); } });
  paint();
}

// első látogatáskor egy kis „új világok” csalogató a lobbiban
export function themeTeaserHtml() {
  const d = new Set(S.get('discovered') || ['classic']), left = THEMES.length - d.size;
  const cur = byId(S.get('theme'));
  return `<button type="button" class="tg-teaser" data-open-themes style="--p:${cur.prev}">
    <span class="tg-tp">${THEMES.slice(0, 6).map(t => `<i style="background:${t.prev}" class="${d.has(t.id) ? '' : 'q'}"></i>`).join('')}</span>
    <span class="tg-tt"><b>${left ? `${left} új vizuális világ vár felfedezésre` : 'Minden világot felfedeztél! 🏆'}</b><small>Most: ${esc(cur.name)} · Kattints a téma-galériához</small></span><i>🎨</i></button>`;
}
