# Apex bemutatóvideó – munkaterv

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cél:** egy 9:16-os, kb. 32 mp-es, Apple-stílusú, beszéd nélküli bemutatóvideó (MP4) az Apexről, a felhasználó zenéjére vágva.

**Felépítés:** a Playwright demó módban (kitalált adatokkal) felveszi a valódi felületet klipekre bontva. Egy Python-szkript a 15,4 mp-es zenéből elkészíti a kétszer lejátszott, lecsengő hangsávot és az ütemtérképet. A Remotion ebből a két bemenetből állítja össze a videót képkocka-pontosan: telefonkeret, lebegő panelek, feliratok, grafikonok, áttűnések.

**Eszközök:** Node 22, Remotion 4 (`remotion`, `@remotion/cli`, `@remotion/transitions`), `@fontsource/inter`, az előtelepített globális Playwright + Chromium, Python 3 + `librosa` + `soundfile` (scratchpad venv), ffmpeg/ffprobe.

**Terv:** `docs/superpowers/specs/2026-12-10-apex-showcase-video-design.md`. A végrehajtó mindkét dokumentumot olvassa el.

## Globális megkötések
- Kimenet: 1080×1920, 30 fps, H.264 + AAC, hossz 32,0–34,0 mp.
- Zene: `zene_2.mp3` (15,4 mp, ~103 BPM) kétszer, ütemhatáron, rövid crossfade-del illesztve, 2–3 mp lecsengéssel. Forrás: `/root/.claude/uploads/ed43f11a-d470-5631-8e9c-a4e2940406d7/3e787271-zene_2.mp3`.
- Biztonságos sáv: a fontos szöveg y ∈ [230, 1536] px, x ∈ [60, 950] px (felül 12%, alul 20%, jobbra 12% szabadon).
- Csak demó mód: a felvétel közben egyetlen kérés sem mehet a `*.supabase.co` címre. A `js/config.js` kérést a Playwright üres `SUPABASE_URL`/`SUPABASE_KEY` értékre cseréli. A repó config fájlja nem változik.
- A „Demó mód” jelzés (`#modePill`, `.demo-badge`, a kaszinó demó-toastja) a felvételen nem látszik. CSS-injektálással kell elrejteni.
- Az oldal (`*.html`, `js/`, `css/`) kódja nem változik. Minden új fájl a `video/` mappába kerül.
- A nagy fájlok (`video/public/clips/`, `video/public/music.wav`, `video/out/`, `node_modules`) nem kerülnek a repóba (`video/.gitignore`). A zenét nem commitoljuk.
- Feliratok magyarul, legfeljebb 4 szó, Inter (helyben, `@fontsource/inter`), ékezetek (ő, ű) helyesen.
- Csak kitalált szereplők, a demó seed nevei (`kovacs.bela`, `szabo.anna`, `nagy.tamas`, `toth.erika`), plusz a felvevő „én” felhasználó: `apex.demo`, beosztás `admin`.

## Amire külön figyelni kell (Review Focus)
1. **Kiszivárgó éles adat:** ha a config-csere nem fog, az oldal az éles Supabase-hez csatlakozik. → Task 1 tesztje bukjon minden `supabase.co` kérésen.
2. **Látható „Demó mód” felirat** valamelyik klipen (pl. késve megjelenő toast). → Task 3 ellenőrzése: minden klip középső képkockáján DOM-ellenőrzés a felvétel végén, plusz vizuális kontaktlap.
3. **Hallható kattanás vagy ütemcsúszás az ismétlés illesztésénél.** → Task 2 tesztje: az illesztés ütemre esik (±10 ms), és az illesztés körül nincs csúcs (az RMS-ugrás < 6 dB).
4. **Felirat kilóg a biztonságos sávból vagy telefonon olvashatatlan** (túl kicsi). → Task 4: a `Caption` a `SAFE` konstansokhoz igazodik, a still-ellenőrzésen a sáv-overlay is látszik. Minimális betűméret 64 px.
5. **Hiányzó font vagy ékezet** (fallback font rendereléskor). → Task 4: a still-teszt „Őrült gyűrű” szöveget renderel, és vizuálisan ellenőrizzük.

---

