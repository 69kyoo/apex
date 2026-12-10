# Apex bemutatóvideó (Apple-stílus, 9:16) – terv

## Szándék
Igényesen vágott, Apple-termékbemutató hangulatú videó az Apexről, ami nagy vonalakban minden funkciót megmutat. Nincs benne beszéd: a ritmust a zene és a vágás adja. Kellenek szép animált grafikák, pontos vágások és elegáns áttűnések.

## Célok
- **Formátum:** 9:16 álló, 1080×1920, 30 fps, H.264 MP4 (+AAC hang). Hossza kb. 90–120 másodperc, a zene hosszához igazítva.
- **Mit mutat:** a README-ben felsorolt összes fő funkciócsoportot. Mindegyik a valódi felületről felvett képpel jelenik meg, nem kitalált UI-val.
- **Látványvilág:** Apple-nyelv. Sok üres sötét tér, nagy és rövid magyar feliratok, lassú ráközelítések, kemény vágások az ütemre, rugós, finom mozgás. Animált számlálók és diagramok.
- **Ritmus:** a vágások és a kulcsanimációk a zene ütemeire (beat/downbeat) esnek.

## Nem cél
- Narráció, hangalámondás, felirat a beszédhez.
- 16:9-es változat (később kérhető külön).
- Az oldal kódjának módosítása.

## Anti-célok (akkor is kudarc, ha technikailag működik)
- Valós felhasználónév, üzenet vagy egyenleg kerül a videóba.
- Bármilyen írás az éles Supabase adatbázisba a felvétel közben.
- „Diavetítés” érzet: statikus képernyőképek, lassú, egyforma tempójú lapozás.
- A zene ütemétől elcsúszó vágások.
- Olvashatatlan, telefonon túl apró felület.

## Megkötések
- **Zene:** a felhasználó adja (mp3/wav). A felhasználási jog az ő felelőssége. A vágási térkép a zenére épül, ezért a felvételeken kívül minden ehhez igazodik.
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
- A zenét ő adja.

## Kép- és felvételi koncepció (javaslat, a builder finomíthatja)
- **Telefonos jelenetek:** az oldal mobilnézete (kb. 430×932 CSS px, deviceScaleFactor 3) egy egyszerű, kódból rajzolt, általános telefonkeretben (nem Apple-logós termékfotó), amely lebegve, enyhe 3D-dőléssel úszik be.
- **Asztali részletek:** amit telefonon nem lehet jól mutatni (munkautasítás-rajz, admin panel, kaszinó egyes játékai), azt asztali viewportban (pl. 1440×900) veszem fel. Ezek kivágott, lekerekített „lebegő panelként” jelennek meg, lassú ráközelítéssel.
- **Felvételi mód:** jelenetenként külön Playwright-szkript, amely kattint, gépel, görget (látható, simított kurzorral vagy érintésjelzővel). A felvétel `recordVideo`-val vagy képkockánkénti screenshot-sorozattal készül, attól függően, melyik ad simább eredményt.
- **Színek és tipó:** fekete/nagyon sötét háttér, az Apex réz/NYÁK-zöld akcentusai (`index.html` színeiből), a kaszinós részen a neonlila. Font: Inter vagy SF-szerű grotesk, nagy, félkövér címek.

