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

## Platform v2 (025–027)

**Központi értesítések** – egy közös értesítési központ az Apexben, a kaszinóban és a Vaultban (🔔 a felső sávban).
- Források: Apex chat, Kaszi chat, privát üzenetek, @említések, coin utalás, admin jóváírás, rendszerüzenetek.
- Valós idejű érkezés, felugró értesítés, olvasatlan-számláló (a lap címében is), előzmények, olvasott/olvasatlan, szűrők.
- Összevonás: egy csatorna olvasatlan üzenetei egy értesítésbe kerülnek („×3”), így nincs áradat.
- Több fül: az értesítés csak egy fülön ugrik fel, és ott sem, ahol épp azt a beszélgetést nézed. Az olvasottság minden fülön szinkronban van.
- Húzással: jobbra = olvasott, balra = elrejtés. Beállítások a ⚙ gombbal (Apex chat / Kaszi chat: minden, csak @, ki; privát; utalás; felugró ablak; hang).
- Az értesítéseket adatbázis-triggerek hozzák létre, a böngésző nem tud hamis értesítést írni.

**„Látta” jelzés minden chatben** – a saját üzeneteiden ✓ = elküldve, ✓✓ = látta. A legutolsó alatt: „Látta: Anna, Tamás” / „Látta 13:30”.
Csak akkor számít olvasottnak, ha a beszélgetés ténylegesen látszik (látható lap, fókuszban lévő ablak, a lista alja a képernyőn) – az, hogy valaki online, nem elég. A csatornáknál felhasználónkénti olvasási vízjel (`channel_reads`), a privát üzeneteknél `direct_messages.read_at`, mindkettő tartós és valós idejű.

**Profil kiegészítések** – utolsó aktivitás (durva kategória: Online, 15 perce aktív, tegnap… – a profil-beállításban elrejthető), legnagyobb egyszeri nyerés, aktuális egyenleg. Mind a `casino_rounds` / `casino_wallets` táblából.

**Összehasonlítás bárkivel** – kaszinó lobbi („⚔️ Hasonlíts össze bárkivel”), profilkártya, felhasználói menü. Kereshető játékosválasztó (billentyűzettel is), profil-előnézetek, animált számok, radar- és játék-grafikon, kategóriánkénti különbség. Telefonon húzással lapozhatsz a játékosok között.

**Kaszinó beállítások (⚙)** – Megjelenés és témák, Animációk, Hangok, Vizuális effektek, Játékmenet (nagy tét megerősítése nyomva tartással, beállítható határral), Akadálymentesség (nagy kontraszt, nagyobb betű, erős fókuszkeret), Személyre szabás. Felhasználónként a szerveren tárolva (`user_settings`), minden eszközön megmarad.

**12 animált téma + téma-galéria (🎨)** – Seszták Neon (eredeti), Dark Void, Light Luxury, Chromatic, Neon Cyber, Horror, Astral, Golden Royale, Glitch Reality, Underwater, Dreamcore és a saját Forrasztó Labor. Mindegyiknek saját színvilága, háttér-jelenete, részecske-viselkedése és komponens-stílusa van. A galériában felfedezed (feloldó animáció), kipróbálod előnézetben az egész kaszinón, és aktiválod (kör alakú átúszás). Téma-váltáskor a többi fül is átvált.

**Interakciók** – rugalmas túlgörgetés a paneleken, húzó gesztusok (témák, értesítések, Mini-én kategóriák, összehasonlítás), nyomva tartásos megerősítés (vásárlás, nagy tét, admin műveletek), visszafogott részecske-visszajelzés a téma színeiben.

**Mini-én** – saját, játékos figura-avatar (🧑‍🎨 a kaszinó menüjében és a profilkártyán). 14 kategória, 120+ rész, ingyenes és coinért vehető (ritkaság: gyakori → mitikus). Élő előnézet, véletlen figura, visszavonás, leltár, vásárlási előzmények. Bekapcsolva profilképként jelenik meg a chatben, a profilkártyán, a ranglistán és az összehasonlításban. A vásárlás szerveroldali, egy tranzakció, idempotencia-kulccsal (dupla kattintás vagy újraküldés sem terhel kétszer). Az ingyenes részeken kívül csak megvett részt lehet elmenteni – ezt a szerver ellenőrzi.

