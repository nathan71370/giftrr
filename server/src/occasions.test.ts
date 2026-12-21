import assert from 'node:assert/strict';
import { test } from 'node:test';
import { average, birthdayIn, daysUntil, fold, giftDate, isGiven, nextOccasion, todayIn, tracked, upcoming, validDayMonth, meanRating, sumPrices, yearTotal } from './occasions.ts';
import type { Gift, Person } from './types.ts';

const person = (id: number, name: string, day: number | null = null, month: number | null = null, year: number | null = null): Person => ({ id, name, birthDay: day, birthMonth: month, birthYear: year, relation: null, tastes: null, hidden: false, giftTracking: true });
let n = 0;
const gift = (g: Partial<Gift> & { personIds: number[] }): Gift => ({ id: ++n, title: 'Cadeau', status: 'bought', occasion: 'christmas', year: 2026, date: null, price: null, place: null, link: null, note: null, rating: null, customId: null, createdAt: 0, ...g });

const camille = person(1, 'Camille', 12, 1, 1996);
const leap = person(2, 'Bissextile', 29, 2);
const sansDate = person(3, 'Tonton');

test('todayIn : après 23 h UTC en hiver, on est déjà demain à Paris, pas à Montréal', () => {
  assert.equal(todayIn(Date.parse('2026-12-04T23:30:00Z')), '2026-12-05');
  assert.equal(todayIn(Date.parse('2026-12-04T10:00:00Z')), '2026-12-04');
  assert.equal(todayIn(Date.parse('2026-12-04T23:30:00Z'), 'America/Montreal'), '2026-12-04');
  assert.equal(todayIn(Date.parse('2026-12-04T23:30:00Z'), 'Pacific/Auckland'), '2026-12-05');
  assert.throws(() => todayIn(0, 'Mars/Olympus'), RangeError);
});

test('birthdayIn : 29 février fêté le 28 hors année bissextile', () => {
  assert.equal(birthdayIn(leap, 2027), '2027-02-28');
  assert.equal(birthdayIn(leap, 2028), '2028-02-29');
  assert.equal(birthdayIn(sansDate, 2027), null);
  assert.equal(validDayMonth(29, 2), true);
  assert.equal(validDayMonth(31, 2), false);
});

test('giftDate et isGiven : offert le jour même, pas la veille, jamais pour une idée', () => {
  const noel = gift({ personIds: [1] });
  assert.equal(giftDate(noel, [camille]), '2026-12-25');
  assert.equal(isGiven(noel, [camille], '2026-12-25'), true);
  assert.equal(isGiven(noel, [camille], '2026-12-24'), false);
  assert.equal(isGiven(gift({ personIds: [1], status: 'idea', year: 2020 }), [camille], '2026-12-25'), false);
  assert.equal(giftDate(gift({ personIds: [1], occasion: 'birthday', year: 2027 }), [camille]), '2027-01-12');
  assert.equal(giftDate(gift({ personIds: [1], occasion: 'treat', date: '2026-06-03' }), [camille]), '2026-06-03');
  assert.equal(giftDate(gift({ personIds: [1], status: 'idea', occasion: null, year: null }), [camille]), null);
});

test('upcoming : le jour de Noël, la carte reste à 0 jour ; celle de l’an prochain arrive le lendemain', () => {
  const jour = upcoming({ people: [camille], gifts: [], today: '2026-12-25' }).filter((u) => u.kind === 'christmas');
  assert.deepEqual(jour.map((u) => [u.date, u.days]), [['2026-12-25', 0]]);
  const lendemain = upcoming({ people: [camille], gifts: [], today: '2026-12-26' }).filter((u) => u.kind === 'christmas');
  assert.deepEqual(lendemain.map((u) => [u.date, u.days]), [['2027-12-25', 364]]);
});

