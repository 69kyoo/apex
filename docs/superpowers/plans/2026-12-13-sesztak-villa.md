# Seszták-villa Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Give the casino a new default look, the "Seszták-villa": a comic, epic theme with an animated, reacting mascot (Seszták bácsi).

**Architecture:** The plan adds three things:
- a self-contained mascot module (`js/casino/bacsi.js`);
- a theme-scoped CSS layer (`css/villa.css`, under `body[data-theme="villa"]`);
- a new background scene plus a `villa` entry in `themes.js`.

Existing code only gets small hooks: a result event fired from `core.banner()`, mascot mounting and a new hero in `main.js`, and a setting with a one-time migration in `settings.js`.

**Tech Stack:** Vanilla ES modules, inline SVG, CSS, and Canvas 2D. There is no build step and no test framework. Verification is done in the browser (Browser pane, demo mode with `js/config.js` blanked temporarily).

**Spec:** `docs/superpowers/specs/2026-12-13-sesztak-villa-design.md`

## Global Constraints
- Cartoon caricature only. No photo-likeness and no concrete real-world accusations.
- `prefers-reduced-motion` and setting `motion: 'off'` stop all looping mascot and background animation.
- The mascot never covers game controls: a docked bottom-left position, a 92px desktop size, a 64px size under 700px, and a bubble limited to `max-width: 260px`.
- At least 9 s must pass between two mascot quips, except for `bigwin` and `enter`.
- `bacsi: false` hides the mascot entirely.
- The old 12 themes keep working unchanged.
- Restore `js/config.js` from `config.js.bak2` before committing.

## Review Focus
- **Rapid results** (for example, Plinko dropping 20 balls) must not spam bubbles. The throttle is tested in Task 1.
- **Switching to another theme** must remove the villa-only visuals, while the mascot stays if enabled. Checked in Task 3.
- **On a 375 px wide phone,** the mascot must not overlap the bet panel or the chat button. Checked in Task 5.
- **Leaving a game** must remove the game's listeners and timers. Checked in Task 2: the `enter` quip on each route, and no duplicate docks.
- **Existing users on `classic`** are moved to `villa` once, and only once (Task 4).

---

### Task 1: Mascot module

**Files:** Create `js/casino/bacsi.js`.

**Interfaces:**
- Produces:
  - `bacsiSvg(size?: number): string`, a layered SVG. The parts carry `data-p` attributes: `brows`, `eyes`, `lids`, `mouth-*`, `sweat`, `cigar`, `smoke`, `hands`, `zzz`.
  - `mountBacsi({ getGame }): { react(ev: 'win'|'lose'|'bigwin'|'enter'|'idle'|'poke', opt?: { game?: string, amount?: number }), say(text: string, mood?: Mood, ms?: number), destroy() }`.
  - `Mood = 'idle'|'smug'|'shock'|'sleep'|'cheer'`.
  - `QUIPS` is an object keyed by event, with optional per-game arrays under `QUIPS.enter[gameId]`.
- Listens to `window` `cz:result` events with `{ detail: { win: boolean, big?: boolean } }`.

- [ ] **Step 1: Write the SVG.**
  - Elements: a portly old man in a captain's cap, a huge white handlebar moustache, bushy brows, a red nose, a cigar with animated smoke, a checked waistcoat with a gold watch chain, and a signet ring.
  - Each mood is a class on the root: `.bc[data-mood=…]`. CSS swaps the mouth, brows, sweat and lids.
  - Blinking runs on a random 2.5–6 s timer.
- [ ] **Step 2: Add the dock.** Show a `#bacsi` button fixed bottom-left with a speech bubble.
  - Clicking it triggers `poke`.
  - Idle detection: after 90 s with no pointer or key input → `sleep`. Any input wakes him (`smug` for a moment).
- [ ] **Step 3: Write the quips.** At least 12 per event in Hungarian, comic, in the voice of a stingy rich old uncle ("fiam"). Each of the 14 games gets at least 3 `enter` quips.
  - Pick without repeating the last 4.
  - Apply the 9 s throttle, except for `bigwin` and `enter`.
- [ ] **Step 4: Verify in the browser console.**
  - Twenty `dispatchEvent(new CustomEvent('cz:result',{detail:{win:true}}))` calls within 1 s → exactly 1 bubble shown.
  - A `big:true` event → `shock` mood and a bubble, even inside the throttle window.

### Task 2: Hooks into core and main

**Files:** Modify `js/casino/core.js` (`banner`) and `js/casino/main.js` (mount, route, new hero).

**Interfaces:**
- Consumes: `mountBacsi` from Task 1.
- `banner(stage, win, title, sub, opt?)` dispatches `cz:result` with `{ win, big: opt?.big ?? /\d{2,}[,.]?\d*×/.test(title+sub) }`.

