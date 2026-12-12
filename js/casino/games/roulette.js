// =====================================================================
//  RULETT — európai kerék. A nyerőszámot a szerver sorsolja.
// =====================================================================
import { call, shell, betControl, pending, fitCanvas, trackPointer, loop, sfx, fmt, banner, ease, balance } from '../core.js';
import { mountRoulette3D } from '../roulette3d.js';
import { maybeBigWin } from '../bigwin3d.js';

const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = n => n === 0 ? '#1e7a4c' : REDS.has(n) ? '#b7322a' : '#18201d';
const TAU = Math.PI * 2, SEG = TAU / 37;
// mely számokat fed le egy tét (a kerék kiemeléséhez)
const covers = (t, v) => Array.from({ length: 37 }, (_, n) => n).filter(n => ({
  straight: n === v, red: REDS.has(n), black: n > 0 && !REDS.has(n), even: n > 0 && n % 2 === 0, odd: n % 2 === 1,
  low: n >= 1 && n <= 18, high: n >= 19, dozen: n > 0 && Math.floor((n - 1) / 12) + 1 === v, column: n > 0 && (n - 1) % 3 + 1 === v,
}[t]));

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.style.cssText = 'display:grid;grid-template-rows:1fr auto;height:auto;min-height:640px';
  stage.innerHTML = `<div style="position:relative;min-height:330px"><canvas></canvas></div><div class="rt" role="group" aria-label="Rulettasztal"></div>`;
  const cvs = stage.querySelector('canvas'), g = cvs.getContext('2d'), table = stage.querySelector('.rt');
  const ptr = trackPointer(cvs);
  let W = 0, H = 0;
  const stopFit = fitCanvas(cvs, (w, h) => { W = w; H = h; });
  const pend = pending();
  // 3D kerék (Blender-modell); ha nem megy a WebGL, marad a 2D-s rajz
  let r3 = null, dead = false;
  mountRoulette3D(cvs.parentElement).then(r => { if (dead) r?.destroy(); else if (r) { r3 = r; cvs.style.visibility = 'hidden'; } });

  // ---- asztal
  const cells = [];
  const add = (html, cls, type, value, style) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; b.dataset.type = type; if (value != null) b.dataset.value = value; b.style.cssText = style; table.append(b); cells.push(b); return b; };
  add('0', 'z', 'straight', 0, 'grid-column:1;grid-row:1/4');
  for (let c = 0; c < 12; c++) for (let r = 0; r < 3; r++) { const n = c * 3 + (3 - r); add(n, REDS.has(n) ? 'r' : 'k', 'straight', n, `grid-column:${c + 2};grid-row:${r + 1}`); }
  for (let r = 0; r < 3; r++) add('2:1', 'o', 'column', 3 - r, `grid-column:14;grid-row:${r + 1}`);
  ['1–12', '13–24', '25–36'].forEach((t, i) => add(t, 'o', 'dozen', i + 1, `grid-column:${2 + i * 4}/${6 + i * 4};grid-row:4`));
  [['1–18', 'low'], ['Páros', 'even'], ['<span style="color:#ff6b5f">◆</span> Piros', 'red'], ['◆ Fekete', 'black'], ['Páratlan', 'odd'], ['19–36', 'high']]
    .forEach(([t, ty], i) => add(t, 'o', ty, null, `grid-column:${2 + i * 2}/${4 + i * 2};grid-row:5`));

  const bets = new Map(); // "type:value" → összeg
  let lastBets = null, history = [];
  const keyOf = b => `${b.dataset.type}:${b.dataset.value ?? ''}`;
  function paintChips() {
    for (const c of cells) {
      c.querySelector('.chipv')?.remove();
      const v = bets.get(keyOf(c)); if (v) c.insertAdjacentHTML('beforeend', `<span class="chipv">${v >= 1000 ? Math.round(v / 100) / 10 + 'e' : v}</span>`);
    }
    const tot = [...bets.values()].reduce((a, b) => a + b, 0);
    totalEl.textContent = fmt(tot);
    spin.disabled = !tot || spinning;
  }
  let hover = null;
  table.addEventListener('pointerover', e => { const b = e.target.closest('button'); hover = b ? covers(b.dataset.type, b.dataset.value != null ? +b.dataset.value : null) : null; });
  table.addEventListener('pointerleave', () => { hover = null; });
  table.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || spinning) return;
    const k = keyOf(b), tot = [...bets.values()].reduce((a, c) => a + c, 0), v = chip.get();
    if (tot + v > balance()) { sfx.err(); return; }
    history.push(new Map(bets)); bets.set(k, (bets.get(k) || 0) + v); sfx.chip(); paintChips();
  });
  table.addEventListener('contextmenu', e => {
    const b = e.target.closest('button'); if (!b || spinning) return; e.preventDefault();
    history.push(new Map(bets)); bets.delete(keyOf(b)); paintChips();
  });

  // ---- panel
  const chip = betControl(panel, { label: 'Zseton értéke', key: 'roulette', value: 10 });
  panel.insertAdjacentHTML('beforeend', `
    <p class="note">Kattints az asztalra a zseton letételéhez. Jobb klikk leveszi a tétet a mezőről.</p>
    <div class="row3"><button class="mini" data-a="undo" type="button">Vissza</button><button class="mini" data-a="clear" type="button">Törlés</button><button class="mini" data-a="again" type="button">Ismét</button></div>
    <p class="note">Összes tét: <b id="rTot">0</b> coin</p>
    <button class="go" type="button" disabled>Pörgetés</button>
    <p class="note">Kifizetés: szám 35:1, tucat és oszlop 2:1, piros/fekete, páros/páratlan, 1–18/19–36 1:1.</p>`);
  const totalEl = panel.querySelector('#rTot'), spin = panel.querySelector('.go');
  panel.querySelector('[data-a=undo]').addEventListener('click', () => { if (!spinning && history.length) { const h = history.pop(); bets.clear(); h.forEach((v, k) => bets.set(k, v)); paintChips(); } });
  panel.querySelector('[data-a=clear]').addEventListener('click', () => { if (!spinning) { history.push(new Map(bets)); bets.clear(); paintChips(); } });
  panel.querySelector('[data-a=again]').addEventListener('click', () => { if (!spinning && lastBets) { history.push(new Map(bets)); bets.clear(); lastBets.forEach((v, k) => bets.set(k, v)); paintChips(); } });

  // ---- kerék animáció
  let wheelA = 0, ballA = 0, ballR = 1, spinning = false, anim = null, result = null, glowN = null, glowT = 0;
  spin.addEventListener('click', async () => {
    if (spinning || !bets.size) return;
    const payload = [...bets].map(([k, amount]) => { const [type, v] = k.split(':'); return v === '' ? { type, amount } : { type, value: +v, amount }; });
    spinning = true; paintChips();
    let res; try { res = await call('casino_roulette', { p_bets: payload }); } catch { spinning = false; paintChips(); return; }
    pend.start(res); lastBets = new Map(bets); result = res;
    const pocket = ORDER.indexOf(res.number) * SEG;
    const wEnd = wheelA + TAU * 2.2 + Math.random() * TAU;
    const bEnd = wEnd + pocket + SEG / 2;
    anim = { t: 0, dur: 5.6, w0: wheelA, w1: wEnd, b0: bEnd + TAU * 6, b1: bEnd };
    sfx.whoosh();
  });
  let lastTickSeg = -1;
  function finish() {
    const res = result; spinning = false; anim = null;
    glowN = res.number; glowT = 4;
    const cell = cells.find(c => c.dataset.type === 'straight' && +c.dataset.value === res.number);
    cell.classList.remove('hit'); void cell.offsetWidth; cell.classList.add('hit');
    hist.add(String(res.number), res.payout > 0);
    if (res.payout > 0) { sfx.win(); banner(stage, true, `${res.number}`, `+${fmt(res.payout)} coin`); } else { sfx.lose(); banner(stage, false, `${res.number}`, 'Ezúttal nem nyert'); }
    pend.finish(res, cell);
    maybeBigWin(res);
    bets.clear(); paintChips();
  }

  const stopLoop = loop(dt => {
    let kk = null;
    if (anim) {
      anim.t += dt; const k = Math.min(1, anim.t / anim.dur); kk = k;
      wheelA = anim.w0 + (anim.w1 - anim.w0) * ease.outQuint(k);
      ballA = anim.b0 + (anim.b1 - anim.b0) * ease.out(k);
      ballR = k < .62 ? 1 : k < .82 ? 1 - (k - .62) / .2 * .3 + Math.sin((k - .62) * 60) * .025 * (1 - k) : .7;
      const seg = Math.floor(((ballA - wheelA) % TAU + TAU) % TAU / SEG);
      if (k > .55 && seg !== lastTickSeg) { lastTickSeg = seg; if (k < .97) sfx.tick(.7 + (1 - k)); }
      if (k >= 1) finish();
    } else if (!spinning) wheelA += dt * .12;
    if (glowT > 0) glowT -= dt;
    if (r3) {
      const rest = result && !anim;
      r3.render({ wheelA, ballA: rest ? wheelA + ORDER.indexOf(result.number) * SEG + SEG / 2 : ballA, ballR: anim ? ballR : .7, ball: !!(anim || result),
        k: kk, anim: !!anim, hover, glowN, glowT, result: result ? result.number : null });
      return;
    }

    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 + 4, R = Math.min(W * .42, H * .47);
    const tiltX = ptr.in ? (ptr.x - cx) / W * .1 : 0;
    // külső fa perem
    const wood = g.createRadialGradient(cx, cy, R * .8, cx, cy, R * 1.06); wood.addColorStop(0, '#5a3418'); wood.addColorStop(1, '#2a160a');
    g.fillStyle = wood; g.beginPath(); g.arc(cx, cy, R * 1.06, 0, TAU); g.fill();
    g.fillStyle = '#1a0e06'; g.beginPath(); g.arc(cx, cy, R * .9, 0, TAU); g.fill();
    // zsebek
    const rIn = R * .58, rOut = R * .86;
    const hoverSet = hover ? new Set(hover) : null;
    ORDER.forEach((n, i) => {
      const a0 = wheelA + i * SEG - Math.PI / 2, a1 = a0 + SEG;
      g.beginPath(); g.arc(cx, cy, rOut, a0, a1); g.arc(cx, cy, rIn, a1, a0, true); g.closePath();
      g.fillStyle = colorOf(n); g.fill();
      const lit = (hoverSet && hoverSet.has(n)) || (glowT > 0 && glowN === n && Math.sin(glowT * 10) > -0.3);
      if (lit) { g.fillStyle = 'rgba(91,240,224,.45)'; g.fill(); }
      g.strokeStyle = 'rgba(227,161,94,.55)'; g.lineWidth = 1; g.stroke();
      g.save(); g.translate(cx + Math.cos(a0 + SEG / 2) * R * .78, cy + Math.sin(a0 + SEG / 2) * R * .78); g.rotate(a0 + SEG / 2 + Math.PI / 2);
      g.fillStyle = '#fff'; g.font = `700 ${Math.max(9, R * .07)}px "Chakra Petch", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, 0); g.restore();
    });
    // belső kónusz + kereszt
    const cone = g.createRadialGradient(cx - R * .1 + tiltX * R, cy - R * .15, R * .05, cx, cy, rIn);
    cone.addColorStop(0, '#f6c88c'); cone.addColorStop(.5, '#a8672b'); cone.addColorStop(1, '#4a2a10');
    g.fillStyle = cone; g.beginPath(); g.arc(cx, cy, rIn, 0, TAU); g.fill();
    g.save(); g.translate(cx, cy); g.rotate(wheelA);
    g.strokeStyle = '#f6c88c'; g.lineWidth = R * .035; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -rIn * .55); g.stroke(); g.beginPath(); g.arc(0, -rIn * .58, R * .04, 0, TAU); g.fillStyle = '#f6c88c'; g.fill(); }
    g.restore();
    // golyó
    if (anim || result) {
      const br = (anim ? ballR : .7), rr = rIn + (rOut - rIn) * .45 + (R * .98 - (rIn + (rOut - rIn) * .45)) * ((br - .7) / .3);
      const a = (anim ? ballA : wheelA + ORDER.indexOf(result.number) * SEG + SEG / 2) - Math.PI / 2;
      const bx = cx + Math.cos(a) * rr, by = cy + Math.sin(a) * rr;
      const bg = g.createRadialGradient(bx - 2, by - 2, 1, bx, by, R * .04); bg.addColorStop(0, '#fff'); bg.addColorStop(1, '#bfc6c2');
      g.fillStyle = bg; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; g.beginPath(); g.arc(bx, by, R * .035, 0, TAU); g.fill(); g.shadowBlur = 0;
    }
    // eredmény a közepén
    if (result && !anim) {
      g.fillStyle = colorOf(result.number); g.beginPath(); g.arc(cx, cy, R * .16, 0, TAU); g.fill();
      g.strokeStyle = '#e3a15e'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#fff'; g.font = `700 ${R * .16}px "Chakra Petch", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(result.number, cx, cy + 2);
    }
  });
  paintChips();
  return () => { dead = true; r3?.destroy(); stopLoop(); stopFit(); ptr.stop(); };
}
