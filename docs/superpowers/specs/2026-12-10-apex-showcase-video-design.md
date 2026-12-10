# Apex bemutatóvideó (Apple-stílus, 9:16) – terv

## Szándék
Igényesen vágott, Apple-termékbemutató hangulatú videó az Apexről, ami nagy vonalakban minden funkciót megmutat. Nincs benne beszéd: a ritmust a zene és a vágás adja. Kellenek szép animált grafikák, pontos vágások és elegáns áttűnések.

## Célok
- **Formátum:** 9:16 álló, 1080×1920, 30 fps, H.264 MP4 (+AAC hang). Hossza **kb. 32–34 másodperc** (a zene kétszer ismételve + rövid lecsengés).
- **Hol fut:** TikTok / Instagram Reels. Ezért gyors montázs: egy funkció 1–3 másodperc, rövid felirattal.
- **Mit mutat:** a README-ben felsorolt összes fő funkciócsoportot. Mindegyik a valódi felületről felvett képpel jelenik meg, nem kitalált UI-val.
- **Látványvilág:** Apple-nyelv. Sok üres sötét tér, nagy és rövid magyar feliratok, lassú ráközelítések, kemény vágások az ütemre, rugós, finom mozgás. Animált számlálók és diagramok.
- **Ritmus:** a vágások és a kulcsanimációk a zene ütemeire (beat/downbeat) esnek.

## Nem cél
- Narráció, hangalámondás, felirat a beszédhez.
- 16:9-es változat (később kérhető külön).
- Részletes, lépésenkénti funkcióbemutató: a 32 mp csak villanásokra elég.
- Az oldal kódjának módosítása.

## Anti-célok (akkor is kudarc, ha technikailag működik)
- Valós felhasználónév, üzenet vagy egyenleg kerül a videóba.
- Bármilyen írás az éles Supabase adatbázisba a felvétel közben.
- „Diavetítés” érzet: statikus képernyőképek, lassú, egyforma tempójú lapozás.
- A zene ütemétől elcsúszó vágások.
- Olvashatatlan, telefonon túl apró felület.

## Megkötések
- **Zene:** a felhasználó adta: `zene_2.mp3`, 15,4 mp, kb. 103 BPM (egy ütem ≈ 0,58 mp, egy 4/4-es ütemcsoport ≈ 2,32 mp). Hangerő-profil: 0–2 mp erős, 2–7 mp csendesebb, 7–15,4 mp erős. A vége hirtelen, lecsengés nincs. A felhasználási jog a felhasználóé.
- **Zene-összeállítás (a felhasználó döntése):** a zene kétszer egymás után, ütemhatáron, hallhatatlan illesztéssel (rövid crossfade). A végén kb. 2–3 mp lecsengés (az utolsó ütem kitartása vagy reverb/halkítás), erre jön a záró logó. A pontos illesztési pontot a builder választja ki az ütemtérkép alapján.
- **Biztonságos sáv (TikTok/Reels):** a fontos szöveg és a záró link nagyjából a 1080×1920-as kép felső kb. 12%-a alatt, alsó kb. 20%-a fölött és a jobb oldali kb. 12% sávtól balra legyen. A gombok és a platform feliratai ezeket a területeket takarják.
- **Licenc:** magánprojekt, a Remotion ingyenes licence érvényes.
- **Adatok:** csak demó mód. A felvételkor a Playwright a `js/config.js` kérést üres URL-t/kulcsot tartalmazó változatra cseréli (route interception), így az oldal a helyi demó backendet használja. A repóban lévő config nem változik.
- **Szereplők:** kitalált kollégák (pl. „Bence”, „Kata”, „Tomi”) a demó adatbázisban, előre feltöltve (localStorage seed), hiteles, gyártósori chat-tartalommal.
- **Futtatás:** felhőkonténer, Chromium + Playwright előtelepítve, ffmpeg megvan, npm elérhető.

## Megközelítések
1. **Remotion + Playwright felvételek** – *ezt választotta a felhasználó.* A felületet Playwright veszi fel videóként, a kompozíciót (keret, feliratok, grafikonok, áttűnések) Remotion animálja képkocka-pontosan. Legtisztább mozgás, ütemre igazítható, utólag finomítható.
2. ffmpeg + felvételek – egyszerűbb, de merev áttűnések, grafikonokra alig alkalmas.
3. AI-videógenerálás – kitalált felületet mutatna, ezért elvetve.

## A felhasználó döntései
- Apple editing style, beszéd nélkül, szép grafikonok, jó vágások és áttűnések, jó ritmus.
- **9:16 álló arány.**
- Remotion + Playwright megközelítés.
- A zenét ő adja (`zene_2.mp3`), kétszer ismételve, kb. 32 mp-es videó.
- TikTok/Reels a célfelület.
- Magánprojekt.