- [ ] **Step 1: Fire the result event.** Make `banner()` fire `cz:result`.
- [ ] **Step 2: Mount the mascot.** In `main.js`, mount the mascot after the `S` settings load (only if `S.get('bacsi')`). In `route()`, call `react('enter', { game: id || 'lobby' })`.
- [ ] **Step 3: Rebuild the lobby hero (villa theme only, via a `body[data-theme=villa]` CSS swap).** `renderLobby` always renders both blocks, `.hero-classic` and `.hero-villa`, and CSS shows one.
  - `.hero-villa` holds the large mascot (`bacsiSvg(260)`) with a bubble.
  - It also holds a gilded "Az alapító" portrait whose eyes follow the pointer.
  - New comic headline: "Seszták bácsi Kaszinója & Jachtklubja". The sub-copy keeps the "virtuális coin, 18+, paródia" disclaimer.
- [ ] **Step 4: Verify.** Lobby → game → lobby shows exactly one `#bacsi` and an `enter` quip for each route.

### Task 3: Villa theme (CSS + background scene)

**Files:**
- Create: `css/villa.css`.
- Modify: `casino.html` (stylesheet and fonts *Luckiest Guy* and *Playfair Display* italic 700) and `js/casino/themes.js` (THEMES entry and `SCENES.villa`).

- [ ] **Step 1: Add the THEMES entry.**
  - `{ id: 'villa', name: 'Seszták-villa', tag: 'Az új ház', desc: 'Vörös bársony, arany stukkó, kristálycsillár – és a házigazda mindent lát.', fx: ['#f2c14e','#b8862b','#fff4dc','#c2263d'], prev: 'linear-gradient(135deg,#5a0f1e,#2a0710 60%,#f2c14e 150%)' }`
  - Put it first in the list.
- [ ] **Step 2: Write `SCENES.villa`.**
  - Damask pattern (an offscreen tile).
  - Velvet curtains with sway on the left and right edges.
  - 3 chandelier glow pools that swing.
  - Gold dust particles (count × `q`), and an occasional falling banknote (every 6–12 s).
  - It must render a still frame when animation is off.
- [ ] **Step 3: Write `villa.css`. Everything goes under `body[data-theme="villa"]`.**
  - Palette variables override `--deep`, `--deeper`, `--panel`, `--copper`, `--led`, `--line`, `--display`.
  - Header: marble/gold strip with a row of chasing marquee bulbs, and a mechanical-counter wallet.
  - Buttons: 3px dark outline, a 0 4px 0 offset shadow, and they press down on `:active`.
  - `.chip`: carved gold frame, canvas-like art, and a brass nameplate for the `.txt b`.
  - `.sec-h` in Luckiest Guy with an outline.
  - `.banner` as a comic burst (a jagged `clip-path` star) with "BUMM!"-style typography.
  - `.panel`, `.stage`, `.card`, and the modals as velvet cards with gold borders.
  - `.game-head` with a nameplate look.
- [ ] **Step 4: Verify.**
  - Theme gallery → `classic` → no villa visuals.
  - Back → `villa` restored.
  - Screenshots of the lobby and of 3 games (plinko, blackjack, battle).

### Task 4: Setting + migration

**Files:** Modify `js/casino/settings.js`.

- [ ] **Step 1: Change the defaults.** `DEFAULTS.theme = 'villa'`, `discovered: ['villa','classic']`, `bacsi: true`, `villaIntro: false`.
- [ ] **Step 2: Add the migration.** On load, if `!state.villaIntro`, set `{ theme: 'villa', villaIntro: true, discovered: [...new Set(['villa', ...discovered])] }` once.
- [ ] **Step 3: Add the settings toggle.** Put a "Seszták bácsi beszól" switch in the settings panel's Personalisation (Személyre szabás) section.
  - Turning it off removes the dock live, and turning it on mounts it again (via `S.on`).
- [ ] **Step 4: Verify.** A localStorage `apex-cz-settings` with `theme:'royale'` and no `villaIntro` → it becomes `villa`. After the user picks `royale` again, a reload keeps `royale`.

### Task 5: Per-game polish + mobile + ship

**Files:** `css/villa.css`, `js/casino/bacsi.js` (game quips), and cache-version bumps in `casino.html`.

- [ ] **Step 1: Per-game touches.** Give each `.game-head` a small mascot portrait (CSS `::before` using an inline-SVG data URI exported from `bacsiSvg`), plus a quip line under the title.
- [ ] **Step 2: Mobile check (375×812).** Check the lobby, plinko, and battle: the dock doesn't overlap the controls, and the header fits.
- [ ] **Step 3: Check the console** across 5 games: no errors.
- [ ] **Step 4: Ship.**
  - Restore `config.js`.
  - Bump `?v=` on `casino.css`, `themes.css`, `villa.css`, and `main.js`.
  - Commit, push, and verify the live files.
