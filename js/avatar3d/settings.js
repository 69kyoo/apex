// =====================================================================
//  CSARNOK — CS2-ihlette beállítások (O gomb vagy ⚙)
//  Fülek: Játék · Billentyűk · Grafika · HUD · Célkereszt · Viewmodel ·
//  Fegyverek (loadout: kés / pisztoly / AWP skin) · Hang.
//  Minden a böngészőben tárolódik (localStorage 'apex-hg-cfg'); a fegyver-
//  skinek a szerveren (av3d_save: knife/pistol/awp), mert mások is látják.
//  A célkereszt saját vásznon rajzolódik, megosztókóddal (APX-…) átvihető.
// =====================================================================
const KEY = 'apex-hg-cfg';

export const ACTIONS = [
  ['fwd', 'Előre', 'KeyW'], ['back', 'Hátra', 'KeyS'], ['left', 'Balra', 'KeyA'], ['right', 'Jobbra', 'KeyD'],
  ['jump', 'Ugrás', 'Space'], ['duck', 'Guggolás', 'ControlLeft'], ['walk', 'Séta', 'ShiftLeft'],
  ['fire', 'Lövés / szúrás', 'Mouse0'], ['alt', 'Távcső / erős szúrás', 'Mouse2'], ['reload', 'Újratöltés', 'KeyR'], ['inspect', 'Fegyver megvizsgálása', 'KeyF'],
  ['awp', 'AWP (fő fegyver)', 'Digit1'], ['pistol', 'Pisztoly', 'Digit2'], ['knife', 'Kés', 'Digit3'], ['holster', 'Fegyver elrakása', 'KeyQ'],
  ['use', 'Használat / csere', 'KeyE'], ['wheel', 'Emote-kerék', 'KeyB'], ['chat', 'Chat', 'KeyT'], ['view', 'Nézetváltás', 'KeyV'],
  ['board', 'Játékoslista', 'Tab'], ['help', 'Súgó', 'KeyH'], ['settings', 'Beállítások', 'KeyO'],
];
const DEF = {
  sens: 1.9, zoomSens: 1, fov: 74, invertY: false, rawFlip: false, autoHolster: true,
  keys: Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])),
  quality: 'high', shadows: 'high', scale: 100, post: true, snow: 100, fpsShow: false, transitions: true, bloomTree: true,
  hudScale: 100, hudColor: '#3ef0c8', hudAlpha: 100, radar: true, radarScale: 100, radarRotate: true, speedo: true, killfeed: true, hudHealthStyle: 'bar',
  xh: { style: 'dynamic', size: 8, thick: 2, gap: 4, outline: true, outlineW: 1, dot: true, color: '#7dffcf', alpha: 100, tstyle: false, follow: true },
  vm: { fov: 62, x: 1, y: 1, z: -1, bob: 100, left: false, preset: 'desktop' },
  vol: 80, volFire: 90, volHit: 90, volUi: 70, hitSound: true,
};
export const XH_COLORS = ['#7dffcf', '#ffe27a', '#ff4f6d', '#4fa3ff', '#ffffff', '#b067ff', '#00ff3c'];
export const VM_PRESETS = { desktop: { fov: 62, x: 1, y: 1, z: -1 }, couch: { fov: 54, x: 0, y: 2, z: -2 }, classic: { fov: 68, x: 2.5, y: 0, z: -1.5 }, low: { fov: 60, x: 1.5, y: 2, z: -2 } };
const QUALITY = { low: { scale: 70, shadows: 'off', post: false, snow: 30 }, medium: { scale: 85, shadows: 'low', post: true, snow: 60 }, high: { scale: 100, shadows: 'high', post: true, snow: 100 }, ultra: { scale: 115, shadows: 'ultra', post: true, snow: 140 } };

