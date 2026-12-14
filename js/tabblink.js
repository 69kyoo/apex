// Fül-villogás: ha új üzenet jön, miközben másik fül/ablak van előtérben,
// a böngészőfül címe váltakozik az eredeti cím és egy figyelmeztetés között,
// amíg vissza nem térsz az oldalra.
const ALERT = '💬 Új üzenet!';
let real = '', ticking = false, worker = null, timer = null;

function tick() {
  if (document.title === ALERT) document.title = real;
  else { real = document.title; document.title = ALERT; }
}
// a háttérben lévő fülön a sima időzítőt a böngésző erősen lassítja, a workerét nem
function startTimer() {
  try {
    const src = 'let i=setInterval(()=>postMessage(0),1000);onmessage=()=>{clearInterval(i);close()}';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = tick;
  } catch { timer = setInterval(tick, 1000); }
}
function stop() {
  if (!ticking) return;
  ticking = false;
  if (worker) { worker.postMessage(0); worker = null; }
  if (timer) { clearInterval(timer); timer = null; }
  if (document.title === ALERT) document.title = real;
}
const away = () => document.hidden || !document.hasFocus();

export function blinkTab() {
  if (ticking || !away()) return;
  ticking = true; real = document.title; document.title = ALERT;
  startTimer();
}
// a cím közben is frissülhet (pl. olvasatlan-számláló): ezt a valódi címbe mentjük
export function setRealTitle(t) { if (ticking) { real = t; if (document.title !== ALERT) document.title = t; } else document.title = t; }

addEventListener('focus', stop);
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.hasFocus()) stop(); });
