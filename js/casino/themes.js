// =====================================================================
//  KASZINÓ TÉMAMOTOR
//  Minden téma egy teljes vizuális világ: színpaletta, háttér-atmoszféra,
//  fények, saját részecske-viselkedés (canvas jelenet), komponens-stílus
//  (css/themes.css), visszajelző részecske-színek és animáció-karakter.
//  A jelenetek a kurzorra reagálnak, a láthatóságot és a beállított
//  effektszintet figyelembe veszik, játék közben 30 fps-re lassulnak.
// =====================================================================
import * as S from './settings.js';

const TAU = Math.PI * 2, R = Math.random;
const rnd = (a, b) => a + R() * (b - a);

export const THEMES = [
  { id: 'villa', name: 'Seszták-villa', tag: 'Az új ház', desc: 'Vörös bársony, arany stukkó, kristálycsillár, hulló bankjegyek – és a házigazda mindent lát.', fx: ['#f2c14e', '#b8862b', '#fff4dc', '#c2263d'], prev: 'linear-gradient(135deg,#5a0f1e,#2a0710 60%,#f2c14e 150%)' },
  { id: 'classic', name: 'Seszták Neon', tag: 'Az eredeti', desc: 'Lila éjszaka, lebegő kártyajelek és coinok. A ház klasszikusa.', fx: ['#ff4fa3', '#ffc93c', '#3ef0c8', '#7c5cff', '#4fc3ff'], prev: 'linear-gradient(135deg,#2a1d5c,#140f33 55%,#ff4fa3 140%)' },
  { id: 'void', name: 'Dark Void', tag: 'Mélyfekete csend', desc: 'Szinte teljes sötét, egyetlen hideg fényforrás, lassan sodródó porszemek. Elegáns, prémium, halk.', fx: ['#e5e7eb', '#9ca3af', '#ffffff'], prev: 'radial-gradient(circle at 30% 30%,#2a2a33,#050506 60%)' },
  { id: 'light', name: 'Light Luxury', tag: 'Fehér márvány', desc: 'Tiszta fehér felületek, puha árnyékok, aranyozott élek és finom üveghatás. Mint egy monacói szalon délelőtt.', fx: ['#c9a227', '#e8d7a5', '#ffffff', '#b08d57'], prev: 'linear-gradient(135deg,#ffffff,#f1ece2 55%,#d9c08a)' },
  { id: 'chroma', name: 'Chromatic', tag: 'Színkavalkád', desc: 'Élénk, folyton változó színátmenetek, egymásba olvadó színfoltok és vibráló átmenetek.', fx: ['#ff3d77', '#ffb400', '#00d2ff', '#7cff6b', '#b65cff'], prev: 'conic-gradient(from 30deg,#ff3d77,#ffb400,#7cff6b,#00d2ff,#b65cff,#ff3d77)' },
  { id: 'neon', name: 'Neon Cyber', tag: '2099, éjfél', desc: 'Kék-lila-rózsaszín neon, végtelen rácspadló, pásztázó fények és izzó felületek.', fx: ['#00e5ff', '#ff2bd6', '#8b5cff', '#ffffff'], prev: 'linear-gradient(180deg,#0a0420,#2b0a4a 60%,#ff2bd6 140%)' },
  { id: 'horror', name: 'Horror', tag: 'Ne nézz hátra', desc: 'Sűrű köd, vérvörös fények, lassan hulló hamu – és néha mintha valami megmozdulna a sötétben.', fx: ['#b3001b', '#ff2a2a', '#3a0008', '#d9d9d9'], prev: 'radial-gradient(circle at 50% 120%,#5a0010,#0a0204 60%)' },
  { id: 'astral', name: 'Astral', tag: 'Csillagközi', desc: 'Ködfelhők, kozmikus por, csillagok és lebegő fénygömbök. A kaszinó valahol az Androméda mellett.', fx: ['#a78bfa', '#60a5fa', '#f0abfc', '#ffffff'], prev: 'radial-gradient(circle at 70% 30%,#6d28d9,#1e1b4b 45%,#05030f 80%)' },
  { id: 'royale', name: 'Golden Royale', tag: 'Fekete-arany', desc: 'Fekete bársony, fémes arany csillanások, lassan hulló aranypor. Itt a tét is elegáns.', fx: ['#ffd56b', '#c9a227', '#fff1c2', '#8a6a12'], prev: 'linear-gradient(135deg,#0b0905,#1c160a 50%,#c9a227 140%)' },
  { id: 'glitch', name: 'Glitch Reality', tag: 'Hiba a mátrixban', desc: 'Digitális torzulás, RGB-csúszás, villanó adatsávok. Kontrollált káosz – sosem zavaró.', fx: ['#ff0050', '#00f0ff', '#ffffff', '#39ff14'], prev: 'linear-gradient(90deg,#00f0ff 0 8%,#0a0a0f 8% 46%,#ff0050 46% 50%,#0a0a0f 50%)' },
  { id: 'ocean', name: 'Underwater', tag: 'Mélytengeri', desc: 'Mélykék víz, fénysugarak a felszínről, felszálló buborékok és lassú, áramló mozgás.', fx: ['#7dd3fc', '#22d3ee', '#a5f3fc', '#ffffff'], prev: 'linear-gradient(180deg,#0e4f7a,#062a4a 55%,#02111f)' },
  { id: 'dream', name: 'Dreamcore', tag: 'Félálom', desc: 'Pasztell égbolt, lebegő felhők és tárgyak, lassú, szürreális áttűnések.', fx: ['#ffb3de', '#b5e8ff', '#fff3b0', '#cdb4ff'], prev: 'linear-gradient(160deg,#ffd6f0,#cbe7ff 55%,#fff3c4)' },
  { id: 'solder', name: 'Forrasztó Labor', tag: 'Apex-saját', desc: 'Forrasztásgátló-zöld lap, réz vezetősávok, amelyeken áram fut végig – a gyártósor hangulata a kaszinóban.', fx: ['#e3a15e', '#3ef0c8', '#9ef0a8', '#ffffff'], prev: 'linear-gradient(135deg,#0b3d2a,#06261a 55%,#e3a15e 150%)' },
];
export const byId = id => THEMES.find(t => t.id === id) || THEMES[0];

