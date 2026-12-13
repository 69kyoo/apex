// =====================================================================
//  COINFLIP — fej vagy írás, igazi (3D) 100 forintossal.
//  Tét: coin és/vagy tárgy. Létrehozod, kiválasztod az oldaladat; aki
//  beszáll, 95–105%-os értékkel teszi meg az ellenkező oldalt. A győztes
//  MINDENT visz (coint és tárgyakat is). Ha nincs ellenfél, hívhatod a
//  házat: ő coinnal száll be, és nyerés esetén a téted 1,95×-ét kapod.
//  A sorsolás a szerveren történik (032_weapons_cases_battle_coinflip.sql).
// =====================================================================
import * as THREE from 'three';
import { api } from '../../backend.js';
import { toast, sfx, fmt, esc, sleep, reduce, setBalance, coinBurst } from '../core.js';
import { ITEMS as META, RARITY_COLOR } from '../../avatar3d/catalog.js';

const SIDE = { fej: 'Fej', iras: 'Írás' };
const icon = it => META[it.item]?.icon || '🎁';
let cssOk = false;
function css() { if (cssOk) return; cssOk = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/battle.css?v=1'; document.head.append(l); }
async function rpc(fn, args) {
  try { return await api.rpc(fn, args); }
  catch (e) { if (!e.cancelled) { toast(esc(e.message || 'Hiba történt'), 'err'); sfx.err(); } throw e; }
}

// ---------------------------------------------------------------- a 100 forintos érme (vásznon rajzolt arcok)
function coinFace(kind) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), m = S / 2;
  // külső ezüst gyűrű
  let gr = g.createRadialGradient(m * .8, m * .7, 20, m, m, m);
  gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(.6, '#b9bec5'); gr.addColorStop(1, '#8a9099');
  g.fillStyle = gr; g.beginPath(); g.arc(m, m, m - 2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(60,64,72,.6)'; g.lineWidth = 6; g.beginPath(); g.arc(m, m, m - 10, 0, Math.PI * 2); g.stroke();
  // belső arany mag (bimetál)
  gr = g.createRadialGradient(m * .85, m * .75, 10, m, m, m * .62);
  gr.addColorStop(0, '#fff0b8'); gr.addColorStop(.45, '#e2b54a'); gr.addColorStop(1, '#a87a1e');
  g.fillStyle = gr; g.beginPath(); g.arc(m, m, m * .6, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(90,60,10,.55)'; g.lineWidth = 4; g.beginPath(); g.arc(m, m, m * .6, 0, Math.PI * 2); g.stroke();
  // körirat a gyűrűn
  const ring = (txt, r, start, size) => {
    g.save(); g.translate(m, m); g.font = `800 ${size}px "Outfit", "Segoe UI", sans-serif`; g.fillStyle = 'rgba(52,56,64,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = .118, bottom = Math.abs(start - Math.PI) < .01; let a = start + (bottom ? 1 : -1) * (txt.length - 1) * step / 2;
    // az alsó körirat is egyenesen olvasható (nem fejjel lefelé)
    for (const ch of txt) { g.save(); g.rotate(bottom ? a - Math.PI : a); g.translate(0, bottom ? r : -r); g.fillText(ch, 0, 0); g.restore(); a += bottom ? -step : step; }
    g.restore();
  };
  const emb = (fill, dark = 'rgba(90,60,10,.6)') => { g.shadowColor = 'rgba(255,255,255,.55)'; g.shadowOffsetX = -2; g.shadowOffsetY = -2; g.fillStyle = fill; return () => { g.shadowColor = dark; g.shadowOffsetX = 3; g.shadowOffsetY = 3; }; };
  if (kind === 'fej') {
    ring('MAGYARORSZÁG', m * .8, 0, 40);
    ring('2026', m * .8, Math.PI, 38);
    // címer (egyszerűsítve): pajzs, bal fele vágások, jobb fele kettős kereszt hármas halmon
    g.save(); g.translate(m, m + 14);
    const shield = () => { g.beginPath(); g.moveTo(-86, -96); g.lineTo(86, -96); g.lineTo(86, 10); g.quadraticCurveTo(86, 92, 0, 118); g.quadraticCurveTo(-86, 92, -86, 10); g.closePath(); };
    g.shadowColor = 'rgba(90,60,10,.7)'; g.shadowOffsetX = 4; g.shadowOffsetY = 5; g.shadowBlur = 4;
    shield(); g.fillStyle = '#c99a32'; g.fill(); g.shadowColor = 'transparent';
    g.save(); shield(); g.clip();
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e9c867' : '#b8862a'; g.fillRect(-86, -96 + i * 27, 86, 27); }
    g.fillStyle = '#b8862a'; g.fillRect(0, -96, 86, 220);
    g.fillStyle = '#e9c867'; g.beginPath(); g.moveTo(10, 118); g.quadraticCurveTo(26, 70, 43, 70); g.quadraticCurveTo(60, 70, 76, 118); g.fill();
    g.fillRect(38, -70, 10, 140); g.fillRect(22, -50, 42, 9); g.fillRect(26, -28, 34, 9);
    g.restore();
    g.strokeStyle = 'rgba(90,60,10,.8)'; g.lineWidth = 5; shield(); g.stroke();
    // korona
    g.fillStyle = '#efcf72'; g.strokeStyle = 'rgba(90,60,10,.8)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-70, -100); g.lineTo(-76, -136); g.lineTo(-38, -116); g.lineTo(0, -150); g.lineTo(38, -116); g.lineTo(76, -136); g.lineTo(70, -100); g.closePath(); g.fill(); g.stroke();
    g.fillRect(-4, -170, 8, 24);
    g.restore();
  } else {
    ring('FORINT', m * .8, 0, 46);
    ring('★  ★  ★', m * .8, Math.PI, 34);
    const sh = emb('#f6da84'); g.font = `900 ${m * .62}px "Outfit", "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('100', m, m - 6); sh(); g.fillStyle = 'rgba(120,80,10,.0)'; g.fillText('100', m, m - 6);
    g.shadowColor = 'transparent';
    g.fillStyle = 'rgba(110,74,10,.9)'; g.font = `800 ${m * .14}px "Outfit", sans-serif`; g.fillText('FORINT', m, m + m * .34);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function edgeTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 32; const g = c.getContext('2d');
  for (let x = 0; x < 1024; x += 8) { g.fillStyle = (x / 8) % 2 ? '#9aa0a8' : '#dfe3e8'; g.fillRect(x, 0, 8, 32); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

// ---------------------------------------------------------------- 3D színpad
function coinStage(host) {
  const canvas = document.createElement('canvas'); canvas.className = 'cf-canvas'; host.append(canvas);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, .1, 50); cam.position.set(0, .4, 7.2); cam.lookAt(0, .3, 0);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x302040, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.PointLight(0xffc93c, 18, 12); rim.position.set(-3, 1, 2); scene.add(rim);
  const geo = new THREE.CylinderGeometry(1, 1, .12, 96, 1); geo.rotateX(Math.PI / 2);
  const mats = [
    new THREE.MeshStandardMaterial({ map: edgeTex(), metalness: .95, roughness: .28 }),
    new THREE.MeshStandardMaterial({ map: coinFace('fej'), metalness: .85, roughness: .3 }),
    new THREE.MeshStandardMaterial({ map: coinFace('iras'), metalness: .85, roughness: .3 }),
  ];
  // a henger kupakjainak UV-ja: az elülső (fej) +Z, a hátsó (írás) −Z
  const coin = new THREE.Mesh(geo, mats); scene.add(coin);
  mats[1].map.center.set(.5, .5); mats[1].map.rotation = Math.PI / 2;
  mats[2].map.center.set(.5, .5); mats[2].map.rotation = -Math.PI / 2;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.1, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .35 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.35; scene.add(shadow);
  // csillámok
  const N = 120, pg = new THREE.BufferGeometry(), pa = new Float32Array(N * 3), pv = [];
  for (let i = 0; i < N; i++) { pa.set([0, -5, 0], i * 3); pv.push(new THREE.Vector3()); }
  pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe27a, size: .07, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(sparks); let sparkT = 0;
  const size = () => { const w = host.clientWidth, h = host.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  size(); const ro = new ResizeObserver(size); ro.observe(host);
  let anim = null, idle = 0, alive = true, last = performance.now();
  coin.rotation.set(-.25, 0, 0);
  const loop = now => {
    if (!alive) return; requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now; idle += dt;
    if (anim) { if (anim(now)) anim = null; }
    else { coin.position.y = Math.sin(idle * 1.6) * .08 + .1; coin.rotation.y = Math.sin(idle * .7) * .35; }
    shadow.scale.setScalar(1 - Math.min(.6, Math.max(0, coin.position.y) * .18)); shadow.material.opacity = .35 - Math.min(.25, Math.max(0, coin.position.y) * .05);
    if (sparkT > 0) {
      sparkT -= dt;
      for (let i = 0; i < N; i++) { const p = pv[i]; p.y -= dt * 3.2; pa[i * 3] += p.x * dt; pa[i * 3 + 1] += p.y * dt; pa[i * 3 + 2] += p.z * dt; }
      pg.attributes.position.needsUpdate = true; sparks.material.opacity = Math.min(1, sparkT);
    }
    r.render(scene, cam);
  };
  requestAnimationFrame(loop);
  return {
    // feldobás: a végén a „res" oldal néz a kamerába
    toss(res, ms = reduce ? 600 : 3400) {
      return new Promise(done => {
        const t0 = performance.now(), turns = reduce ? 1 : 9 + Math.floor(Math.random() * 3);
        const end = Math.PI * 2 * turns + (res === 'iras' ? Math.PI : 0), wob = (Math.random() - .5) * .6;
        sfx.whoosh();
        let lastHalf = 0;
        anim = now => {
          const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
          coin.rotation.x = -.25 * (1 - k) + end * e; coin.rotation.y = wob * Math.sin(k * Math.PI);
          const h = k < .82 ? Math.sin(k / .82 * Math.PI) * 2.6 : Math.abs(Math.sin((k - .82) / .18 * Math.PI * 2)) * .25 * (1 - k) / .18;
          coin.position.y = .1 + h; coin.position.z = Math.sin(k * Math.PI) * 1.2;
          const half = Math.floor(coin.rotation.x / Math.PI); if (half !== lastHalf && k < .8) { lastHalf = half; sfx.tick(1.2 + (half % 2) * .3); }
          if (k >= 1) { coin.rotation.set(end, 0, 0); coin.position.set(0, .1, 0); idle = 0; done(); return true; }
          return false;
        };
      });
    },
    burst(color = 0xffe27a) {
      sparks.material.color.set(color);
      for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3.5; pv[i].set(Math.cos(a) * s, 2 + Math.random() * 3, Math.sin(a) * s * .4); pa.set([0, .2, .3], i * 3); }
      sparkT = 1.6;
    },
    show(side) { coin.rotation.set(side === 'iras' ? Math.PI : 0, 0, 0); },
    dispose() { alive = false; ro.disconnect(); r.dispose(); canvas.remove(); },
  };
}

// ---------------------------------------------------------------- játék
export function mount(root, { me }) {
  css();
  root.classList.add('cf-game');
  root.insertAdjacentHTML('beforeend', `
  <div class="cf">
    <section class="cf-hero">
      <div class="cf-stage" id="cfStage"><div class="cf-result" id="cfResult" hidden></div></div>
      <div class="cf-make">
        <h3>Új pénzfeldobás</h3>
        <div class="cf-sides" role="radiogroup" aria-label="Melyik oldal">
          <button type="button" role="radio" aria-checked="true" data-side="fej"><i class="cf-mini fej"></i><b>Fej</b><small>címer</small></button>
          <button type="button" role="radio" aria-checked="false" data-side="iras"><i class="cf-mini iras">100</i><b>Írás</b><small>„100 forint"</small></button>
        </div>
        <label class="cf-amt"><input id="cfCoins" type="number" min="0" step="100" value="${Number(localStorage.getItem('apex-cf-coins')) || 1000}" aria-label="Coin tét"><span>coin</span></label>
        <div class="cf-quick"><button type="button" data-q=".5">½</button><button type="button" data-q="2">2×</button><button type="button" data-q="1000">1k</button><button type="button" data-q="10000">10k</button><button type="button" data-q="0">0</button></div>
        <details class="cf-items"><summary>🎁 Tárgyat is felteszek <span id="cfPickN"></span></summary><div class="cf-inv" id="cfInv"></div></details>
        <div class="cf-total">Tét összesen: <b id="cfTotal">0</b> coin</div>
        <button type="button" class="cf-go" id="cfCreate">🪙 Feldobás létrehozása</button>
        <p class="cf-note">50–50%. Aki beszáll, ugyanennyit tesz fel (±5%). A győztes visz mindent.</p>
      </div>
    </section>
    <section class="cf-lobby">
      <header><h3>Nyitott feldobások</h3><span class="cf-live">● élő</span></header>
      <div class="cf-list" id="cfOpen"></div>
    </section>
    <section class="cf-hist"><h3>Legutóbbi eredmények</h3><div class="cf-done" id="cfDone"></div></section>
  </div>
  <div class="cf-modal" id="cfJoin" hidden><div class="cf-box"></div></div>`);
  const $ = s => root.querySelector(s);
  const stage = coinStage($('#cfStage'));
  let side = 'fej', inv = [], picked = new Set(), list = { open: [], done: [] }, watching = new Map(), busy = false;

  // ---- feltét
  const pickedValue = () => inv.filter(i => picked.has(i.id)).reduce((s, i) => s + i.value, 0);
  const total = () => Math.max(0, Math.floor(+$('#cfCoins').value || 0)) + pickedValue();
  const upd = () => { $('#cfTotal').textContent = fmt(total()); $('#cfPickN').textContent = picked.size ? `(${picked.size})` : ''; localStorage.setItem('apex-cf-coins', $('#cfCoins').value); };
  root.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => {
    side = b.dataset.side; root.querySelectorAll('[data-side]').forEach(x => x.setAttribute('aria-checked', x === b)); stage.show(side); sfx.tick();
  }));
  root.querySelectorAll('.cf-quick [data-q]').forEach(b => b.addEventListener('click', () => {
    const q = b.dataset.q, el = $('#cfCoins'), v = Math.floor(+el.value || 0);
    el.value = q === '.5' ? Math.floor(v / 2) : q === '2' ? v * 2 : +q; upd(); sfx.tick();
  }));
  $('#cfCoins').addEventListener('input', upd);
  const chip = (it, on) => `<button type="button" class="cf-it ${on ? 'on' : ''}" data-id="${it.id}" style="--rc:${RARITY_COLOR[it.rarity] || '#999'}" title="${esc(it.name)}"><span>${icon(it)}</span><small>${esc(it.name)}</small><em>${fmt(it.value)}</em></button>`;
  function renderInv() { $('#cfInv').innerHTML = inv.filter(i => i.tradable !== false).map(i => chip(i, picked.has(i.id))).join('') || '<p class="cf-empty">Üres a leltárad. Tárgyat ládából, Upgraderből vagy cserével szerezhetsz.</p>'; }
  $('#cfInv').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; const id = +b.dataset.id; picked.has(id) ? picked.delete(id) : picked.size < 10 && picked.add(id); renderInv(); upd(); sfx.tick(); });
  async function loadInv() { try { const r = await api.rpc('inv_list'); inv = r.items || []; picked = new Set([...picked].filter(id => inv.some(i => i.id === id))); renderInv(); upd(); } catch { /* csendben */ } }

  $('#cfCreate').addEventListener('click', async () => {
    if (busy) return; busy = true;
    try {
      const r = await rpc('cf_create', { p_side: side, p_coins: Math.max(0, Math.floor(+$('#cfCoins').value || 0)), p_items: [...picked] });
      setBalance(r.balance); picked.clear(); sfx.chip(); toast(`🪙 Feldobás létrehozva: <b>${SIDE[side]}</b>, ${fmt(r.a_value)} coin. Várunk egy ellenfélre…`);
      watching.set(r.id, 'open'); await loadInv(); await poll();
    } catch { /* toast már ment */ } finally { busy = false; }
  });

  // ---- lobbi
  const itemsRow = arr => arr.length ? `<span class="cf-its">${arr.slice(0, 6).map(i => `<i title="${esc(i.name)}" style="--rc:${RARITY_COLOR[i.rarity] || '#999'}">${icon(i)}</i>`).join('')}${arr.length > 6 ? `<em>+${arr.length - 6}</em>` : ''}</span>` : '';
  function renderLists() {
    $('#cfOpen').innerHTML = list.open.map(f => {
      const mine = f.a === me.id, lo = Math.ceil(f.a_value * .95), hi = Math.floor(f.a_value * 1.05);
      return `<article class="cf-row ${mine ? 'mine' : ''}" data-id="${f.id}">
        <div class="cf-who"><i class="cf-mini ${f.a_side}">${f.a_side === 'iras' ? '100' : ''}</i><div><b>${esc(f.a_name)}</b><small>${SIDE[f.a_side]} · ${fmt(f.a_value)} coin</small></div></div>
        ${itemsRow(f.a_items)}
        <div class="cf-vs">VS</div>
        <div class="cf-acts">${mine
          ? `<button type="button" class="cf-btn gold" data-act="bot">🎅 Ház ellen <small>nyerés: ${fmt(f.a_value + Math.floor(f.a_value * .95))}</small></button><button type="button" class="cf-btn ghost" data-act="cancel">Visszavonás</button>`
          : `<button type="button" class="cf-btn" data-act="join">Beszállok · ${SIDE[f.a_side === 'fej' ? 'iras' : 'fej']} <small>${fmt(lo)}–${fmt(hi)}</small></button>`}</div>
      </article>`;
    }).join('') || '<p class="cf-empty big">Most nincs nyitott feldobás. Hozz létre egyet — vagy próbáld ki a ház ellen! 🎄</p>';
    $('#cfDone').innerHTML = list.done.map(f => {
      const aw = f.win_side === 'a';
      return `<div class="cf-dn"><i class="cf-mini ${f.result}">${f.result === 'iras' ? '100' : ''}</i><span class="${aw ? 'w' : ''}">${esc(f.a_name)}</span><em>vs</em><span class="${aw ? '' : 'w'}">${esc(f.b_name || '?')}</span><b>${fmt(f.a_value + f.b_value)}</b></div>`;
    }).join('') || '<p class="cf-empty">Még nincs eredmény.</p>';
  }
  $('#cfOpen').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b || busy) return;
    const id = +b.closest('[data-id]').dataset.id, f = list.open.find(x => x.id === id); if (!f) return;
    if (b.dataset.act === 'join') { openJoin(f); return; }
    busy = true;
    try {
      if (b.dataset.act === 'cancel') { const r = await rpc('cf_cancel', { p_id: id }); setBalance(r.balance); watching.delete(id); toast('Visszavonva — a tét visszakerült hozzád.'); await loadInv(); }
      if (b.dataset.act === 'bot') { const r = await rpc('cf_bot', { p_id: id }); watching.delete(id); await play(r, true); setBalance(r.balance); await loadInv(); }
      await poll();
    } catch { /* toast */ } finally { busy = false; }
  });

  // ---- beszállás (ablak): automatikusan kitölti a coint a pontos értékre
  function openJoin(f) {
    const lo = Math.ceil(f.a_value * .95), hi = Math.floor(f.a_value * 1.05), my = f.a_side === 'fej' ? 'iras' : 'fej';
    const sel = new Set(); const box = $('#cfJoin .cf-box');
    const val = () => Math.max(0, Math.floor(+box.querySelector('#cfJc').value || 0)) + inv.filter(i => sel.has(i.id)).reduce((s, i) => s + i.value, 0);
    const draw = () => {
      const v = val(), ok = v >= lo && v <= hi;
      box.querySelector('#cfJv').textContent = fmt(v); box.querySelector('#cfJv').className = ok ? 'ok' : 'bad';
      box.querySelector('#cfJgo').disabled = !ok;
      box.querySelector('#cfJinv').innerHTML = inv.filter(i => i.tradable !== false).map(i => chip(i, sel.has(i.id))).join('') || '<p class="cf-empty">Nincs tárgyad.</p>';
    };
    box.innerHTML = `<button type="button" class="cf-x" aria-label="Bezárás">×</button>
      <h3>Beszállás: <b>${esc(f.a_name)}</b> ellen</h3>
      <div class="cf-jside"><i class="cf-mini ${my}">${my === 'iras' ? '100' : ''}</i> Te: <b>${SIDE[my]}</b> · ő: ${SIDE[f.a_side]}</div>
      <div class="cf-jneed">Szükséges tét: <b>${fmt(lo)} – ${fmt(hi)}</b> coin</div>
      ${itemsRow(f.a_items)}
      <label class="cf-amt"><input id="cfJc" type="number" min="0" step="100" value="${f.a_value}"><span>coin</span></label>
      <details class="cf-items"><summary>🎁 Tárgyat teszek fel (a coin automatikusan kiegészül)</summary><div class="cf-inv" id="cfJinv"></div></details>
      <div class="cf-total">A téted: <b id="cfJv">0</b> coin</div>
      <button type="button" class="cf-go" id="cfJgo">🪙 Feldobás!</button>`;
    $('#cfJoin').hidden = false; draw();
    box.querySelector('#cfJc').addEventListener('input', draw);
    box.querySelector('#cfJinv').addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return; const id = +b.dataset.id; sel.has(id) ? sel.delete(id) : sel.size < 10 && sel.add(id);
      const iv = inv.filter(i => sel.has(i.id)).reduce((s, i) => s + i.value, 0); box.querySelector('#cfJc').value = Math.max(0, f.a_value - iv); draw(); sfx.tick();
    });
    const close = () => { $('#cfJoin').hidden = true; };
    box.querySelector('.cf-x').addEventListener('click', close);
    box.querySelector('#cfJgo').addEventListener('click', async () => {
      if (busy) return; busy = true;
      try {
        const r = await rpc('cf_join', { p_id: f.id, p_coins: Math.max(0, Math.floor(+box.querySelector('#cfJc').value || 0)), p_items: [...sel] });
        close(); await play(r, false); setBalance(r.balance); await loadInv(); await poll();
      } catch { /* toast */ } finally { busy = false; }
    });
  }
  $('#cfJoin').addEventListener('click', e => { if (e.target === $('#cfJoin')) $('#cfJoin').hidden = true; });

  // ---- lejátszás: a 3D érme feldobása, eredmény
  async function play(f, vsHouse) {
    const res = $('#cfResult'); res.hidden = true;
    root.querySelector('.cf-hero').classList.add('tossing');
    root.querySelector('.cf-stage').dataset.vs = `${f.a_name} (${SIDE[f.a_side]})  vs  ${f.b_name} (${SIDE[f.a_side === 'fej' ? 'iras' : 'fej']})`;
    await stage.toss(f.result);
    root.querySelector('.cf-hero').classList.remove('tossing');
    const iWon = f.winner === me.id, pot = vsHouse ? f.a_value + Math.floor(f.b_value * .95) : f.a_value + f.b_value;
    if (f.a === me.id || f.b === me.id) dispatchEvent(new CustomEvent('cz:result', { detail: { win: iWon, big: iWon && pot >= 200000 } }));
    res.hidden = false; res.className = 'cf-result ' + (iWon ? 'win' : 'lose');
    res.innerHTML = `<b>${SIDE[f.result]}!</b><span>${iWon ? `Nyertél: +${fmt(pot)} coin értékben 🎉` : f.winner ? `${esc(f.winner === f.a ? f.a_name : f.b_name)} nyert.` : 'A ház nyert — legközelebb!'}</span>`;
    if (iWon) { stage.burst(0xffe27a); sfx.big(); coinBurst(res, pot); } else { stage.burst(0x8f7bff); sfx.lose(); }
    setTimeout(() => { res.hidden = true; }, 5200);
  }

  // ---- frissítés: ha a saját nyitott feldobásomba beszállt valaki, lejátsszuk
  async function poll() {
    try {
      list = await api.rpc('cf_list'); renderLists();
      for (const [id] of watching) {
        if (list.open.some(f => f.id === id)) continue;
        watching.delete(id);
        const f = await api.rpc('cf_get', { p_id: id });
        if (f.status === 'done' && !busy) { busy = true; try { await play(f, f.b_bot); const st = await api.rpc('inv_list'); setBalance(st.balance); inv = st.items || []; renderInv(); } finally { busy = false; } }
      }
    } catch { /* csendben */ }
  }
  const timer = setInterval(poll, 2000);
  loadInv().then(poll).then(() => { for (const f of list.open) if (f.a === me.id) watching.set(f.id, 'open'); });
  return () => { clearInterval(timer); stage.dispose(); root.classList.remove('cf-game'); };
}
