// =====================================================================
//  Profilkártya nagy nézete — közös az Apexben és a kaszinóban.
//  A kis kártya ⤢ gombjával a kártya középre nyílik, és nagy képernyőre
//  szabott, széles elrendezést kap: fejléc (nagy avatar, név, gombok
//  felirattal), alatta két oszlop (bemutatkozás, szint, tagság | statisztika).
//  ⤡, a háttérre kattintás vagy Esc visszaállítja az eredeti kártyát.
// =====================================================================
let ov = null, card = null, saved = null;

export const zoomBtnHtml = () =>
  '<button type="button" class="pc-zoom-btn" data-pcz title="Profil nagyítása" aria-label="Profil nagyítása">⤢</button>';

const setBtn = (pc, big) => {
  const b = pc.querySelector('[data-pcz]'); if (!b) return;
  b.textContent = big ? '⤡' : '⤢';
  b.title = big ? 'Vissza kicsiben' : 'Profil nagyítása';
  b.setAttribute('aria-label', b.title);
};

// a kártya belsejét széles elrendezésbe rakja (az elemeket mozgatja, nem másolja,
// így az eseménykezelők — statisztika, összehasonlítás, gombok — megmaradnak)
function widen(pc) {
  const body = pc.querySelector('.pc-body'); if (!body) return;
  const kids = [...body.children];
  const acts = [...pc.querySelectorAll('.pc-act button')].map(b => [b, b.innerHTML]);
  saved = { body, kids, acts };
  const head = document.createElement('div'); head.className = 'pcz-head';
  const id = document.createElement('div'); id.className = 'pcz-id';
  const cols = document.createElement('div'); cols.className = 'pcz-cols';
  const left = document.createElement('div'); left.className = 'pcz-left';
  const right = document.createElement('div'); right.className = 'pcz-right';
  for (const k of kids) {
    if (k.matches('.pc-av')) head.append(k);
    else if (k.matches('.pc-on,.pc-name,.pc-handle,.pc-tags,.pc-status')) id.append(k);
    else if (k.matches('.pc-stats')) right.append(k);
    else if (k.matches('.pc-act')) continue;
    else left.append(k);
  }
  head.append(id);
  const act = kids.find(k => k.matches('.pc-act'));
  if (act) {
    head.append(act);
    // ikon-gombokhoz felirat a címből (pl. 🪙 → 🪙 Coin küldése)
    for (const [b] of acts) if (b.title && b.textContent.trim().length <= 3) b.innerHTML += ` <span class="pcz-lbl">${b.title}</span>`;
  }
  if (!left.children.length) left.remove(); else cols.append(left);
  cols.append(right);
  body.append(head, cols);
}

function narrow() {
  if (!saved) return;
  const { body, kids, acts } = saved;
  for (const [b, html] of acts) b.innerHTML = html;
  body.replaceChildren(...kids);
  saved = null;
}

export function unzoomCard() {
  if (!ov) return;
  narrow();
  card.classList.remove('zoomed');
  setBtn(card, false);
  document.body.append(card);
  ov.remove(); ov = null; card = null;
}

export function zoomCard(pc) {
  if (ov) return unzoomCard();
  card = pc;
  ov = document.createElement('div');
  ov.className = 'pcz-ov';
  ov.addEventListener('click', e => { if (e.target === ov) { const c = card; unzoomCard(); c.hidden = true; } });
  document.body.append(ov);
  ov.append(pc);
  widen(pc);
  pc.classList.add('zoomed');
  setBtn(pc, true);
  ov.scrollTop = 0;
}

addEventListener('keydown', e => { if (e.key === 'Escape' && ov) { const c = card; unzoomCard(); c.hidden = true; } });
