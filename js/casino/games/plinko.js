// =====================================================================
//  PLINKO — a golyó útját a szerver sorsolja, itt csak lepattog rajta.
// =====================================================================
import { call, shell, betControl, segmented, pending, fitCanvas, trackPointer, loop, sfx, fmtX, banner, fmt } from '../core.js';

const TABLE = {
  '8low': [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6], '8mid': [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13], '8high': [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
  '12low': [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10], '12mid': [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33], '12high': [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
  '16low': [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16], '16mid': [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110], '16high': [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
};
// szorzó → szín (hideg = kicsi, réz/vörös = nagy)
const slotColor = m => m >= 100 ? '#ff5b4a' : m >= 10 ? '#f08a4b' : m >= 2 ? '#e3a15e' : m >= 1 ? '#3f8f72' : '#1d5a47';

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = '<canvas></canvas>';
  const cvs = stage.querySelector('canvas'), g = cvs.getContext('2d');
  const pend = pending();
  let rows = Number(localStorage.getItem('apex-plinko-rows')) || 12, risk = localStorage.getItem('apex-plinko-risk') || 'mid';
  let W = 0, H = 0, geo = null;
  const balls = [], sparks = [], slotKick = new Map(), pegGlow = new Map();
  const ptr = trackPointer(cvs);

  function layout() {
    const top = 40, bottom = 64;
    const s = Math.min((W * .92) / (rows + 2), (H - top - bottom) / (rows + .6));
    geo = { s, top, cx: W / 2, pegR: Math.max(2.4, s * .1), ballR: Math.max(5, s * .26), slotY: top + (rows - 1) * s + s * .9 };
  }
  const pegX = (r, i) => geo.cx + (i - (r + 2) / 2) * geo.s;
  const pegY = r => geo.top + r * geo.s;
  const hitX = (r, k) => geo.cx + (k - r / 2) * geo.s;

  const stopFit = fitCanvas(cvs, (w, h) => { W = w; H = h; layout(); });

  // ---- vezérlő
  const bet = betControl(panel, { key: 'plinko', value: 10 });
  const rowSel = segmented(panel, { label: 'Sorok', options: [[8, '8'], [12, '12'], [16, '16']], value: rows, onChange: v => { rows = v; localStorage.setItem('apex-plinko-rows', v); layout(); } });
  const riskSel = segmented(panel, { label: 'Kockázat', options: [['low', 'Alacsony'], ['mid', 'Közepes'], ['high', 'Magas']], value: risk, onChange: v => { risk = v; localStorage.setItem('apex-plinko-risk', v); } });
  panel.insertAdjacentHTML('beforeend', `<button class="go" type="button">Ejtés</button>
    <label class="note" style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="pAuto"> Automata ejtés (2 golyó másodpercenként)</label>
    <p class="note">Egyszerre több golyó is eshet. A sorok és a kockázat váltása csak üres táblán lehetséges.</p>`);
  const go = panel.querySelector('.go'), auto = panel.querySelector('#pAuto');

  let inFlight = 0;
  async function drop() {
    const b = bet.get(), R = rows, rk = risk;
    inFlight++; lockOpts();
    let res;
    try { res = await call('casino_plinko', { p_bet: b, p_rows: R, p_risk: rk }); }
    catch { inFlight--; lockOpts(); auto.checked = false; return; }
    pend.start(res);
    balls.push({ res, R, t: 0, seg: -1, x: geo.cx + (Math.random() - .5) * 4, y: 10, jitter: Array.from({ length: R + 1 }, () => (Math.random() - .5) * geo.s * .12) });
    sfx.tick();
  }
  function lockOpts() { const busy = inFlight > 0 || balls.length > 0; rowSel.disable(busy); riskSel.disable(busy); }
  go.addEventListener('click', drop);
  let autoT = setInterval(() => { if (auto.checked && document.visibilityState === 'visible') drop(); }, 500);

  function land(ball) {
    const { res, R } = ball;
    inFlight--;
    slotKick.set(res.slot, 1);
    const win = res.payout >= bet.get() && res.mult >= 1;
    hist.add(fmtX(res.mult), res.mult >= 1);
    const rect = cvs.getBoundingClientRect();
    pend.finish(res, { left: rect.left + ball.x - 10, top: rect.top + ball.y - 10, width: 20, height: 20 });
    if (res.mult >= 10) { sfx.big(); banner(stage, true, fmtX(res.mult), `+${fmt(res.payout)} coin`); }
    else if (res.mult >= 1) sfx.win(); else sfx.lose();
    for (let i = 0; i < (res.mult >= 2 ? 26 : 8); i++) sparks.push({ x: ball.x, y: ball.y, vx: (Math.random() - .5) * 260, vy: -Math.random() * 260, life: 1, c: slotColor(res.mult) });
    void win;
  }

  // ---- rajz
  const stopLoop = loop(dt => {
    if (!geo) return;
    g.clearRect(0, 0, W, H);
    const { s, pegR, ballR } = geo;
    // tüskék (a kurzor közelében és golyóütéskor felizzanak)
    for (let r = 0; r < rows; r++) for (let i = 0; i < r + 3; i++) {
      const x = pegX(r, i), y = pegY(r), key = r * 100 + i;
      const d = Math.hypot(ptr.x - x, ptr.y - y), near = ptr.in ? Math.max(0, 1 - d / 120) : 0;
      const glow = Math.max(near * .8, pegGlow.get(key) || 0);
      if (pegGlow.has(key)) { const v = pegGlow.get(key) - dt * 2.5; v <= 0 ? pegGlow.delete(key) : pegGlow.set(key, v); }
      const off = near * 3, ang = Math.atan2(y - ptr.y, x - ptr.x);
      g.beginPath(); g.arc(x + Math.cos(ang) * off, y + Math.sin(ang) * off, pegR * (1 + glow * .6), 0, 7);
      g.fillStyle = glow > .05 ? `rgba(91,240,224,${.55 + glow * .45})` : 'rgba(233,236,226,.78)';
      g.shadowColor = '#5bf0e0'; g.shadowBlur = glow * 16; g.fill(); g.shadowBlur = 0;
    }
    // rekeszek
    const tbl = TABLE[rows + risk], sw = s * .9, sh = Math.min(34, s * .8);
    tbl.forEach((m, k) => {
      const x = geo.cx + (k - rows / 2) * s, kick = slotKick.get(k) || 0;
      if (kick) { const v = kick - dt * 3; v <= 0 ? slotKick.delete(k) : slotKick.set(k, v); }
      const y = geo.slotY + Math.sin(kick * Math.PI) * 8;
      const hov = ptr.in && Math.abs(ptr.x - x) < sw / 2 && Math.abs(ptr.y - y - sh / 2) < sh;
      g.fillStyle = slotColor(m); g.globalAlpha = .85 + kick * .15;
      roundRect(g, x - sw / 2, y, sw, sh, 5); g.fill(); g.globalAlpha = 1;
      if (kick || hov) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
      g.fillStyle = m >= 1 ? '#2a1405' : '#cfe6dc'; g.font = `700 ${Math.max(9, Math.min(14, s * .32))}px "Chakra Petch", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(m >= 100 ? m : m + '×', x, y + sh / 2 + 1);
    });
    // golyók
    for (let bi = balls.length - 1; bi >= 0; bi--) {
      const b = balls[bi], R = b.R, path = b.res.path;
      const dur = b.seg < 0 ? .34 : b.seg >= R - 1 ? .26 : .17;
      b.t += dt / dur;
      while (b.t >= 1) {
        b.t -= 1; b.seg++;
        if (b.seg >= 0 && b.seg < R) { const k = path.slice(0, b.seg).reduce((a, c) => a + c, 0); pegGlow.set(b.seg * 100 + k + 1, 1); sfx.peg(); }
        if (b.seg >= R) { land(b); balls.splice(bi, 1); lockOpts(); break; }
      }
      if (b.seg >= R) continue;
      const t = b.t;
      let x0, y0, x1, y1, h;
      const kAt = r => path.slice(0, r).reduce((a, c) => a + c, 0);
      if (b.seg < 0) { x0 = geo.cx; y0 = 6; x1 = hitX(0, 0); y1 = pegY(0) - pegR - ballR; h = 0; }
      else {
        const r = b.seg, k = kAt(r);
        x0 = hitX(r, k) + b.jitter[r]; y0 = pegY(r) - pegR - ballR;
        if (r < R - 1) { x1 = hitX(r + 1, k + path[r]) + b.jitter[r + 1]; y1 = pegY(r + 1) - pegR - ballR; }
        else { x1 = geo.cx + (k + path[r] - R / 2) * s; y1 = geo.slotY - ballR * .2; }
        h = s * .32;
      }
      b.x = x0 + (x1 - x0) * t;
      b.y = b.seg < 0 ? y0 + (y1 - y0) * t * t : y0 + (y1 - y0) * t * t - h * 4 * t * (1 - t) * (1 - t);
      // csóva
      const gr = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, ballR * 2.6);
      gr.addColorStop(0, 'rgba(91,240,224,.35)'); gr.addColorStop(1, 'rgba(91,240,224,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, ballR * 2.6, 0, 7); g.fill();
      const bg = g.createRadialGradient(b.x - ballR * .35, b.y - ballR * .4, 1, b.x, b.y, ballR);
      bg.addColorStop(0, '#ffffff'); bg.addColorStop(.5, '#8ff8ec'); bg.addColorStop(1, '#1fb4a6');
      g.fillStyle = bg; g.beginPath(); g.arc(b.x, b.y, ballR, 0, 7); g.fill();
    }
    // szikrák
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.life -= dt * 1.6; p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      g.globalAlpha = p.life; g.fillStyle = p.c; g.fillRect(p.x, p.y, 3, 3); g.globalAlpha = 1;
    }
  });

  return () => { stopLoop(); stopFit(); ptr.stop(); clearInterval(autoT); };
}

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