## Fájlszerkezet
```
video/
  package.json, tsconfig.json, remotion.config.ts, .gitignore
  record/harness.mjs        statikus szerver + demó-böngésző (config-csere, CSS, seed, kurzor)
  record/seed.mjs           demó localStorage-tartalom (felhasználók, üzenetek, kaszinó-egyenleg, szint)
  record/scenes.mjs         klipenkénti forgatókönyvek (név → async (page) => {...}, viewport)
  record/record.mjs         CLI: node record/record.mjs [klipnév...] → public/clips/<név>.mp4
  record/check-demo.mjs     füstteszt: demó mód, nincs supabase-kérés, rejtett jelzések
  audio/build_track.py      zene → public/music.wav + src/beats.json
  audio/test_build_track.py
  src/index.ts, src/Root.tsx
  src/theme.ts              színek, SAFE sáv, fontok
  src/timeline.ts           ütem → képkocka, jelenetlista
  src/timeline.test.ts
  src/components/           PhoneFrame, FloatingPanel, Caption, Counter, StatWall, LineChart, PcbLogo
  src/scenes/               jelenetenként egy komponens
  src/Showcase.tsx          fő kompozíció
  scripts/verify.mjs        ffprobe-ellenőrzés + kontaktlap
```

---

### Task 1: Felvételi környezet (demó-böngésző)

**Files:** Create `video/package.json`, `video/.gitignore`, `video/record/harness.mjs`, `video/record/seed.mjs`, `video/record/check-demo.mjs`

**Interfaces:**
- Produces: `startServer(): Promise<{url: string, close(): Promise<void>}>` – a repó gyökerét szolgálja ki (Node `http`, MIME típusokkal, ES modulokkal).
- Produces: `openDemo(browser, {baseUrl, viewport, deviceScaleFactor, loggedIn: boolean, recordDir?: string}): Promise<{context, page}>`. Feladatai: route `**/js/config.js` → `export const SUPABASE_URL=''; export const SUPABASE_KEY='';`, abort minden `*.supabase.co` kérésre (és naplózza), `addInitScript` a seedre és a rejtő CSS-re, valamint a látható kurzorra.
- Produces: `seedState(): {db: object, session: string|null, casino: object}`. A `db` a `js/backend.js` `seed()` alakját követi, plusz egy `{id:'u-me', username:'apex.demo', role:'admin', color:'#e3a15e', pw:<sha('apex:'+jelszó)>}` felhasználó és pár extra, gyártósori hangulatú üzenet. A `casino` az `apex-casino-demo` kulcs tartalma: `w['u-me'].balance = 48250`, és `lv['u-me'] = {xp, level: 37}`.
- Produces: `HIDE_CSS` – `#modePill, .demo-badge { display:none !important }` és a kaszinó demó-toastjának elrejtése (a pontos szelektort a `js/casino/main.js` `toast()` függvényéből kell kiolvasni).
- Produces: `cursor(page)` – egy `addInitScript` kör alakú (28 px, fehér, 40% opacitás) érintésjelzőt rajzol, ami követi az egeret, és kattintáskor „pulzál”. Helper: `glide(page, selector, ms)` – a cél közepére simán (easeInOut) mozgatja az egeret, majd kattint.

- [ ] **Step 1:** `video/package.json` (`"type":"module"`, remotion és @remotion/cli 4.x, @remotion/transitions, @fontsource/inter, react 18, typescript), `npm install`. A Playwrightot a globális telepítésből kell importálni, ne telepítsd újra. `video/.gitignore`: `node_modules/ public/clips/ public/music.wav out/ .venv/`.
- [ ] **Step 2: Bukó füstteszt (`check-demo.mjs`).** Megnyitja az `index.html`-t (kijelentkezve) és az `app.html`-t (bejelentkezve), és ellenőrzi:
  - `supabaseRequests.length === 0`
  - `await page.evaluate(() => import('/js/backend.js').then(m => m.api.mode)) === 'demo'` (ha az export neve más, a `backend.js` végéről kell kiolvasni)
  - `#modePill` nem látható
  - az `app.html`-ben látszik a `#chat`, és a felső sávban az `apex.demo` név

  Ha nem teljesül, kilépési kód 1.
- [ ] **Step 3:** Futtasd: `node video/record/check-demo.mjs`. Elvárt eredmény: FAIL (a harness még nincs kész).
- [ ] **Step 4:** Implementáld a `harness.mjs`-t és a `seed.mjs`-t a fenti interfészek szerint.
- [ ] **Step 5:** Futtasd: `node video/record/check-demo.mjs`. Elvárt kimenet: `OK demo mode, 0 supabase requests`.
- [ ] **Step 6:** Commit: `video: demó felvételi környezet`.

### Task 2: Hangsáv és ütemtérkép

**Files:** Create `video/audio/build_track.py`, `video/audio/test_build_track.py`; output `video/public/music.wav`, `video/src/beats.json`

