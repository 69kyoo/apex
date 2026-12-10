// =====================================================================
//  Kaszinó — a két nyerőgép szabályai (ugyanaz, mint a 018_new_games.sql)
//  A demó motor ezzel sorsol; élesben az adatbázis számol ugyanígy.
// =====================================================================

// ---------------------------------------------------------------- ARANY HETES (5×3, 10 nyerővonal)
// szimbólumok: C cseresznye, L citrom, O narancs, G szőlő, B harang, S csillag, 7 hetes, W gyémánt (joker)
export const H7 = {
  sym: ['C', 'L', 'O', 'G', 'B', 'S', '7', 'W'],
  w:   [30, 27, 24, 20, 14, 10, 6, 4],
  // kifizetés a tét szorzójában 3 / 4 / 5 egyezésre (egy vonalon)
  pay: { C: [0.8, 2, 6.5], L: [0.95, 2.5, 8.5], O: [1.4, 4, 12], G: [1.8, 4.5, 18], B: [2.5, 9, 25], S: [4, 13, 45], 7: [9, 25, 110], W: [13, 50, 440] },
  lines: [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,0]],
};

// grid[reel][row]
export function h7Spin(rand) {
  const pick = () => { let r = rand() * 135; for (let i = 0; i < H7.w.length; i++) { r -= H7.w[i]; if (r < 0) return H7.sym[i]; } return 'C'; };
  return Array.from({ length: 5 }, () => [pick(), pick(), pick()]);
}
export function h7Eval(grid) {
  const wins = []; let total = 0;
  H7.lines.forEach((ln, li) => {
    const cells = ln.map((row, reel) => grid[reel][row]);
    // csak jokerek sorozata
    let wn = 0; while (wn < 5 && cells[wn] === 'W') wn++;
    const wPay = wn >= 3 ? H7.pay.W[wn - 3] : 0;
    // az első nem-joker szimbólum, jokerekkel kiegészítve
    const base = cells.find(c => c !== 'W');
    let n = 0; if (base) while (n < 5 && (cells[n] === base || cells[n] === 'W')) n++;
    const sPay = base && n >= 3 ? H7.pay[base][n - 3] : 0;
    const best = Math.max(wPay, sPay);
    if (best > 0) { const useW = wPay >= sPay; wins.push({ line: li, sym: useW ? 'W' : base, n: useW ? wn : n, mult: best }); total += best; }
  });
  return { wins, mult: Math.round(total * 100) / 100 };
}

// ---------------------------------------------------------------- KASSZAFÚRÓ (5×4, 1024 nyerőút, ingyen pörgetések)
// szimbólumok: K kulcs, F zseblámpa, M maszk, R gyűrű, D gyémánt, A aranyrúd,
// X betörő (joker, csak a 2–5. tárcsán), T dinamit (szórt), P pénzeszsák (csak a bónuszban)
export const KF = {
  sym:  ['K', 'F', 'M', 'R', 'D', 'A', 'X', 'T'],
  w:    [26, 24, 22, 15, 10, 7, 3, 3.2],
  // a tét szorzója nyerőutanként 3 / 4 / 5 tárcsára
  pay: { K: [0.03, 0.05, 0.12], F: [0.03, 0.06, 0.15], M: [0.03, 0.08, 0.2], R: [0.05, 0.12, 0.3], D: [0.08, 0.2, 0.6], A: [0.12, 0.3, 1.25] },
  fs: { 3: 8, 4: 10, 5: 12 },
  // bónusz: pénzeszsák esélye cellánként és az értékei (a tét szorzója)
  bagP: 0.065, bagV: [0.5, 1, 2, 3, 5, 10, 25, 50], bagW: [30, 25, 18, 12, 8, 4, 2, 1],
  fsW:  [26, 24, 22, 15, 10, 7, 4.2, 0],
  cap: 5000,
};

function kfPick(rand, weights, reel) {
  const ws = weights.map((w, i) => (KF.sym[i] === 'X' && reel === 0) ? 0 : w);
  let t = ws.reduce((a, b) => a + b, 0), r = rand() * t;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) return KF.sym[i]; }
  return 'K';
}
export function kfGrid(rand, bonus) {
  return Array.from({ length: 5 }, (_, reel) => Array.from({ length: 4 }, () => {
    if (bonus && rand() < KF.bagP) {
      let t = 100, r = rand() * t; for (let i = 0; i < KF.bagW.length; i++) { r -= KF.bagW[i]; if (r < 0) return 'P' + KF.bagV[i]; }
      return 'P' + KF.bagV[0];
    }
    return kfPick(rand, bonus ? KF.fsW : KF.w, reel);
  }));
}
export function kfWays(grid) {
  const wins = []; let total = 0;
  for (const s of ['K', 'F', 'M', 'R', 'D', 'A']) {
    let ways = 1, n = 0;
    for (let reel = 0; reel < 5; reel++) {
      const c = grid[reel].filter(x => x === s || x === 'X').length;
      if (!c) break; ways *= c; n++;
    }
    if (n >= 3) { const m = KF.pay[s][n - 3] * ways; wins.push({ sym: s, n, ways, mult: m }); total += m; }
  }
  return { wins, mult: total };
}
const scatters = g => g.flat().filter(x => x === 'T').length;
// egy teljes kör: alap pörgetés + (ha van) az összes ingyen pörgetés
export function kfRound(rand) {
  const base = kfGrid(rand, false), bw = kfWays(base), sc = scatters(base);
  const spins = [];
  let total = bw.mult;
  const fsN = KF.fs[Math.min(sc, 5)] || 0;
  for (let i = 0; i < fsN; i++) {
    const g = kfGrid(rand, true), w = kfWays(g);
    const bags = g.flat().filter(x => x[0] === 'P').reduce((a, x) => a + Number(x.slice(1)), 0);
    const robbers = g.flat().filter(x => x === 'X').length;
    const grab = robbers ? bags * robbers : 0;
    spins.push({ grid: g, wins: w.wins, mult: Math.round((w.mult + grab) * 100) / 100, bags, robbers, grab });
    total += w.mult + grab;
  }
  total = Math.min(KF.cap, Math.round(total * 100) / 100);
  return { grid: base, wins: bw.wins, base: Math.round(bw.mult * 100) / 100, scatters: sc, spins, mult: total };
}
