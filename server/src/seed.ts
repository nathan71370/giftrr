// Famille de démonstration, entièrement fictive : `npm run seed`. Ne touche pas à une base déjà remplie.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openDb } from './db.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const db = openDb(join(process.env.DATA_DIR ?? join(here, '..', '..', 'data'), 'giftrr.db'));
if ((db.prepare('SELECT COUNT(*) AS n FROM people').get() as { n: number }).n > 0) {
  console.error('La base contient déjà des personnes : la démonstration ne s’installe que sur une base vide.');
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

const camille = await post('/api/people', { name: 'Camille', birthDay: 9, birthMonth: 1, birthYear: 1995, relation: 'compagne', tastes: 'Thé, randonnée, romans policiers. Taille M, pointure 38. Pas de parfum.' });
const jo = await post('/api/people', { name: 'Josiane', birthDay: 14, birthMonth: 6, birthYear: 1962, relation: 'maman', tastes: 'Jardinage, cuisine italienne, mots croisés.' });
const marc = await post('/api/people', { name: 'Marc', birthDay: 2, birthMonth: 10, birthYear: 1960, relation: 'papa', tastes: 'Vélo, bricolage, jazz.' });
const lea = await post('/api/people', { name: 'Léa', birthDay: 27, birthMonth: 12, birthYear: 2001, relation: 'sœur' });
const tom = await post('/api/people', { name: 'Tom', birthDay: 29, birthMonth: 2, birthYear: 2020, relation: 'neveu', tastes: 'Dinosaures, Lego, tout ce qui roule.' });

type G = { title: string; personIds: number[]; occasion?: string; year?: number; date?: string; price?: number; place?: string; note?: string; rating?: number; status?: string };
const gifts: G[] = [
  { title: 'Sac à dos de randonnée 30 L', personIds: [camille], occasion: 'christmas', year: 2024, price: 110, place: 'Au Vieux Campeur', rating: 9.5 },
  { title: 'Coffret de thés du Japon', personIds: [camille], occasion: 'birthday', year: 2025, price: 42, rating: 8 },
  { title: 'Bougie parfumée', personIds: [camille], occasion: 'treat', date: '2025-03-14', price: 28, rating: 3, note: 'Trop forte, elle ne l’allume jamais.' },
  { title: 'Liseuse', personIds: [camille], occasion: 'christmas', year: 2025, price: 139, rating: 9 },
  { title: 'Week-end à Annecy', personIds: [camille], occasion: 'birthday', year: 2026, price: 320, rating: 10 },
  { title: 'Bouquet de pivoines', personIds: [camille], occasion: 'treat', date: '2026-05-22', price: 35 },
  { title: 'Gants de vélo d’hiver', personIds: [marc], occasion: 'christmas', year: 2024, price: 38, rating: 7 },
  { title: 'Coffret outils de précision', personIds: [marc], occasion: 'birthday', year: 2025, price: 54, rating: 6.5 },
  { title: 'Vinyle de Miles Davis', personIds: [marc], occasion: 'birthday', year: 2026, price: 31, rating: 8.5 },
  { title: 'Sécateur japonais', personIds: [jo], occasion: 'birthday', year: 2025, price: 47, rating: 9 },
  { title: 'Cours de cuisine italienne', personIds: [jo], occasion: 'birthday', year: 2026, price: 85 },
  { title: 'Séjour en thalasso', personIds: [jo, marc], occasion: 'christmas', year: 2025, price: 480, rating: 9, note: 'Cadeau commun avec Léa.' },
  { title: 'Écouteurs sans fil', personIds: [lea], occasion: 'christmas', year: 2025, price: 89, rating: 7.5 },
  { title: 'Boîte de Lego dinosaures', personIds: [tom], occasion: 'christmas', year: 2025, price: 45, rating: 10 },
  { title: 'Draisienne', personIds: [tom], occasion: 'birthday', year: 2024, price: 70, rating: 8 },
  { title: 'Carnet de voyage relié', personIds: [camille], occasion: 'christmas', year: 2026, price: 34, place: 'Papeterie du coin' },
  { title: 'Circuit de voitures', personIds: [tom], occasion: 'christmas', year: 2026, price: 59 },
  { title: 'Abonnement à une revue de jazz', personIds: [marc], status: 'idea', price: 60 },
  { title: 'Théière en fonte', personIds: [camille], status: 'idea', price: 65, note: 'Vue chez sa copine, elle a adoré.' },
  { title: 'Chaussures de marche', personIds: [camille], status: 'idea', occasion: 'birthday', year: 2027, price: 150 },
  { title: 'Appareil photo instantané', personIds: [lea], status: 'idea', price: 90 },
];
for (const { rating, ...g } of gifts) {
  const id = await post('/api/gifts', { status: 'bought', ...g });
  if (rating !== undefined) await patch(id, { rating });
}
console.log(`Démonstration installée : 5 personnes, ${gifts.length} cadeaux.`);
