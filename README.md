# Apex

Munkautasítás-nézet és csapatchat gyártósorra. Statikus weboldal (GitHub Pages) + Supabase backend.

**Élő oldal:** https://apex.richardatkari.hu

## Mi van benne?

| Oldal | Mit csinál |
|---|---|
| `index.html` | Belépés és regisztráció. Kurzorra reagáló, animált NYÁK-háttér. |
| `app.html` | Munkautasítás-nézet (Cover, 100 FA, 91 SELECTIVE fülek), csapatchat a bal oldalon, MVR jegyzőkönyv. |

**Funkciók**
- Regisztráció csak felhasználónévvel, beosztással és jelszóval; belépés felhasználónévvel. Nem kérünk és nem tárolunk teljes nevet, törzsszámot vagy e-mail-címet.
- Beosztások: Operátor, Technikus, Minőségellenőr, Folyamatmérnök, Csoportvezető, Műszakvezető (+ Adminisztrátor, ezt csak az adatbázisban lehet kiosztani).
- Profil: megjelenített név, profilkép, státusz (emoji + szöveg), bemutatkozás, kártyaszín. Névre vagy profilképre kattintva előjön a profilkártya.
- Tagok (menü → 👥 Tagok, vagy `/tagok`): mindenki profilja kereshetően, egy helyen.
- Troll bolt (menü → 😈 Troll bolt, vagy `/troll @név`): coinért trollkodás, a célpont látja, ki küldte. Védőpajzs és tisztítás magadra.
- Reakciók: egérrel ráhúzva (telefonon hosszan nyomva) látszik, ki reagált.
- Valós idejű chat csatornákkal (#általános, #91-szelektív, #100-fa, #minőség, #műszakátadás, és egy csak vezetőknek látható #vezetői csatorna), reakciókkal, @említésekkel, „ír…” jelzéssel, online-listával.
- Az üzenetekben az alkatrész-azonosítók (pl. `C951`, `U12`, `J2`) kattinthatók: a rajzon kiemelődnek. A munkaszámok (pl. `LF003638117`) betöltik a munkát.
- Munkautasítás-rajz: nagyítás, forgatás, húzással mozgatás, rétegek ki-be kapcsolása (jelmagyarázatra kattintva), jelölő toll visszavonással, SVG letöltés, nyomtatás.
- MVR (gépellenőrzési jegyzőkönyv): kitöltés után a #műszakátadás csatornára kerül.
- Éjszakai mód, billentyűparancsok (`?` a titkokhoz, `/` a chathez, `Ctrl+K` a kereséshez).

**Admin panel** (csak Adminisztrátor beosztással): felhasználói menü → *Admin panel*, vagy a chatben `/admin`.
- Áttekintés: élő statisztika, aktivitás grafikon, legaktívabbak, online lista.
- Felhasználók: beosztás, egyedi címke (a chatben a név mellett), némítás, kijelentkeztetés, fiók törlése.
- Csatornák: új csatorna, ki láthatja, takarítás, törlés.
- Közlemények: rendszerüzenet, futó sáv mindenki képernyőjén, frissítés mindenkinél, „A hónap dolgozója”.
- Troll központ: 30 ártalmatlan élő effekt egy kollégára vagy mindenkire (pl. kék halál, fejjel lefelé, hívás az igazgatótól, UwU mód). Van „Próba magamon” kapcsoló is.
- Napló: minden admin művelet.

**Műszakvégi kaszinó** (`casino.html`, a felső sávban a coin-egyenlegre kattintva vagy a felhasználói menüből): virtuális coinok, valódi pénz nincs benne.
- Kezdő egyenleg 1000 coin. Napi bónusz: 1. nap 250, minden egymást követő nap +250, a 7. naptól 1750.
- Játékok: Plinko, Káosz Kerék (szerencsekerék-show négy bónuszjátékkal), Crash, Tengeri Pilóta (repülős játék), Rulett, Blackjack. A coin mindegyikben ugyanaz.
- Minden sorsolás és egyenlegváltozás az adatbázisban történik (`supabase/migrations/005_casino.sql`), így a böngészőből nem lehet csalni. Ezt a fájlt egyszer le kell futtatni a Supabase SQL Editorban.
- Ranglista a legtöbb coinnal rendelkezőkről.
- Admin panel → Felhasználók: a Coin oszlopban látszik mindenki egyenlege. A 🪙 gombbal egy embernek, a „Coin mindenkinek” gombbal mindenkinek lehet coint jóváírni (negatív számmal levonni). Ehhez a `supabase/migrations/007_admin_coins.sql` kell.

**Chat parancsok:** `/help`, `/me`, `/roll`, `/flip`, `/kave`, `/party`, `/shrug`, `/muszak`, `/buzz @név`, `/clear`

**Titkok:** 12 elrejtett titok van az oldalon (köztük egy játék, ranglistával). A `?` billentyűvel láthatod, hányat találtál meg, és tippeket is kapsz. 🤫

## Felépítés

```
index.html          belépő / regisztráció
app.html            fő alkalmazás
css/app.css         az app stílusa
js/config.js        Supabase URL + publikus kulcs
js/backend.js       adatréteg (Supabase, vagy helyi demó mód, ha nincs beállítva)
js/app.js           az app logikája
js/board.js         munkautasítás-rajz generátor
js/game.js          rejtett játék
js/eggs.js          titkok, értesítések, konfetti
js/data.js          minta munkaszámok
supabase/schema.sql adatbázis séma, jogosultságok, realtime
supabase/migrations/ módosítások a már futó adatbázishoz
js/admin.js         admin panel
js/troll.js         élő effektek (troll központ)
casino.html         műszakvégi kaszinó
css/casino.css      a kaszinó stílusa
js/casino/          kaszinó: main.js (lobbi, napi bónusz), core.js (közös), demo.js (demó motor), games/ (6 játék)
```

## Supabase beállítás (ha újra kellene)

1. supabase.com → New project (ingyenes csomag).
2. SQL Editor → New query → másold be a `supabase/schema.sql` tartalmát → **Run**. (Egy régebbi, már futó adatbázist a `supabase/migrations/002_remove_personal_data.sql` hoz naprakész állapotba.)
3. Authentication → Sign In / Providers → **Confirm email** kikapcsolása. Kötelező: az oldal nem kér e-mail-címet, a Supabase belépéshez a felhasználónévből képzett belső azonosítót használ (`felhasznalonev@apex.richardatkari.hu`), erre levél nem megy ki.
4. Project Settings → API Keys: a **Project URL** és a **publishable** (vagy `anon`) kulcs kerüljön a `js/config.js` fájlba.
5. Authentication → URL Configuration → Site URL: `https://apex.richardatkari.hu`

A publikus kulcs nyugodtan lehet a kódban: a jogosultságokat az adatbázis Row Level Security szabályai védik. A `service_role` / secret kulcsot **soha** ne tedd a kódba.

**Regisztráció lezárása / újranyitása:** a `supabase/migrations/004_close_signups.sql` lezárja a regisztrációt (a meglévő fiókok továbbra is beléphetnek). Újranyitás az SQL Editorban:
```sql
update public.app_settings set signups_open = true;   -- false = újra lezárva
```

**Profil testreszabása:** a `supabase/migrations/008_profile_custom.sql` hozzáadja a megjelenített nevet, profilképet (Supabase Storage, `avatars` tároló), bemutatkozást, státuszt és kártyaszínt. SQL Editorban egyszer le kell futtatni.

**Troll bolt:** a `supabase/migrations/009_troll_shop.sql` után bárki vehet kaszinó-coinért troll effektet egy másik felhasználóra (adminnak ingyenes). Van védőpajzs és tisztítás is. Az árak a `troll_prices` táblában vannak, SQL-lel átírhatók.

**Admin kinevezése:** SQL Editorban:
```sql
update public.profiles set role = 'admin' where username = 'felhasznalonev';
```

## Helyi futtatás

```
python -m http.server 5500
```
majd http://localhost:5500. Ha a `js/config.js` üres, az oldal demó módban fut (az adatok a böngészőben maradnak).
