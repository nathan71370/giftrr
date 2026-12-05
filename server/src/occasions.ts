// Dates et occasions : module pur, partagé avec le client. Aucune dépendance à Node.
import type { Gift, Lang, Occasion, Person, State } from './types.ts';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const DEFAULT_TIME_ZONE = 'Europe/Paris';

/** La date du jour dans ce fuseau, AAAA-MM-JJ. Lève une RangeError si le fuseau n'existe pas. */
export function todayIn(now: number, timeZone: string = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

/** Vrai si la chaîne est une date AAAA-MM-JJ qui existe. */
export function validDate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v)) && new Date(utc(v)).toISOString().startsWith(v);
}

/** Un jour et un mois qui existent (le 29 février compte). */
export function validDayMonth(day: number, month: number): boolean {
  return Number.isInteger(day) && Number.isInteger(month) && validDate(iso(2024, month, day));
}

/** L'anniversaire de la personne cette année-là ; un 29 février se fête le 28 hors année bissextile. */
export function birthdayIn(p: Person, year: number): string | null {
  if (!p.birthDay || !p.birthMonth) return null;
  if (p.birthMonth === 2 && p.birthDay === 29 && !isLeap(year)) return iso(year, 2, 28);
  return iso(year, p.birthMonth, p.birthDay);
}

/** Le jour où le cadeau est offert ; `null` pour une idée sans occasion. */
export function giftDate(g: Gift, people: Person[]): string | null {
  if (!g.occasion || g.year === null) return null;
  if (g.occasion === 'christmas') return iso(g.year, 12, 25);
  if (g.occasion === 'treat') return g.date;
  const p = people.find((x) => x.id === g.personIds[0]);
  return p ? birthdayIn(p, g.year) : null;
}

/** Offert = acheté, et le jour de l'occasion est arrivé. */
export function isGiven(g: Gift, people: Person[], today: string): boolean {
  if (g.status !== 'bought') return false;
  const d = giftDate(g, people);
  return d !== null && d <= today;
}

export function daysUntil(date: string, today: string): number {
  return Math.round((utc(date) - utc(today)) / 86_400_000);
}

/** L'âge fêté à cet anniversaire, si l'année de naissance est connue. */
export const ageAt = (p: Person, year: number): number | null => (p.birthYear ? year - p.birthYear : null);

/** La prochaine fois (aujourd'hui compris) que tombe cet anniversaire. */
export function nextBirthday(p: Person, today: string): string | null {
  const y = Number(today.slice(0, 4));
  const d = birthdayIn(p, y);
  if (!d) return null;
  return d >= today ? d : birthdayIn(p, y + 1);
}
export function nextChristmas(today: string): string {
  const y = Number(today.slice(0, 4));
  return iso(y, 12, 25) >= today ? iso(y, 12, 25) : iso(y + 1, 12, 25);
}

/** L'occasion fixe la plus proche pour cette personne : sert à préremplir le formulaire. */
export function nextOccasion(p: Person, today: string): { occasion: Occasion; year: number } {
  const b = nextBirthday(p, today);
  const c = nextChristmas(today);
  return b && b <= c ? { occasion: 'birthday', year: Number(b.slice(0, 4)) } : { occasion: 'christmas', year: Number(c.slice(0, 4)) };
}

export type UpcomingRow = { person: Person; bought: Gift[]; ideas: number };
export type Upcoming = { key: string; kind: Occasion; date: string; year: number; days: number; age: number | null; rows: UpcomingRow[] };

/** Fenêtre de « À venir » : d'aujourd'hui à dans 364 jours, donc jamais deux fois la même occasion annuelle. */
export const WINDOW_DAYS = 364;
const byName = (a: Person, b: Person) => a.name.localeCompare(b.name, 'fr');

export function upcoming({ people, gifts, today }: Pick<State, 'people' | 'gifts' | 'today'>): Upcoming[] {
  const row = (person: Person, kind: Occasion, year: number, only?: Gift): UpcomingRow => ({
    person,
    bought: only ? [only] : gifts.filter((g) => g.status === 'bought' && g.occasion === kind && g.year === year && g.personIds.includes(person.id)),
    ideas: gifts.filter((g) => g.status === 'idea' && g.personIds.includes(person.id) && (g.occasion === null || (g.occasion === kind && g.year === year))).length,
  });
  const out: Upcoming[] = [];
  for (const p of people) {
    const date = nextBirthday(p, today);
    if (!date) continue;
    const year = Number(date.slice(0, 4));
    out.push({ key: `b${p.id}`, kind: 'birthday', date, year, days: daysUntil(date, today), age: ageAt(p, year), rows: [row(p, 'birthday', year)] });
  }
  if (people.length) {
    const date = nextChristmas(today);
    const year = Number(date.slice(0, 4));
    out.push({ key: 'noel', kind: 'christmas', date, year, days: daysUntil(date, today), age: null, rows: [...people].sort(byName).map((p) => row(p, 'christmas', year)) });
  }
  for (const g of gifts) {
    if (g.status !== 'bought' || g.occasion !== 'treat' || !g.date || g.date < today) continue;
    const days = daysUntil(g.date, today);
    if (days > WINDOW_DAYS) continue;
    const who = people.filter((p) => g.personIds.includes(p.id)).sort(byName);
    if (!who.length) continue;
    out.push({ key: `t${g.id}`, kind: 'treat', date: g.date, year: Number(g.date.slice(0, 4)), days, age: null, rows: who.map((p) => row(p, 'treat', g.year!, g)) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/** « Camille », « Papa et Maman », « Léa, Tom et Zoé » (« and » en anglais). */
export function listNames(names: string[], lang: Lang = 'fr'): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${lang === 'fr' ? 'et' : 'and'} ${names[names.length - 1]}`;
}

/** Dépensé dans l'année : chaque cadeau acheté une seule fois, même commun. */
export function yearTotal(gifts: Gift[], year: number): number {
  return gifts.reduce((sum, g) => (g.status === 'bought' && g.year === year && g.price !== null ? sum + g.price : sum), 0);
}

/** Somme des prix d'une liste, chaque cadeau compté une seule fois même s'il y figure pour plusieurs personnes. */
export function sumPrices(gifts: Gift[]): number {
  const seen = new Set<number>();
  let sum = 0;
  for (const g of gifts) {
    if (seen.has(g.id)) continue;
    seen.add(g.id);
    sum += g.price ?? 0;
  }
  return Math.round(sum * 100) / 100;
}

/** Note moyenne des cadeaux notés d'une liste, ou `null` si aucun n'est noté. */
export function meanRating(gifts: Gift[]): number | null {
  const rated = gifts.filter((g) => g.rating !== null);
  return rated.length ? rated.reduce((s, g) => s + g.rating!, 0) / rated.length : null;
}

/** Note moyenne des cadeaux notés de la personne. */
export function average(gifts: Gift[], personId: number): number | null {
  const rated = gifts.filter((g) => g.rating !== null && g.personIds.includes(personId));
  return rated.length ? rated.reduce((s, g) => s + g.rating!, 0) / rated.length : null;
}

/** Minuscules, sans accents, espaces réduits : pour comparer deux titres. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}
