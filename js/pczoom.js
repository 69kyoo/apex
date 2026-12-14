// =====================================================================
//  Profilkártya nagyítása — közös az Apexben és a kaszinóban.
//  A kis kártya jobb felső sarkában lévő ⤢ gombbal a kártya középre,
//  nagyban nyílik meg (sötétített háttérrel); ⤡ vagy a háttérre / Esc-re
//  kattintva visszaáll.
// =====================================================================
let ov = null, card = null;

export const zoomBtnHtml = () =>
  '<button type="button" class="pc-zoom-btn" data-pcz title="Profil nagyítása" aria-label="Profil nagyítása">⤢</button>';

function fit() {
  if (!card) return;
  card.style.zoom = '1';
  const z = Math.max(1, Math.min(1.9, (innerWidth - 32) / card.offsetWidth));
  card.style.zoom = String(Math.round(z * 100) / 100);
}

export function unzoomCard() {
  if (!ov) return;
  card.classList.remove('zoomed');
  card.style.zoom = '';
  const b = card.querySelector('[data-pcz]');
  if (b) { b.textContent = '⤢'; b.title = 'Profil nagyítása'; b.setAttribute('aria-label', b.title); }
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
  pc.classList.add('zoomed');
  const b = pc.querySelector('[data-pcz]');
  if (b) { b.textContent = '⤡'; b.title = 'Vissza kicsiben'; b.setAttribute('aria-label', b.title); }
  fit();
  ov.scrollTop = 0;
}

addEventListener('resize', fit);
addEventListener('keydown', e => { if (e.key === 'Escape' && ov) { const c = card; unzoomCard(); c.hidden = true; } });