const clone = o => JSON.parse(JSON.stringify(o));
function load() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* sérült: alapértékek */ }
  const c = { ...clone(DEF), ...s, keys: { ...DEF.keys, ...(s.keys || {}) }, xh: { ...DEF.xh, ...(s.xh || {}) }, vm: { ...DEF.vm, ...(s.vm || {}) } };
  // régi beállítások átvétele
  const oldSens = Number(localStorage.getItem('apex-hg-sens')); if (!s.sens && oldSens) c.sens = +(oldSens * 1000).toFixed(2);
  c.transitions = localStorage.getItem('apex-fx-transitions') !== 'off';
  return c;
}
export const cfg = load();
const subs = new Set();
export function onCfg(fn) { subs.add(fn); fn(cfg, null); return () => subs.delete(fn); }
function save(changed) {
  localStorage.setItem(KEY, JSON.stringify(cfg));
  localStorage.setItem('apex-fx-transitions', cfg.transitions ? 'on' : 'off');
  subs.forEach(f => f(cfg, changed));
}
export function set(path, val) {
  const p = path.split('.'); let o = cfg; while (p.length > 1) o = o[p.shift()]; o[p[0]] = val; save(path);
}
// billentyű-segéd: az esemény kódjából melyik akció(k)
export const keyOf = a => cfg.keys[a];
export const is = (a, code) => cfg.keys[a] === code;
export function keyName(code) {
  if (!code) return '—';
  const m = { Space: 'Szóköz', ControlLeft: 'Bal Ctrl', ControlRight: 'Jobb Ctrl', ShiftLeft: 'Bal Shift', ShiftRight: 'Jobb Shift', AltLeft: 'Alt', Tab: 'Tab', Mouse0: 'Bal egérgomb', Mouse1: 'Középső egérgomb', Mouse2: 'Jobb egérgomb', Mouse3: 'Egér 4', Mouse4: 'Egér 5', Enter: 'Enter', Backquote: '0 előtti', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps Lock' };
  return m[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}

// ---------------------------------------------------------------- célkereszt
// rajzolás tetszőleges vászonra (HUD és előnézet is ezt használja)
export function drawCross(cv, x = cfg.xh, spread = 0, color) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth || cv.width, H = cv.clientHeight || cv.height;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const cx = Math.round(W / 2), cy = Math.round(H / 2), t = x.thick, gap = x.gap + (x.style === 'dynamic' || x.style === 'classic' ? spread : x.follow && x.style !== 'static' ? spread * .5 : 0);
  const col = color || x.color, a = x.alpha / 100, ow = x.outline ? x.outlineW : 0;
  const rects = [];
  if (x.style !== 'dot') {
    const L = x.size;
    if (!x.tstyle) rects.push([cx - t / 2, cy - gap - L, t, L]);     // fent
    rects.push([cx - t / 2, cy + gap, t, L]);                      // lent
    rects.push([cx - gap - L, cy - t / 2, L, t]);                  // bal
    rects.push([cx + gap, cy - t / 2, L, t]);                      // jobb
  }
  if (x.dot || x.style === 'dot') rects.push([cx - t / 2, cy - t / 2, t, t]);
  g.globalAlpha = a;
  if (ow) { g.fillStyle = 'rgba(0,0,0,.85)'; for (const [rx, ry, rw, rh] of rects) g.fillRect(rx - ow, ry - ow, rw + ow * 2, rh + ow * 2); }
  g.fillStyle = col; for (const r of rects) g.fillRect(...r);
  g.globalAlpha = 1;
}
// megosztókód: APX-… (base36 tömörítve)
export function xhCode(x = cfg.xh) {
  const st = ['dynamic', 'static', 'classic', 'dot'].indexOf(x.style), col = parseInt(x.color.slice(1), 16);
  const n = [st, x.size, x.thick, x.gap, +x.outline, x.outlineW, +x.dot, x.alpha, +x.tstyle, +x.follow];
  return 'APX-' + n.map(v => Math.round(v).toString(36)).join('.') + '-' + col.toString(36).toUpperCase();
}
export function xhParse(code) {
  const m = /^APX-([0-9a-z.]+)-([0-9A-Z]+)$/i.exec(String(code).trim()); if (!m) return null;
  const n = m[1].split('.').map(v => parseInt(v, 36)); if (n.length !== 10 || n.some(isNaN)) return null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  return { style: ['dynamic', 'static', 'classic', 'dot'][n[0]] || 'static', size: clamp(n[1], 0, 30), thick: clamp(n[2], 1, 8), gap: clamp(n[3], -4, 20), outline: !!n[4], outlineW: clamp(n[5], 1, 3), dot: !!n[6], alpha: clamp(n[7], 20, 100), tstyle: !!n[8], follow: !!n[9], color: '#' + parseInt(m[2], 36).toString(16).padStart(6, '0').slice(-6) };
}
export const QUALITY_PRESET = QUALITY;

// ---------------------------------------------------------------- panel (DOM)
let panel = null, capture = null;
export function settingsOpen() { return !!panel && !panel.hidden; }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** opts: { loadout: { items:[{id,name,rarity,slot}], equipped:{knife,pistol,awp}, save(slot,key) }, preview(slot,key,canvas)->dispose, onClose } */
export function openSettings(opts = {}) {
  if (!panel) build();
  panel.hidden = false; panel.opts = opts; render(panel.dataset.tab || 'game');
  document.body.classList.add('hg-set-open');
}
export function closeSettings() {
  if (!panel || panel.hidden) return;
  panel.hidden = true; capture = null; panel.preview?.(); panel.preview = null;
  document.body.classList.remove('hg-set-open'); panel.opts?.onClose?.();
}
const TABS = [['game', '🎮', 'Játék'], ['keys', '⌨️', 'Billentyűk'], ['gfx', '🖥️', 'Grafika'], ['hud', '🧭', 'HUD'], ['xh', '🎯', 'Célkereszt'], ['vm', '🔫', 'Viewmodel'], ['loadout', '🔪', 'Fegyverek'], ['snd', '🔊', 'Hang']];
function build() {
  panel = document.createElement('div'); panel.className = 'hgs'; panel.hidden = true;
  panel.innerHTML = `<div class="hgs-box" role="dialog" aria-modal="true" aria-label="Beállítások">
    <aside class="hgs-nav"><h2>⚙ Beállítások</h2>${TABS.map(t => `<button type="button" data-tab="${t[0]}"><span>${t[1]}</span>${t[2]}</button>`).join('')}
      <button type="button" class="hgs-reset" data-reset>Alapértékek</button></aside>
    <section class="hgs-main"><header><h3 id="hgsTitle"></h3><button type="button" class="hgs-x" data-close aria-label="Bezárás">×</button></header><div class="hgs-body" id="hgsBody"></div></section>
  </div>`;
  document.body.append(panel);
  panel.addEventListener('click', e => {
    if (e.target === panel || e.target.closest('[data-close]')) { closeSettings(); return; }
    const t = e.target.closest('[data-tab]'); if (t) { render(t.dataset.tab); return; }
    if (e.target.closest('[data-reset]')) { if (confirm('Minden beállítás visszaáll alapértékre (a fegyver-skinek maradnak). Mehet?')) { Object.assign(cfg, clone(DEF)); save('*'); render(panel.dataset.tab); } }
  });
  // billentyű-rögzítés
  addEventListener('keydown', e => {
    if (!capture) return; e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') { capture = null; render('keys'); return; }
    bindKey(capture, e.code);
  }, true);
  addEventListener('mousedown', e => {
    if (!capture || !e.target.closest('.hgs-cap')) return; e.preventDefault(); bindKey(capture, 'Mouse' + e.button);
  }, true);
  panel.addEventListener('contextmenu', e => { if (capture) e.preventDefault(); });
}
function bindKey(act, code) {
  const other = Object.entries(cfg.keys).find(([a, c]) => c === code && a !== act);
  if (other) cfg.keys[other[0]] = cfg.keys[act];   // csere: a régi gomb átkerül a másik akcióhoz
  cfg.keys[act] = code; capture = null; save('keys'); render('keys');
}

// mezők
const row = (label, ctl, hint = '') => `<label class="hgs-row"><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span><div>${ctl}</div></label>`;
const range = (path, min, max, stepv, val, unit = '') => `<input type="range" min="${min}" max="${max}" step="${stepv}" value="${val}" data-k="${path}" data-num><output>${val}${unit}</output>`;
const toggle = (path, val) => `<button type="button" class="hgs-tg" role="switch" aria-checked="${!!val}" data-t="${path}"><i></i></button>`;
const seg = (path, opts, val) => `<div class="hgs-seg">${opts.map(([v, l]) => `<button type="button" data-s="${path}" data-v="${v}" aria-pressed="${String(val) === String(v)}">${l}</button>`).join('')}</div>`;
const colors = (path, list, val) => `<div class="hgs-cols">${list.map(c => `<button type="button" data-s="${path}" data-v="${c}" style="--c:${c}" aria-pressed="${val === c}" aria-label="${c}"></button>`).join('')}<input type="color" value="${val}" data-k="${path}"></div>`;
const get = path => path.split('.').reduce((o, k) => o[k], cfg);

function render(tab) {
  panel.dataset.tab = tab; capture = null; panel.preview?.(); panel.preview = null;
  panel.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab));
  panel.querySelector('#hgsTitle').textContent = TABS.find(t => t[0] === tab)[2];
  const body = panel.querySelector('#hgsBody'), c = cfg, x = c.xh, v = c.vm;
  let h = '';
  if (tab === 'game') h = `<h4>Egér</h4>
    ${row('Érzékenység', range('sens', .2, 8, .05, c.sens), 'CS-szerű skála: 1,9 ≈ 800 DPI / 1,9 sens')}
    ${row('Távcsöves érzékenység', range('zoomSens', .2, 2, .05, c.zoomSens, '×'), 'AWP távcsőben')}
    ${row('Függőleges invertálás', toggle('invertY', c.invertY))}
    <h4>Nézet</h4>${row('Látómező (FOV)', range('fov', 60, 100, 1, c.fov, '°'))}
    <p class="hgs-tip">⚔️ Az ARÉNÁBAN (a csarnok hátsó-jobb sarka) a számgombok fegyvert váltanak, kint emote-ot indítanak.</p>`;
  if (tab === 'keys') h = `<p class="hgs-tip">Kattints egy gombra, majd nyomd le az új billentyűt vagy egérgombot. Esc: mégse. Ha a gomb már foglalt, a két művelet helyet cserél.</p>
    <div class="hgs-keys">${ACTIONS.map(([a, l]) => `<div class="hgs-key"><span>${l}</span><button type="button" class="hgs-cap" data-bind="${a}">${esc(keyName(c.keys[a]))}</button></div>`).join('')}</div>`;
  if (tab === 'gfx') h = `<h4>Minőség</h4>${row('Előbeállítás', seg('quality', [['low', 'Alacsony'], ['medium', 'Közepes'], ['high', 'Magas'], ['ultra', 'Ultra']], c.quality))}
    ${row('Felbontás-skála', range('scale', 50, 150, 5, c.scale, '%'), 'alacsonyabb = több FPS')}
    ${row('Árnyékok', seg('shadows', [['off', 'Ki'], ['low', 'Alacsony'], ['high', 'Magas'], ['ultra', 'Ultra']], c.shadows))}
    ${row('Utófeldolgozás', toggle('post', c.post), 'ragyogás, színkorrekció, vignetta')}
    ${row('Hóesés', range('snow', 0, 200, 10, c.snow, '%'))}
    <h4>Egyéb</h4>${row('FPS-mutató', toggle('fpsShow', c.fpsShow))}
    ${row('Mozis átmenetek az oldalak között', toggle('transitions', c.transitions), 'Apex ⇄ Kaszinó ⇄ Csarnok')}`;
  if (tab === 'hud') h = `${row('HUD mérete', range('hudScale', 70, 130, 5, c.hudScale, '%'))}
    ${row('HUD színe', colors('hudColor', ['#3ef0c8', '#ffc93c', '#ff4f6d', '#4fa3ff', '#ffffff', '#b067ff'], c.hudColor))}
    ${row('HUD átlátszóság', range('hudAlpha', 30, 100, 5, c.hudAlpha, '%'))}
    ${row('Életerő kijelzés', seg('hudHealthStyle', [['bar', 'Csík'], ['num', 'Szám'], ['both', 'Mindkettő']], c.hudHealthStyle))}
    <h4>Radar</h4>${row('Radar', toggle('radar', c.radar))}${row('Radar mérete', range('radarScale', 60, 140, 5, c.radarScale, '%'))}${row('Radar forog a nézéssel', toggle('radarRotate', c.radarRotate))}
    <h4>Egyéb</h4>${row('Sebességmérő (u/s)', toggle('speedo', c.speedo))}${row('Hírfolyam / kill feed', toggle('killfeed', c.killfeed))}`;
  if (tab === 'xh') h = `<div class="hgs-xhprev"><canvas id="hgsXh"></canvas><div class="hgs-bgs">${['#4a5568', '#d8d2c4', '#1a3a2a', '#7a2a2a'].map(b => `<button type="button" data-bg="${b}" style="--c:${b}"></button>`).join('')}</div></div>
    ${row('Stílus', seg('xh.style', [['dynamic', 'Dinamikus'], ['classic', 'Klasszikus'], ['static', 'Statikus'], ['dot', 'Csak pont']], x.style))}
    ${row('Hossz', range('xh.size', 0, 30, .5, x.size))}${row('Vastagság', range('xh.thick', 1, 8, .5, x.thick))}${row('Rés', range('xh.gap', -4, 20, .5, x.gap))}
    ${row('Körvonal', toggle('xh.outline', x.outline))}${row('Körvonal vastagsága', range('xh.outlineW', 1, 3, .5, x.outlineW))}
    ${row('Középpont', toggle('xh.dot', x.dot))}${row('T-alak', toggle('xh.tstyle', x.tstyle), 'felső szár nélkül')}
    ${row('Mozgásra nyílik', toggle('xh.follow', x.follow))}
    ${row('Szín', colors('xh.color', XH_COLORS, x.color))}${row('Átlátszóság', range('xh.alpha', 20, 100, 5, x.alpha, '%'))}
    <h4>Megosztás</h4><div class="hgs-code"><input id="hgsCode" value="${xhCode()}" readonly><button type="button" data-copy>Másolás</button><button type="button" data-import>Kód betöltése</button></div>`;
  if (tab === 'vm') h = `<p class="hgs-tip">A belső nézetben látható fegyver helyzete. Az arénában állva azonnal látod a változást.</p>
    ${row('Előbeállítás', seg('vm.preset', [['desktop', 'Asztali'], ['couch', 'Kanapé'], ['classic', 'Klasszikus'], ['low', 'Alacsony']], v.preset))}
    ${row('Viewmodel FOV', range('vm.fov', 54, 68, 1, v.fov))}
    ${row('X eltolás (oldalra)', range('vm.x', -2, 2.5, .1, v.x))}${row('Y eltolás (előre)', range('vm.y', -2, 2, .1, v.y))}${row('Z eltolás (fel/le)', range('vm.z', -2, 2, .1, v.z))}
    ${row('Fegyver-billegés', range('vm.bob', 0, 150, 10, v.bob, '%'))}${row('Balkezes', toggle('vm.left', v.left))}`;
  if (tab === 'loadout') {
    const L = panel.opts?.loadout;
    if (!L) h = '<p class="hgs-tip">A fegyver-skineket a csarnokban tudod kiválasztani.</p>';
    else h = `<p class="hgs-tip">Ládákból (Kaszinó → Case Battle / Ládanyitás), az Upgraderből vagy cserével szerzett skinek. A kiválasztott skint mindenki látja az arénában.</p>
      <div class="hgs-load">${[['awp', '🎯', 'AWP'], ['pistol', '🔫', 'Pisztoly'], ['knife', '🔪', 'Kés']].map(([sl, ic, nm]) => {
        const mine = L.items.filter(i => i.slot === sl), eq = L.equipped[sl] || null;
        return `<section class="hgs-slot" data-slot="${sl}"><header><span>${ic}</span><b>${nm}</b><em>${esc(mine.find(i => i.key === eq)?.name || 'Alap (gyári)')}</em></header>
          <div class="hgs-skins"><button type="button" data-equip="${sl}" data-key="" aria-pressed="${!eq}" style="--rc:#8a90a0"><i>⚙️</i><small>Alap</small></button>
          ${mine.map(i => `<button type="button" data-equip="${sl}" data-key="${i.key}" aria-pressed="${eq === i.key}" style="--rc:${i.color}" title="${esc(i.name)}"><i>${ic}</i><small>${esc(i.name)}</small></button>`).join('')}</div></section>`;
      }).join('')}</div><div class="hgs-3d"><canvas id="hgsPrev"></canvas><small id="hgsPrevName"></small></div>`;
  }
  if (tab === 'snd') h = `${row('Fő hangerő', range('vol', 0, 100, 5, c.vol, '%'))}${row('Lövések', range('volFire', 0, 100, 5, c.volFire, '%'))}
    ${row('Találat-jelzés', range('volHit', 0, 100, 5, c.volHit, '%'))}${row('Felület', range('volUi', 0, 100, 5, c.volUi, '%'))}${row('Találat-hang („ding")', toggle('hitSound', c.hitSound))}`;
  body.innerHTML = h;
  wire(body, tab);
}
function wire(body, tab) {
  body.querySelectorAll('input[data-k]').forEach(inp => inp.addEventListener('input', () => {
    const k = inp.dataset.k, val = inp.type === 'color' ? inp.value : +inp.value;
    if (k.startsWith('vm.')) cfg.vm.preset = 'custom';
    if (['scale', 'snow'].includes(k)) cfg.quality = 'custom';
    set(k, val); const o = inp.nextElementSibling; if (o?.tagName === 'OUTPUT') o.textContent = val + (o.textContent.replace(/^[-\d.,]+/, '') || '');
    afterChange(body, tab);
  }));
  body.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.t; set(k, !get(k)); b.setAttribute('aria-checked', get(k)); afterChange(body, tab); }));
  body.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.s, raw = b.dataset.v;
    if (k === 'quality') { Object.assign(cfg, QUALITY[raw]); set('quality', raw); render(tab); return; }
    if (k === 'vm.preset') { Object.assign(cfg.vm, VM_PRESETS[raw]); set('vm.preset', raw); render(tab); return; }
    if (k === 'shadows') cfg.quality = 'custom';
    set(k, raw); body.querySelectorAll(`[data-s="${k}"]`).forEach(x => x.setAttribute('aria-pressed', x === b));
    const col = b.closest('.hgs-cols')?.querySelector('input[type=color]'); if (col) col.value = raw;
    afterChange(body, tab);
  }));
  body.querySelectorAll('[data-bind]').forEach(b => b.addEventListener('click', () => {
    body.querySelectorAll('.hgs-cap').forEach(x => x.classList.remove('wait')); capture = b.dataset.bind; b.classList.add('wait'); b.textContent = 'Nyomj egy gombot…';
  }));
  if (tab === 'xh') {
    const cv = body.querySelector('#hgsXh'); let sp = 0, dir = 1;
    const anim = () => { if (panel.dataset.tab !== 'xh' || panel.hidden) return; sp += dir * .35; if (sp > 14 || sp < 0) dir *= -1; drawCross(cv, cfg.xh, cfg.xh.style === 'static' ? 0 : Math.max(0, sp)); requestAnimationFrame(anim); };
    anim();
    body.querySelectorAll('[data-bg]').forEach(b => b.addEventListener('click', () => { cv.parentElement.style.setProperty('--bg', b.dataset.bg); }));
    body.querySelector('[data-copy]').addEventListener('click', async () => { const i = body.querySelector('#hgsCode'); i.select(); try { await navigator.clipboard.writeText(i.value); } catch { document.execCommand('copy'); } body.querySelector('[data-copy]').textContent = 'Másolva ✓'; });
    body.querySelector('[data-import]').addEventListener('click', () => {
      const code = prompt('Illeszd be a célkereszt-kódot (APX-…):'); if (!code) return;
      const p = xhParse(code); if (!p) { alert('Ez nem érvényes célkereszt-kód.'); return; }
      cfg.xh = p; save('xh'); render('xh');
    });
  }
  if (tab === 'loadout' && panel.opts?.loadout) {
    const L = panel.opts.loadout, cv = body.querySelector('#hgsPrev'), nm = body.querySelector('#hgsPrevName');
    const show = (sl, key) => { panel.lastPrev = [sl, key]; panel.preview?.(); panel.preview = panel.opts.preview?.(sl, key || null, cv) || null; nm.textContent = L.items.find(i => i.slot === sl && i.key === key)?.name || { awp: 'AWP — gyári', pistol: 'Pisztoly — gyári', knife: 'Kés — gyári' }[sl]; };
    show(...(panel.lastPrev || ['knife', L.equipped.knife]));
    body.querySelectorAll('[data-equip]').forEach(b => {
      b.addEventListener('mouseenter', () => show(b.dataset.equip, b.dataset.key));
      b.addEventListener('click', async () => {
        const sl = b.dataset.equip, key = b.dataset.key || null; b.disabled = true;
        try { await L.save(sl, key); L.equipped[sl] = key; panel.lastPrev = [sl, key]; render('loadout'); } catch (e) { alert(e.message || 'Nem sikerült menteni.'); b.disabled = false; }
      });
    });
  }
}
function afterChange(body, tab) {
  if (tab === 'xh') { const i = body.querySelector('#hgsCode'); if (i) i.value = xhCode(); }
}