## Kép- és felvételi koncepció (javaslat, a builder finomíthatja)
- **Telefonos jelenetek:** az oldal mobilnézete (kb. 430×932 CSS px, deviceScaleFactor 3) egy egyszerű, kódból rajzolt, általános telefonkeretben (nem Apple-logós termékfotó), amely lebegve, enyhe 3D-dőléssel úszik be.
- **Asztali részletek:** amit telefonon nem lehet jól mutatni (munkautasítás-rajz, admin panel, kaszinó egyes játékai), azt asztali viewportban (pl. 1440×900) veszem fel. Ezek kivágott, lekerekített „lebegő panelként” jelennek meg, lassú ráközelítéssel.
- **Felvételi mód:** jelenetenként külön Playwright-szkript, amely kattint, gépel, görget (látható, simított kurzorral vagy érintésjelzővel). A felvétel `recordVideo`-val vagy képkockánkénti screenshot-sorozattal készül, attól függően, melyik ad simább eredményt.
- **Színek és tipó:** fekete/nagyon sötét háttér, az Apex réz/NYÁK-zöld akcentusai (`index.html` színeiből), a kaszinós részen a neonlila. Font: Inter vagy SF-szerű grotesk, nagy, félkövér címek.

## Storyboard (kb. 32 mp; a zene két köre: A és B)
Az időpontok közelítőek, a builder az ütemtérképre igazítja őket. Minden felirat legfeljebb 3–4 szó.

| Idő | Zene | Kép |
|---|---|---|
| 0–2,3 | A, erős nyitás | Fekete kép, NYÁK-vonalak rajzolódnak ki és „Apex.” logóvá állnak össze. Vágás a belépésre: az animált NYÁK-háttér, név és jelszó, belépés. Felirat: „Csak egy név.” |
| 2,3–7 | A, csendesebb | **Lassú, levegős rész.** Munkautasítás-rajz lassú ráközelítéssel, rétegek ki-be, jelölő toll. Vágás a chatre: a kattintott `C951` a rajzon felvillan. Felirat: „Munkautasítás. Élőben.” |
| 7–15,4 | A, erős | **Ütemenkénti vágások:** chat-csatornák és reakciók, @említés, MVR → #műszakátadás. Profilkártya, kozmetika (animált név, keret). Troll-effektek (fejjel lefelé, UwU, „hívás az igazgatótól”). Admin: az aktivitásgörbe kirajzolódik. |
| 15,4–17,7 | B, erős nyitás | Neonlila színváltás → „Műszakvégi kaszinó.” |
| 17,7–22,4 | B, csendesebb | **Stat wall**, levegős, animált számlálókkal: 6 csatorna · 30 troll-effekt · 6 játék · 100 szint · 24 achievement · 12 titok. |
| 22,4–30,8 | B, erős | **Kaszinó-montázs** ütemre: Plinko, Káosz Kerék, Crash, Tengeri Pilóta, Rulett, Blackjack. Utána szintlépés-ünneplés, küldetések, „12 titok. Megtalálod?” Apró felirat: „Virtuális coin.” |
| 30,8–33 | lecsengés | „Apex.” + `apex.richardatkari.hu`, kitartva. |

## Grafikák és áttűnések
- **Grafikonok:** animált számlálók (easing, tabular számjegyek), kirajzolódó vonaldiagram (aktivitás), sávdiagram (ranglista), gyűrű/progress (szint XP). A számok a kódból/README-ből valók, kitalált statisztika nincs.
- **Áttűnések:** kemény vágás ütemre, maszkos wipe, scale-through (ráközelítés egy elemre, ami a következő jelenetté nyílik), blur-crossfade, „telefon elfordul/eltolódik”. Mindegyik rövid (6–12 képkocka) és rugós easinggel megy.
- **Feliratok:** szavanként vagy soronként beúszó, enyhe blur→éles animáció, legfeljebb 4–5 szó.

## Ritmus
- A zenéből ütem- és downbeat-térkép készül (pl. `librosa`/`aubio` beat tracking, kézi finomítással), ebből lesz a `beats.json`.
- A jelenethatárok ütemcsoport-határra (≈2,32 mp) esnek, a belső vágások és animációcsúcsok ütemre. A csendes részeken lassú mozgás, az erős részeken ütemenkénti vágás.

## Hol lesz
- `video/` mappa a repóban: Remotion projekt, felvételi szkriptek, seed adatok, `beats.json`.
- A nagy fájlokat (felvételek, zene, kész MP4) nem commitolom (`.gitignore`). A kész videót közvetlenül a felhasználónak küldöm.

## Saját döntéseim (a builder-ellenőrzés után)
- **Amíg nincs meg a zene:** a felvételek és a Remotion-komponensek elkészülnek, az idővonal pedig paraméteres: a jelenethosszakat a `beats.json` adja. A zene megérkezett, így a helyettesítő ütemrács már nem kell.
- **„Demó mód” jelzés:** felvételkor CSS-sel elrejtve, a repó változatlan marad.
- A demó mód lefedi a storyboard minden elemét: 6 csatorna, admin felhasználó, demó kaszinómotor. A stat wall számai egyeznek a kóddal.

## A builderre hagyva
- A pontos felvételi technika (recordVideo vagy screenshot-sorozat), a jelenetek pontos hossza, a kurzor/érintésjelző stílusa, a konkrét áttűnés jelenetenként, a seed-tartalom részletei, a telefonkeret rajza.
- Ha egy funkció mobilon nem fér el szépen, átkerülhet asztali lebegő panelbe.

## Átadás
1. Előnézet: néhány kulcskocka (vagy egy alacsony felbontású próbarender) (still) a felhasználónak a stílus jóváhagyására a teljes render előtt.
2. Teljes MP4 render, utána egy kör finomítás a visszajelzés alapján.
