import { expect, test } from 'vitest';
import { alreadyGiven, closeTitles, words } from './similar.ts';
import type { Gift, Person } from './types.ts';

test('words: no accents, small words or plural marks', () => {
  expect(words('Coffret de thés du Japon')).toEqual(['coffret', 'the', 'japon']);
  expect(words('  Sac à dos de randonnée 30 L ')).toEqual(['sac', 'dos', 'randonnee', '30']);
  expect(words('à la')).toEqual([]);
});

test('closeTitles: same gift said differently, not two gifts that share one word among several', () => {
  expect(closeTitles('théière', 'Théière en fonte')).toBe(true);
  expect(closeTitles('Theiere en FONTE', 'Théière en fonte')).toBe(true);
  expect(closeTitles('Sac à dos', 'Sac à dos de randonnée 30 L')).toBe(true);
  expect(closeTitles('Écouteurs sans fil', 'Ecouteur sans fils')).toBe(true);
  expect(closeTitles('Liseuze', 'Liseuse')).toBe(true);
  expect(closeTitles('Wireless earbuds', 'Earbuds, wireless')).toBe(true);
  expect(closeTitles('Coffret outils de précision', 'Coffret de thés du Japon')).toBe(false);
  expect(closeTitles('Sac en cuir', 'Sac à dos de randonnée')).toBe(false);
  expect(closeTitles('Vase', 'Vasque')).toBe(false);
  expect(closeTitles('', 'Liseuse')).toBe(false);
  expect(closeTitles('de la', 'Liseuse')).toBe(false);
});

const person = (id: number, name: string): Person => ({ id, name, birthDay: 12, birthMonth: 1, birthYear: null, relation: null, tastes: null, hidden: false, giftTracking: true });
const people = [person(1, 'Camille'), person(2, 'Marc')];
const gift = (o: Partial<Gift>): Gift => ({ id: 1, personIds: [1], title: 'Liseuse', status: 'bought', occasion: 'christmas', year: 2025, date: null, price: null, place: null, link: null, note: null, rating: null, customId: null, ownerId: 0, withIds: [], createdAt: 0, ...o });

test('alreadyGiven: only gifts given to that person, latest first, never the gift being edited', () => {
  const gifts = [
    gift({ id: 1, title: 'Liseuse', year: 2023 }),
    gift({ id: 2, title: 'Liseuse et sa housse', year: 2025 }),
    gift({ id: 3, title: 'Liseuse', personIds: [2] }), // someone else
    gift({ id: 4, title: 'Liseuse', year: 2026 }), // bought, not given yet on 2026-12-04
    gift({ id: 5, title: 'Liseuse', status: 'idea', occasion: null, year: null }), // an idea
    gift({ id: 6, title: 'Week-end à Annecy', personIds: [1, 2], occasion: 'treat', year: 2026, date: '2026-05-01' }),
  ];
  const found = alreadyGiven('liseuse', [1], gifts, people, '2026-12-04');
  expect(found.map((m) => [m.gift.id, m.date])).toEqual([[2, '2025-12-25'], [1, '2023-12-25']]);
  expect(alreadyGiven('liseuse', [1], gifts, people, '2026-12-04', 2).map((m) => m.gift.id)).toEqual([1]);
  expect(alreadyGiven('liseuse', [1, 2], gifts, people, '2026-12-04').map((m) => m.gift.id)).toEqual([2, 3, 1]);
  expect(alreadyGiven('Week-end Annecy', [2], gifts, people, '2026-12-04')).toEqual([{ gift: gifts[5], date: '2026-05-01', personIds: [2] }]);
  expect(alreadyGiven('Vélo', [1], gifts, people, '2026-12-04')).toEqual([]);
  expect(alreadyGiven('liseuse', [], gifts, people, '2026-12-04')).toEqual([]);
});
