# Seszták-villa: a kaszinó új, karakteres arculata

## Miért
A kaszinó eddig általános neon-kaszinó volt, a Seszták-téma csak a szövegekben élt.
A felhasználó egy sokkal epikusabb és komikusabb kaszinót kért, saját karakterrel:
egy kifigurázott öreg bácsival (Seszták bácsi), aki végig ott van és reagál.

## Célok
- Egy animált, rajzfilmes háziúr (SVG), aki reagál a nyerésre, a vesztésre,
  a nagy nyerésre, a játékváltásra és a tétlenségre, beszólásokkal.
- A kaszinó a bácsi „szerényen berendezett” villája. Vörös bársony, arany stukkó,
  kristálycsillár, aranykeretes festmények (a játékok), és a bácsi portréja.
- Képregényes, vastag tipográfia és pattogós, „3D” gombok. Komikus, de prémium hatás.
- Az új arculat az alapértelmezett téma. A régi 12 téma megmarad a galériában.
- Minden játék képernyője átveszi a közös keret új stílusát, és kap
  játékspecifikus beszólásokat.

## Nem célok
- A játékszabályok, az adatbázis és a szerverlogika nem változik.
- A 3D jelenetek (krupié, páncélterem) modelljei nem változnak ebben a körben.

## Anti-célok
- Nem lehet fotószerű hasonmás, és nem kerülhetnek bele konkrét valós vádak.
  Rajzfilm-karikatúra, a mostani poénszinten (vagyon, jacht, „megtakarítások”).
- A bácsi nem takarhatja el a játékot, és nem lehet idegesítő:
  - kikapcsolható;
  - nem beszél minden kattintásra (van köztük szünet);
  - mobilon kisebb.
- A reduced-motion beállítás mellett nincs folyamatos animáció.

## Megközelítések
1. **Új téma + külön bácsi-modul + témára szabott CSS-réteg (választott).**
   - `js/casino/bacsi.js`: figura, hangulatok, beszólások, reakciók.
   - `css/villa.css`: `body[data-theme="villa"]` alá zárt stílus.
   - Új háttérjelenet a `themes.js`-ben.
   - A meglévő kód csak horgokat kap.
   - Előny: a régi témák épek maradnak, és visszaállítható.
2. A `casino.css` teljes átírása. Ez eltörné a 12 témát, és nagy a kockázat.
3. 3D (Blender) bácsi minden oldalon. Nehéz, lassú mobilon, és a beszólásokhoz
   a 2D gyorsabb és kifejezőbb. Később a 3D krupié helyére jöhet.

## Felépítés
- **Bácsi (bacsi.js)**
  - Rétegelt SVG: fej, bajusz, szemek (pislogás), szemöldök, száj-változatok,
    kapitánysapka, szivar füsttel, mellény, kezek, verejtékcsepp.
  - Hangulatok: `idle`, `smug` (kezét dörzsöli), `shock` (elsápad, izzad), `sleep`,
    `cheer`.
  - Beszólások: `QUIPS[esemény][játék?]`, véletlen választás ismétlés nélkül.
  - Dokk: lent balra egy lebegő mini-bácsi szövegbuborékkal. A lobbiban nagy
    változatban a hero mellett is ott van.
  - API: `bacsi.react(event, {game, amount})`.
- **Horgok**
  - A `core.banner()` minden eredménynél kibocsát egy `cz:result` eseményt
    (nyert / vesztett), ebből reagál a bácsi.
  - Nagy nyerésnél (a tét ≥10-szerese) `shock` reakció jön.
  - Útválasztáskor `enter` + játékspecifikus beszólás.
  - 90 mp tétlenség után `sleep`.
- **Villa-téma**
  - Paletta: bordó bársony `#5a0f1e`, mély `#2a0710`, arany `#f2c14e`/`#b8862b`,
    krém `#fff4dc`, lakkfekete.
  - Betűk: „Luckiest Guy” (képregényes címek) és „Playfair Display” dőlt
    (elegáns, „úri” feliratok). A törzsszöveg marad.
  - Felső sáv: márványos-arany fejléc, villogó izzósorral. Az egyenleg egy
    réz pénzszámláló kijelző.
  - Gombok: vastag fekete körvonal, eltolt árnyék, lenyomásra „besüllyed”.
  - Játékkártyák: aranykeretes festmények, sárgaréz névtáblával a kép alatt
    („Seszták-gyűjtemény”).
  - Eredményfelirat: képregényes robbanás-buborék („BUMM!”, „NA NE!”).
  - Háttér (canvas): sötét damaszt minta, két szélén vörös függöny, lengő
    csillárfények, lassan hulló aranypor és időnként egy-egy bankjegy.
- **Lobbi**
  - Új hero: nagy bácsi szövegbuborékkal, új komikus szövegek, és egy
    „Az alapító” portré, aminek a szeme követi a kurzort.
  - A szekciócímek alá kis bácsi-megjegyzések kerülnek.
- **Beállítás:** egy „Seszták bácsi” kapcsoló (be/ki) a kaszinó-beállításokban.
- **Migráció:** egyszeri átállítás a villa-témára (`villaIntro` jelző).
  Utána a felhasználó szabadon választhat témát.

## Ami a megvalósítóra marad
A pontos animációk, a beszólások szövegei és a háttér részletei.
