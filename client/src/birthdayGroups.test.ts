import { expect, test } from 'vitest';
import { groupBirthdays } from './birthdayGroups.ts';
import { birthdays, type Gift, type Person } from './types.ts';

const person = (id: number, name: string, day: number, month: number, year: number | null = null, giftTracking = true): Person => ({ id, name, birthDay: day, birthMonth: month, birthYear: year, relation: null, tastes: null, hidden: false, giftTracking });
const today = '2026-12-07';

test('sections : aujourd’hui, 7 jours, reste du mois, puis mois par mois, sans section vide', () => {
  const people = [
    person(1, 'Hier', 6, 12), person(2, 'Jour J', 7, 12, 1990), person(3, 'Demain', 8, 12), person(4, 'Semaine', 14, 12, null, false),
    person(5, 'Mois', 15, 12), person(6, 'Fin de mois', 31, 12), person(7, 'Janvier', 3, 1, 2000), person(8, 'Mars', 8, 3), person(9, 'Mars bis', 8, 3, null, false),
  ];
  const groups = groupBirthdays(birthdays({ people, gifts: [], today }), today);
  expect(groups.map((g) => [g.key, g.list.map((b) => b.person.name)])).toEqual([
    ['today', ['Jour J']],
    ['week', ['Demain', 'Semaine']],
    ['month', ['Mois', 'Fin de mois']],
    ['2027-01', ['Janvier']],
    ['2027-03', ['Mars', 'Mars bis']],
    // Celui d'hier revient dans un an : il ferme la liste, dans son propre mois.
    ['2027-12', ['Hier']],
  ]);
  expect(groups[0].list[0]).toMatchObject({ days: 0, age: 36, gift: 'none' });
  expect(groups[1].list[1]).toMatchObject({ days: 7, age: null, gift: null });
});

test('le cadeau prévu pour cet anniversaire-là : acheté, en idée, ou rien', () => {
  const people = [person(1, 'A', 10, 12), person(2, 'B', 11, 12), person(3, 'C', 12, 12)];
  const gift = (id: number, personId: number, g: Partial<Gift>): Gift => ({ id, personIds: [personId], title: 'x', status: 'bought', occasion: 'birthday', year: 2026, date: null, price: null, place: null, link: null, note: null, rating: null, customId: null, ownerId: 0, withIds: [], createdAt: 0, ...g });
  const gifts = [gift(1, 1, {}), gift(2, 2, { status: 'idea' }), gift(3, 3, { year: 2025 }), gift(4, 3, { status: 'idea', occasion: null, year: null })];
  expect(birthdays({ people, gifts, today }).map((b) => b.gift)).toEqual(['bought', 'idea', 'none']);
});
