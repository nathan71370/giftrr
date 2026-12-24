import { expect, test } from 'vitest';
import { buyWhen, defaultWhen, yearFor } from './giftForm.ts';
import type { Gift, Person } from './types.ts';

const person = (id: number, day: number | null, month: number | null): Person => ({ id, name: `P${id}`, birthDay: day, birthMonth: month, birthYear: null, relation: null, tastes: null, hidden: false, giftTracking: true });
const janvier = person(1, 12, 1);
const sansDate = person(2, null, null);
const idea = (o: Partial<Gift>): Gift => ({ id: 1, personIds: [1], title: 'x', status: 'idea', occasion: null, year: null, date: null, price: null, place: null, link: null, note: null, rating: null, customId: null, ownerId: 0, withIds: [], createdAt: 0, ...o });
const TODAY = '2026-12-04';

test('yearFor : la prochaine fois que tombe l’occasion', () => {
  expect(yearFor('birthday', janvier, TODAY)).toBe(2027);
  expect(yearFor('christmas', janvier, TODAY)).toBe(2026);
  expect(yearFor('christmas', undefined, '2026-12-26')).toBe(2027);
  expect(yearFor('birthday', sansDate, TODAY)).toBe(2026);
});

test('defaultWhen : un achat sans occasion reçoit toujours une occasion et une année', () => {
  expect(defaultWhen([janvier], [1], TODAY)).toEqual({ occasion: 'christmas', year: 2026 });
  expect(defaultWhen([janvier], [1], '2026-12-26')).toEqual({ occasion: 'birthday', year: 2027 });
  expect(defaultWhen([janvier, sansDate], [], TODAY)).toEqual({ occasion: 'christmas', year: 2026 });
  // cadeau commun : jamais un anniversaire
  expect(defaultWhen([janvier, sansDate], [1, 2], '2026-12-26')).toEqual({ occasion: 'christmas', year: 2027 });
});

test('buyWhen : une idée achetée vise la prochaine occasion, jamais une date passée', () => {
  expect(buyWhen(idea({}), [janvier], TODAY)).toEqual({ occasion: 'christmas', year: 2026 });
  expect(buyWhen(idea({ occasion: 'christmas', year: 2025 }), [janvier], TODAY)).toEqual({ occasion: 'christmas', year: 2026 });
  expect(buyWhen(idea({ occasion: 'birthday', year: 2028 }), [janvier], TODAY)).toEqual({ occasion: 'birthday', year: 2028 });
  expect(buyWhen(idea({ occasion: 'treat', year: 2026, date: '2026-03-01' }), [janvier], TODAY)).toEqual({ occasion: 'treat', date: TODAY });
  expect(buyWhen(idea({ personIds: [1, 2] }), [janvier, sansDate], '2026-12-26')).toEqual({ occasion: 'christmas', year: 2027 });
});

test('buyWhen: an idea noted for an occasion of one’s own is bought for its next time', () => {
  const valentine = { id: 4, name: 'Saint-Valentin', month: 2, day: 14, week: null, weekday: null, personIds: [1] };
  expect(buyWhen(idea({ occasion: 'treat', customId: 4, year: 2026, date: '2026-02-14' }), [janvier], TODAY, [valentine])).toEqual({ occasion: 'treat', customId: 4, year: 2027 });
  expect(buyWhen(idea({ occasion: 'treat', customId: 4, year: 2028, date: '2028-02-14' }), [janvier], TODAY, [valentine])).toEqual({ occasion: 'treat', customId: 4, year: 2028 });
  // The occasion was deleted since: a plain "just because" gift.
  expect(buyWhen(idea({ occasion: 'treat', customId: null, date: '2027-02-14' }), [janvier], TODAY, [])).toEqual({ occasion: 'treat', date: '2027-02-14' });
});
