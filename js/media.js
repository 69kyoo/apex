// =====================================================================
//  KÉPEK A CHATEKBEN — közös modul (Apex chat, privát üzenetek, kaszinó)
//  Üzenet formátuma: "[img]<cím>" + opcionálisan "\n<felirat>".
//  Csak a saját tárolónkból (024_chat_images.sql) jelenítünk meg képet.
// =====================================================================
import { api, huError, CHAT_IMG_PREFIX } from './backend.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_IN = 25e6, MAX_GIF = 5e6;

// ---------------------------------------------------------------- formátum
export function parseImg(content) {
  const s = String(content ?? '');
  if (!s.startsWith('[img]')) return null;
  const nl = s.indexOf('\n'), url = (nl < 0 ? s.slice(5) : s.slice(5, nl)).trim(), caption = nl < 0 ? '' : s.slice(nl + 1).trim();
  if (!url.startsWith(CHAT_IMG_PREFIX) || /["'<>\s]/.test(url)) return null;
  return { url, caption };
}
export const imgContent = (url, caption = '') => `[img]${url}${caption.trim() ? '\n' + caption.trim() : ''}`;
// rövid szöveg listákhoz, értesítésekhez
export function previewText(content) {
  content = String(content ?? '').replace(/^\[re:[^\]\n]*\]\n?/, '↩ ').replace(/\[poll:\d+\]\s*/, '📊 ');   // válasz-jelölés (reply.js), szavazás
  const im = parseImg(content);
  if (im) return im.caption ? `📷 ${im.caption}` : '📷 Kép';
  return String(content ?? '').startsWith('[img]') ? '📷 Kép' : String(content ?? '');
}
// a buborékba: kép (kattintásra nagyítható) + felirat (a hívó formázza)
export function imgHtml(url, cls = '') {
  return `<button type="button" class="mimg ${cls}" data-full="${esc(url)}" aria-label="Kép megnyitása"><img src="${esc(url)}" alt="Küldött kép" loading="lazy" decoding="async" onload="this.parentNode.classList.add('ok')" onerror="this.parentNode.classList.add('bad')"></button>`;
}

// ---------------------------------------------------------------- kép előkészítése (átméretezés, tömörítés)
export async function prepImage(file, { max = 1600, q = .84 } = {}) {
  if (!file || !/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i.test(file.name || '')) throw new Error('Ez nem kép. Válassz JPG, PNG, WEBP vagy GIF fájlt.');
  if (file.size > MAX_IN) throw new Error('Ez a kép túl nagy (max. 25 MB).');
  if (file.type === 'image/gif') { if (file.size > MAX_GIF) throw new Error('A GIF legfeljebb 5 MB lehet.'); return file; }
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Ezt a képet nem sikerült beolvasni. Próbálj JPG-t vagy PNG-t.');
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = t => new Promise(r => c.toBlob(r, t, q));
  let b = await blob('image/webp');
  if (!b || b.type !== 'image/webp') b = await blob('image/jpeg');
  return b;
}

// ---------------------------------------------------------------- küldés előtti előnézet
const errText = err => /bucket not found/i.test(err?.message || '') ? 'A képküldés még nincs bekapcsolva (supabase/migrations/024_chat_images.sql).'
  : /row-level|security|policy/i.test(err?.message || '') ? '🤐 Most le vagy némítva, nem küldhetsz képet.' : huError(err);

/**
 * Megnyitja a küldés előtti ablakot. send(content) végzi a tényleges küldést.
 * opts: { caption, maxCaption, title, theme: 'apex'|'casino' }
 */
export function sendImageFlow(file, send, opts = {}) {
  const { caption = '', maxCaption = 500, title = 'Kép küldése', theme = 'apex', onDone } = opts;
  let blob = null, url = null, busy = false;
  const ov = document.createElement('div');
  ov.className = `mi-send ${theme}`;
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', title);
  ov.innerHTML = `<div class="mi-card">
      <header><b>📷 ${esc(title)}</b><button type="button" class="mi-x" aria-label="Mégse">×</button></header>
      <div class="mi-stage"><div class="mi-spin"></div><img alt="" hidden></div>
      <div class="mi-info"><span class="mi-meta">Előkészítés…</span><label class="mi-swap">🔁 Másik kép<input type="file" accept="image/*" hidden></label></div>
      <form class="mi-form">
        <input type="text" class="mi-cap" maxlength="${maxCaption}" placeholder="Írj hozzá valamit… (nem kötelező)" value="${esc(caption)}" aria-label="Felirat">
        <button type="submit" class="mi-go" disabled><span>Küldés</span><i class="mi-prog"></i></button>
      </form>
    </div>`;
  document.body.append(ov);
  requestAnimationFrame(() => ov.classList.add('in'));
  const img = ov.querySelector('img'), meta = ov.querySelector('.mi-meta'), go = ov.querySelector('.mi-go'), cap = ov.querySelector('.mi-cap'), prog = ov.querySelector('.mi-prog');
  const close = () => {
    if (busy) return;
    ov.classList.remove('in'); ov.classList.add('out');
    removeEventListener('keydown', onKey, true);
    setTimeout(() => { ov.remove(); if (url) URL.revokeObjectURL(url); }, 320);
  };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  ov.addEventListener('pointerdown', e => { if (e.target === ov) close(); });
  ov.querySelector('.mi-x').onclick = close;
  async function load(f) {
    go.disabled = true; img.hidden = true; ov.querySelector('.mi-stage').classList.add('loading'); meta.textContent = 'Előkészítés…';
    try {
      blob = await prepImage(f);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      img.onload = () => { ov.querySelector('.mi-stage').classList.remove('loading'); img.hidden = false; img.classList.remove('mi-in'); void img.offsetWidth; img.classList.add('mi-in'); meta.textContent = `${img.naturalWidth}×${img.naturalHeight} · ${(blob.size / 1024).toFixed(0)} KB`; go.disabled = false; cap.focus({ preventScroll: true }); };
      img.src = url;
    } catch (err) { ov.querySelector('.mi-stage').classList.remove('loading'); meta.textContent = errText(err); meta.classList.add('err'); }
  }
  ov.querySelector('.mi-swap input').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) { meta.classList.remove('err'); load(f); } };
  ov.querySelector('.mi-form').addEventListener('submit', async e => {
    e.preventDefault(); if (!blob || busy) return;
    busy = true; go.disabled = true; ov.classList.add('busy'); go.querySelector('span').textContent = 'Feltöltés…';
    let p = 0; const t = setInterval(() => { p = Math.min(90, p + (95 - p) * .12); prog.style.width = p + '%'; }, 120);
    try {
      const u = await api.uploadChatImage(blob);
      prog.style.width = '100%'; go.querySelector('span').textContent = 'Küldés…';
      await send(imgContent(u, cap.value.slice(0, maxCaption)));
      clearInterval(t); busy = false;
      ov.classList.add('sent'); setTimeout(close, 380);
      onDone?.();
    } catch (err) {
      clearInterval(t); busy = false; ov.classList.remove('busy'); prog.style.width = '0';
      go.disabled = false; go.querySelector('span').textContent = 'Újra';
      meta.textContent = errText(err); meta.classList.add('err');
    }
  });
  load(file);
}

