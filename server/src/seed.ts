// Famille de démonstration, entièrement fictive : `npm run seed` (en anglais), `npm run seed -- fr` (en français).
// Ne touche pas à une base déjà remplie.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openDb } from './db.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const db = openDb(join(process.env.DATA_DIR ?? join(here, '..', '..', 'data'), 'giftrr.db'));
if ((db.prepare('SELECT COUNT(*) AS n FROM people').get() as { n: number }).n > 0) {
  console.error('The database already holds people: the demo only installs on an empty database.');
  process.exit(1);
}
const app = createApp({ db });
const post = async (path: string, body: unknown) => {
  const res = await app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json()) as { id: number; message?: string };
  if (!res.ok) throw new Error(`${path} : ${data.message}`);
  return data.id;
};
const patch = (id: number, body: unknown) => app.request(`/api/gifts/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const fr = process.argv[2] === 'fr';
const say = (french: string, english: string) => (fr ? french : english);

const camille = await post('/api/people', { name: 'Camille', birthDay: 9, birthMonth: 1, birthYear: 1995, relation: say('compagne', 'partner'), tastes: say('Thé, randonnée, romans policiers. Taille M, pointure 38. Pas de parfum.', 'Tea, hiking, crime novels. Size M, shoe size 38. No perfume.') });
const jo = await post('/api/people', { name: say('Josiane', 'Susan'), birthDay: 14, birthMonth: 6, birthYear: 1962, relation: say('maman', 'mum'), tastes: say('Jardinage, cuisine italienne, mots croisés.', 'Gardening, Italian cooking, crosswords.') });
const marc = await post('/api/people', { name: say('Marc', 'Mark'), birthDay: 2, birthMonth: 10, birthYear: 1960, relation: say('papa', 'dad'), tastes: say('Vélo, bricolage, jazz.', 'Cycling, DIY, jazz.') });
const lea = await post('/api/people', { name: say('Léa', 'Leah'), birthDay: 27, birthMonth: 12, birthYear: 2001, relation: say('sœur', 'sister') });
const tom = await post('/api/people', { name: 'Tom', birthDay: 29, birthMonth: 2, birthYear: 2020, relation: say('neveu', 'nephew'), tastes: say('Dinosaures, Lego, tout ce qui roule.', 'Dinosaurs, Lego, anything with wheels.') });
// Des anniversaires à souhaiter, sans cadeau à prévoir : ils n'apparaissent que dans Anniversaires.
const birthdayOnly = [
  { name: say('Inès', 'Grace'), birthDay: 11, birthMonth: 12, relation: say('amie', 'friend') },
  { name: say('Hugo', 'Oliver'), birthDay: 23, birthMonth: 12, birthYear: 1990, relation: say('collègue', 'colleague') },
  { name: say('Tante Rose', 'Aunt Rose'), birthDay: 8, birthMonth: 3, birthYear: 1958 },
];
for (const p of birthdayOnly) await post('/api/people', { ...p, giftTracking: false });

type G = { title: string; personIds: number[]; occasion?: string; year?: number; date?: string; price?: number; place?: string; link?: string; note?: string; rating?: number; status?: string };
const gifts: G[] = [
  { title: say('Sac à dos de randonnée 30 L', '30 L hiking backpack'), personIds: [camille], occasion: 'christmas', year: 2024, price: 110, place: say('Au Vieux Campeur', 'The outdoor shop'), rating: 9.5 },
  { title: say('Coffret de thés du Japon', 'Japanese tea gift box'), personIds: [camille], occasion: 'birthday', year: 2025, price: 42, rating: 8 },
  { title: say('Bougie parfumée', 'Scented candle'), personIds: [camille], occasion: 'treat', date: '2025-03-14', price: 28, rating: 3, note: say('Trop forte, elle ne l’allume jamais.', 'Too strong, she never lights it.') },
  { title: say('Liseuse', 'E-reader'), personIds: [camille], occasion: 'christmas', year: 2025, price: 139, rating: 9 },
  { title: say('Week-end à Annecy', 'Weekend in Annecy'), personIds: [camille], occasion: 'birthday', year: 2026, price: 320, rating: 10 },
  { title: say('Bouquet de pivoines', 'Bunch of peonies'), personIds: [camille], occasion: 'treat', date: '2026-05-22', price: 35 },
  { title: say('Gants de vélo d’hiver', 'Winter cycling gloves'), personIds: [marc], occasion: 'christmas', year: 2024, price: 38, rating: 7 },
  { title: say('Coffret outils de précision', 'Precision tool set'), personIds: [marc], occasion: 'birthday', year: 2025, price: 54, rating: 6.5 },
  { title: say('Vinyle de Miles Davis', 'Miles Davis vinyl'), personIds: [marc], occasion: 'birthday', year: 2026, price: 31, rating: 8.5 },
  { title: say('Sécateur japonais', 'Japanese pruning shears'), personIds: [jo], occasion: 'birthday', year: 2025, price: 47, rating: 9 },
  { title: say('Cours de cuisine italienne', 'Italian cooking class'), personIds: [jo], occasion: 'birthday', year: 2026, price: 85 },
  { title: say('Séjour en thalasso', 'Spa break'), personIds: [jo, marc], occasion: 'christmas', year: 2025, price: 480, rating: 9, note: say('Cadeau commun avec Léa.', 'Bought together with Leah.') },
  { title: say('Écouteurs sans fil', 'Wireless earbuds'), personIds: [lea], occasion: 'christmas', year: 2025, price: 89, rating: 7.5 },
  { title: say('Boîte de Lego dinosaures', 'Lego dinosaur set'), personIds: [tom], occasion: 'christmas', year: 2025, price: 45, rating: 10 },
  { title: say('Draisienne', 'Balance bike'), personIds: [tom], occasion: 'birthday', year: 2024, price: 70, rating: 8 },
  { title: say('Carnet de voyage relié', 'Bound travel journal'), personIds: [camille], occasion: 'christmas', year: 2026, price: 34, place: say('Papeterie du coin', 'Local stationery shop') },
  { title: say('Circuit de voitures', 'Toy car track'), personIds: [tom], occasion: 'christmas', year: 2026, price: 59 },
  { title: say('Abonnement à une revue de jazz', 'Jazz magazine subscription'), personIds: [marc], status: 'idea', price: 60 },
  { title: say('Théière en fonte', 'Cast-iron teapot'), personIds: [camille], status: 'idea', price: 65, link: 'https://shop.example/cast-iron-teapot', note: say('Vue chez sa copine, elle a adoré.', 'Saw it at her friend’s, she loved it.') },
  { title: say('Chaussures de marche', 'Walking boots'), personIds: [camille], status: 'idea', occasion: 'birthday', year: 2027, price: 150 },
  { title: say('Appareil photo instantané', 'Instant camera'), personIds: [lea], status: 'idea', price: 90 },
];
for (const { rating, ...g } of gifts) {
  const id = await post('/api/gifts', { status: 'bought', ...g });
  if (rating !== undefined) await patch(id, { rating });
}
// What they gave: the other way round, shown on each person's page.
const received = [
  { title: say('Montre de randonnée', 'Hiking watch'), personIds: [camille], occasion: 'christmas', year: 2025, note: say('Portée tous les jours.', 'Worn every day.') },
  { title: say('Livre de recettes italiennes', 'Italian cookbook'), personIds: [camille], occasion: 'birthday', year: 2026 },
  { title: say('Machine à café', 'Coffee machine'), personIds: [jo, marc], occasion: 'christmas', year: 2025 },
  { title: say('Pull en laine', 'Woollen jumper'), personIds: [jo], occasion: 'birthday', year: 2025 },
];
for (const r of received) await post('/api/received', r);
console.log(`Demo installed: 5 people, ${birthdayOnly.length} birthday-only people, ${gifts.length} gifts.`);
