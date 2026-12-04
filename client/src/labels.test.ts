import { expect, test } from 'vitest';
import { formatDate, formatDayMonth, formatPrice, formatRating, inDays, parsePrice } from './labels.ts';

test('parsePrice : virgule française, vide, illisible, négatif', () => {
  expect(parsePrice('12,50')).toBe(12.5);
  expect(parsePrice(' 1 200 € ')).toBe(1200);
  expect(parsePrice('45')).toBe(45);
  expect(parsePrice('')).toBeNull();
  expect(parsePrice('   ')).toBeNull();
  expect(parsePrice('abc')).toBeUndefined();
  expect(parsePrice('-5')).toBeUndefined();
  expect(parsePrice('12,555')).toBeUndefined();
});

test('inDays, prix, note, dates', () => {
  expect(inDays(0)).toBe('aujourd’hui');
  expect(inDays(1)).toBe('demain');
  expect(inDays(23)).toBe('dans 23 jours');
  expect(formatPrice(45)).toBe('45 €');
  expect(formatPrice(12.5)).toBe('12,50 €');
  expect(formatRating(8.5)).toBe('8,5');
  expect(formatDate('2027-01-12')).toBe('12 janv.');
  expect(formatDayMonth(1, 6)).toBe('1er juin');
});
