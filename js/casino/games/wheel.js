// =====================================================================
//  KÁOSZ KERÉK — szerencsekerék-show: 1, 2, 5, 10 és négy bónuszjáték
//  (Érmefeldobás, Kincsvadászat, Pachinko, Káosz Idő), felül szorzósorral.
//  Minden eredményt a szerver sorsol; itt csak lejátsszuk.
// =====================================================================
import { call, shell, betControl, pending, fitCanvas, trackPointer, loop, sfx, fmt, fmtX, banner, balance, ease, sleep } from '../core.js';
import { WHEEL_LAYOUT } from '../demo.js';
import { mountCroupier } from '../croupier3d.js';
import { maybeBigWin } from '../bigwin3d.js';

const TAU = Math.PI * 2;
const SPOTS = ['1', '2', '5', '10', 'coin', 'hunt', 'pachinko', 'chaos'];
const CODE = { 1: '1', 2: '2', 5: '5', X: '10', C: 'coin', H: 'hunt', P: 'pachinko', T: 'chaos' };
const COL = { 1: '#2b6cb0', 2: '#c9932f', 5: '#c2366f', 10: '#6b46c1', coin: '#1f9e8f', hunt: '#2f855a', pachinko: '#b83280', chaos: '#e53e3e' };
const NAME = { 1: '1', 2: '2', 5: '5', 10: '10', coin: 'Érmefeldobás', hunt: 'Kincsvadászat', pachinko: 'Pachinko', chaos: 'Káosz Idő' };
const SHORT = { 1: '1', 2: '2', 5: '5', 10: '10', coin: 'ÉRME', hunt: 'KINCS', pachinko: 'PACHI', chaos: 'KÁOSZ' };
const SEGS = [...WHEEL_LAYOUT].map(c => CODE[c]), SEG = TAU / SEGS.length;

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = '<canvas></canvas>';
  const cvs = stage.querySelector('canvas'), g = cvs.getContext('2d');
  const ptr = trackPointer(cvs);
  let W = 0, H = 0;
  const stopFit = fitCanvas(cvs, (w, h) => { W = w; H = h; });
  const pend = pending();
  // a krupié (3D, Blender-modell) – ő rántja meg a kereket
  let cr = null, dead = false;
  const rim = () => { const R = Math.min(W * .44, H * .62); return { cx: W / 2, cy: H * .1 + R + 40, R: R * 1.015 }; };
  mountCroupier(stage, { mode: 'wheel', rim }).then(c => { if (dead) c?.destroy(); else cr = c; });

  // ---- tétek
  const chip = betControl(panel, { label: 'Zseton értéke', key: 'wheel', value: 10 });
  panel.insertAdjacentHTML('beforeend', `
    <div class="field"><span class="lbl">Tétek (kattints a mezőkre)</span>
      <div class="wbets">${SPOTS.map(s => `<button type="button" data-s="${s}" style="background:${COL[s]}">${/\d/.test(s) ? s : `<small>BÓNUSZ</small>${SHORT[s]}`}</button>`).join('')}</div></div>
    <div class="row3"><button class="mini" data-a="clear" type="button">Törlés</button><button class="mini" data-a="again" type="button">Ismét</button><button class="mini" data-a="all" type="button">Mindenre</button></div>
    <p class="note">Összes tét: <b id="wTot">0</b> coin. A számok N:1-et fizetnek, a bónuszok a bónuszjáték szorzóját.</p>
    <button class="go" type="button" disabled>Pörgetés</button>`);
  const bets = Object.fromEntries(SPOTS.map(s => [s, 0])); let last = null;
  const spin = panel.querySelector('.go'), totEl = panel.querySelector('#wTot');
  const total = () => SPOTS.reduce((a, s) => a + bets[s], 0);
  function paint() {
    panel.querySelectorAll('[data-s]').forEach(b => { b.querySelector('.chipv')?.remove(); if (bets[b.dataset.s]) b.insertAdjacentHTML('beforeend', `<span class="chipv">${bets[b.dataset.s]}</span>`); });
    totEl.textContent = fmt(total()); spin.disabled = busy || !total();
  }
  panel.querySelector('.wbets').addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b || busy) return;
    if (total() + chip.get() > balance()) { sfx.err(); return; }
    bets[b.dataset.s] += chip.get(); sfx.chip(); paint();
  });
  panel.querySelector('.wbets').addEventListener('contextmenu', e => { const b = e.target.closest('[data-s]'); if (!b || busy) return; e.preventDefault(); bets[b.dataset.s] = 0; paint(); });
  panel.querySelector('[data-a=clear]').addEventListener('click', () => { if (!busy) { SPOTS.forEach(s => bets[s] = 0); paint(); } });
  panel.querySelector('[data-a=again]').addEventListener('click', () => { if (!busy && last) { Object.assign(bets, last); paint(); } });
  panel.querySelector('[data-a=all]').addEventListener('click', () => { if (busy) return; if (total() + chip.get() * 8 > balance()) { sfx.err(); return; } SPOTS.forEach(s => bets[s] += chip.get()); sfx.chip(); paint(); });

  // ---- állapot
  let busy = false, wheelA = -SEG / 2, wheelAnim = null, top = { phase: 'idle', t: 0, res: null }, mode = 'wheel', bonus = null, flash = 0;
  const confetti = [];

  spin.addEventListener('click', async () => {
    if (busy || !total()) return;
    busy = true; paint(); panel.querySelectorAll('.wbets button').forEach(b => b.classList.remove('top'));
    let res; try { res = await call('casino_wheel', { p_bets: { ...bets } }); } catch { busy = false; paint(); return; }
    pend.start(res); last = { ...bets };
    // 1) szorzósor
    top = { phase: 'spin', t: 0, res: res.top };
    sfx.whoosh(); await sleep(1700);
    if (res.top) { sfx.win(); panel.querySelector(`[data-s="${res.top.spot}"]`)?.classList.add('top'); }
    await sleep(500);
    // 2) a nagy kerék
    const target = -(res.index + .5) * SEG;
    let end = target; while (end < wheelA + TAU * 3) end += TAU;
    if (cr) await cr.spin(rim);
    wheelAnim = { t: 0, dur: 6, a0: wheelA, a1: end + (Math.random() - .5) * SEG * .6 };
    await new Promise(r => (wheelAnim.done = r));
    flash = 1.2;
    // 3) bónusz
    if (res.bonus) { sfx.big(); await sleep(900); await playBonus(res); }
    finish(res);
  });

  function finish(res) {
    busy = false; mode = 'wheel'; bonus = null;
    const label = res.bonus ? `${NAME[res.spot]} ${fmtX(res.bonus.mult)}` : NAME[res.spot];
    hist.add(label, res.payout > 0);
    if (res.payout > 0) { sfx.win(); banner(stage, true, `+${fmt(res.payout)}`, label); for (let i = 0; i < 60; i++) confetti.push(spark(W / 2, H * .4)); }
    else { sfx.lose(); banner(stage, false, NAME[res.spot], res.bonus ? `${fmtX(res.bonus.mult)} szorzó, de nem volt rajta tét` : 'Nem volt rajta tét'); }
    const r = cvs.getBoundingClientRect();
    pend.finish(res, { left: r.left + W / 2 - 10, top: r.top + H * .4, width: 20, height: 20 });
    maybeBigWin(res);
    SPOTS.forEach(s => bets[s] = 0); paint();
  }
  const spark = (x, y) => ({ x, y, vx: (Math.random() - .5) * 500, vy: -200 - Math.random() * 400, life: 1, c: Object.values(COL)[Math.floor(Math.random() * 8)], r: Math.random() * TAU });

  // ---- bónuszjátékok
  function playBonus(res) {
    const b = res.bonus;
    return new Promise(done => {
      mode = b.type;
      bonus = { ...b, t: 0, done, topMult: res.top && res.top.spot === res.spot ? res.top.mult : 1 };
      if (b.type === 'hunt') { bonus.grid = [...b.grid]; bonus.phase = 'show'; bonus.chosen = null; bonus.revealT = 0; }
      if (b.type === 'pachinko') {
        // ütközési útvonal visszafelé a kisorsolt rekesztől
        let offs, start;
        do { offs = Array.from({ length: 11 }, () => Math.random() < .5 ? -.5 : .5); start = b.pick - offs.reduce((a, c) => a + c, 0); } while (start < 1 || start > 14);
        bonus.offs = offs; bonus.start = start;
      }
      if (b.type === 'chaos') { const n = b.segments.length, seg = TAU / n; let end = -(b.pick + .5) * seg; while (end < TAU * 4) end += TAU; bonus.a1 = end + (Math.random() - .5) * seg * .5; }
    });
  }
  cvs.addEventListener('click', () => {
    if (mode === 'hunt' && bonus?.phase === 'aim') huntShoot(hoverTile());
  });
  function hoverTile() {
    const L = huntLayout(); if (!ptr.in) return Math.floor(Math.random() * 48);
    const c = Math.floor((ptr.x - L.x) / L.cw), r = Math.floor((ptr.y - L.y) / L.ch);
    return c >= 0 && c < 8 && r >= 0 && r < 6 ? r * 8 + c : null;
  }
  function huntShoot(i) {
    if (i == null || bonus.phase !== 'aim') return;
    // a kisorsolt értéket a választott helyre tesszük (az eloszlás ugyanaz marad)
    [bonus.grid[i], bonus.grid[bonus.pick]] = [bonus.grid[bonus.pick], bonus.grid[i]];
    bonus.chosen = i; bonus.phase = 'reveal'; bonus.revealT = 0; sfx.boom();
  }
  const huntLayout = () => { const cw = Math.min(70, (W - 60) / 8), ch = Math.min(56, (H - 140) / 6); return { cw, ch, x: (W - cw * 8) / 2, y: (H - ch * 6) / 2 + 20 }; };

  // ---- rajz
  const stopLoop = loop((dt, now) => {
    g.clearRect(0, 0, W, H);
    // reflektorok, a kurzor felé fordulnak
    const lx = ptr.in ? ptr.x : W / 2 + Math.sin(now / 1400) * W * .3;
    for (const sx of [W * .1, W * .9]) { const gr = g.createLinearGradient(sx, 0, lx, H); gr.addColorStop(0, 'rgba(255,240,200,.10)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(sx - 10, 0); g.lineTo(sx + 10, 0); g.lineTo(lx + 120, H); g.lineTo(lx - 120, H); g.closePath(); g.fill(); }

    if (mode === 'wheel') drawWheel(dt, now);
    else drawBonus(dt, now);

    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i]; p.life -= dt * .5; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 8;
      if (p.life <= 0 || p.y > H + 20) { confetti.splice(i, 1); continue; }
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.globalAlpha = Math.min(1, p.life * 2); g.fillRect(-4, -2, 8, 4); g.restore();
    }
  });

  function drawWheel(dt, now) {
    if (wheelAnim) {
      wheelAnim.t += dt; const k = Math.min(1, wheelAnim.t / wheelAnim.dur);
      const prev = wheelA; wheelA = wheelAnim.a0 + (wheelAnim.a1 - wheelAnim.a0) * ease.outQuint(k);
      if (Math.floor(prev / SEG) !== Math.floor(wheelA / SEG)) sfx.tick(.6 + k * .2);
      if (k >= 1) { const d = wheelAnim.done; wheelAnim = null; d?.(); }
    } else if (!busy) wheelA += dt * .05;
    const cx = W / 2, R = Math.min(W * .44, H * .62), cy = H * .1 + R + 40;
    // szorzósor felül
    drawTop(dt, cx);
    // kerék
    g.save(); g.translate(cx, cy);
    g.fillStyle = '#2a160a'; g.beginPath(); g.arc(0, 0, R * 1.05, 0, TAU); g.fill();
    // izzók a peremen
    for (let i = 0; i < 54; i++) { const a = i * SEG, on = (Math.floor(now / 160) + i) % 3 === 0 || flash > 0; g.fillStyle = on ? '#ffe2b4' : '#6b4a2a'; g.beginPath(); g.arc(Math.cos(a) * R * 1.015, Math.sin(a) * R * 1.015, R * .012, 0, TAU); g.fill(); }
    flash = Math.max(0, flash - dt);
    const hoverSpot = hoveredSpot(cx, cy, R);
    SEGS.forEach((s, i) => {
      const a0 = wheelA + i * SEG - Math.PI / 2, a1 = a0 + SEG;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * .97, a0, a1); g.closePath();
      g.fillStyle = COL[s]; g.fill();
      if (hoverSpot === s) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); }
      g.strokeStyle = 'rgba(255,226,180,.7)'; g.lineWidth = 1.2; g.stroke();
      g.save(); g.rotate(a0 + SEG / 2); g.translate(R * .8, 0); g.rotate(Math.PI / 2);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (/\d/.test(s)) { g.font = `700 ${R * .085}px "Chakra Petch", sans-serif`; g.fillText(s, 0, 0); }
      else { g.font = `700 ${R * .036}px "Chakra Petch", sans-serif`; [...SHORT[s]].forEach((ch, j, arr) => g.fillText(ch, 0, (j - (arr.length - 1) / 2) * R * .042 + R * .05)); }
      g.restore();
    });
    const hub = g.createRadialGradient(-R * .05, -R * .05, 2, 0, 0, R * .2); hub.addColorStop(0, '#ffe2b4'); hub.addColorStop(1, '#a8672b');
    g.fillStyle = hub; g.beginPath(); g.arc(0, 0, R * .18, 0, TAU); g.fill();
    g.fillStyle = '#2a1405'; g.font = `700 ${R * .055}px "Chakra Petch", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KÁOSZ', 0, 0);
    g.restore();
    // mutató
    g.fillStyle = '#5bf0e0'; g.shadowColor = '#5bf0e0'; g.shadowBlur = 14;
    g.beginPath(); g.moveTo(cx, cy - R * .9); g.lineTo(cx - 14, cy - R * 1.1); g.lineTo(cx + 14, cy - R * 1.1); g.closePath(); g.fill(); g.shadowBlur = 0;
    if (hoverSpot && !busy) { g.fillStyle = 'rgba(4,20,15,.85)'; g.font = '600 14px "Chakra Petch", sans-serif'; const t = `${NAME[hoverSpot]} · ${SEGS.filter(x => x === hoverSpot).length} mező a 54-ből`; const w = g.measureText(t).width + 20; g.fillRect(ptr.x + 12, ptr.y - 30, w, 24); g.fillStyle = '#e9ece2'; g.textAlign = 'left'; g.fillText(t, ptr.x + 22, ptr.y - 18); }
  }
  function hoveredSpot(cx, cy, R) {
    if (!ptr.in) return null;
    const dx = ptr.x - cx, dy = ptr.y - cy, d = Math.hypot(dx, dy); if (d > R * .97 || d < R * .2) return null;
    let a = Math.atan2(dy, dx) + Math.PI / 2 - wheelA; a = ((a % TAU) + TAU) % TAU;
    return SEGS[Math.floor(a / SEG)];
  }
  function drawTop(dt, cx) {
    const w = 230, h = 54, x = cx - w / 2, y = 14;
    g.fillStyle = '#020c09'; g.strokeStyle = 'rgba(227,161,94,.6)'; g.lineWidth = 2; rr(x, y, w, h, 10); g.fill(); g.stroke();
    top.t += dt;
    const spinning = top.phase === 'spin' && top.t < 1.6;
    if (top.phase === 'spin' && top.t >= 1.6) top.phase = 'show';
    let sTxt = '—', mTxt = '—', sCol = '#334';
    if (spinning) { const i = Math.floor(top.t * 18) % 8; sTxt = SHORT[SPOTS[i]]; sCol = COL[SPOTS[i]]; mTxt = [2, 3, 5, 10, 25, 50][Math.floor(top.t * 22) % 6] + '×'; if (Math.floor(top.t * 18) !== Math.floor((top.t - dt) * 18)) sfx.tick(1.3); }
    else if (top.phase === 'show' && top.res) { sTxt = SHORT[top.res.spot]; sCol = COL[top.res.spot]; mTxt = top.res.mult + '×'; }
    else if (top.phase === 'show') { sTxt = 'NINCS'; mTxt = 'SZORZÓ'; }
    g.fillStyle = sCol; rr(x + 8, y + 8, 100, h - 16, 6); g.fill();
    g.fillStyle = '#fff'; g.font = '700 17px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sTxt, x + 58, y + h / 2 + 1);
    g.fillStyle = top.phase === 'show' && top.res ? '#5bf0e0' : '#e9ece2'; g.font = '700 22px "Chakra Petch", sans-serif'; g.fillText(mTxt, x + 170, y + h / 2 + 1);
  }

  function drawBonus(dt, now) {
    const b = bonus; b.t += dt;
    g.fillStyle = 'rgba(2,12,9,.55)'; g.fillRect(0, 0, W, H);
    g.fillStyle = COL[b.type]; g.font = '700 30px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(NAME[b.type], W / 2, 46);
    if (b.topMult > 1) { g.fillStyle = '#5bf0e0'; g.font = '600 15px "Chakra Petch", sans-serif'; g.fillText(`Szorzósor: minden érték ×${b.topMult}`, W / 2, 70); }
    const end = (delay = 1.8) => { if (!b.ended) { b.ended = true; sfx.big(); for (let i = 0; i < 80; i++) confetti.push(spark(W / 2, H / 2)); setTimeout(b.done, delay * 1000); } };
    const tm = b.topMult;

    if (b.type === 'coin') {
      const cx = W / 2, cy = H / 2 + 20, R = Math.min(W, H) * .2;
      const T = 3.2, k = Math.min(1, b.t / T);
      const spins = 10, rot = ease.out(k) * spins * Math.PI + b.side * Math.PI;
      const hgt = Math.sin(Math.min(1, b.t / T) * Math.PI) * H * .18;
      const face = Math.cos(rot) >= 0 ? 0 : 1;
      g.save(); g.translate(cx, cy - hgt); g.scale(1, Math.max(.06, Math.abs(Math.cos(rot))));
      g.fillStyle = face === 0 ? '#c53030' : '#2b6cb0'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      g.strokeStyle = '#ffe2b4'; g.lineWidth = R * .08; g.stroke();
      g.fillStyle = '#fff'; g.font = `700 ${R * .5}px "Chakra Petch", sans-serif`; g.textBaseline = 'middle'; g.fillText(b.values[face] * tm + '×', 0, 4);
      g.restore();
      ['Piros', 'Kék'].forEach((t, i) => { const x = W / 2 + (i ? 1 : -1) * Math.min(W * .34, 260); g.fillStyle = i ? '#2b6cb0' : '#c53030'; rr(x - 70, H - 90, 140, 54, 10); g.fill(); if (k >= 1 && i === b.side) { g.strokeStyle = '#5bf0e0'; g.lineWidth = 4; g.stroke(); } g.fillStyle = '#fff'; g.font = '600 13px "Chakra Petch", sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(t, x, H - 70); g.font = '700 22px "Chakra Petch", sans-serif'; g.fillText(b.values[i] * tm + '×', x, H - 46); });
      if (k >= 1) end();
    }

    if (b.type === 'hunt') {
      const L = huntLayout();
      if (b.phase === 'show' && b.t > 1.6) { b.phase = 'shuffle'; b.t = 0; }
      if (b.phase === 'shuffle' && b.t > 1.2) { b.phase = 'aim'; b.t = 0; }
      if (b.phase === 'aim' && b.t > 10) huntShoot(Math.floor(Math.random() * 48));
      if (b.phase === 'reveal') { b.revealT += dt; if (b.revealT > 2.2) end(1.6); }
      const hov = b.phase === 'aim' ? hoverTile() : null;
      for (let i = 0; i < 48; i++) {
        const c = i % 8, r = Math.floor(i / 8);
        let x = L.x + c * L.cw, y = L.y + r * L.ch;
        if (b.phase === 'shuffle') { x += Math.sin(b.t * 14 + i) * 14 * Math.sin(b.t * Math.PI / 1.2); y += Math.cos(b.t * 11 + i * 2) * 10 * Math.sin(b.t * Math.PI / 1.2); }
        const open = b.phase === 'show' || (b.phase === 'reveal' && (i === b.chosen || b.revealT > .9));
        g.fillStyle = open ? (i === b.chosen ? '#e3a15e' : '#16473a') : (i === hov ? '#3f8f72' : '#1f6b52');
        rr(x + 3, y + 3, L.cw - 6, L.ch - 6, 6); g.fill();
        g.fillStyle = open ? (i === b.chosen ? '#2a1405' : 'rgba(233,236,226,.75)') : 'rgba(233,236,226,.25)';
        g.font = `700 ${Math.min(17, L.cw * .28)}px "Chakra Petch", sans-serif`; g.textBaseline = 'middle';
        g.fillText(open ? b.grid[i] * tm + '×' : '★', x + L.cw / 2, y + L.ch / 2 + 1);
      }
      g.textBaseline = 'alphabetic'; g.fillStyle = '#e9ece2'; g.font = '600 15px "Chakra Petch", sans-serif';
      g.fillText(b.phase === 'aim' ? `Célozz és kattints egy mezőre! (${Math.ceil(10 - b.t)} mp)` : b.phase === 'reveal' ? `Találat: ${fmtX(b.mult)}` : 'Jegyezd meg a szorzókat…', W / 2, H - 22);
      if (b.phase === 'aim' && ptr.in) { // célkereszt a kurzoron
        g.strokeStyle = '#ff5b4a'; g.lineWidth = 2; g.beginPath(); g.arc(ptr.x, ptr.y, 18 + Math.sin(now / 120) * 2, 0, TAU); g.moveTo(ptr.x - 28, ptr.y); g.lineTo(ptr.x - 8, ptr.y); g.moveTo(ptr.x + 8, ptr.y); g.lineTo(ptr.x + 28, ptr.y); g.moveTo(ptr.x, ptr.y - 28); g.lineTo(ptr.x, ptr.y - 8); g.moveTo(ptr.x, ptr.y + 8); g.lineTo(ptr.x, ptr.y + 28); g.stroke();
        cvs.style.cursor = 'none';
      } else cvs.style.cursor = '';
    }

    if (b.type === 'pachinko') {
      const n = 16, sw = Math.min(54, (W - 40) / n), x0 = (W - sw * n) / 2, top = 100, rows = 11, rh = (H - top - 90) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c <= n; c++) { const x = x0 + c * sw + (r % 2 ? sw / 2 : 0); if (x > x0 + sw * n) continue; g.fillStyle = 'rgba(233,236,226,.6)'; g.beginPath(); g.arc(x, top + r * rh, 3, 0, TAU); g.fill(); }
      b.slots.forEach((v, i) => { g.fillStyle = b.t > 4.6 && i === b.pick ? '#e3a15e' : '#b83280'; rr(x0 + i * sw + 2, H - 78, sw - 4, 50, 6); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${Math.min(14, sw * .3)}px "Chakra Petch", sans-serif`; g.textBaseline = 'middle'; g.fillText(v * tm, x0 + i * sw + sw / 2, H - 53); });
      const step = .38, segI = Math.floor(b.t / step), frac = (b.t % step) / step;
      const posAt = i => b.start + b.offs.slice(0, i).reduce((a, c) => a + c, 0);
      let px, py;
      if (segI < rows) { const a = posAt(segI), c = posAt(segI + 1); px = x0 + (a + (c - a) * frac) * sw + sw / 2; py = top + (segI + frac * frac) * rh - 8 - Math.sin(frac * Math.PI) * rh * .3; if (frac < dt / step * 1.5) sfx.peg(); }
      else { px = x0 + b.pick * sw + sw / 2; py = Math.min(H - 70, top + rows * rh + (b.t - rows * step) * 300 - 8); }
      g.fillStyle = '#5bf0e0'; g.shadowColor = '#5bf0e0'; g.shadowBlur = 16; g.beginPath(); g.arc(px, py, 9, 0, TAU); g.fill(); g.shadowBlur = 0;
      if (b.t > 4.6) { g.fillStyle = '#e9ece2'; g.font = '700 22px "Chakra Petch", sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(fmtX(b.mult), W / 2, 96); end(); }
    }

    if (b.type === 'chaos') {
      const n = b.segments.length, seg = TAU / n, cx = W / 2, R = Math.min(W * .4, H * .38), cy = H / 2 + 34;
      const k = Math.min(1, b.t / 6.5), a = ease.outQuint(k) * b.a1;
      if (Math.floor(a / seg) !== Math.floor((b.prevA || 0) / seg)) sfx.tick(.8); b.prevA = a;
      const rainbow = ['#e53e3e', '#dd6b20', '#d69e2e', '#38a169', '#3182ce', '#805ad5', '#d53f8c', '#319795'];
      g.save(); g.translate(cx, cy);
      for (let i = 0; i < n; i++) {
        const a0 = a + i * seg - Math.PI / 2;
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a0, a0 + seg); g.closePath(); g.fillStyle = rainbow[i % 8]; g.fill(); g.strokeStyle = '#ffe2b4'; g.lineWidth = 1.5; g.stroke();
        g.save(); g.rotate(a0 + seg / 2); g.translate(R * .78, 0); g.rotate(Math.PI / 2); g.fillStyle = '#fff'; g.font = `700 ${R * .07}px "Chakra Petch", sans-serif`; g.textBaseline = 'middle'; g.fillText(b.segments[i] * tm, 0, 0); g.restore();
      }
      g.fillStyle = '#061d16'; g.beginPath(); g.arc(0, 0, R * .22, 0, TAU); g.fill(); g.strokeStyle = '#e3a15e'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#e3a15e'; g.font = `700 ${R * .1}px "Chakra Petch", sans-serif`; g.textBaseline = 'middle'; g.fillText(k >= 1 ? fmtX(b.mult) : '?', 0, 2);
      g.restore();
      g.fillStyle = '#5bf0e0'; g.beginPath(); g.moveTo(cx, cy - R * .88); g.lineTo(cx - 16, cy - R - 18); g.lineTo(cx + 16, cy - R - 18); g.closePath(); g.fill();
      if (k >= 1) end();
    }
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  paint();
  return () => { dead = true; cr?.destroy(); stopLoop(); stopFit(); ptr.stop(); };
}
