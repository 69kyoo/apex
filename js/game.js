// =====================================================================
//  NYOMVONAL — rejtett játék. Vezesd a forrasztási impulzust a panelen:
//  gyűjtsd az átvezetéseket, kerüld a saját nyomvonaladat és az IC-ket.
// =====================================================================
export function openGame({ api, unlock, toast, chime }) {
  if (document.querySelector('.game-ov')) return;
  const C = 22, COLS = 28, ROWS = 19;
  const ov = document.createElement('div');
  ov.className = 'game-ov';
  ov.innerHTML = `
    <style>
      .game-ov{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:rgba(3,14,10,.78);backdrop-filter:blur(4px);animation:gfade .3s}
      @keyframes gfade{from{opacity:0}}
      .game-box{position:relative;padding:18px;border-radius:8px;background:#0a2a20;box-shadow:0 30px 90px rgba(0,0,0,.6),inset 0 0 0 1px rgba(233,236,226,.14);color:#e9ece2;font:14px "IBM Plex Sans",system-ui,sans-serif;animation:gpop .45s cubic-bezier(.2,.9,.3,1.2)}
      @keyframes gpop{from{transform:scale(.9);opacity:0}}
      .game-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;gap:20px}
      .game-top h2{font:700 22px "Chakra Petch",sans-serif;letter-spacing:.02em;color:#e3a15e}
      .game-top .sc{font:600 16px "Chakra Petch",sans-serif}
      .game-box canvas{display:block;border-radius:4px;max-width:calc(100vw - 60px);height:auto;touch-action:none}
      .game-x{position:absolute;top:10px;right:12px;border:0;background:none;color:#aeb8b2;font-size:22px;cursor:pointer;line-height:1}
      .game-x:hover{color:#fff}
      .game-msg{position:absolute;inset:58px 18px 18px;display:grid;place-items:center;text-align:center;background:rgba(5,28,21,.86);border-radius:4px}
      .game-msg h3{font:700 30px "Chakra Petch",sans-serif;margin-bottom:6px}
      .game-msg p{opacity:.8;margin-bottom:14px;max-width:44ch}
      .game-msg button{height:40px;padding:0 20px;border:0;border-radius:4px;background:#e3a15e;color:#05140f;font:600 15px "Chakra Petch",sans-serif;cursor:pointer}
      .game-msg ol{text-align:left;margin:4px auto 14px;padding-left:22px;max-width:260px;font-size:13.5px}
      .game-msg li{display:flex;justify-content:space-between;gap:16px}
      .game-msg li b{color:#e3a15e}
    </style>
    <div class="game-box" role="dialog" aria-label="Nyomvonal játék">
      <button class="game-x" aria-label="Bezárás">×</button>
      <div class="game-top"><h2>NYOMVONAL</h2><span class="sc">Pont: <b id="g-score">0</b> &nbsp; Szint: <b id="g-lvl">1</b></span></div>
      <canvas width="${COLS * C}" height="${ROWS * C}"></canvas>
      <div class="game-msg" id="g-msg">
        <div>
          <h3>Nyomvonal</h3>
          <p>Vezesd a forrasztási impulzust a nyilakkal (vagy WASD, vagy húzással). Gyűjtsd az átvezetéseket, az arany BGA-golyó 50 pontot ér. Ne zárd rövidre magad, és kerüld az IC-ket.</p>
          <button id="g-start">Indítás</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const cv = ov.querySelector('canvas'), g = cv.getContext('2d'), msg = ov.querySelector('#g-msg');
  const $s = ov.querySelector('#g-score'), $l = ov.querySelector('#g-lvl');
  let snake, dir, nextDir, via, gold, ics, score, level, eaten, tick, timer, alive, sparks, raf;

  const rnd = n => Math.floor(Math.random() * n);
  const hit = (x, y) => snake.some(s => s.x === x && s.y === y) || ics.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  const freeCell = () => { let p; do p = { x: rnd(COLS), y: rnd(ROWS) }; while (hit(p.x, p.y) || (via && p.x === via.x && p.y === via.y)); return p; };

  function reset() {
    snake = [{ x: 6, y: 9 }, { x: 5, y: 9 }, { x: 4, y: 9 }];
    dir = nextDir = { x: 1, y: 0 }; ics = []; score = 0; level = 1; eaten = 0; tick = 150; alive = true; sparks = []; gold = null;
    via = freeCell(); $s.textContent = 0; $l.textContent = 1;
  }
  function step() {
    dir = nextDir;
    const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (h.x < 0 || h.y < 0 || h.x >= COLS || h.y >= ROWS || hit(h.x, h.y)) return die(h);
    snake.unshift(h);
    if (h.x === via.x && h.y === via.y) {
      score += 10 * level; eaten++; chime([520 + eaten * 12], .05, 'square', .025);
      burst(h, '#5bf0e0');
      via = freeCell();
      if (eaten % 5 === 0) {
        level++; tick = Math.max(60, tick - 12); $l.textContent = level;
        for (let k = 0; k < 20; k++) { const r = { x: rnd(COLS - 3), y: rnd(ROWS - 2), w: 2 + rnd(2), h: 2 }; if (Math.abs(r.x - h.x) > 4 || Math.abs(r.y - h.y) > 4) { if (!snake.some(s => s.x >= r.x && s.x < r.x + r.w && s.y >= r.y && s.y < r.y + r.h)) { ics.push(r); break; } } }
      }
      if (!gold && Math.random() < .25) gold = { ...freeCell(), until: performance.now() + 6000 };
    } else snake.pop();
    if (gold && h.x === gold.x && h.y === gold.y) { score += 50; burst(h, '#ffd166'); chime([880, 1320], .06); gold = null; }
    if (gold && performance.now() > gold.until) gold = null;
    $s.textContent = score;
    if (score >= 200) unlock('router');
    timer = setTimeout(step, tick);
  }
  function burst(p, color) { for (let i = 0; i < 18; i++) sparks.push({ x: p.x * C + C / 2, y: p.y * C + C / 2, vx: (Math.random() - .5) * 6, vy: (Math.random() - .5) * 6, life: 1, color }); }
  async function die(h) {
    alive = false; burst(snake[0], '#ff6b5b'); burst(h, '#ffd166'); chime([300, 200, 120], .12, 'sawtooth', .04);
    cv.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 350 });
    unlock('game');
    let board = [];
    try { if (score > 0) await api.submitScore(score); board = await api.topScores(); } catch (e) { toast('A pontszámot nem sikerült menteni.', 3000, 'err'); }
    msg.innerHTML = `<div><h3>Rövidzár!</h3><p>${score} pont, ${level}. szint.</p>
      ${board.length ? `<ol>${board.map(r => `<li><span>${esc(r.profile?.username || 'ismeretlen')}</span><b>${r.score}</b></li>`).join('')}</ol>` : ''}
      <button id="g-start">Újra</button></div>`;
    msg.style.display = '';
    msg.querySelector('#g-start').onclick = start;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function draw(t) {
    g.fillStyle = '#0b3a2b'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(160,220,190,.06)';
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) g.fillRect(x * C + C / 2 - 1, y * C + C / 2 - 1, 2, 2);
    for (const r of ics) {
      g.fillStyle = '#071c15'; g.fillRect(r.x * C + 3, r.y * C + 3, r.w * C - 6, r.h * C - 6);
      g.strokeStyle = 'rgba(233,236,226,.45)'; g.strokeRect(r.x * C + 3.5, r.y * C + 3.5, r.w * C - 7, r.h * C - 7);
      g.fillStyle = '#7d9389';
      for (let i = 0; i < r.w * 3; i++) { g.fillRect(r.x * C + 6 + i * 6.5, r.y * C, 3, 3); g.fillRect(r.x * C + 6 + i * 6.5, (r.y + r.h) * C - 3, 3, 3); }
    }
    // átvezetés
    if (via) { const pulse = 1 + Math.sin(t / 180) * .15; g.fillStyle = '#c9d4ce'; g.beginPath(); g.arc(via.x * C + C / 2, via.y * C + C / 2, 6.5 * pulse, 0, 7); g.fill(); g.fillStyle = '#04150e'; g.beginPath(); g.arc(via.x * C + C / 2, via.y * C + C / 2, 2.6, 0, 7); g.fill(); }
    if (gold) { g.shadowColor = '#ffd166'; g.shadowBlur = 16; g.fillStyle = '#ffd166'; g.beginPath(); g.arc(gold.x * C + C / 2, gold.y * C + C / 2, 6, 0, 7); g.fill(); g.shadowBlur = 0; }
    // nyomvonal
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = alive ? '#e3a15e' : '#8a5a33'; g.lineWidth = 7; g.shadowColor = 'rgba(227,161,94,.8)'; g.shadowBlur = alive ? 10 : 0;
    g.beginPath(); snake.forEach((s, i) => i ? g.lineTo(s.x * C + C / 2, s.y * C + C / 2) : g.moveTo(s.x * C + C / 2, s.y * C + C / 2)); g.stroke();
    g.shadowBlur = 0;
    const hd = snake[0];
    g.fillStyle = alive ? '#5bf0e0' : '#ff6b5b'; g.shadowColor = g.fillStyle; g.shadowBlur = 18;
    g.beginPath(); g.arc(hd.x * C + C / 2, hd.y * C + C / 2, 5.5, 0, 7); g.fill(); g.shadowBlur = 0;
    // szikrák
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.x += s.vx; s.y += s.vy; s.vx *= .94; s.vy *= .94; s.life -= .03;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      g.globalAlpha = s.life; g.fillStyle = s.color; g.fillRect(s.x - 1.5, s.y - 1.5, 3, 3); g.globalAlpha = 1;
    }
    raf = requestAnimationFrame(draw);
  }
  function start() { msg.style.display = 'none'; reset(); clearTimeout(timer); timer = setTimeout(step, tick); }
  const turn = (x, y) => { if (alive && (x !== -dir.x || y !== -dir.y)) nextDir = { x, y }; };
  const keys = e => {
    const k = e.key.toLowerCase();
    const m = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
    if (m) { e.preventDefault(); e.stopPropagation(); turn(...m); }
    if (k === 'escape') close();
    if ((k === ' ' || k === 'enter') && msg.style.display !== 'none') { e.preventDefault(); start(); }
  };
  let sx, sy;
  cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  cv.addEventListener('pointerup', e => { const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.hypot(dx, dy) < 20) return; Math.abs(dx) > Math.abs(dy) ? turn(Math.sign(dx), 0) : turn(0, Math.sign(dy)); });
  function close() { clearTimeout(timer); cancelAnimationFrame(raf); removeEventListener('keydown', keys, true); ov.remove(); }
  addEventListener('keydown', keys, true);
  ov.querySelector('.game-x').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  ov.querySelector('#g-start').onclick = start;
  reset(); raf = requestAnimationFrame(draw);
}
