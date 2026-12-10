// Inter (local, via @fontsource) – 400 / 600 / 800, all subsets incl. latin-ext (ő, ű).
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';
import { continueRender, delayRender } from 'remotion';

const SAMPLE = 'Apex. Őrült gyűrű ŐőŰű 0123456789';

// Rendering waits until every weight is actually loaded, so no frame is
// captured with a fallback font.
const handle = delayRender('Loading Inter');
Promise.all(['400', '600', '800'].map((w) => document.fonts.load(`${w} 64px Inter`, SAMPLE)))
  .then(() => document.fonts.ready)
  .then(() => continueRender(handle))
  .catch((err) => {
    console.error('Inter failed to load', err);
    continueRender(handle);
  });

