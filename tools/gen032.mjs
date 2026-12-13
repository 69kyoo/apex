// A 032-es migráció tárgy- és ládalistáját írja ki a js/avatar3d/arsenal.js alapján.
// node tools/gen032.mjs > (a kimenetet a 032_*.sql „GENERÁLT" részébe kell másolni)
import { WEAPON_ITEMS, CASES } from '../js/avatar3d/arsenal.js';
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
console.log('insert into public.av3d_items (id, slot, name, price, rarity, sort, owner_only, shop) values');
console.log(WEAPON_ITEMS.map((i, k) => `  (${q(i.id)}, ${q(i.slot)}, ${q(i.name)}, ${i.price}, ${q(i.rarity)}, ${k + 1}, false, false)`).join(',\n'));
console.log('on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price, rarity = excluded.rarity, sort = excluded.sort, shop = excluded.shop;\n');
console.log('insert into public.cases (id, name, price, color, icon, sort) values');
console.log(CASES.map((c, k) => `  (${q(c.id)}, ${q(c.name)}, ${c.price}, ${q(c.color)}, ${q(c.icon)}, ${k + 1})`).join(',\n'));
console.log('on conflict (id) do update set name = excluded.name, price = excluded.price, color = excluded.color, icon = excluded.icon, sort = excluded.sort;\n');
console.log('delete from public.case_items;');
console.log('insert into public.case_items (case_id, item_id, weight) values');
console.log(CASES.flatMap(c => c.items.map(([i, w]) => `  (${q(c.id)}, ${q(i)}, ${w})`)).join(',\n') + ';');
