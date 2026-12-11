// =====================================================================
//  TENGERI PILÓTA — a gép útját (szorzók, rakéták) és a landolást
//  a szerver sorsolja. Itt csak végigrepüljük.
// =====================================================================
import { call, shell, betControl, segmented, pending, fitCanvas, trackPointer, loop, sfx, fmt, fmtX, banner } from '../core.js';

const TAU = Math.PI * 2;

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = '<canvas></canvas>';
  const cvs = stage.querySelector('canvas'), g = cvs.getContext('2d');
  const ptr = trackPointer(cvs);
  let W = 0, H = 0;
  const stopFit = fitCanvas(cvs, (w, h) => { W = w; H = h; });
  const pend = pending();

  const bet = betControl(panel, { key: 'avia', value: 10 });
  const speed = segmented(panel, { label: 'Sebesség', options: [[1, 'Lassú'], [2, 'Normál'], [3, 'Gyors'], [4, 'Turbó']], value: Number(localStorage.getItem('apex-avia-speed')) || 2, onChange: v => localStorage.setItem('apex-avia-speed', v) });
  panel.insertAdjacentHTML('beforeend', `<button class="go" type="button">Felszállás</button>
    <p class="note">Útközben a <b>+</b> és <b>×</b> jelek növelik a nyereményt, a rakéták megfelezik. A végén a gépnek a hajóra kell leszállnia, különben a tengerbe zuhan. Nagyobb sebességnél több szorzó jön, de nehezebb a landolás.</p>`);
  const go = panel.querySelector('.go');

  const clouds = Array.from({ length: 9 }, () => ({ x: Math.random(), y: .08 + Math.random() * .35, s: .5 + Math.random(), z: .3 + Math.random() * .7 }));
  let run = null, worldX = 0, idleT = 0;
  const parts = [], pops = [];

  go.addEventListener('click', async () => {
    if (run && !run.over) return;
    go.disabled = true; bet.disable(true); speed.disable(true);
    const sp = speed.get();
    let res; try { res = await call('casino_avia', { p_bet: bet.get(), p_speed: sp }); }
    catch { go.disabled = false; bet.disable(false); speed.disable(false); return; }
    pend.start(res);
    const gap = [0, 1.5, 1.25, 1.0, .8][sp];
    // forgatókönyv: felszállás → események → megközelítés → landolás/zuhanás
    run = { res, t: 0, bet: bet.get(), gap, counter: 1, alt: .62, altTarget: .45, idx: 0, phase: 'takeoff',
      objs: res.events.map((e, i) => ({ ...e, at: 1.6 + i * gap, alt: .25 + Math.random() * .3, hit: false })), shipT: 1.6 + res.events.length * gap + .6, pitch: 0, crashed: false, landed: false, spd: 1 };
    sfx.whoosh();
  });

  function finish() {
    const r = run.res;
    hist.add(r.land ? fmtX(r.mult) : 'Tenger', r.land);
    if (r.land) { sfx.big(); banner(stage, true, `+${fmt(r.payout)}`, `Sikeres landolás · ${fmtX(r.mult)}`); }
    else { sfx.lose(); banner(stage, false, 'A tengerbe zuhant', `Elúszott ${fmt(run.bet * r.mult)} coin`); }
    const b = cvs.getBoundingClientRect(); pend.finish(r, { left: b.left + W * .3, top: b.top + H * .55, width: 10, height: 10 });
    // a végállapot (gép a hajón / csobbanás) a következő felszállásig látszik
    run.over = true;
    setTimeout(() => { go.disabled = false; bet.disable(false); speed.disable(false); }, 900);
  }

  const stopLoop = loop((dt, now) => {
    idleT += dt;
    const seaY = H * .78;
    let planeX = W * .26, planeY, pitch = 0;
    if (run) {
      run.t += dt;
      const t = run.t;
      worldX += dt * 220 * run.spd;
      if (run.phase === 'takeoff') { run.alt = .62 - Math.min(1, t / 1.6) * .2; if (t > 1.6) run.phase = 'fly'; pitch = -.18; }
      if (run.phase === 'fly') {
        const next = run.objs.find(o => !o.hit);
        if (next) {
          // a gép a következő tárgy magasságára igazodik
          run.alt += (next.alt - run.alt) * Math.min(1, dt * 2.4); pitch = (next.alt - run.alt) * 1.5;
          if (t >= next.at) {
            next.hit = true; run.counter = next.total;
            const px = planeX + 30, py = H * run.alt;
            if (next.type === 'rocket') { sfx.boom(); for (let i = 0; i < 40; i++) parts.push(p(px, py, '#ff5b4a')); run.alt = Math.min(.66, run.alt + .12); pops.push({ x: px, y: py, txt: '÷2', c: '#ff5b4a', life: 1 }); }
            else { sfx.win(); for (let i = 0; i < 18; i++) parts.push(p(px, py, '#5bf0e0')); pops.push({ x: px, y: py, txt: (next.type === 'add' ? '+' : '×') + next.value, c: next.type === 'add' ? '#5bf0e0' : '#e3a15e', life: 1 }); }
          }
        } else if (t > run.shipT - 1.2) run.phase = 'approach';
      }
      if (run.phase === 'approach' || run.phase === 'end') {
        const k = Math.min(1, (t - (run.shipT - 1.2)) / 2.6);
        const deck = (seaY - 24) / H;
        if (run.res.land) { run.alt += ((deck - .03) - run.alt) * Math.min(1, dt * 2.2); pitch = .08 * (1 - k); run.spd = 1 - k * .85; }
        else { const miss = k * k; run.alt = Math.min(.95, run.alt + dt * (.06 + miss * .5)); pitch = .2 + miss * .6; run.spd = 1 - k * .85; }
        if (k >= 1 && run.phase !== 'end') {
          run.phase = 'end';
          if (!run.res.land) { sfx.boom(); for (let i = 0; i < 60; i++) parts.push(p(planeX, seaY, i % 2 ? '#bfe9ff' : '#5bc8e8')); }
          finish();
        }
      }
      planeY = H * run.alt;
    } else { planeY = H * .5 + Math.sin(idleT * 1.4) * 10; pitch = Math.cos(idleT * 1.4) * .05; worldX += dt * 40; }

    // ---- ég és tenger
    const sky = g.createLinearGradient(0, 0, 0, seaY); sky.addColorStop(0, '#08261d'); sky.addColorStop(1, '#1a5a5e'); g.fillStyle = sky; g.fillRect(0, 0, W, seaY);
    const px = ptr.in ? ptr.x / W - .5 : 0, py = ptr.in ? ptr.y / H - .5 : 0;
    // nap/hold
    g.fillStyle = 'rgba(246,200,140,.18)'; g.beginPath(); g.arc(W * .78 - px * 20, H * .2 - py * 12, 46, 0, TAU); g.fill();
    for (const c of clouds) {
      const x = ((c.x * W * 1.4 - worldX * c.z * .4) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * .2 - px * 40 * c.z, y = c.y * H - py * 20 * c.z;
      g.fillStyle = `rgba(233,236,226,${.05 + c.z * .08})`;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(x + i * 26 * c.s, y + (i % 2) * 6, 34 * c.s, 16 * c.s, 0, 0, TAU); g.fill(); }
    }
    // tárgyak
    if (run) for (const o of run.objs) {
      if (o.hit) continue;
      const x = planeX + 30 + (o.at - run.t) * 220 * run.spd, y = H * o.alt;
      if (x > W + 60) continue;
      if (o.type === 'rocket') {
        g.save(); g.translate(x, y); g.rotate(Math.PI); g.fillStyle = '#d0d4d0'; g.fillRect(-18, -5, 30, 10); g.fillStyle = '#ff5b4a'; g.beginPath(); g.moveTo(12, -5); g.lineTo(22, 0); g.lineTo(12, 5); g.fill();
        g.fillStyle = `rgba(255,170,60,${.6 + Math.random() * .4})`; g.beginPath(); g.moveTo(-18, -4); g.lineTo(-30 - Math.random() * 10, 0); g.lineTo(-18, 4); g.fill(); g.restore();
      } else {
        const r = 24 + Math.sin(now / 200 + o.at) * 2;
        g.fillStyle = o.type === 'add' ? 'rgba(91,240,224,.18)' : 'rgba(227,161,94,.2)'; g.beginPath(); g.arc(x, y, r + 8, 0, TAU); g.fill();
        g.fillStyle = o.type === 'add' ? '#0f6e66' : '#a8672b'; g.strokeStyle = o.type === 'add' ? '#5bf0e0' : '#f6c88c'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.font = '700 17px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((o.type === 'add' ? '+' : '×') + o.value, x, y + 1);
      }
    }
    // hajók: indulás (bal) és cél (jobb)
    const ship = (x, label) => {
      g.fillStyle = '#2c3a40'; g.beginPath(); g.moveTo(x - 110, seaY - 22); g.lineTo(x + 120, seaY - 22); g.lineTo(x + 95, seaY + 6); g.lineTo(x - 90, seaY + 6); g.closePath(); g.fill();
      g.fillStyle = '#3d4e55'; g.fillRect(x - 110, seaY - 28, 230, 7); g.fillStyle = '#e9ece2'; for (let i = -100; i < 110; i += 26) g.fillRect(x + i, seaY - 25.5, 12, 2);
      g.fillStyle = '#4a5e66'; g.fillRect(x + 50, seaY - 56, 26, 28); g.fillStyle = '#5bf0e0'; g.fillRect(x + 54, seaY - 50, 18, 5);
      if (label) { g.fillStyle = 'rgba(233,236,226,.6)'; g.font = '600 12px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.fillText(label, x, seaY + 26); }
    };
    if (run && run.t < 2.4) ship(planeX - run.t * 220 * run.spd + 20, '');
    if (!run) ship(W * .26 + 20, '');
    if (run && run.t > run.shipT - 4) {
      // landolásnál a hajó a gép alá ér; zuhanásnál előtte áll meg, elérhetetlen távolságban
      const sx = run.res.land ? Math.max(planeX + 40, planeX + 40 + (run.shipT + 1.4 - run.t) * 220) : planeX + Math.min(W * .55, 320) + Math.max(0, run.shipT + 1.4 - run.t) * 60;
      ship(sx, 'Cél');
    }
    // tenger hullámokkal; a kurzor közelében fodrozódik
    g.fillStyle = '#0c4a57'; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const near = ptr.in ? Math.max(0, 1 - Math.abs(ptr.x - x) / 140) * Math.max(0, 1 - Math.abs(ptr.y - seaY) / 160) : 0;
      g.lineTo(x, seaY + Math.sin((x + worldX) / 40 + now / 500) * 4 + Math.sin((x - worldX * .5) / 17) * 2 + Math.sin(x / 9 - now / 90) * near * 7);
    }
    g.lineTo(W, H); g.closePath(); g.fill();
    g.fillStyle = 'rgba(91,200,232,.12)'; for (let i = 0; i < 30; i++) { const x = ((i * 97 - worldX * .8) % W + W) % W; g.fillRect(x, seaY + 14 + (i * 37) % (H - seaY - 20), 18, 2); }

    // gép
    if (!(run && run.phase === 'end' && !run.res.land && run.t > run.shipT + 1.5)) drawPlane(planeX, Math.min(planeY, seaY - 12), pitch, now);

    // részecskék és feliratok
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt * 1.4; q.vy += 300 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life <= 0) { parts.splice(i, 1); continue; } g.globalAlpha = q.life; g.fillStyle = q.c; g.fillRect(q.x, q.y, 3, 3); g.globalAlpha = 1; }
    for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]; q.life -= dt * .8; q.y -= dt * 50; if (q.life <= 0) { pops.splice(i, 1); continue; } g.globalAlpha = q.life; g.fillStyle = q.c; g.font = '700 30px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.fillText(q.txt, q.x, q.y - 30); g.globalAlpha = 1; }

    // számláló
    const c = run ? run.counter : 1, b = run ? run.bet : bet.get();
    g.fillStyle = 'rgba(2,12,9,.72)'; rr(16, 16, 210, 72, 10); g.fill();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(233,236,226,.6)'; g.font = '600 13px "Chakra Petch", sans-serif'; g.fillText('Nyeremény a fedélzeten', 30, 38);
    g.fillStyle = '#5bf0e0'; g.font = '700 28px "Chakra Petch", sans-serif'; g.fillText(fmt(b * c), 30, 72);
    g.fillStyle = '#e3a15e'; g.font = '700 16px "Chakra Petch", sans-serif'; g.textAlign = 'right'; g.fillText(fmtX(c), 212, 72);
  });

  function drawPlane(x, y, pitch, now) {
    g.save(); g.translate(x, y); g.rotate(pitch);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, 40, 40, 6, 0, 0, TAU); g.fill();
    g.fillStyle = '#e3a15e'; g.beginPath(); g.moveTo(-46, -4); g.quadraticCurveTo(-10, -14, 34, -6); g.quadraticCurveTo(48, -2, 34, 6); g.quadraticCurveTo(-10, 12, -46, 4); g.closePath(); g.fill();
    g.fillStyle = '#c4823f'; g.beginPath(); g.moveTo(-6, 0); g.lineTo(-22, 26); g.lineTo(-10, 26); g.lineTo(12, 2); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-6, -2); g.lineTo(-18, -22); g.lineTo(-8, -22); g.lineTo(10, -3); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-40, -2); g.lineTo(-52, -20); g.lineTo(-44, -20); g.lineTo(-32, -3); g.closePath(); g.fill();
    g.fillStyle = '#5bf0e0'; g.beginPath(); g.ellipse(18, -6, 9, 4, -.2, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(233,236,226,.7)'; g.lineWidth = 2; const s = Math.sin(now / 25) * 12; g.beginPath(); g.moveTo(44, -s); g.lineTo(44, s); g.stroke();
    g.restore();
  }
  const p = (x, y, c) => ({ x, y, vx: (Math.random() - .5) * 360, vy: -Math.random() * 300, life: 1, c });
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  return () => { stopLoop(); stopFit(); ptr.stop(); };
}