**Interfaces:**
- Produces: `build(src: str, out_wav: str, out_json: str) -> dict`. A `beats.json` formája: `{"bpm": float, "duration": float, "beats": [float...], "downbeats": [float...], "loopAt": float, "tailStart": float}` (másodpercben, a kész sávon mérve).
- Algoritmus (a librosa nem határozza meg): ütemkövetés az eredetin, majd `loopAt` = az utolsó olyan ütemcsoport-kezdő (4 ütemenkénti) ütem, amely ≤ 15,0 mp. A második kör az első downbeattől indul. A kettő között 30 ms-os equal-power crossfade. A második kör végét (`loopAt`-tól) követően a farok: az utolsó ütemcsoport ismétlése, 2,5 mp alatt exponenciálisan lehalkítva, enyhe reverb nélkül is elég. Teljes hossz 32,0–34,0 mp. A downbeatek: minden 4. ütem az első erős ütemtől.

- [ ] **Step 1: Bukó tesztek** (`pytest`):
  - `test_duration`: `32.0 <= info['duration'] <= 34.0`
  - `test_bpm`: `100 <= bpm <= 107`
  - `test_beats_monotonic_and_regular`: az ütemközök mediánja 0,55–0,61 mp, és minden köz 0,45–0,70 mp között van
  - `test_loop_on_beat`: `min(|beat - loopAt|) < 0.01`
  - `test_no_click_at_seam`: 10 ms-os RMS-ablakokban az illesztés ±50 ms-es környezetében a szomszédos ablakok közti ugrás < 6 dB
  - `test_tail_fades`: az utolsó 200 ms RMS-e legalább 30 dB-lel kisebb, mint a csúcs
- [ ] **Step 2:** Futtasd: `.venv/bin/python -I -m pytest video/audio -q` (a venv a scratchpadben vagy `video/.venv`-ben legyen). Elvárt eredmény: FAIL.
- [ ] **Step 3:** Implementáld a `build_track.py`-t (CLI: `python build_track.py <src> <out_wav> <out_json>`).
- [ ] **Step 4:** Tesztek. Elvárt eredmény: PASS. Ezután hallgatás helyett vizuálisan ellenőrizd az illesztést: ffmpeg `showwavespic` az illesztés körüli 1 mp-ről.
- [ ] **Step 5:** Commit (`beats.json` igen, `music.wav` nem): `video: hangsáv-összeállítás és ütemtérkép`.

### Task 3: Klipek felvétele

**Files:** Create `video/record/scenes.mjs`, `video/record/record.mjs`

**Interfaces:**
- Consumes: Task 1 `startServer`, `openDemo`, `glide`.
- Produces: `public/clips/<név>.mp4` fájlok, 30 fps, legalább a megadott hosszal. Eszközök:
  - **Mobil:** 430×932, dSF 3 (a recordVideo mérete 1290×2796, vagy screenshot-sorozat azonos méretben). Telefonkeretbe kerül.
  - **Asztali:** 1440×900, dSF 2. Lebegő panelbe kerül.

| klip | eszköz | perc. hossz | tartalom |
|---|---|---|---|
| `login` | mobil | 3 s | index.html, NYÁK-háttér az érintésre reagál, gépelés: `apex.demo` + jelszó, belépés |
| `board` | asztali | 5 s | app.html munkautasítás-rajz: lassú nagyítás, egy réteg ki-be, pár vonás a jelölő tollal |
| `chat-part` | asztali | 3 s | chat: kattintás az üzenetben a `C951`-re → kiemelés a rajzon |
| `chat` | mobil | 3 s | #általános, gépelés és küldés, reakció hozzáadása, „ír…” jelzés |
| `mvr` | mobil | 2 s | MVR kitöltése → megjelenik a #műszakátadás csatornán |
| `profile` | mobil | 2 s | profilkártya megnyitása, kozmetika (animált név/keret) |
| `troll` | mobil | 3 s | admin troll központ, „Próba magamon”: 2–3 látványos effekt (fejjel lefelé, UwU, igazgatói hívás) |
| `admin` | asztali | 2 s | admin panel áttekintés (a grafikont a Remotion újrarajzolja, ez háttérnek kell) |
| `casino-lobby` | mobil | 2 s | casino.html lobbi, napi bónusz |
| `plinko`, `wheel`, `crash`, `avia`, `roulette`, `blackjack` | mobil | 1,5 s mindegyik | egy kör a játékból, a leglátványosabb pillanattal |
| `levelup` | mobil | 2 s | szintlépés-ünneplés, küldetések/achievementek |
| `secrets` | asztali | 1,5 s | a `?` súgó a titok-számlálóval (tipp nem olvasható) |

