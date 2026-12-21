import { beforeEach, expect, test } from 'vitest';
import { resolveLang } from '@azrodorza/inkrr';
import { setLang, t } from './i18n.ts';
import { currencyLabel, formatDate, formatDayMonth, formatRating, inDays, linkHost, months, names, parsePrice, priceInput, setCurrency, formatPrice as rawPrice , customRule, weekdays } from './labels.ts';

beforeEach(() => { setLang('fr'); setCurrency('EUR'); });
// L'affichage met des espaces insécables entre le nombre et la devise : on les ramène à des espaces simples.
const formatPrice = (p: number) => rawPrice(p).replace(/\s/g, ' ');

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

test('en anglais : dates, prix, notes, pluriels et listes de prénoms', () => {
  setLang('en');
  expect(inDays(0)).toBe('today');
  expect(inDays(23)).toBe('in 23 days');
  expect(formatPrice(45)).toBe('€45');
  expect(formatPrice(12.5)).toBe('€12.50');
  expect(formatRating(8.5)).toBe('8.5');
  expect(priceInput(12.5)).toBe('12.5');
  expect(formatDate('2027-01-12')).toBe('12 Jan');
  expect(formatDayMonth(1, 6)).toBe('1 June');
  expect(months()[11]).toBe('December');
  expect(names(['Leah', 'Tom', 'Mark'])).toBe('Leah, Tom and Mark');
  expect(t.upcoming.ideasWaiting(1)).toBe('1 idea waiting');
  expect(t.upcoming.ideasWaiting(2)).toBe('2 ideas waiting');
  expect(t.upcoming.birthdayOf('Camille')).toBe('Camille’s birthday');
  expect(parsePrice('12.50')).toBe(12.5);
});

test('en français : mois, listes et saisie du prix', () => {
  expect(months()[0]).toBe('janvier');
  expect(names(['Léa', 'Tom', 'Marc'])).toBe('Léa, Tom et Marc');
  expect(priceInput(12.5)).toBe('12,5');
  expect(t.upcoming.ideasWaiting(2)).toBe('2 idées en attente');
});

test('resolveLang : le choix gardé d’abord, sinon la langue du navigateur, l’anglais par défaut', () => {
  expect(resolveLang('fr', 'en-US')).toBe('fr');
  expect(resolveLang('en', 'fr-FR')).toBe('en');
  expect(resolveLang(null, 'fr-CA')).toBe('fr');
  expect(resolveLang(null, 'de-DE')).toBe('en');
  expect(resolveLang('xx', undefined)).toBe('en');
});

test('devise : symbole, décimales et saisie suivent la devise choisie', () => {
  setCurrency('USD');
  expect(formatPrice(45)).toBe('45 $');
  expect(formatPrice(12.5)).toBe('12,50 $');
  expect(parsePrice('$45')).toBe(45);
  setLang('en');
  expect(formatPrice(45)).toBe('$45');
  expect(formatPrice(1200)).toBe('$1,200');
  setCurrency('JPY');
  expect(formatPrice(4500)).toBe('¥4,500');
  setCurrency('CHF');
  expect(formatPrice(12.5)).toBe('CHF 12.50');
  expect(parsePrice('CHF 12.50')).toBe(12.5);
  expect(parsePrice('chf')).toBeNull();
  expect(parsePrice('abc')).toBeUndefined();
  expect(currencyLabel('GBP')).toBe('GBP · £');
  expect(currencyLabel('CHF')).toBe('CHF');
  setCurrency('nope');
  expect(formatPrice(45)).toBe('€45');
});

test('linkHost: the name of the site, without www', () => {
  expect(linkHost('https://www.shop.example/teapot?x=1')).toBe('shop.example');
  expect(linkHost('http://shop.example')).toBe('shop.example');
  expect(linkHost('not a link')).toBe('not a link');
});

test('customRule: when an occasion of one’s own falls, in both languages', () => {
  const fixed = { month: 2, day: 14, week: null, weekday: null };
  const last = { month: 5, day: null, week: 5, weekday: 0 };
  const second = { month: 4, day: null, week: 2, weekday: 1 };
  expect(customRule(fixed)).toBe('14 février');
  expect(customRule(last)).toBe('dernier dimanche de mai');
  expect(customRule(second)).toBe('2e lundi d’avril');
  setLang('en');
  expect(customRule(last)).toBe('last Sunday of May');
  expect(customRule(second)).toBe('2nd Monday of April');
  expect(weekdays()[6]).toBe('Saturday');
});
