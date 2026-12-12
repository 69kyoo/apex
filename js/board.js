// =====================================================================
//  Munkautasítás-rajz generátor: determinisztikus (munkaszámonként ugyanaz)
//  NYÁK beültetési rajz SVG-ben, rétegekkel és kattintható alkatrészekkel.
// =====================================================================
import { VALUES } from './data.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

const SILK = '#a5abb1', PAD = '#cfd3d7', PADS = '#8d9399', TXT = '#8d9298';
const BOARD = { x0: 150, y0: 48, x1: 860, y1: 560 };
const CW = 20, CH = 17, GX = 222, GY = 66, COLS = 27, ROWS = 28;

export function renderBoard(job, op) {
  const R = rng(hash(job.pn) + job.seed);
  const pick = a => a[Math.floor(R() * a.length)];
  const occ = new Set();
  const parts = new Map();
  const used = new Set();
  const out = [];
  const layer = { visual: [], assembly: [], polarity: [], quality: [] };

  const reserved = [
    [740, 62, 120, 230],   // BGA blokkok jobb felső sarokban
    [222, 66, 50, 40], [700, 66, 50, 40], [190, 500, 60, 60], [800, 495, 60, 60], // furatok
  ];
  const isReserved = (x, y, w, h) => reserved.some(([rx, ry, rw, rh]) => x < rx + rw && x + w > rx && y < ry + rh && y + h > ry);
  const free = (c, r, w, h) => {
    if (c < 0 || r < 0 || c + w > COLS || r + h > ROWS) return false;
    for (let i = c; i < c + w; i++) for (let j = r; j < r + h; j++) if (occ.has(i + ',' + j)) return false;
    return !isReserved(GX + c * CW, GY + r * CH, w * CW, h * CH);
  };
  const take = (c, r, w, h) => { for (let i = c; i < c + w; i++) for (let j = r; j < r + h; j++) occ.add(i + ',' + j); };

  const MAX = { R: 1160, C: 962, U: 62, TP: 345, CR: 366, L: 46, Q: 41 };
  const ref = k => { let n, s, guard = 0; do { if (++guard > 5000) return k + (9000 + used.size); n = 1 + Math.floor(R() * MAX[k]); s = k + n; } while (used.has(s)); used.add(s); return s; };

  const delay = x => Math.round((x - 110) * 1.15);
  const label = (x, y, t, anchor = 'start') => `<text x="${x}" y="${y}" font-size="6.2" fill="${TXT}" text-anchor="${anchor}">${t}</text>`;

  function part(kind, c, r, fixedRef, opts = {}) {
    const x = GX + c * CW, y = GY + r * CH;
    const prefix = kind === 'CP' ? 'C' : kind;
    const id = fixedRef || ref(prefix);
    used.add(id);
    const val = opts.val || pick(VALUES[prefix] || ['—']);
    let g = '', w = CW, h = CH, polar = false;
    const vert = opts.vert ?? R() < .35;
    if (kind === 'R' || kind === 'C') {
      if (vert) { g += `<rect x="${x + 7}" y="${y + 1}" width="6" height="15" fill="none" stroke="${SILK}" stroke-width=".6"/><rect x="${x + 8}" y="${y + 2}" width="4" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 8}" y="${y + 11}" width="4" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/>${label(x + 14.5, y + 10, id)}`; }
      else { g += `<rect x="${x + 2}" y="${y + 7}" width="15" height="6" fill="none" stroke="${SILK}" stroke-width=".6"/><rect x="${x + 3}" y="${y + 8}" width="4" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 12}" y="${y + 8}" width="4" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/>${label(x + 1, y + 5.5, id)}`; }
    } else if (kind === 'TP') {
      g += `<circle cx="${x + 10}" cy="${y + 10}" r="4" fill="none" stroke="${SILK}" stroke-width=".7"/><circle cx="${x + 10}" cy="${y + 10}" r="2" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/>${label(x + 1, y + 4, id)}`;
    } else if (kind === 'CR') {
      w = CW * 2; polar = true;
      g += `<rect x="${x + 4}" y="${y + 5}" width="30" height="9" fill="none" stroke="${SILK}" stroke-width=".7"/><rect x="${x + 5}" y="${y + 6}" width="6" height="7" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 27}" y="${y + 6}" width="6" height="7" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><line x1="${x + 13}" y1="${y + 5}" x2="${x + 13}" y2="${y + 14}" stroke="${SILK}" stroke-width="1.6"/>${label(x + 4, y + 3.5, id)}`;
    } else if (kind === 'CP') { // polarizált elkó
      w = CW * 2; h = CH * 2; polar = true;
      g += `<rect x="${x + 4}" y="${y + 4}" width="32" height="27" rx="3" fill="none" stroke="${SILK}" stroke-width=".8"/><rect x="${x + 6}" y="${y + 9}" width="9" height="17" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 25}" y="${y + 9}" width="9" height="17" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><text x="${x + 1}" y="${y + 13}" font-size="7" fill="${TXT}">+</text>${label(x + 4, y + 2.5, id)}`;
    } else if (kind === 'L') {
      w = CW * 2;
      g += `<rect x="${x + 3}" y="${y + 3}" width="34" height="12" fill="none" stroke="${SILK}" stroke-width=".7"/><rect x="${x + 4}" y="${y + 4}" width="10" height="10" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 26}" y="${y + 4}" width="10" height="10" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/>${label(x + 15, y + 11, id)}`;
    } else if (kind === 'Q') {
      h = CH * 2;
      g += `<rect x="${x + 4}" y="${y + 6}" width="12" height="20" fill="none" stroke="${SILK}" stroke-width=".7"/><rect x="${x + 1}" y="${y + 8}" width="5" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 1}" y="${y + 20}" width="5" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/><rect x="${x + 14}" y="${y + 14}" width="5" height="4" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/>${label(x + 2, y + 4, id)}`;
    } else if (kind === 'U') {
      const cw = opts.cw || 3, ch = opts.ch || 3; w = CW * cw; h = CH * ch;
      const bx = x + 7, by = y + 7, bw = w - 14, bh = h - 12;
      g += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="${SILK}" stroke-width=".8"/><circle cx="${bx + 4}" cy="${by + 4}" r="1.4" fill="${SILK}"/>`;
      for (let py = by + 3; py < by + bh - 2; py += 4.2) g += `<rect x="${bx - 5}" y="${py}" width="4.5" height="2" fill="${PAD}"/><rect x="${bx + bw + .5}" y="${py}" width="4.5" height="2" fill="${PAD}"/>`;
      if (opts.quad) for (let px = bx + 3; px < bx + bw - 2; px += 4.2) g += `<rect x="${px}" y="${by - 5}" width="2" height="4.5" fill="${PAD}"/><rect x="${px}" y="${by + bh + .5}" width="2" height="4.5" fill="${PAD}"/>`;
      g += label(bx, by - (opts.quad ? 7 : 2), id);
    }
    out.push(`<g class="cmp" data-ref="${id}" data-val="${val}" data-kind="${kind}" style="--d:${delay(x)}ms">${g}<rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent"/></g>`);
    parts.set(id, { x, y, w, h, kind, val, polar, vert, quad: !!opts.quad });
    if (polar) layer.polarity.push([x + 2, y + 2, w - 4, h - 4]);
    return id;
  }

  // ---- fix alkatrészek, amelyekre a chat és a titkok hivatkoznak ----
  const place = (kind, c, r, cw, ch, id, opts) => { take(c, r, cw, ch); return part(kind, c, r, id, opts); };
  place('U', 11, 11, 4, 4, 'U12', { cw: 4, ch: 4, quad: true, val: 'LAN8742A' });
  place('CP', 22, 18, 2, 2, 'C951', { val: '220u 16V' });
  place('CP', 9, 6, 2, 2, 'C823', { val: '100u 25V' });
  place('R', 3, 0, 1, 1, 'R1128', { val: '10k', vert: false });
  place('TP', 15, 21, 1, 1, 'TP315');
  place('U', 4, 16, 3, 3, 'U8', { cw: 3, ch: 3, val: 'TPS62130' });
  place('U', 17, 3, 3, 3, 'U19', { cw: 3, ch: 3, quad: true, val: 'STM32G0' });

  // ---- véletlen kitöltés ----
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (R() > .56) continue;
    const roll = R();
    if (roll < .06 && free(c, r, 3, 3)) { take(c, r, 3, 3); part('U', c, r, null, { quad: R() < .4 }); }
    else if (roll < .1 && free(c, r, 2, 2)) { take(c, r, 2, 2); part('CP', c, r); }
    else if (roll < .16 && free(c, r, 2, 1)) { take(c, r, 2, 1); part('CR', c, r); }
    else if (roll < .2 && free(c, r, 2, 1)) { take(c, r, 2, 1); part('L', c, r); }
    else if (roll < .24 && free(c, r, 1, 2)) { take(c, r, 1, 2); part('Q', c, r); }
    else if (roll < .32 && free(c, r, 1, 1)) { take(c, r, 1, 1); part('TP', c, r); }
    else if (free(c, r, 1, 1)) { take(c, r, 1, 1); part(R() < .55 ? 'R' : 'C', c, r); }
  }

  // ---- panel körvonal, furatok, csatlakozók ----
  const { x0, y0, x1, y1 } = BOARD;
  const hole = (cx, cy) => `<g class="hole"><circle cx="${cx}" cy="${cy}" r="11" fill="none" stroke="#6f757b" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="7.5" fill="none" stroke="#6f757b" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="3" fill="none" stroke="#6f757b" stroke-width=".7"/></g>`;
  let frame = `<path class="outline" d="M${x0} 18 H${x0 + 48} V${y0} H${x1 - 16} L${x1} ${y0 + 16} V${y1 - 12} L${x1 - 12} ${y1} H${x0 + 12} L${x0} ${y1 - 12} Z" fill="none" stroke="#2b2f33" stroke-width="1.4"/>`;
  frame += hole(x0 + 24, 33) + hole(247, 86) + hole(722, 86) + hole(215, 525) + hole(826, 520);
  // jobb oldali csatlakozó-keret
  frame += `<g fill="none" stroke="#9aa0a6" stroke-width=".9"><rect x="${x1}" y="72" width="42" height="104"/><rect x="${x1}" y="182" width="42" height="104"/>`;
  for (let i = 0; i < 8; i++) frame += `<line x1="${x1 + 6}" y1="${80 + i * 12}" x2="${x1 + 36}" y2="${80 + i * 12}"/>`;
  frame += `</g>`;
  // BGA tömbök
  let bga = '';
  for (const [bx, by, cols, rows] of [[752, 70, 8, 8], [752, 182, 8, 9]]) {
    bga += `<rect x="${bx - 4}" y="${by - 4}" width="${cols * 11 + 4}" height="${rows * 11 + 4}" fill="none" stroke="${SILK}" stroke-width=".8"/>`;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) bga += `<circle cx="${bx + 3 + i * 11}" cy="${by + 3 + j * 11}" r="3" fill="${PAD}" stroke="${PADS}" stroke-width=".5"/>`;
  }
  out.push(`<g class="cmp" data-ref="U1" data-val="FPGA BGA-64" data-kind="U" style="--d:${delay(752)}ms">${bga}${label(752, 64, 'U1')}<rect class="hit" x="748" y="66" width="92" height="220" fill="transparent"/></g>`);
  parts.set('U1', { x: 748, y: 66, w: 92, h: 220, kind: 'U', val: 'FPGA BGA-64' });

  // J2 nagy élcsatlakozó a bal oldalon
  let j2 = `<rect x="116" y="122" width="96" height="350" fill="none" stroke="${SILK}" stroke-width=".9"/>`;
  for (let i = 0; i < 26; i++) { const yy = 132 + i * 13; j2 += `<circle cx="190" cy="${yy}" r="3" fill="#111"/><circle cx="202" cy="${yy}" r="3" fill="#111"/>`; }
  for (const yy of [162, 176, 268, 282, 380, 394, 440, 454]) j2 += `<circle cx="150" cy="${yy}" r="3" fill="#111"/><circle cx="162" cy="${yy}" r="3" fill="#111"/>`;
  j2 += `<circle cx="134" cy="126" r="5" fill="#111"/><circle cx="134" cy="468" r="5" fill="#111"/>${label(175, 300, 'J2')}`;
  out.push(`<g class="cmp" data-ref="J2" data-val="Élcsatlakozó 52 pólus" data-kind="J" style="--d:0ms">${j2}<rect class="hit" x="116" y="122" width="96" height="350" fill="transparent"/></g>`);
  parts.set('J2', { x: 116, y: 122, w: 96, h: 350, kind: 'J', val: 'Élcsatlakozó 52 pólus' });

  // ---- rétegek műveletenként ----
  if (op === 'sel') {
    layer.visual.push([112, 118, 104, 358]);
    layer.quality.push([746, 64, 96, 226]);
    layer.polarity.length = 0;
    layer.assembly.push([x1 - 2, 70, 46, 218]);
  } else {
    layer.visual.push([746, 64, 96, 226]);
    layer.assembly.push([x1 - 2, 70, 46, 218], [112, 118, 104, 358]);
    const u12 = parts.get('U12'); layer.assembly.push([u12.x, u12.y, u12.w, u12.h]);
    for (const tp of [...parts.entries()].filter(([, p]) => p.kind === 'TP').slice(0, 7)) layer.quality.push([tp[1].x - 3, tp[1].y - 3, tp[1].w + 6, tp[1].h + 6, 'c']);
  }
  const lyr = (name, color, opacity, stroke) => `<g class="layer" data-layer="${name}">${layer[name].map(([x, y, w, h, c]) =>
    c ? `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${w / 2}" fill="none" stroke="${color}" stroke-width="2.2"/>`
      : stroke ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${color}" stroke-width="2.4" stroke-dasharray="6 4"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" opacity="${opacity}"/>`).join('')}</g>`;

  const svg = `<svg class="board" viewBox="100 10 820 565" xmlns="http://www.w3.org/2000/svg" font-family="Arial, Helvetica, sans-serif">
    ${lyr('visual', '#00f0ff', op === 'sel' ? .92 : .35)}
    ${lyr('assembly', '#20d23a', .28)}
    <g class="frame">${frame}</g>
    <g class="parts">${out.join('')}</g>
    ${lyr('polarity', '#ff2626', .55)}
    ${lyr('quality', '#f2994a', 0, true)}
    <g class="ink"></g>
    <g class="marks"></g>
  </svg>`;
  return { svg, parts };
}