A pontos szelektorokat az `app.html`, `js/app.js`, `js/admin.js`, `js/troll.js`, `casino.html`, `js/casino/**` fájlokból kell kiolvasni. Ha egy funkció mobilon nem fér el szépen, átkerülhet asztali eszközre (a táblázatban jelöld).

- [ ] **Step 1:** Implementáld: `record.mjs [név...]` felveszi a megadott (vagy az összes) klipet, minden klip előtt friss contextet nyit, a webm-et ffmpeg-gel átkódolja 30 fps-es H.264 mp4-re, és levágja a betöltési rést (a jelenet `t0` jelzésétől).
- [ ] **Step 2:** Minden klip végén `assertClean(page)`: `#modePill`, `.demo-badge` és a demó-toast nem látható, és a `supabaseRequests` üres. Ha bármelyik sérül, a klip FAIL.
- [ ] **Step 3:** Futtasd: `node video/record/record.mjs`. Elvárt eredmény: minden klip `OK <név> <hossz>s`, és a hossz legalább a táblázatbeli érték.
- [ ] **Step 4:** Kontaktlap: `ffmpeg` minden klip közepéről egy kockát kivág, és rácsba tesz (`out/clips-sheet.png`). Nézd át: nincs „Demó mód” felirat, nincs hibaüzenet, nincs üres képernyő.
- [ ] **Step 5:** Commit (csak a szkriptek): `video: klipfelvételek`.

### Task 4: Remotion komponensek

**Files:** Create `video/tsconfig.json`, `video/remotion.config.ts`, `video/src/index.ts`, `video/src/Root.tsx`, `video/src/theme.ts`, `video/src/components/*.tsx`

**Interfaces (Produces):**
- `theme.ts`: `W=1080, H=1920, FPS=30`; `SAFE = {top:230, bottom:1536, left:60, right:950}`; `C = {bg:'#07090b', ink:'#f5f5f7', mute:'#86868b', copper:'#e3a15e', pcb:'#2f855a', neon:'#a855f7'}`. A réz és a NYÁK-zöld pontos értékét az `index.html` `:root` változóiból kell átvenni, ha eltér.
- `<PhoneFrame src: string; startFrom?: number; tilt?: number; scale?: number />` – lekerekített, vékony keretes általános telefon (Apple-logó nélkül), benne `<OffthreadVideo>`. Belépéskor rugós (spring) beúszás.
- `<FloatingPanel src; crop?: {x,y,w,h} (forrás px); zoomFrom=1; zoomTo=1.15; radius=36 />` – asztali klip kivágása, lassú Ken Burns-mozgással, puha árnyékkal.
- `<Caption text: string; at?: 'top'|'center'|'bottom'; size?: number (≥64) />` – szavanként beúszó felirat (blur 12 px → 0, y +24 → 0, 4 kockás eltolással szavanként), a SAFE sávon belül.
- `<Counter to: number; label: string; durationInFrames: number />` – tabular-nums számláló, easeOutExpo görbével.
- `<StatWall items: {value:number,label:string}[] />` – 2×3-as rács, elemenként ütemre késleltetve.
- `<LineChart points: number[]; color />` – SVG-útvonal, amely `strokeDashoffset`-tel rajzolódik ki, alatta színátmenetes kitöltéssel.
- `<PcbLogo />` – NYÁK-vonalak (SVG pathok) rajzolódnak ki, majd „Apex.” szöveg jelenik meg.
- Root: minden komponenshez egy `Preview-<Név>` kompozíció (1080×1920), plusz `SafeOverlay` (debug-keret a SAFE sávról, a `showSafe` prop vezérli).

- [ ] **Step 1:** Telepítés (`@fontsource/inter` 400/600/800, a font betöltése a `Root.tsx`-ben), Root és theme.
- [ ] **Step 2:** Komponensek implementálása.
- [ ] **Step 3: Still-teszt.** `npx remotion still Preview-<Név> out/still-<név>.png --frame=<a mozgás vége>` minden komponensre. A `Preview-Caption` a „Őrült gyűrű” szöveget rendereli, `showSafe` bekapcsolva. Elvárt eredmény: minden parancs 0-val lép ki.
- [ ] **Step 4:** Nézd át a stilleket: Inter font, helyes ékezetek, a felirat a SAFE sávon belül, a keret és a panel tiszta.
- [ ] **Step 5:** Commit: `video: Remotion komponensek`.

### Task 5: Idővonal és jelenetek