test('upcoming : anniversaire passé → celui de l’an prochain ; sans date de naissance → seulement Noël', () => {
  const list = upcoming({ people: [camille, sansDate], gifts: [], today: '2026-12-04' });
  assert.deepEqual(list.map((u) => [u.kind, u.rows.length]), [['christmas', 2], ['birthday', 1]]);
  assert.equal(list[1].date, '2027-01-12');
  assert.equal(list[1].age, 31);
  assert.equal(list[1].days, daysUntil('2027-01-12', '2026-12-04'));
  assert.deepEqual(list[0].rows.map((r) => r.person.name), ['Camille', 'Tonton']);
});

test('upcoming : cadeau commun dans la ligne de chacun, idées comptées, plaisir d’offrir à venir en carte', () => {
  const commun = gift({ personIds: [1, 3], price: 80 });
  const idee = gift({ personIds: [1], status: 'idea', occasion: null, year: null });
  const ideeAutreAnnee = gift({ personIds: [1], status: 'idea', occasion: 'christmas', year: 2025 });
  const plaisir = gift({ personIds: [3], occasion: 'treat', year: 2027, date: '2027-02-01' });
  const passe = gift({ personIds: [3], occasion: 'treat', year: 2026, date: '2026-11-01' });
  const gifts = [commun, idee, ideeAutreAnnee, plaisir, passe];
  const list = upcoming({ people: [camille, sansDate], gifts, today: '2026-12-04' });
  const noel = list.find((u) => u.kind === 'christmas')!;
  assert.deepEqual(noel.rows.map((r) => r.bought.map((g) => g.id)), [[commun.id], [commun.id]]);
  assert.deepEqual(noel.rows.map((r) => r.ideas), [1, 0]);
  const treats = list.filter((u) => u.kind === 'treat');
  assert.deepEqual(treats.map((u) => [u.rows.map((r) => r.person.name).join(), u.date]), [['Tonton', '2027-02-01']]);
  assert.equal(yearTotal(gifts, 2026), 80);
});

test('average, fold, nextOccasion', () => {
  const gifts = [gift({ personIds: [1], rating: 8 }), gift({ personIds: [1, 3], rating: 5 }), gift({ personIds: [3] })];
  assert.equal(average(gifts, 1), 6.5);
  assert.equal(average(gifts, 3), 5);
  assert.equal(average(gifts, 2), null);
  assert.equal(fold('Écharpe  en LAINE'), 'echarpe en laine');
  assert.deepEqual(nextOccasion(camille, '2026-12-04'), { occasion: 'christmas', year: 2026 });
  assert.deepEqual(nextOccasion(camille, '2026-12-26'), { occasion: 'birthday', year: 2027 });
  assert.deepEqual(nextOccasion(sansDate, '2026-12-26'), { occasion: 'christmas', year: 2027 });
});

test('sumPrices et meanRating : un cadeau commun compté une fois, sans prix = 0, sans note = ignoré', () => {
  const a = gift({ personIds: [1, 3], price: 80, rating: 9 });
  const b = gift({ personIds: [1], price: 19.99, rating: 6 });
  const c = gift({ personIds: [1] });
  assert.equal(sumPrices([a, b, c, a]), 99.99);
  assert.equal(sumPrices([]), 0);
  assert.equal(meanRating([a, b, c]), 7.5);
  assert.equal(meanRating([c]), null);
});

test('anniversaire seulement : ni carte dans À venir, ni ligne à Noël, ni cadeaux dans le suivi', () => {
  const hugo: Person = { ...person(9, 'Hugo', 5, 12), giftTracking: false };
  const forHugo = gift({ personIds: [9], occasion: 'birthday', year: 2026, price: 20 });
  const shared = gift({ personIds: [1, 9], price: 50 });
  const cards = upcoming({ people: [camille, hugo], gifts: [forHugo, shared], today: '2026-12-04' });
  assert.deepEqual(cards.map((c) => [c.kind, c.rows.map((r) => r.person.name)]), [['christmas', ['Camille']], ['birthday', ['Camille']]]);
  const scope = tracked({ people: [camille, hugo], gifts: [forHugo, shared] });
  assert.deepEqual([scope.people.map((p) => p.name), scope.gifts.map((g) => g.id)], [['Camille'], [shared.id]]);
});
