// Dates, prix et notes, rédigés dans la langue en cours.
import { lang, t } from './i18n.ts';
import { listNames } from './types.ts';

const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(t.locale, { timeZone: 'UTC', ...options }).format(at(iso));

/** Les douze mois, en toutes lettres. */
export const months = (): string[] => Array.from({ length: 12 }, (_, i) => format(`2001-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' }));
/** « 12 janv. », “12 Jan” */
export const formatDate = (iso: string): string => format(iso, { day: 'numeric', month: 'short' });
/** « 12 janvier 2027 », “12 January 2027” */
export const formatDateLong = (iso: string): string => format(iso, { day: 'numeric', month: 'long', year: 'numeric' });
/** « 1er juin », “1 June” */
export const formatDayMonth = (day: number, month: number): string => t.dayMonth(day, months()[month - 1]);

export function inDays(n: number): string {
  if (n === 0) return t.today;
  if (n === 1) return t.tomorrow;
  return t.inDays(n);
}

/** « 8 », « 8,5 » ; “8.5” en anglais */
export const formatRating = (r: number): string => String(r).replace('.', t.decimal);

/** « 45 € », « 12,50 € » ; “€45”, “€12.50” en anglais */
export function formatPrice(p: number): string {
  return t.price(Number.isInteger(p) ? String(p) : p.toFixed(2).replace('.', t.decimal));
}

/** Un prix tel qu'on le retape dans un champ : « 12,5 » ou “12.5”. */
export const priceInput = (p: number): string => String(p).replace('.', t.decimal);

/** Lit un prix saisi, virgule ou point. `null` = pas de prix, `undefined` = illisible. */
export function parsePrice(s: string): number | null | undefined {
  const cleaned = s.replace(/[\s €]/g, '').replace(',', '.');
  if (cleaned === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  return Number(cleaned);
}

/** « Papa et Maman », “Mum and Dad” */
export const names = (list: string[]): string => listNames(list, lang);

/** Ordre alphabétique de la langue en cours. */
export const byText = (a: string, b: string): number => a.localeCompare(b, lang);
