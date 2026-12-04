import type { Occasion } from './types.ts';

export const OCCASION_LABEL: Record<Occasion, string> = { birthday: 'Anniversaire', christmas: 'Noël', treat: 'Plaisir d’offrir' };
export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const short = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const long = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** « 12 janv. » */
export const formatDate = (iso: string): string => short.format(at(iso));
/** « 12 janvier 2027 » */
export const formatDateLong = (iso: string): string => long.format(at(iso));
export const formatDayMonth = (day: number, month: number): string => `${day === 1 ? '1er' : day} ${MONTHS[month - 1]}`;

export function inDays(n: number): string {
  if (n === 0) return 'aujourd’hui';
  if (n === 1) return 'demain';
  return `dans ${n} jours`;
}

/** « 8 », « 8,5 » */
export const formatRating = (r: number): string => String(r).replace('.', ',');

/** « 45 € », « 12,50 € » */
export function formatPrice(p: number): string {
  return `${Number.isInteger(p) ? p : p.toFixed(2).replace('.', ',')} €`;
}

/** Lit un prix saisi à la française. `null` = pas de prix, `undefined` = illisible. */
export function parsePrice(s: string): number | null | undefined {
  const t = s.replace(/[\s €]/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  return Number(t);
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;