**Admin Vault** (`vault.html`, csak adminnak: kaszinó profilmenü → 🛡️ Admin Vault, vagy Apex menü) – 3D részecske-világ (Three.js; gyengébb gépen 2D, `?gl=1` / `?gl=0` kényszeríti), holografikus panelek.
- Áttekintés: felhasználók, aktívak, coin-készlet, körök, tét, a ház eredménye, óránkénti grafikon, játékonkénti RTP, legnagyobb nyerés.
- Játékok: ki-/bekapcsolás, minimum/maximum tét – az adatbázis kényszeríti ki (trigger), a futó kör befejezhető.
- Játékosok: keresés, statisztika, tárca-előzmények, utalások, vásárlások; coin jóváírás/levonás, beosztás, némítás, kaszinó-kitiltás (idővel, indokkal), tesztmód, személyes rendszerértesítés.
- Gazdaság: eloszlás, pénzforrások és -nyelők, tranzakciós napló, kozmetikai gazdaság, gyanús duplikált tranzakciók.
- Monitor: élő körök, aktív játékosok, rendszeresemények, kliens hibák (a böngészők automatikusan jelentik), értesítési statisztika.
- Közlemény: rendszerértesítés mindenkinek vagy egy embernek, futó sáv, frissítés mindenkinél. Napló: minden admin művelet, kereshetően.
- Biztonság: minden `vault_*` függvény `require_admin()`-nel kezdődik, minden módosítás az admin naplóba kerül (célponttal, adatokkal). A felület elrejtése nem védelem – a szerver véd.
- A „tesztmód” (szerencse) csak virtuális, valódi értékre nem váltható coinokra vonatkozik; minden beállítása naplózott.

**Claude használat-monitor** – a kaszinó lobbijában, részecskékből álló, élő „szikra-lénnyel”. Valódi adat a hivatalos Anthropic Admin API-ból (Usage & Cost API) egy Supabase Edge Functionön át: havi és mai tokenhasználat, költség, modellek, napi grafikon, nullázódás ideje. Ha be van állítva havi keret, a „maradék” ebből számolódik, és egyértelműen „saját keretként” van jelölve. **A claude.ai előfizetés (Pro/Max) üzenet-keretére nincs nyilvános API**, ezért az nem jelenhet meg; ha nincs kulcs vagy nincs jogosultság, a monitor ezt írja ki, és nem talál ki számokat. A Beállítások → Személyre szabás alatt kikapcsolható.

### Telepítés (egyszer)

1. SQL Editorban, sorban: `supabase/migrations/025_notifications_reads_stats.sql`, `026_mini_avatar.sql`, `027_admin_vault.sql` (mind többször is lefuttatható).
2. Claude használat-monitor (opcionális):
   ```
   supabase secrets set ANTHROPIC_ADMIN_KEY=sk-ant-admin...      # Console → Settings → Admin keys
   supabase secrets set CLAUDE_MONTHLY_BUDGET_USD=50              # opcionális: saját havi keret
   supabase secrets set CLAUDE_USAGE_PUBLIC=false                 # true = minden bejelentkezett látja
   supabase functions deploy claude-usage
   ```
   Az Admin API csak szervezeti (nem egyéni) Anthropic fiókkal érhető el. A kulcs soha nem kerül a böngészőbe.
3. Demó módban (üres `js/config.js`) minden új funkció kipróbálható a böngészőben (`js/demo-ext.js`).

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
js/casino/          kaszinó: main.js (lobbi, napi bónusz), core.js (közös), demo.js (demó motor), games/ (11 játék)
js/casino/settings.js     központi kaszinó-beállítások (user_settings)
js/casino/themes.js       témamotor: 12 téma, élő háttér-jelenetek
js/casino/themegallery.js téma-galéria: felfedezés, előnézet, aktiválás
js/casino/claudemonitor.js Claude használat-monitor (részecske-lény + valódi adat)
js/notify.js        központi értesítések, aktivitás-szívverés, kliens hibanapló
js/receipts.js      „Elküldve / Látta” jelzés
js/stats.js         profil-statisztika, összehasonlítás
js/mii.js           Mini-én figura-rajzoló és stúdió (szerkesztő + bolt + leltár)
js/ui/fx.js         részecskék, nyomva tartás, húzás, rugalmas görgetés, számlálók
js/demo-ext.js      a 025–027 funkciók demó megfelelője
vault.html          Admin Vault (js/vault/main.js, js/vault/scene.js, css/vault.css)
css/ui.css          közös UI (értesítések, statisztika, összehasonlítás, Mini-én)
css/themes.css      kaszinó témák, beállítás-panel, galéria, Claude-monitor
supabase/functions/claude-usage/  Edge Function: Anthropic Admin API → használati adat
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
