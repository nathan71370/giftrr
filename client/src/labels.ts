// Dates, prix et notes, rédigés dans la langue en cours.
import { lang, t } from './i18n.ts';
import { DEFAULT_CURRENCY, listNames, validCurrency } from './types.ts';

const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(t.locale, { timeZone: 'UTC', ...options }).format(at(iso));

/** Les douze mois, en toutes lettres. */
export const months = (): string[] => Array.from({ length: 12 }, (_, i) => format(`2001-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' }));
/** The seven days in full, Sunday first (index 0), as the rules of an occasion count them. */
export const weekdays = (): string[] => Array.from({ length: 7 }, (_, i) => format(`2001-01-${String(7 + i).padStart(2, '0')}`, { weekday: 'long' }));
/** When an occasion of one's own falls: « 14 février », « dernier dimanche de mai », “last Sunday of May”. */
export const customRule = (c: { month: number; day: number | null; week: number | null; weekday: number | null }): string =>
  c.day !== null ? formatDayMonth(c.day, c.month) : t.custom.nth(c.week ?? 1, weekdays()[c.weekday ?? 0], months()[c.month - 1]);
/** « 12 janv. », “12 Jan” */
export const formatDate = (iso: string): string => format(iso, { day: 'numeric', month: 'short' });
/** « 12 janv. 2027 », “12 Jan 2027” */
export const formatDateYear = (iso: string): string => format(iso, { day: 'numeric', month: 'short', year: 'numeric' });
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

/** Les devises proposées dans l'appli ; le serveur en accepte d'autres par GIFTRR_CURRENCY. */
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'SEK', 'NOK', 'DKK', 'PLN', 'BRL', 'MXN', 'INR'];

// La devise des prix, la même sur tous les appareils : le serveur la donne au chargement (voir store.ts).
let currency = DEFAULT_CURRENCY;
export function setCurrency(code: string): void {
  currency = validCurrency(code) ? code : DEFAULT_CURRENCY;
}

const money = (whole: boolean) => new Intl.NumberFormat(t.locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) });
/** « 45 € », « 12,50 € » ; “€45”, “$12.50” selon la langue et la devise. Les espaces sont insécables. */
export const formatPrice = (p: number): string => money(Number.isInteger(p)).format(p);
/** Le symbole de la devise en cours : « € », « $ », « CHF ». */
export const currencySymbol = (): string => money(true).formatToParts(0).find((x) => x.type === 'currency')?.value ?? currency;
/** « EUR · € », pour la liste des devises. */
export function currencyLabel(code: string): string {
  const symbol = new Intl.NumberFormat(t.locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((x) => x.type === 'currency')?.value;
  return symbol && symbol !== code ? `${code} · ${symbol}` : code;
}

/** Un prix tel qu'on le retape dans un champ : « 12,5 » ou “12.5”. */
export const priceInput = (p: number): string => String(p).replace('.', t.decimal);

/** Lit un prix saisi, virgule ou point, avec ou sans symbole de devise. `null` = pas de prix, `undefined` = illisible. */
export function parsePrice(s: string): number | null | undefined {
  const cleaned = s.split(currencySymbol()).join('').replace(new RegExp(currency, 'gi'), '').replace(/[\s\p{Sc}]/gu, '').replace(',', '.');
  if (cleaned === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  return Number(cleaned);
}

/** The site of a link, as one names it: "shop.example" for "https://www.shop.example/teapot?x=1". */
export function linkHost(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

/** « Papa et Maman », “Mum and Dad” */
export const names = (list: string[]): string => listNames(list, lang);

/** Ordre alphabétique de la langue en cours. */
export const byText = (a: string, b: string): number => a.localeCompare(b, lang);