// ---------------------------------------------------------------- csatolás: gomb + beillesztés + behúzás
/**
 * wireImageInput({ button, paste: [elemek], drop: elem, onFile })
 */
export function wireImageInput({ button, paste = [], drop, onFile }) {
  if (button) {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
    button.after(inp);
    button.addEventListener('click', e => { e.preventDefault(); inp.click(); });
    inp.addEventListener('change', () => { const f = inp.files[0]; inp.value = ''; if (f) onFile(f); });
  }
  paste.filter(Boolean).forEach(el => el.addEventListener('paste', e => {
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); onFile(f); }
  }));
  if (drop) {
    let n = 0;
    const has = e => [...(e.dataTransfer?.types || [])].includes('Files');
    drop.addEventListener('dragenter', e => { if (!has(e)) return; e.preventDefault(); if (++n === 1) drop.classList.add('mi-drop'); });
    drop.addEventListener('dragover', e => { if (has(e)) e.preventDefault(); });
    drop.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; drop.classList.remove('mi-drop'); } });
    drop.addEventListener('drop', e => {
      if (!has(e)) return; e.preventDefault(); n = 0; drop.classList.remove('mi-drop');
      const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/')); if (f) onFile(f);
    });
  }
}

// ---------------------------------------------------------------- teljes képernyős nézegető (nagyítás, húzás, csípés)
let lb = null;
export function openLightbox(src, from) {
  lb?.remove();
  const el = lb = document.createElement('div');
  el.className = 'mi-lb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Kép nagyítva');
  el.innerHTML = `<div class="mi-lb-bar"><span class="mi-lb-z">100%</span><a class="mi-lb-b" href="${esc(src)}" download target="_blank" rel="noopener" title="Letöltés">⤓</a><button type="button" class="mi-lb-b" data-z="out" title="Kicsinyítés">−</button><button type="button" class="mi-lb-b" data-z="in" title="Nagyítás">+</button><button type="button" class="mi-lb-b mi-lb-x" title="Bezárás (Esc)">×</button></div>
    <img src="${esc(src)}" alt="" draggable="false"><p class="mi-lb-hint">Görgess vagy csípd össze a nagyításhoz · dupla kattintás · Esc</p>`;
  document.body.append(el);
  const img = el.querySelector('img'), zt = el.querySelector('.mi-lb-z');
  let z = 1, x = 0, y = 0;
  const apply = (anim = true) => { img.style.transition = anim ? 'transform .25s cubic-bezier(.2,.8,.2,1)' : 'none'; img.style.transform = `translate(${x}px,${y}px) scale(${z})`; zt.textContent = Math.round(z * 100) + '%'; el.classList.toggle('zoomed', z > 1.01); };
  const clamp = () => { const r = img.getBoundingClientRect(), w = r.width / z * z, h = r.height / z * z, mx = Math.max(0, (w - innerWidth) / 2 + 40), my = Math.max(0, (h - innerHeight) / 2 + 40); if (z <= 1) { x = y = 0; } else { x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); } };
  const zoomAt = (nz, cx = innerWidth / 2, cy = innerHeight / 2) => { nz = Math.max(1, Math.min(6, nz)); const k = nz / z; x = (x - (cx - innerWidth / 2)) * k + (cx - innerWidth / 2); y = (y - (cy - innerHeight / 2)) * k + (cy - innerHeight / 2); z = nz; if (z === 1) x = y = 0; apply(); };
  // nyitó animáció: a bélyegképből nő ki
  const fr = from?.getBoundingClientRect?.();
  img.addEventListener('load', () => {
    if (fr && !reduce) {
      const r = img.getBoundingClientRect();
      img.animate([{ transform: `translate(${fr.left + fr.width / 2 - (r.left + r.width / 2)}px,${fr.top + fr.height / 2 - (r.top + r.height / 2)}px) scale(${fr.width / r.width})`, borderRadius: '14px' }, { transform: 'none', borderRadius: '6px' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' });
    }
  }, { once: true });
  requestAnimationFrame(() => el.classList.add('in'));
  const close = () => {
    removeEventListener('keydown', key, true);
    el.classList.remove('in'); el.classList.add('out');
    const r2 = from?.isConnected ? from.getBoundingClientRect() : null, r = img.getBoundingClientRect();
    if (r2 && !reduce && z <= 1.01) img.animate([{ transform: 'none' }, { transform: `translate(${r2.left + r2.width / 2 - (r.left + r.width / 2)}px,${r2.top + r2.height / 2 - (r.top + r.height / 2)}px) scale(${r2.width / r.width})`, opacity: .4 }], { duration: 280, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    setTimeout(() => { el.remove(); if (lb === el) lb = null; }, 290);
  };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } if (e.key === '+' || e.key === '=') zoomAt(z * 1.4); if (e.key === '-') zoomAt(z / 1.4); };
  addEventListener('keydown', key, true);
  el.querySelector('.mi-lb-x').onclick = close;
  el.querySelector('[data-z=in]').onclick = () => zoomAt(z * 1.5);
  el.querySelector('[data-z=out]').onclick = () => zoomAt(z / 1.5);
  el.addEventListener('wheel', e => { e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY * .0015), e.clientX, e.clientY); }, { passive: false });
  img.addEventListener('dblclick', e => zoomAt(z > 1.5 ? 1 : 2.5, e.clientX, e.clientY));
  // húzás + csípés
  const pts = new Map(); let start = null, moved = false, downOn = null;
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('.mi-lb-bar')) return;
    downOn = e.target; el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
    const p = [...pts.values()];
    start = p.length === 2 ? { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), z, x, y, cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2 } : { px: e.clientX, py: e.clientY, x, y };
  });
  el.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()];
    if (p.length === 2 && start?.d) { const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); z = Math.max(1, Math.min(6, start.z * d / start.d)); x = start.x; y = start.y; moved = true; apply(false); }
    else if (p.length === 1 && start && z > 1) { x = start.x + e.clientX - start.px; y = start.y + e.clientY - start.py; if (Math.abs(e.clientX - start.px) + Math.abs(e.clientY - start.py) > 4) moved = true; apply(false); }
    else if (p.length === 1 && start && Math.abs(e.clientY - start.py) > 4) { moved = true; const dy = e.clientY - start.py; img.style.transition = 'none'; img.style.transform = `translateY(${dy}px) scale(${1 - Math.min(.25, Math.abs(dy) / 1200)})`; el.style.setProperty('--fade', String(Math.max(.3, 1 - Math.abs(dy) / 400))); }
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (z <= 1 && start && !start.d && Math.abs(e.clientY - start.py) > 110) return close();
    el.style.removeProperty('--fade');
    if (!moved && pts.size === 0 && downOn === el) return close();
    clamp(); apply();
    if (pts.size === 1) { const [p] = pts.values(); start = { px: p.x, py: p.y, x, y }; } else start = null;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.mimg'); if (!b || b.classList.contains('bad')) return;
  e.preventDefault(); e.stopPropagation();
  openLightbox(b.dataset.full, b.querySelector('img'));
}, true);
// ha egy kép később tölt be és megnöveli az üzenetlistát, maradjunk lent (ha eddig is lent voltunk)
document.addEventListener('load', e => {
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.parentNode?.classList?.contains('mimg')) return;
  const c = img.closest('.cc-list,#msgs,.dmp-msgs'); if (!c) return;
  if (c.scrollHeight - c.scrollTop - c.clientHeight < img.offsetHeight + 160) c.scrollTop = c.scrollHeight;
}, true);
