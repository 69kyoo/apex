// =====================================================================
//  PROFILKÉP KÖRBEVÁGÓ — közös modul (Apex + kaszinó)
//  cropImage(file, { size, theme }) → Promise<Blob | null>
//  Húzás, görgős / csípős nagyítás, forgatás, tükrözés, élő előnézet.
// =====================================================================
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function cropImage(file, { size = 512, theme = 'apex', title = 'Profilkép körbevágása' } = {}) {
  if (!file) return null;
  if (file.size > 25e6) throw new Error('Ez a kép túl nagy (max. 25 MB).');
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Ezt a képet nem sikerült beolvasni. Próbálj JPG-t vagy PNG-t.');

  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = `cr-ov ${theme}`;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', title);
    ov.innerHTML = `<div class="cr-card">
        <header class="cr-head"><b>✂️ ${title}</b><small>Húzd a képet a helyére, és nagyíts rá. Ami a körön belül van, az lesz a profilképed.</small></header>
        <div class="cr-main">
          <div class="cr-stage" tabindex="0" aria-label="Kép mozgatása: nyilakkal, nagyítás: + és −">
            <canvas class="cr-cv"></canvas>
            <div class="cr-tip">👆 Húzd · 🖱️ Görgess · 🤏 Csípd</div>
          </div>
          <aside class="cr-side">
            <div class="cr-prevs">
              <div class="cr-pv"><canvas width="168" height="168" class="cr-p1"></canvas><small>Profilkártya</small></div>
              <div class="cr-pv"><canvas width="88" height="88" class="cr-p2"></canvas><small>Chat</small></div>
              <div class="cr-pv"><canvas width="56" height="56" class="cr-p3"></canvas><small>Lista</small></div>
            </div>
            <label class="cr-zoom"><span>🔍</span><input type="range" min="1" max="5" step="0.01" value="1" aria-label="Nagyítás"><b>100%</b></label>
            <label class="cr-zoom"><span>↻</span><input type="range" min="-45" max="45" step="0.5" value="0" aria-label="Döntés" class="cr-tilt"><b>0°</b></label>
            <div class="cr-tools">
              <button type="button" data-a="rot" title="Forgatás 90°">⟳ 90°</button>
              <button type="button" data-a="flip" title="Tükrözés">⇋ Tükör</button>
              <button type="button" data-a="fit" title="Középre igazítás">◎ Középre</button>
              <button type="button" data-a="reset" title="Alaphelyzet">↺ Alap</button>
            </div>
          </aside>
        </div>
        <footer class="cr-foot"><button type="button" class="cr-btn ghost" data-a="cancel">Mégse</button><button type="button" class="cr-btn go" data-a="ok">✨ Kész, ez lesz az</button></footer>
      </div>`;
    document.body.append(ov);
    requestAnimationFrame(() => ov.classList.add('in'));

    const stage = ov.querySelector('.cr-stage'), cv = ov.querySelector('.cr-cv'), g = cv.getContext('2d');
    const zoomIn = ov.querySelector('.cr-zoom input'), zoomTxt = ov.querySelector('.cr-zoom b');
    const tiltIn = ov.querySelector('.cr-tilt'), tiltTxt = tiltIn.parentNode.querySelector('b');
    const pvs = [...ov.querySelectorAll('.cr-pv canvas')];
    const st = { z: 1, x: 0, y: 0, rot: 0, tilt: 0, flip: false, minZ: 1 };
    let S = 0, D = 0, dpr = 1, dragging = false, raf = 0;

    // a kör forgatás után is kör: elég, ha a kép rövidebb oldala kitölti, és a kör középpontja
    // a kép saját (elforgatott) koordinátáiban a megengedett téglalapon belül marad
    const ang = () => (st.rot + st.tilt) * Math.PI / 180;
    const base = () => D / Math.min(bmp.width, bmp.height);
    const clampPos = () => {
      const k = base() * st.z, mx = Math.max(0, (bmp.width * k - D) / 2), my = Math.max(0, (bmp.height * k - D) / 2);
      const a = ang(), c = Math.cos(a), s = Math.sin(a);
      let lx = st.x * c + st.y * s, ly = -st.x * s + st.y * c;          // képernyő → kép koordináták
      lx = Math.max(-mx, Math.min(mx, lx)); ly = Math.max(-my, Math.min(my, ly));
      st.x = lx * c - ly * s; st.y = lx * s + ly * c;                    // vissza
    };
    function layout() {
      const r = stage.getBoundingClientRect();
      S = Math.round(Math.min(r.width, r.height)); D = Math.round(S * .78); dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = S * dpr; cv.height = S * dpr; cv.style.width = cv.style.height = S + 'px';
      draw();
    }
    function paint(ctx, size, d, cx, cy, scaleMul) {
      const k = base() * st.z * scaleMul;
      ctx.save();
      ctx.translate(cx + st.x * scaleMul, cy + st.y * scaleMul);
      ctx.rotate((st.rot + st.tilt) * Math.PI / 180);
      ctx.scale(st.flip ? -k : k, k);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
      ctx.restore();
    }
    function draw() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, S, S);
        paint(g, S, D, S / 2, S / 2, 1);
        // sötétített rész a körön kívül
        g.save();
        g.beginPath(); g.rect(0, 0, S, S); g.arc(S / 2, S / 2, D / 2, 0, Math.PI * 2, true);
        g.fillStyle = dragging ? 'rgba(6,4,20,.48)' : 'rgba(6,4,20,.66)'; g.fill();
        g.restore();
        // harmadoló rács húzás közben
        if (dragging) {
          g.save(); g.beginPath(); g.arc(S / 2, S / 2, D / 2, 0, Math.PI * 2); g.clip();
          g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
          for (let i = 1; i < 3; i++) { const p = S / 2 - D / 2 + D * i / 3; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.moveTo(0, p); g.lineTo(S, p); g.stroke(); }
          g.restore();
        }
        // fénylő gyűrű
        const grd = g.createLinearGradient(S / 2 - D / 2, S / 2 - D / 2, S / 2 + D / 2, S / 2 + D / 2);
        grd.addColorStop(0, theme === 'casino' ? '#ffc93c' : '#3a9d5d'); grd.addColorStop(.5, theme === 'casino' ? '#ff4fa3' : '#16c7d6'); grd.addColorStop(1, theme === 'casino' ? '#7c5cff' : '#e3a15e');
        g.save(); g.shadowColor = theme === 'casino' ? 'rgba(255,79,163,.8)' : 'rgba(22,199,214,.7)'; g.shadowBlur = dragging ? 22 : 14;
        g.lineWidth = 3; g.strokeStyle = grd; g.beginPath(); g.arc(S / 2, S / 2, D / 2, 0, Math.PI * 2); g.stroke(); g.restore();
        // előnézetek
        for (const p of pvs) {
          const c = p.getContext('2d'), n = p.width;
          c.clearRect(0, 0, n, n); c.save(); c.beginPath(); c.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2); c.clip();
          paint(c, n, n, n / 2, n / 2, n / D); c.restore();
        }
        zoomIn.value = st.z; zoomTxt.textContent = Math.round(st.z * 100) + '%';
        tiltIn.value = st.tilt; tiltTxt.textContent = (st.tilt > 0 ? '+' : '') + st.tilt.toFixed(st.tilt % 1 ? 1 : 0) + '°';
      });
    }
    const zoomTo = (nz, cx = S / 2, cy = S / 2) => {
      nz = Math.max(st.minZ, Math.min(5, nz));
      const k = nz / st.z, ox = cx - S / 2, oy = cy - S / 2;
      st.x = (st.x - ox) * k + ox; st.y = (st.y - oy) * k + oy; st.z = nz; clampPos(); draw();
    };
    const animTo = (to, ms = 360) => {
      if (reduce) { Object.assign(st, to); clampPos(); draw(); return; }
      const from = { ...st }, t0 = performance.now();
      const step = now => { const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        for (const k of ['z', 'x', 'y', 'tilt']) if (k in to) st[k] = from[k] + (to[k] - from[k]) * e;
        clampPos(); draw(); if (t < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };

    // --- húzás, csípés
    const pts = new Map(); let start = null;
    stage.addEventListener('pointerdown', e => {
      stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragging = true; stage.classList.add('drag'); ov.querySelector('.cr-tip').classList.add('gone');
      const p = [...pts.values()];
      start = p.length >= 2 ? { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), z: st.z } : { px: e.clientX, py: e.clientY, x: st.x, y: st.y };
      draw();
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = [...pts.values()];
      if (p.length >= 2 && start?.d) { const r = stage.getBoundingClientRect(); zoomTo(start.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / start.d, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top); }
      else if (start && !start.d) { st.x = start.x + e.clientX - start.px; st.y = start.y + e.clientY - start.py; clampPos(); draw(); }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size === 1) { const [p] = pts.values(); start = { px: p.x, py: p.y, x: st.x, y: st.y }; }
      if (!pts.size) { dragging = false; stage.classList.remove('drag'); start = null; draw(); }
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomTo(st.z * Math.exp(-e.deltaY * .0016), e.clientX - r.left, e.clientY - r.top); ov.querySelector('.cr-tip').classList.add('gone'); }, { passive: false });
    stage.addEventListener('dblclick', e => { const r = stage.getBoundingClientRect(); const nz = st.z < 2 ? st.z * 1.8 : 1; if (nz === 1) animTo({ z: 1, x: 0, y: 0 }); else zoomTo(nz, e.clientX - r.left, e.clientY - r.top); });
    stage.addEventListener('keydown', e => {
      const m = e.shiftKey ? 30 : 8, map = { ArrowLeft: [m, 0], ArrowRight: [-m, 0], ArrowUp: [0, m], ArrowDown: [0, -m] };
      if (map[e.key]) { e.preventDefault(); st.x += map[e.key][0]; st.y += map[e.key][1]; clampPos(); draw(); }
      if (e.key === '+' || e.key === '=') zoomTo(st.z * 1.15);
      if (e.key === '-') zoomTo(st.z / 1.15);
    });
    zoomIn.addEventListener('input', () => zoomTo(+zoomIn.value));
    tiltIn.addEventListener('input', () => { st.tilt = +tiltIn.value; clampPos(); draw(); });
    tiltIn.addEventListener('dblclick', () => animTo({ tilt: 0 }));

    function finish(ok) {
      removeEventListener('keydown', onKey, true); removeEventListener('resize', layout);
      let out = null;
      if (ok) {
        const o = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = o.getContext('2d');
        c.fillStyle = '#fff'; c.fillRect(0, 0, size, size);
        paint(c, size, size, size / 2, size / 2, size / D);
        out = new Promise(r => o.toBlob(b => b && b.type === 'image/webp' ? r(b) : o.toBlob(r, 'image/jpeg', .9), 'image/webp', .9));
        ov.classList.add('done');
      }
      ov.classList.remove('in'); ov.classList.add('out');
      setTimeout(() => ov.remove(), ok ? 520 : 300);
      Promise.resolve(out).then(resolve);
    }
    ov.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'cancel') finish(false);
      if (a === 'ok') finish(true);
      if (a === 'rot') { st.rot = (st.rot + 90) % 360; stage.classList.remove('spin'); void stage.offsetWidth; stage.classList.add('spin'); clampPos(); draw(); }
      if (a === 'flip') { st.flip = !st.flip; stage.classList.remove('flipfx'); void stage.offsetWidth; stage.classList.add('flipfx'); draw(); }
      if (a === 'reset') { st.rot = 0; st.flip = false; animTo({ z: 1, x: 0, y: 0, tilt: 0 }); }
      if (a === 'fit') animTo({ x: 0, y: 0 });
    });
    ov.addEventListener('pointerdown', e => { if (e.target === ov) finish(false); });
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); finish(false); } if (e.key === 'Enter' && !e.target.closest('input[type=range]')) { e.preventDefault(); finish(true); } };
    addEventListener('keydown', onKey, true);
    addEventListener('resize', layout);
    requestAnimationFrame(() => { layout(); stage.focus({ preventScroll: true });
      // belépő animáció: a kép a helyére ugrik
      if (!reduce) { st.z = 1.35; draw(); animTo({ z: 1 }, 650); } });
  });
}