**Files:** Create `video/src/timeline.ts`, `video/src/timeline.test.ts`, `video/src/scenes/*.tsx`, `video/src/Showcase.tsx`; Modify `video/src/Root.tsx`

**Interfaces:**
- Consumes: `beats.json` (Task 2), a komponensek (Task 4), a klipek (Task 3, `staticFile('clips/<név>.mp4')`).
- Produces: `beatFrame(i: number, beats: number[], fps=30): number` (az i. ütem képkockája, `Math.round`). Produces: `SCENES: {id: string; fromBeat: number; toBeat: number}[]` és `layout(beats): {id, from: number, duration: number}[]`.
- A jelenetek a terv storyboardja szerint ütemindexekhez kötve (az A kör ütemei 0-tól, a B kör a `loopAt` ütemétől):
  - `intro` (A 0–4)
  - `calm-board` (A 4–12)
  - `fast-a` (A 12–végig, belső vágás minden ütemen: chat, chat-part, mvr, profile, troll ×2, admin+LineChart)
  - `casino-in` (B 0–4)
  - `stats` (B 4–12, StatWall: 6 csatorna · 30 troll-effekt · 6 játék · 100 szint · 24 achievement · 12 titok)
  - `fast-b` (B 12–végig: hat játék ütemenként, levelup, secrets + Caption „12 titok. Megtalálod?”)
  - `outro` (`tailStart`-tól a végéig: PcbLogo kicsiben + „Apex.” + `apex.richardatkari.hu`)

  Áttűnések: a jelenetek között `@remotion/transitions` (wipe, maszk, scale-through, blur-fade) 6–12 kocka hosszon. Egy jeleneten belül kemény vágás ütemre.
- Feliratok jelenetenként: „Csak egy név.” · „Munkautasítás. Élőben.” · „Egy csapat. Egy chat.” · „Műszakvégi kaszinó.” · „Virtuális coin.” · „12 titok. Megtalálod?” · záró: „Apex.”

- [ ] **Step 1: Bukó tesztek** (`node --test` vagy `npx tsx --test`):
  - `beatFrame(0,[0.5],30) === 15`
  - a `layout(beats)` jelenetei hézag és átfedés nélkül fedik a `[0, round(duration*30))` tartományt (az áttűnés-átfedést leszámítva)
  - minden `from` ütemre esik (`beatFrame` egyik értéke) az outro kivételével, amely `round(tailStart*30)`-on kezdődik
  - a `SCENES` sorrendje: `['intro','calm-board','fast-a','casino-in','stats','fast-b','outro']`
- [ ] **Step 2:** Futtasd a teszteket. Elvárt eredmény: FAIL.
- [ ] **Step 3:** Implementáld a `timeline.ts`-t. Tesztek → PASS.
- [ ] **Step 4:** Implementáld a jeleneteket és a `Showcase` kompozíciót (1080×1920, 30 fps, `durationInFrames = round(duration*30)`, `<Audio src={staticFile('music.wav')} />`).
- [ ] **Step 5:** Próbarender: `npx remotion render Showcase out/preview.mp4 --scale=0.5`, plusz 6 kulcskocka-still (jelenetenként egy) a felhasználónak. **Állj meg, és kérd ki a felhasználó véleményét a stílusról.**
- [ ] **Step 6:** Commit: `video: idővonal és jelenetek`.

### Task 6: Végső render és ellenőrzés

**Files:** Create `video/scripts/verify.mjs`

- [ ] **Step 1: `verify.mjs <mp4>`** ellenőrzi (ffprobe):
  - a videósáv h264, 1080×1920, 30 fps
  - a hangsáv aac
  - a hossz 32,0–34,0 mp
  - a hang és a kép hossza közti különbség < 50 ms

  Emellett kontaktlapot készít (`out/sheet.png`, 2 kocka/mp).
- [ ] **Step 2:** `npx remotion render Showcase out/apex-showcase.mp4 --codec=h264 --crf=18 --audio-codec=aac`, majd `node scripts/verify.mjs out/apex-showcase.mp4`. Elvárt kimenet: `OK`.
- [ ] **Step 3:** Nézd át a kontaktlapot: nincs fekete villanás, nincs „Demó mód” felirat, a feliratok a sávon belül vannak.
- [ ] **Step 4:** A kész MP4-et másold a primary working directoryba a `video/out/apex-showcase.mp4` útvonalra (nem kerül commitba), és küldd el a felhasználónak (`SendUserFile`).
- [ ] **Step 5:** Commit (csak a szkript és a README-sor a `video/README.md`-ben: hogyan kell újragenerálni): `video: végső render és ellenőrzés`.
