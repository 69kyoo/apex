// Mintaadatok: munkaszámok és a hozzájuk tartozó munkautasítások.
// Valódi rendszerben ez is adatbázisból jönne; itt fix lista, hogy a nézet azonnal működjön.
export const ORGS = ['Debrecen Mfg', 'Debrecen Mfg – B csarnok', 'Debrecen Mfg – Raktár'];

export const OPS = {
  cover:   { tab: 'Cover',        title: 'Fedlap' },
  fa:      { tab: '100 FA',       title: '100 Végszerelés', closable: true },
  sel:     { tab: '91 SELECTIVE', title: '91 Szelektív',     closable: true },
};

export const JOBS = [
  {
    job: 'LF003638117', pn: '204718B-02L', rev: 'C', doc: '207114A-01', frame: 'SK-2207-14', qty: 120, line: 'SMT-2',
    desc: 'CCA, 4-PORT GIGABIT ETHERNET INTERFACE CARD', customer: 'Belső', due: '2026-12-11', seed: 7,
  },
  {
    job: 'LF003640552', pn: '198330C-01L', rev: 'A', doc: '199820B-03', frame: 'SK-1984-02', qty: 48, line: 'SMT-1',
    desc: 'CCA, 8-CHANNEL ISOLATED DIGITAL I/O MODULE', customer: 'Belső', due: '2026-12-14', seed: 21,
  },
  {
    job: 'LF003641009', pn: '211905A-03L', rev: 'B', doc: '212001A-02', frame: 'SK-2119-07', qty: 300, line: 'SMT-3',
    desc: 'CCA, CHASSIS FAN AND THERMAL CONTROLLER', customer: 'Belső', due: '2026-12-18', seed: 42,
  },
];

export const findJob = q => {
  const s = q.trim().toUpperCase();
  return JOBS.find(j => j.job === s || j.pn === s || j.job.endsWith(s) && s.length >= 4);
};

export const VALUES = {
  R: ['10k', '4.7k', '100R', '0R', '1k', '49.9R', '22R', '330R', '2.2k', '100k'],
  C: ['100n', '10n', '1u', '4.7u', '10u', '22p', '470n', '2.2u'],
  L: ['10uH', '2.2uH', 'FB 600R'],
  Q: ['BSS138', 'MMBT3904', 'SI2302'],
  CR: ['BAT54', '1N4148W', 'SMBJ5.0A', 'LED zöld'],
  U: ['ADUM1401', 'LAN8742A', 'TPS62130', 'STM32G0', 'SN65HVD72', '74LVC1G08', 'MCP9808'],
  TP: ['Mérőpont'],
};
