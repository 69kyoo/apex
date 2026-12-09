// =====================================================================
//  CRASH — a lezuhanási pontot a szerver sorsolja és titokban tartja.
//  szorzó(t) = e^(0.06·t); a kiszállást a szerver órája dönti el.
// =====================================================================
import { call, shell, betControl, pending, fitCanvas, trackPointer, loop, sfx, fmtX, fmt, banner, setBalance, coinBurst } from '../core.js';

const K = 0.06;
const multAt = t => Math.floor(Math.exp(K * t) * 100) / 100;
const timeAt = m => Math.log(m) / K;

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = '<canvas></canvas>';
  const cvs = stage.querySelector('canvas'), g = cvs.getContext('2d');
  const ptr = trackPointer(cvs);
  let W = 0, H = 0;
  const stopFit = fitCanvas(cvs, (w, h) => { W = w; H = h; });
  const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), z: .2 + Math.random() * .8 }));

  const bet = betControl(panel, { key: 'crash', value: 10 });
  panel.insertAdjacentHTML('beforeend', `
    <div class="field"><label for="cAuto">Automatikus kiszállás (üresen hagyható)</label>
      <div class="bet" style="grid-template-columns:1fr auto auto"><input id="cAuto" type="number" min="1.01" step="0.01" placeholder="pl. 2.00" inputmode="decimal">
      <button type="button" class="mini" data-a="1.5">1.5×</button><button type="button" class="mini" data-a="2">2×</button></div></div>
    <button class="go" type="button">Indítás</button>
    <p class="note">A szorzó addig nő, amíg le nem zuhan. Kattints a <b>Kiszállás</b> gombra, mielőtt ez megtörténik. A nyeremény: tét × szorzó.</p>`);
  const autoIn = panel.querySelector('#cAuto'), go = panel.querySelector('.go');
  autoIn.value = localStorage.getItem('apex-crash-auto') || '';
  panel.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { autoIn.value = b.dataset.a; localStorage.setItem('apex-crash-auto', autoIn.value); sfx.tick(); }));
  autoIn.addEventListener('change', () => localStorage.setItem('apex-crash-auto', autoIn.value));
  const pend = pending();

  // állapot: idle | starting | running | cashed (fut tovább, de már kiszálltál) | crashed
  let phase = 'idle', round = null, t0 = 0, crashAt = null, cashedAt = null, polling = 0, shake = 0, endT = 0;
  const trail = [], debris = [];

  function setButton() {
    if (phase === 'running') { go.className = 'go alt'; go.disabled = false; }
    else { go.className = 'go'; go.textContent = 'Indítás'; go.disabled = phase === 'starting' || phase === 'cashed'; }
    bet.disable(phase !== 'idle' && phase !== 'crashed');
    autoIn.disabled = phase !== 'idle' && phase !== 'crashed';
  }

  async function start() {
    const auto = autoIn.value ? Number(autoIn.value) : null;
    phase = 'starting'; setButton();
    try { round = await call('casino_crash_start', { p_bet: bet.get(), p_auto: auto }); }
    catch { phase = 'idle'; setButton(); return; }
    round.bet = bet.get(); round.auto = auto;
    pend.server(round.balance);
    t0 = performance.now() / 1000 - (round.elapsed || 0);
    crashAt = null; cashedAt = null; trail.length = 0; debris.length = 0;
    phase = 'running'; setButton(); sfx.whoosh();
    poll();
  }
  async function poll() {
    const id = round.id;
    while (round && round.id === id && phase === 'running') {
      await new Promise(r => setTimeout(r, 450));
      if (!round || round.id !== id || phase !== 'running') return;
      try { handle(await call('casino_crash_poll', { p_id: id })); } catch { return; }
    }
  }
  async function cashout() {
    if (phase !== 'running') return;
    go.disabled = true;
    try { handle(await call('casino_crash_cashout', { p_id: round.id })); } catch { go.disabled = false; }
  }
  function handle(res) {
    if (res.state === 'running') return;
    if (res.state === 'cashed' && cashedAt == null) {
      cashedAt = Number(res.mult); crashAt = Number(res.crash);
      phase = 'cashed'; setButton();
      sfx.win(); banner(stage, true, fmtX(cashedAt), `+${fmt(res.payout)} coin`);
      const r = cvs.getBoundingClientRect();
      coinBurst({ left: r.left + W * .5, top: r.top + H * .35, width: 10, height: 10 }, res.payout);
      setTimeout(() => setBalance(res.balance), 650);
    }
    if (res.state === 'crashed') { crashAt = Number(res.crash); pend.server(res.balance); }
  }
  go.addEventListener('click', () => phase === 'running' ? cashout() : start());
  addEventListener('keydown', onKey);
  function onKey(e) { if (e.code === 'Space' && !e.target.closest('input')) { e.preventDefault(); go.click(); } }

  function explode(x, y) {
    shake = 1; sfx.boom();
    for (let i = 0; i < 70; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 420; debris.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: Math.random() < .5 ? '#ff5b4a' : '#e3a15e' }); }
  }

  const stopLoop = loop((dt, now) => {
    const t = (phase === 'running' || phase === 'cashed') ? now / 1000 - t0 : endT;
    let m = (phase === 'running' || phase === 'cashed') ? multAt(t) : (crashAt || 1);
    // a lezuhanást itt, a képernyőn játsszuk le, amikor a görbe eléri
    if ((phase === 'running' || phase === 'cashed') && crashAt != null && m >= crashAt) {
      m = crashAt; endT = timeAt(Math.max(1.0001, crashAt));
      const wasCashed = phase === 'cashed';
      phase = 'crashed'; setButton();
      hist.add(fmtX(crashAt), wasCashed);
      if (!wasCashed) banner(stage, false, fmtX(crashAt), 'Lezuhant');
      round = null; crashed = true;
    }
    if (phase === 'running') go.textContent = `Kiszállás · ${fmt(round.bet * m)}`;

    // ---- rajz
    g.save();
    if (shake > 0) { shake = Math.max(0, shake - dt * 2.2); g.translate((Math.random() - .5) * 14 * shake, (Math.random() - .5) * 14 * shake); }
    g.clearRect(-20, -20, W + 40, H + 40);
    // csillagok: a kurzorral ellentétesen mozdulnak (parallaxis)
    const px = ptr.in ? (ptr.x / W - .5) : 0, py = ptr.in ? (ptr.y / H - .5) : 0;
    const speed = phase === 'running' || phase === 'cashed' ? Math.min(3, m * .4) : .05;
    for (const s of stars) {
      s.x -= dt * .02 * s.z * speed; if (s.x < 0) s.x += 1;
      g.fillStyle = `rgba(233,236,226,${.15 + s.z * .4})`;
      g.fillRect(s.x * W - px * 30 * s.z, s.y * H - py * 20 * s.z, s.z * 2, s.z * 2);
    }
    const L = 56, B = H - 40, R = W - 24, T = 30;
    const tMax = Math.max(10, t * 1.15), mMax = Math.max(2, m * 1.18);
    const X = tt => L + (tt / tMax) * (R - L), Y = mm => B - ((mm - 1) / (mMax - 1)) * (B - T);
    // rácsvonalak
    g.strokeStyle = 'rgba(233,236,226,.07)'; g.lineWidth = 1; g.fillStyle = 'rgba(233,236,226,.45)'; g.font = '600 12px "Chakra Petch", sans-serif';
    const stepM = niceStep((mMax - 1) / 5);
    for (let v = 1; v <= mMax; v += stepM) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(fmtX(v), L - 8, Y(v) + 4); }
    const stepT = niceStep(tMax / 6);
    for (let v = 0; v <= tMax; v += stepT) { g.textAlign = 'center'; g.fillText(Math.round(v) + 's', X(v), B + 22); }
    // görbe
    const drawUntil = Math.max(0, t);
    if (phase !== 'idle') {
      g.beginPath(); g.moveTo(X(0), Y(1));
      const n = 80; for (let i = 1; i <= n; i++) { const tt = drawUntil * i / n; g.lineTo(X(tt), Y(Math.exp(K * tt))); }
      const tipX = X(drawUntil), tipY = Y(Math.exp(K * drawUntil));
      g.lineTo(tipX, B); g.lineTo(X(0), B); g.closePath();
      const fill = g.createLinearGradient(0, T, 0, B); fill.addColorStop(0, phase === 'crashed' && !cashedAt ? 'rgba(255,91,74,.22)' : 'rgba(91,240,224,.22)'); fill.addColorStop(1, 'rgba(91,240,224,0)');
      g.fillStyle = fill; g.fill();
      g.beginPath(); g.moveTo(X(0), Y(1));
      for (let i = 1; i <= n; i++) { const tt = drawUntil * i / n; g.lineTo(X(tt), Y(Math.exp(K * tt))); }
      g.strokeStyle = phase === 'crashed' && !cashedAt ? '#ff5b4a' : '#5bf0e0'; g.lineWidth = 3.5; g.shadowColor = g.strokeStyle; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0;
      if (cashedAt) { const cx = X(timeAt(cashedAt)), cy = Y(cashedAt); g.fillStyle = '#e3a15e'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill(); g.font = '700 13px "Chakra Petch", sans-serif'; g.textAlign = 'left'; g.fillText('kiszálltál ' + fmtX(cashedAt), cx + 10, cy - 8); }
      if (phase === 'running' || phase === 'cashed') {
        trail.push({ x: tipX, y: tipY, life: 1 });
        // "impulzus" a görbe végén
        const pg = g.createRadialGradient(tipX, tipY, 0, tipX, tipY, 26); pg.addColorStop(0, 'rgba(255,255,255,.95)'); pg.addColorStop(.3, 'rgba(91,240,224,.7)'); pg.addColorStop(1, 'rgba(91,240,224,0)');
        g.fillStyle = pg; g.beginPath(); g.arc(tipX, tipY, 26, 0, 7); g.fill();
      } else if (crashed) { crashed = false; explode(tipX, tipY); }
    }
    for (let i = trail.length - 1; i >= 0; i--) { const p = trail[i]; p.life -= dt * 2; if (p.life <= 0) { trail.splice(i, 1); continue; } g.fillStyle = `rgba(227,161,94,${p.life * .5})`; g.fillRect(p.x - 1.5 - (1 - p.life) * 20, p.y + (1 - p.life) * 10, 3, 3); }
    for (let i = debris.length - 1; i >= 0; i--) { const p = debris[i]; p.life -= dt * .9; p.vy += 300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life <= 0) { debris.splice(i, 1); continue; } g.globalAlpha = p.life; g.fillStyle = p.c; g.fillRect(p.x, p.y, 4, 4); g.globalAlpha = 1; }
    // célkereszt: a kurzor alatti időpont szorzója
    if (ptr.in && ptr.x > L && ptr.x < R && ptr.y > T && ptr.y < B) {
      const tt = (ptr.x - L) / (R - L) * tMax, mm = Math.exp(K * tt);
      g.setLineDash([4, 6]); g.strokeStyle = 'rgba(227,161,94,.45)'; g.beginPath(); g.moveTo(ptr.x, T); g.lineTo(ptr.x, B); g.moveTo(L, Y(mm)); g.lineTo(R, Y(mm)); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#e3a15e'; g.font = '700 13px "Chakra Petch", sans-serif'; g.textAlign = 'left'; g.fillText(`${fmtX(mm)} · ${tt.toFixed(1)} s`, ptr.x + 8, Math.max(T + 14, Y(mm) - 8));
    }
    // nagy szorzó
    g.textAlign = 'center'; g.font = `700 ${Math.min(96, W / 7)}px "Chakra Petch", sans-serif`;
    g.fillStyle = phase === 'crashed' && !cashedAt ? '#ff5b4a' : phase === 'idle' ? 'rgba(233,236,226,.25)' : '#e9ece2';
    g.fillText(phase === 'idle' ? '1.00×' : fmtX(m), W / 2, H * .38);
    g.font = '600 15px "Chakra Petch", sans-serif'; g.fillStyle = 'rgba(233,236,226,.55)';
    g.fillText(phase === 'idle' ? 'Tedd meg a tétet, és indítsd a kört' : phase === 'crashed' ? (cashedAt ? `Lezuhant ${fmtX(crashAt)}-nél, de te időben kiszálltál` : 'Lezuhant') : phase === 'cashed' ? 'Kiszálltál, a görbe még megy…' : round?.auto ? `Automatikus kiszállás: ${fmtX(round.auto)}` : 'Szóköz = kiszállás', W / 2, H * .38 + 30);
    g.restore();
  });
  let crashed = false;
  setButton();

  return () => { stopLoop(); stopFit(); ptr.stop(); removeEventListener('keydown', onKey); round = null; };
}

function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw || 1))), n = raw / p; return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p; }