// ---------------------------------------------------------------- jelenetek
const SCENES = {
  // Seszták-villa: damaszt tapéta, bársonyfüggöny, lengő csillárfények, aranypor, hulló bankjegyek
  villa(g, W, H, d, q) {
    const tile = document.createElement('canvas'), ts = Math.round(120 * d); tile.width = tile.height = ts;
    const tg = tile.getContext('2d');
    tg.fillStyle = '#3a0913'; tg.fillRect(0, 0, ts, ts);
    tg.strokeStyle = 'rgba(242,193,78,.10)'; tg.fillStyle = 'rgba(242,193,78,.06)'; tg.lineWidth = 1.4 * d;
    const fleur = (cx, cy, k) => { tg.save(); tg.translate(cx, cy); tg.scale(k, k);
      tg.beginPath(); tg.moveTo(0, -30); tg.bezierCurveTo(14, -20, 14, -4, 0, 6); tg.bezierCurveTo(-14, -4, -14, -20, 0, -30); tg.fill(); tg.stroke();
      tg.beginPath(); tg.moveTo(0, 6); tg.bezierCurveTo(22, 0, 30, 18, 16, 26); tg.moveTo(0, 6); tg.bezierCurveTo(-22, 0, -30, 18, -16, 26); tg.moveTo(-10, 18); tg.lineTo(10, 18); tg.stroke(); tg.restore(); };
    fleur(ts / 2, ts / 2, d); fleur(0, 0, d * .7); fleur(ts, 0, d * .7); fleur(0, ts, d * .7); fleur(ts, ts, d * .7);
    const pat = g.createPattern(tile, 'repeat');
    const dust = Array.from({ length: Math.round(W * H / (14000 * d * d) * q) }, () => ({ x: R() * W, y: R() * H, z: .3 + R(), s: rnd(.8, 2.2) * d, vy: rnd(.04, .16) * d, ph: R() * TAU }));
    const lamps = [.22, .5, .78].map((x, i) => ({ x, ph: i * 1.7, r: rnd(.28, .36) }));
    const notes = []; let nextNote = 2000;
    const curtain = (side, t) => {
      const cw = Math.min(W * .11, 180 * d), x0 = side < 0 ? 0 : W - cw;
      for (let i = 0; i < 6; i++) {
        const fx = x0 + cw * i / 6, sway = Math.sin(t / 2300 + i + side) * 4 * d;
        const gr = g.createLinearGradient(fx, 0, fx + cw / 6, 0);
        gr.addColorStop(0, '#2a0510'); gr.addColorStop(.5, i % 2 ? '#8e1426' : '#a61c30'); gr.addColorStop(1, '#2a0510');
        g.fillStyle = gr; g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx + cw / 6, 0);
        g.quadraticCurveTo(fx + cw / 6 + sway, H * .6, fx + cw / 6 + sway * 2, H); g.lineTo(fx + sway * 2, H); g.quadraticCurveTo(fx + sway, H * .6, fx, 0); g.fill();
      }
      const tx = side < 0 ? cw * .92 : W - cw * .92, ty = H * .48;
      g.strokeStyle = '#f2c14e'; g.lineWidth = 3 * d; g.beginPath(); g.moveTo(side < 0 ? 0 : W, ty - 30 * d); g.quadraticCurveTo(tx, ty, tx, ty + 10 * d); g.stroke();
      g.fillStyle = '#f2c14e'; g.beginPath(); g.ellipse(tx, ty + 22 * d, 7 * d, 14 * d, 0, 0, TAU); g.fill();
      // aranyrojt a tetején
      g.fillStyle = '#b8862b'; g.fillRect(x0, 0, cw, 10 * d);
      for (let k = 0; k < cw; k += 8 * d) { g.beginPath(); g.moveTo(x0 + k, 10 * d); g.lineTo(x0 + k + 4 * d, 20 * d); g.lineTo(x0 + k + 8 * d, 10 * d); g.fill(); }
    };
    return { draw(t, dt, p) {
      g.fillStyle = pat; g.save(); g.translate(-p.tx * .02 * d, -p.ty * .02 * d); g.fillRect(-ts, -ts, W + ts * 2, H + ts * 2); g.restore();
      const v = g.createRadialGradient(W / 2, H * .4, Math.min(W, H) * .2, W / 2, H * .5, Math.max(W, H) * .8);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,0,4,.78)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (const l of lamps) {
        const lx = W * l.x + Math.sin(t / 1900 + l.ph) * 26 * d, ly = 40 * d, R2 = Math.max(W, H) * l.r;
        const gr = g.createRadialGradient(lx, ly, 0, lx, ly, R2);
        gr.addColorStop(0, 'rgba(255,214,140,.30)'); gr.addColorStop(.35, 'rgba(242,170,80,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(lx - R2, 0, R2 * 2, R2 * 1.2);
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + t / 3000, sx = lx + Math.cos(a) * 22 * d, sy = ly + 10 * d + Math.sin(a) * 6 * d;
          g.globalAlpha = .5 + .5 * Math.sin(t / 300 + k * 2 + l.ph); g.fillStyle = '#fff4dc'; g.beginPath(); g.arc(sx, sy, 2 * d, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
      }
      for (const s of dust) {
        s.y += s.vy * s.z * dt; s.x += Math.sin(t / 1600 + s.ph) * .12 * d * dt; if (s.y > H + 4) { s.y = -4; s.x = R() * W; }
        g.globalAlpha = (.25 + .35 * s.z) * (.5 + .5 * Math.sin(t / 700 + s.ph)); g.fillStyle = '#f2c14e'; g.fillRect(s.x, s.y, s.s, s.s);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      nextNote -= dt * 16.67;
      if (nextNote <= 0 && q > .3) { nextNote = rnd(6000, 12000); notes.push({ x: rnd(.15, .85) * W, y: -40 * d, a: R() * TAU, va: rnd(-.03, .03), vy: rnd(.6, 1) * d, ph: R() * TAU, v: [1000, 5000, 10000, 20000][Math.floor(R() * 4)] }); }
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i]; n.y += n.vy * dt; n.a += n.va * dt; const fl = Math.sin(t / 260 + n.ph);
        g.save(); g.translate(n.x + Math.sin(t / 900 + n.ph) * 40 * d, n.y); g.rotate(n.a); g.scale(1, .55 + .45 * Math.abs(fl));
        g.globalAlpha = .55; g.fillStyle = n.v >= 10000 ? '#7a5c2e' : '#3d6b4a'; g.fillRect(-36 * d, -17 * d, 72 * d, 34 * d);
        g.strokeStyle = 'rgba(255,244,220,.6)'; g.lineWidth = 1.5 * d; g.strokeRect(-32 * d, -13 * d, 64 * d, 26 * d);
        g.fillStyle = '#fff4dc'; g.font = `900 ${12 * d}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n.v.toLocaleString('hu-HU') + ' Ft', 0, 0);
        g.restore(); if (n.y > H + 60 * d) notes.splice(i, 1);
      }
      g.globalAlpha = 1;
      curtain(-1, t); curtain(1, t);
    } };
  },
  classic(g, W, H, d, q) {
    const COLS = ['#ff4fa3', '#ffc93c', '#3ef0c8', '#7c5cff', '#4fc3ff', '#ff8a3d'], GL = ['♠', '♥', '♦', '♣', '7', '★'];
    const items = Array.from({ length: Math.round(W * H / (26000 * d * d) * q) }, (_, i) => {
      const kind = i % 7 === 0 ? 'glyph' : i % 3 === 0 ? 'dash' : 'dot';
      return { kind, x: R() * W, y: R() * H, z: .3 + R() * 1.2, r: (kind === 'glyph' ? 26 + R() * 34 : 2 + R() * 3.5) * d, c: COLS[i % 6], gl: GL[i % 6], a: R() * TAU, va: (R() - .5) * .01, vy: -(.08 + R() * .25) * d, ph: R() * TAU };
    });
    return { draw(t, dt, p) {
      g.clearRect(0, 0, W, H);
      for (const it of items) {
        it.y += it.vy * it.z * dt; it.a += it.va * dt;
        if (it.y < -80) { it.y = H + 60; it.x = R() * W; }
        let x = it.x - p.tx * it.z * .06 * d, y = it.y - p.ty * it.z * .06 * d;
        const dx = x - p.x, dy = y - p.y, dd = Math.hypot(dx, dy), RR = 140 * d;
        if (dd < RR && dd > 0) { const k = (1 - dd / RR) * 34 * d; x += dx / dd * k; y += dy / dd * k; }
        const tw = .55 + .45 * Math.sin(t / 900 + it.ph);
        g.save(); g.translate(x, y); g.rotate(it.a);
        if (it.kind === 'glyph') { g.globalAlpha = .09 + .06 * tw; g.fillStyle = it.c; g.font = `900 ${it.r}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.gl, 0, 0); }
        else if (it.kind === 'dash') { g.globalAlpha = .45 * tw; g.fillStyle = it.c; g.fillRect(-it.r * 2, -it.r / 2.4, it.r * 4, it.r / 1.2); }
        else { g.globalAlpha = .5 * tw; g.fillStyle = it.c; g.beginPath(); g.arc(0, 0, it.r, 0, TAU); g.fill(); }
        g.restore();
      }
      g.globalAlpha = 1;
    } };
  },
  void(g, W, H, d, q) {
    const dust = Array.from({ length: Math.round(W * H / (9000 * d * d) * q) }, () => ({ x: R() * W, y: R() * H, z: R(), s: rnd(.4, 1.6) * d, vx: rnd(-.05, .05) * d, vy: rnd(-.08, -.02) * d, ph: R() * TAU }));
    return { draw(t, dt, p) {
      g.fillStyle = '#030304'; g.fillRect(0, 0, W, H);
      const lx = W * .5 + p.tx * .15 * d, ly = H * .18 + p.ty * .1 * d;
      const gr = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * .7);
      gr.addColorStop(0, 'rgba(160,170,190,.10)'); gr.addColorStop(.4, 'rgba(60,64,80,.04)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (const s of dust) {
        s.x += s.vx * dt; s.y += s.vy * dt; if (s.y < -4) { s.y = H + 4; s.x = R() * W; } if (s.x < -4) s.x = W; if (s.x > W + 4) s.x = 0;
        const near = Math.max(0, 1 - Math.hypot(s.x - p.x, s.y - p.y) / (180 * d));
        g.globalAlpha = (.12 + .5 * s.z) * (.6 + .4 * Math.sin(t / 1400 + s.ph)) + near * .5;
        g.fillStyle = '#e8eaf0'; g.fillRect(s.x, s.y, s.s, s.s);
      }
      g.globalAlpha = 1;
    } };
  },
  light(g, W, H, d, q) {
    const bok = Array.from({ length: Math.round(26 * q) }, () => ({ x: R() * W, y: R() * H, r: rnd(30, 120) * d, a: rnd(.04, .14), vx: rnd(-.12, .12) * d, vy: rnd(-.1, .1) * d, gold: R() < .45 }));
    let sweep = 0;
    return { draw(t, dt, p) {
      const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#fbfaf7'); bg.addColorStop(.6, '#f2eee6'); bg.addColorStop(1, '#e9e1d1');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (const b of bok) {
        b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < -b.r) b.x = W + b.r; if (b.x > W + b.r) b.x = -b.r; if (b.y < -b.r) b.y = H + b.r; if (b.y > H + b.r) b.y = -b.r;
        const gr = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        gr.addColorStop(0, b.gold ? `rgba(214,178,92,${b.a})` : `rgba(255,255,255,${b.a * 3})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill();
      }
      // lassú fényes csík (mint üvegen a tükröződés)
      sweep = (sweep + dt * .0018) % 1.6;
      const sx = (sweep - .3) * W * 1.4;
      const sg = g.createLinearGradient(sx - 200 * d, 0, sx + 200 * d, H * .4);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,255,255,.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg; g.fillRect(0, 0, W, H);
      const pg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 260 * d); pg.addColorStop(0, 'rgba(214,178,92,.10)'); pg.addColorStop(1, 'rgba(214,178,92,0)');
      g.fillStyle = pg; g.fillRect(0, 0, W, H);
    } };
  },
  chroma(g, W, H, d, q) {
    const blobs = Array.from({ length: Math.round(7 * Math.max(.6, q)) }, (_, i) => ({ h: i * 52, x: R() * W, y: R() * H, r: rnd(.25, .45) * Math.max(W, H), vx: rnd(-.4, .4) * d, vy: rnd(-.4, .4) * d }));
    const rib = Array.from({ length: Math.round(40 * q) }, () => ({ x: R() * W, y: R() * H, l: rnd(20, 60) * d, a: R() * TAU, v: rnd(.4, 1.2) * d, h: R() * 360 }));
    return { draw(t, dt, p) {
      g.fillStyle = '#12091f'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (const b of blobs) {
        b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < 0 || b.x > W) b.vx *= -1; if (b.y < 0 || b.y > H) b.vy *= -1;
        const h = (b.h + t / 40) % 360, x = b.x + (p.x - W / 2) * .04, y = b.y + (p.y - H / 2) * .04;
        const gr = g.createRadialGradient(x, y, 0, x, y, b.r); gr.addColorStop(0, `hsla(${h},95%,60%,.32)`); gr.addColorStop(1, `hsla(${h},95%,50%,0)`);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
      for (const r of rib) {
        r.a += Math.sin(t / 1200 + r.x * .001) * .02 * dt; r.x += Math.cos(r.a) * r.v * dt; r.y += Math.sin(r.a) * r.v * dt;
        if (r.x < -50) r.x = W + 50; if (r.x > W + 50) r.x = -50; if (r.y < -50) r.y = H + 50; if (r.y > H + 50) r.y = -50;
        g.strokeStyle = `hsla(${(r.h + t / 20) % 360},100%,65%,.55)`; g.lineWidth = 2.2 * d; g.lineCap = 'round';
        g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(r.x - Math.cos(r.a) * r.l, r.y - Math.sin(r.a) * r.l); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    } };
  },
  neon(g, W, H, d, q) {
    const lines = Array.from({ length: Math.round(18 * q) }, () => ({ x: R() * W, y: R() * H * .55, w: rnd(60, 220) * d, v: rnd(1.5, 5) * d, c: R() < .5 ? '#00e5ff' : '#ff2bd6' }));
    let off = 0;
    return { draw(t, dt, p) {
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05010f'); sky.addColorStop(.55, '#1a0636'); sky.addColorStop(1, '#2a0a3f');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const hz = H * .58, vx = W / 2 + (p.x - W / 2) * .08;
      // napkorong
      const sun = g.createLinearGradient(0, hz - 220 * d, 0, hz); sun.addColorStop(0, '#ff2bd6'); sun.addColorStop(1, '#ffb000');
      g.save(); g.globalAlpha = .55; g.fillStyle = sun; g.beginPath(); g.arc(vx, hz, 170 * d, Math.PI, 0); g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 7; i++) g.fillRect(vx - 180 * d, hz - (14 + i * 22) * d, 360 * d, (3 + i * 1.4) * d);
      g.restore();
      // rácspadló
      off = (off + dt * .9 * d) % (40 * d);
      g.strokeStyle = 'rgba(0,229,255,.55)'; g.lineWidth = 1.2 * d; g.shadowColor = '#00e5ff'; g.shadowBlur = 8 * d;
      g.beginPath();
      for (let i = -24; i <= 24; i++) { g.moveTo(vx + i * 8 * d, hz); g.lineTo(vx + i * 140 * d, H); }
      for (let z = 0; z < 22; z++) { const k = (z * 40 * d + off) / (22 * 40 * d), y = hz + (H - hz) * k * k; g.moveTo(0, y); g.lineTo(W, y); }
      g.stroke(); g.shadowBlur = 0;
      for (const l of lines) { l.x += l.v * dt; if (l.x > W + l.w) { l.x = -l.w; l.y = R() * hz; } const gr = g.createLinearGradient(l.x - l.w, 0, l.x, 0); gr.addColorStop(0, 'transparent'); gr.addColorStop(1, l.c); g.fillStyle = gr; g.fillRect(l.x - l.w, l.y, l.w, 1.6 * d); }
      // pásztázó csík
      g.fillStyle = 'rgba(255,255,255,.035)'; for (let y = (t / 12) % (4 * d); y < H; y += 4 * d) g.fillRect(0, y, W, 1);
    } };
  },
  horror(g, W, H, d, q) {
    const fog = Array.from({ length: Math.round(14 * Math.max(.6, q)) }, () => ({ x: R() * W, y: H * rnd(.3, 1.05), r: rnd(.2, .45) * W, v: rnd(.08, .3) * d, a: rnd(.05, .12) }));
    const ash = Array.from({ length: Math.round(W * H / (14000 * d * d) * q) }, () => ({ x: R() * W, y: R() * H, s: rnd(.6, 2) * d, vy: rnd(.15, .5) * d, sw: R() * TAU, ember: R() < .18 }));
    let flick = 0, nextFlick = 4000, eyes = 0;
    return { draw(t, dt, p) {
      g.fillStyle = '#050102'; g.fillRect(0, 0, W, H);
      const rg = g.createRadialGradient(W / 2, H * 1.1, 0, W / 2, H * 1.1, H * .9); rg.addColorStop(0, 'rgba(120,0,16,.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
      for (const f of fog) {
        f.x += f.v * dt; if (f.x - f.r > W) f.x = -f.r;
        const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); gr.addColorStop(0, `rgba(170,160,165,${f.a})`); gr.addColorStop(1, 'rgba(170,160,165,0)');
        g.fillStyle = gr; g.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }
      for (const a of ash) {
        a.y += a.vy * dt; a.sw += .02 * dt; a.x += Math.sin(a.sw) * .3 * d;
        if (a.y > H + 4) { a.y = -4; a.x = R() * W; }
        g.globalAlpha = a.ember ? .5 + .5 * Math.sin(t / 200 + a.sw) : .35; g.fillStyle = a.ember ? '#ff3b1f' : '#9a9696';
        g.fillRect(a.x, a.y, a.s, a.s);
      }
      g.globalAlpha = 1;
      // ritka villanás és két vörös szem a sötétben (finoman)
      nextFlick -= dt * 16.7;
      if (nextFlick < 0) { flick = 1; nextFlick = rnd(6000, 14000); eyes = R() < .5 ? 1 : 0; }
      if (flick > 0) { flick -= .04 * dt; g.fillStyle = `rgba(255,20,30,${Math.max(0, flick) * .12})`; g.fillRect(0, 0, W, H); }
      if (eyes > 0) { eyes -= .006 * dt; const ex = W * .82, ey = H * .7; g.globalAlpha = Math.max(0, Math.sin(eyes * Math.PI)) * .7; g.fillStyle = '#ff1a1a'; g.shadowColor = '#ff0000'; g.shadowBlur = 14 * d; g.beginPath(); g.ellipse(ex, ey, 4 * d, 2 * d, 0, 0, TAU); g.ellipse(ex + 18 * d, ey, 4 * d, 2 * d, 0, 0, TAU); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1; }
      const vg = g.createRadialGradient(p.x, p.y, 40 * d, p.x, p.y, Math.max(W, H) * .65); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.65)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    } };
  },
  astral(g, W, H, d, q) {
    const stars = Array.from({ length: Math.round(W * H / (3200 * d * d) * q) }, () => ({ x: R() * W, y: R() * H, z: R(), ph: R() * TAU }));
    const orbs = Array.from({ length: Math.round(9 * q) + 2 }, () => ({ x: R() * W, y: R() * H, r: rnd(3, 8) * d, vx: rnd(-.25, .25) * d, vy: rnd(-.25, .25) * d, h: rnd(200, 320) }));
    const neb = Array.from({ length: 5 }, (_, i) => ({ x: R() * W, y: R() * H, r: rnd(.3, .6) * Math.max(W, H), h: [270, 220, 300, 200, 320][i] }));
    let shoot = null;
    return { draw(t, dt, p) {
      g.fillStyle = '#04020d'; g.fillRect(0, 0, W, H);
      for (const n of neb) { const gr = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r); gr.addColorStop(0, `hsla(${n.h},80%,45%,.16)`); gr.addColorStop(1, 'hsla(0,0%,0%,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
      for (const s of stars) {
        const x = s.x - p.tx * s.z * .08 * d, y = s.y - p.ty * s.z * .08 * d;
        g.globalAlpha = (.25 + .75 * s.z) * (.5 + .5 * Math.sin(t / (600 + s.z * 900) + s.ph)); g.fillStyle = '#fff';
        g.fillRect(x, y, s.z > .9 ? 2 * d : d, s.z > .9 ? 2 * d : d);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'lighter';
      for (const o of orbs) {
        o.x += o.vx * dt; o.y += o.vy * dt; if (o.x < 0 || o.x > W) o.vx *= -1; if (o.y < 0 || o.y > H) o.vy *= -1;
        const gr = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 6); gr.addColorStop(0, `hsla(${o.h},90%,75%,.9)`); gr.addColorStop(.2, `hsla(${o.h},90%,60%,.3)`); gr.addColorStop(1, 'hsla(0,0%,0%,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(o.x, o.y, o.r * 6, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      if (!shoot && R() < .002 * dt) shoot = { x: rnd(0, W), y: rnd(0, H * .5), k: 0 };
      if (shoot) { shoot.k += .02 * dt; const x = shoot.x + shoot.k * 400 * d, y = shoot.y + shoot.k * 160 * d; const gr = g.createLinearGradient(x - 120 * d, y - 48 * d, x, y); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.9)'); g.strokeStyle = gr; g.lineWidth = 2 * d; g.beginPath(); g.moveTo(x - 120 * d, y - 48 * d); g.lineTo(x, y); g.stroke(); if (shoot.k > 1) shoot = null; }
    } };
  },
  royale(g, W, H, d, q) {
    const dust = Array.from({ length: Math.round(W * H / (7000 * d * d) * q) }, () => ({ x: R() * W, y: R() * H, s: rnd(.6, 2.4) * d, vy: rnd(.1, .4) * d, ph: R() * TAU, sw: rnd(.2, .8) }));
    let sweep = 0;
    return { draw(t, dt, p) {
      const bg = g.createRadialGradient(W / 2, H * .3, 0, W / 2, H * .3, Math.max(W, H)); bg.addColorStop(0, '#1b1408'); bg.addColorStop(.6, '#0a0805'); bg.addColorStop(1, '#030201');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // art deco legyező a háttérben
      g.save(); g.translate(W / 2, H * 1.05); g.strokeStyle = 'rgba(201,162,39,.08)'; g.lineWidth = 1.4 * d;
      for (let i = 0; i < 24; i++) { const a = Math.PI + i * Math.PI / 23; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * H * 1.2, Math.sin(a) * H * 1.2); g.stroke(); }
      for (let r = 1; r < 8; r++) { g.beginPath(); g.arc(0, 0, r * H * .14, Math.PI, 0); g.stroke(); }
      g.restore();
      for (const s of dust) {
        s.y += s.vy * dt; s.x += Math.sin(t / 1600 + s.ph) * s.sw * .3 * d; if (s.y > H + 3) { s.y = -3; s.x = R() * W; }
        const tw = .5 + .5 * Math.sin(t / 300 + s.ph * 3);
        g.globalAlpha = .25 + .65 * tw; g.fillStyle = tw > .92 ? '#fff6d6' : '#d9b347';
        g.beginPath(); g.arc(s.x, s.y, s.s * (tw > .92 ? 1.6 : 1), 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      sweep = (sweep + dt * .0012) % 1.8;
      const sx = (sweep - .4) * W * 1.5, sg = g.createLinearGradient(sx - 160 * d, 0, sx + 160 * d, H);
      sg.addColorStop(0, 'rgba(255,214,107,0)'); sg.addColorStop(.5, 'rgba(255,214,107,.07)'); sg.addColorStop(1, 'rgba(255,214,107,0)');
      g.fillStyle = sg; g.fillRect(0, 0, W, H);
      const pg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 220 * d); pg.addColorStop(0, 'rgba(255,214,107,.08)'); pg.addColorStop(1, 'rgba(255,214,107,0)'); g.fillStyle = pg; g.fillRect(0, 0, W, H);
    } };
  },
  glitch(g, W, H, d, q) {
    const cols = Array.from({ length: Math.round(W / (18 * d)) }, () => ({ y: R() * H, v: rnd(1, 4) * d, l: Math.floor(rnd(6, 22)) }));
    let burstT = 0, next = 2500;
    const glyph = () => String.fromCharCode(0x30A0 + Math.floor(R() * 96));
    return { draw(t, dt, p) {
      g.fillStyle = 'rgba(6,6,10,.35)'; g.fillRect(0, 0, W, H);
      g.font = `${12 * d}px monospace`;
      if (q > 0) cols.forEach((c, i) => {
        if (i % (q >= 1 ? 2 : 4)) return;
        c.y += c.v * dt; if (c.y - c.l * 14 * d > H) c.y = -R() * 200;
        for (let k = 0; k < c.l; k++) { g.fillStyle = k === 0 ? '#e8fff0' : `rgba(57,255,20,${(1 - k / c.l) * .35})`; g.fillText(glyph(), i * 18 * d, c.y - k * 14 * d); }
      });
      next -= dt * 16.7;
      if (next < 0) { burstT = 1; next = rnd(1800, 5200); }
      if (burstT > 0) {
        burstT -= .05 * dt;
        for (let i = 0; i < 6; i++) {
          const y = R() * H, h = rnd(4, 26) * d, off = rnd(-30, 30) * d;
          try { g.drawImage(g.canvas, 0, y, W, h, off, y, W, h); } catch {}
          g.fillStyle = R() < .5 ? 'rgba(255,0,80,.18)' : 'rgba(0,240,255,.18)'; g.fillRect(0, y, W, h);
        }
      }
      // RGB-csúszás a kurzor körül
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(255,0,80,.06)'; g.fillRect(p.x - 120 * d + 3 * d, p.y - 2 * d, 240 * d, 4 * d);
      g.fillStyle = 'rgba(0,240,255,.06)'; g.fillRect(p.x - 120 * d - 3 * d, p.y - 1 * d, 240 * d, 2 * d);
      g.globalCompositeOperation = 'source-over';
    } };
  },
  ocean(g, W, H, d, q) {
    const bub = Array.from({ length: Math.round(W * H / (16000 * d * d) * q) + 6 }, () => ({ x: R() * W, y: R() * H, r: rnd(1, 6) * d, v: rnd(.3, 1.2) * d, ph: R() * TAU }));
    const plank = Array.from({ length: Math.round(W * H / (6000 * d * d) * q) }, () => ({ x: R() * W, y: R() * H, s: rnd(.5, 1.8) * d, ph: R() * TAU }));
    const fish = Array.from({ length: Math.round(4 * q) + 1 }, () => ({ x: R() * W, y: rnd(.3, .9) * H, v: rnd(.4, 1) * d * (R() < .5 ? -1 : 1), s: rnd(8, 16) * d, ph: R() * TAU }));
    return { draw(t, dt, p) {
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d5a86'); bg.addColorStop(.45, '#063356'); bg.addColorStop(1, '#010d1a');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const x = W * (i / 6) + Math.sin(t / 3000 + i) * 60 * d, w = rnd(40, 50) * d + Math.sin(t / 1700 + i * 2) * 20 * d;
        const gr = g.createLinearGradient(x, 0, x - 160 * d, H); gr.addColorStop(0, 'rgba(160,230,255,.14)'); gr.addColorStop(1, 'rgba(160,230,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 220 * d, H); g.lineTo(x - w - 260 * d, H); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      for (const s of plank) { s.ph += .01 * dt; g.globalAlpha = .25 + .2 * Math.sin(s.ph); g.fillStyle = '#bff4ff'; g.fillRect(s.x + Math.sin(s.ph) * 4 * d, s.y + Math.cos(s.ph * .7) * 3 * d, s.s, s.s); }
      g.globalAlpha = 1;
      for (const f of fish) {
        f.x += f.v * dt; f.ph += .1 * dt; if (f.x > W + 40) f.x = -40; if (f.x < -40) f.x = W + 40;
        const y = f.y + Math.sin(f.ph * .3) * 8 * d, dir = Math.sign(f.v);
        g.fillStyle = 'rgba(4,30,50,.65)'; g.beginPath(); g.ellipse(f.x, y, f.s, f.s * .45, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(f.x - dir * f.s, y); g.lineTo(f.x - dir * f.s * 1.7, y - f.s * .5 * (1 + Math.sin(f.ph) * .3)); g.lineTo(f.x - dir * f.s * 1.7, y + f.s * .5); g.fill();
      }
      for (const b of bub) {
        b.y -= b.v * dt; b.ph += .05 * dt; if (b.y < -10) { b.y = H + 10; b.x = R() * W; }
        let x = b.x + Math.sin(b.ph) * 3 * d; const dx = x - p.x, dy = b.y - p.y, dd = Math.hypot(dx, dy);
        if (dd < 90 * d) x += dx / (dd || 1) * (90 * d - dd) * .4;
        g.strokeStyle = 'rgba(210,250,255,.55)'; g.lineWidth = d; g.beginPath(); g.arc(x, b.y, b.r, 0, TAU); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - b.r * .4, b.y - b.r * .5, d, d);
      }
    } };
  },
  dream(g, W, H, d, q) {
    const clouds = Array.from({ length: Math.round(8 * Math.max(.5, q)) }, () => ({ x: R() * W, y: rnd(.05, .9) * H, s: rnd(.6, 1.6) * d, v: rnd(.1, .35) * d }));
    const things = Array.from({ length: Math.round(12 * q) + 3 }, (_, i) => ({ x: R() * W, y: R() * H, k: ['☁', '✦', '♡', '☾', '◯', '⬭', '✿'][i % 7], s: rnd(18, 42) * d, ph: R() * TAU, vy: rnd(-.15, -.05) * d, c: ['#ffb3de', '#b5e8ff', '#fff3b0', '#cdb4ff', '#c4ffd9'][i % 5] }));
    return { draw(t, dt, p) {
      const k = (Math.sin(t / 9000) + 1) / 2;
      const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, `hsl(${320 + k * 20},90%,90%)`); bg.addColorStop(.5, `hsl(${200 + k * 20},90%,90%)`); bg.addColorStop(1, `hsl(${48 + k * 10},95%,90%)`);
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (const c of clouds) {
        c.x += c.v * dt; if (c.x - 200 * c.s > W) c.x = -200 * c.s;
        g.fillStyle = 'rgba(255,255,255,.75)';
        [[0, 0, 60], [50, -18, 48], [95, 0, 55], [40, 14, 50]].forEach(([dx, dy, r]) => { g.beginPath(); g.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, TAU); g.fill(); });
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const o of things) {
        o.y += o.vy * dt; o.ph += .01 * dt; if (o.y < -50) { o.y = H + 50; o.x = R() * W; }
        const x = o.x + Math.sin(o.ph) * 20 * d + (p.x - W / 2) * .02, y = o.y + (p.y - H / 2) * .02;
        g.save(); g.translate(x, y); g.rotate(Math.sin(o.ph) * .3); g.globalAlpha = .55; g.fillStyle = o.c; g.font = `${o.s}px serif`; g.fillText(o.k, 0, 0); g.restore();
      }
      g.globalAlpha = 1;
    } };
  },
  solder(g, W, H, d, q) {
    const grid = 28 * d, traces = [];
    const cols = Math.ceil(W / grid), rows = Math.ceil(H / grid);
    for (let i = 0; i < Math.round(26 * Math.max(.6, q)); i++) {
      let x = Math.floor(R() * cols), y = Math.floor(R() * rows); const pts = [[x, y]];
      for (let s = 0; s < 6; s++) { if (R() < .5) x += Math.floor(rnd(-5, 6)); else y += Math.floor(rnd(-5, 6)); pts.push([x, y]); }
      traces.push({ pts: pts.map(([a, b]) => [a * grid, b * grid]), k: R(), v: rnd(.002, .006) });
    }
    const pads = Array.from({ length: Math.round(40 * q) + 10 }, () => ({ x: Math.floor(R() * cols) * grid, y: Math.floor(R() * rows) * grid, w: R() < .5 }));
    const len = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]); return s; };
    traces.forEach(tr => { tr.L = len(tr.pts); });
    const at = (tr, k) => { let rem = k * tr.L; for (let i = 1; i < tr.pts.length; i++) { const [ax, ay] = tr.pts[i - 1], [bx, by] = tr.pts[i], l = Math.abs(bx - ax) + Math.abs(by - ay); if (rem <= l) { const f = l ? rem / l : 0; return [ax + (bx - ax) * f, ay + (by - ay) * f]; } rem -= l; } return tr.pts.at(-1); };
    return { draw(t, dt, p) {
      g.fillStyle = '#062618'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.035)'; for (let x = 0; x < W; x += grid) for (let y = 0; y < H; y += grid) g.fillRect(x, y, d, d);
      g.lineWidth = 3 * d; g.lineJoin = 'round'; g.strokeStyle = 'rgba(227,161,94,.28)';
      for (const tr of traces) { g.beginPath(); tr.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
      for (const pd of pads) { g.fillStyle = 'rgba(227,161,94,.45)'; pd.w ? g.fillRect(pd.x - 5 * d, pd.y - 3 * d, 10 * d, 6 * d) : (g.beginPath(), g.arc(pd.x, pd.y, 3.5 * d, 0, TAU), g.fill()); }
      g.globalCompositeOperation = 'lighter';
      for (const tr of traces) {
        tr.k = (tr.k + tr.v * dt) % 1;
        const [x, y] = at(tr, tr.k), near = Math.hypot(x - p.x, y - p.y) < 160 * d;
        const gr = g.createRadialGradient(x, y, 0, x, y, (near ? 26 : 16) * d); gr.addColorStop(0, near ? 'rgba(62,240,200,.95)' : 'rgba(255,214,150,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - 30 * d, y - 30 * d, 60 * d, 60 * d);
      }
      g.globalCompositeOperation = 'source-over';
    } };
  },
};

// ---------------------------------------------------------------- futtató
let cvs, g, scene = null, sceneId = null, W = 0, H = 0, dpr = 1, raf = 0, last = 0, frameSkip = false;
const ptr = { x: -9999, y: -9999, tx: 0, ty: 0, mx: innerWidth / 2, my: innerHeight / 2 };
function quality() { const fx = Number(document.documentElement.dataset.fx ?? 2); return fx === 0 ? 0 : fx === 1 ? .5 : (innerWidth < 700 ? .6 : 1); }
function build() {
  dpr = Math.min(innerWidth < 700 ? 1.5 : 2, devicePixelRatio || 1);
  W = cvs.width = Math.round(innerWidth * dpr); H = cvs.height = Math.round(innerHeight * dpr);
  cvs.style.width = innerWidth + 'px'; cvs.style.height = innerHeight + 'px';
  scene = (SCENES[sceneId] || SCENES.classic)(g, W, H, dpr, Math.max(.35, quality()));
  last = performance.now();
  if (!animOn()) drawStill();
}
const animOn = () => S.get('bgfx') && S.get('motion') !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches && quality() > 0;
function drawStill() { cancelAnimationFrame(raf); raf = 0; scene?.draw(0, 0, { ...ptr, x: -9999, y: -9999 }); }
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (document.hidden) return;
  // játék közben (#jatek) a háttér csak minden második képkockán rajzol: a játék kapja a gépidőt
  if (location.hash.length > 1) { frameSkip = !frameSkip; if (frameSkip) return; }
  const dt = Math.min(3, (now - last) / 16.67); last = now;
  ptr.tx += (ptr.mx - innerWidth / 2 - ptr.tx) * .05; ptr.ty += (ptr.my - innerHeight / 2 - ptr.ty) * .05;
  scene.draw(now, dt, ptr);
}
function start() { cancelAnimationFrame(raf); if (animOn()) { last = performance.now(); raf = requestAnimationFrame(tick); } else drawStill(); }

export function mountThemes(canvas) {
  cvs = canvas; g = cvs.getContext('2d');
  addEventListener('pointermove', e => { ptr.mx = e.clientX; ptr.my = e.clientY; ptr.x = e.clientX * dpr; ptr.y = e.clientY * dpr; }, { passive: true });
  addEventListener('pointerleave', () => { ptr.x = ptr.y = -9999; });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { build(); start(); }, 160); });
  S.on((s, prev) => {
    if (s.theme !== prev.theme) applyTheme(s.theme);
    else if (s.bgfx !== prev.bgfx || s.motion !== prev.motion || s.fx !== prev.fx) { build(); start(); }
  });
  applyTheme(S.get('theme'), { instant: true });
}

// téma alkalmazása (előnézethez is: persist = false)
export function applyTheme(id, { instant = false, origin = null } = {}) {
  const t = byId(id);
  const run = () => {
    document.body.dataset.theme = t.id;
    document.body.dataset.themeName = t.name;
    document.body.style.setProperty('--fx-colors', t.fx.join(','));
    document.body.style.setProperty('--t-prev', t.prev);
    sceneId = t.id; build(); start();
  };
  if (instant || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches || S.get('motion') === 'off') { run(); return; }
  const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2;
  document.documentElement.style.setProperty('--vt-x', x + 'px'); document.documentElement.style.setProperty('--vt-y', y + 'px');
  document.startViewTransition(run);
}
// egy téma jelenete egy másik (előnézeti) canvasra
export function previewScene(canvas, id) {
  const c = canvas.getContext('2d'), d = Math.min(2, devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect(); canvas.width = Math.max(10, r.width * d); canvas.height = Math.max(10, r.height * d);
  const sc = (SCENES[id] || SCENES.classic)(c, canvas.width, canvas.height, d, .45);
  const p = { x: -9999, y: -9999, tx: 0, ty: 0 };
  canvas.onpointermove = e => { const b = canvas.getBoundingClientRect(); p.x = (e.clientX - b.left) * d; p.y = (e.clientY - b.top) * d; };
  canvas.onpointerleave = () => { p.x = p.y = -9999; };
  let id2 = 0, l = performance.now(), on = true;
  const still = !animOn();
  const loop = now => { if (!on) return; const dt = Math.min(3, (now - l) / 16.67); l = now; sc.draw(now, dt, p); if (!still) id2 = requestAnimationFrame(loop); };
  id2 = requestAnimationFrame(loop);
  return () => { on = false; cancelAnimationFrame(id2); };
}