## Storyboard (sorrend; a hosszakat a zene ütemei adják)
0. **Nyitás:** fekete kép, NYÁK-vonalak rajzolódnak ki, és „Apex.” logóvá állnak össze az első erős ütemre.
1. **Belépés:** az animált NYÁK-háttér kurzorra reagál, felhasználónév + jelszó, belépés. Felirat: „Csak egy név. Semmi más.” (adatvédelem).
2. **Munkautasítás-nézet:** Cover / 100 FA / 91 SELECTIVE fülek, rajz nagyítása és forgatása, rétegek ki-be kapcsolása, jelölő toll, SVG/nyomtatás.
3. **Csapatchat:** csatornák, valós idejű üzenetek, „ír…”, reakciók, @említés. Kiemelt pillanat: a chatben kattintott `C951` alkatrész a rajzon felvillan, egy munkaszám betölti a munkát. MVR jegyzőkönyv → #műszakátadás.
4. **Profilok és tagok:** profilkártya, státusz, kártyaszín, Tagok lista, kozmetika bolt (animált nevek, keretek).
5. **Troll bolt és troll központ:** gyors, játékos montázs néhány effektből (fejjel lefelé, UwU mód, „hívás az igazgatótól”). Itt gyorsabb a vágás.
6. **Admin panel:** élő statisztika. Az aktivitásgörbe szép, animált grafikonként újrarajzolva, plusz legaktívabbak és közlemény-futósáv.
7. **Műszakvégi kaszinó:** neonlila váltás, hat játék (Plinko, Káosz Kerék, Crash, Tengeri Pilóta, Rulett, Blackjack) egy-egy ütemre vágva, napi bónusz, ranglista. Apró felirat: „Virtuális coin. Valódi pénz nincs.”
8. **Szintek és küldetések:** szintlépés-ünneplés, küldetések, achievementek.
9. **Számok:** Apple-stílusú „stat wall” animált számlálókkal: 6 csatorna · 30 troll-effekt · 6 játék · 100 szint · 24 achievement · 12 titok.
10. **Titkok:** „12 titok. Megtalálod?” Rövid villanás a `?` súgóból, nem spoilerezve.
11. **Zárás:** „Apex.” + `apex.richardatkari.hu`, kitartva a zene végéig.

## Grafikák és áttűnések
- **Grafikonok:** animált számlálók (easing, tabular számjegyek), kirajzolódó vonaldiagram (aktivitás), sávdiagram (ranglista), gyűrű/progress (szint XP). A számok a kódból/README-ből valók, kitalált statisztika nincs.
- **Áttűnések:** kemény vágás ütemre, maszkos wipe, scale-through (ráközelítés egy elemre, ami a következő jelenetté nyílik), blur-crossfade, „telefon elfordul/eltolódik”. Mindegyik rövid (6–12 képkocka) és rugós easinggel megy.
- **Feliratok:** szavanként vagy soronként beúszó, enyhe blur→éles animáció, legfeljebb 4–5 szó.

## Ritmus
- A zenéből ütem- és downbeat-térkép készül (pl. `librosa`/`aubio` beat tracking, kézi finomítással), ebből lesz a `beats.json`.
- A jelenethatárok downbeatre esnek, a belső vágások és animációcsúcsok ütemre. Csendes részeken lassú ráközelítés, a refrénnél a leggyorsabb montázs (troll + kaszinó).

## Hol lesz
- `video/` mappa a repóban: Remotion projekt, felvételi szkriptek, seed adatok, `beats.json`.
- A nagy fájlokat (felvételek, zene, kész MP4) nem commitolom (`.gitignore`). A kész videót közvetlenül a felhasználónak küldöm.

## Saját döntéseim (a builder-ellenőrzés után)
- **Amíg nincs meg a zene:** a felvételek és a Remotion-komponensek elkészülnek, az idővonal pedig paraméteres: a jelenethosszakat a `beats.json` adja. Addig egy hasonló tempójú, helyettesítő ütemrács (pl. 120 BPM) szerint dolgozom, a végleges vágás a valódi zenére készül.
- **„Demó mód” jelzés:** felvételkor CSS-sel elrejtve, a repó változatlan marad.
- A demó mód lefedi a storyboard minden elemét: 6 csatorna, admin felhasználó, demó kaszinómotor. A stat wall számai egyeznek a kóddal.

## A builderre hagyva
- A pontos felvételi technika (recordVideo vagy screenshot-sorozat), a jelenetek pontos hossza, a kurzor/érintésjelző stílusa, a konkrét áttűnés jelenetenként, a seed-tartalom részletei, a telefonkeret rajza.
- Ha egy funkció mobilon nem fér el szépen, átkerülhet asztali lebegő panelbe.

## Átadás
1. Előnézet: néhány kulcskocka (still) a felhasználónak a stílus jóváhagyására a teljes render előtt.
2. Teljes MP4 render, utána egy kör finomítás a visszajelzés alapján.
