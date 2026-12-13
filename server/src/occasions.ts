// Dates et occasions : module pur, partagé avec le client. Aucune dépendance à Node.
import type { Budget, Gift, Lang, Occasion, Person, State } from './types.ts';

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

export type BirthDate = { day: number; month: number; year: number | null };

/** Lit un anniversaire écrit « AAAA-MM-JJ », ou sans année « --MM-JJ » ou « MM-JJ ». `null` si ce n'est pas une date qui existe. */
export function parseBirthday(v: unknown): BirthDate | null {
  const m = typeof v === 'string' ? /^(?:(\d{4})-|--)?(\d{2})-(\d{2})$/.exec(v.trim()) : null;
  if (!m) return null;
  const [year, month, day] = [m[1] ? Number(m[1]) : null, Number(m[2]), Number(m[3])];
  if (year === null ? !validDayMonth(day, month) : !validDate(iso(year, month, day))) return null;
  return { day, month, year };
}

/** L'anniversaire tel qu'on l'échange : « AAAA-MM-JJ », « --MM-JJ » sans année, `null` s'il est inconnu. */
export function birthdayText(p: Pick<Person, 'birthDay' | 'birthMonth' | 'birthYear'>): string | null {
  if (!p.birthDay || !p.birthMonth) return null;
  return p.birthYear ? iso(p.birthYear, p.birthMonth, p.birthDay) : `--${pad(p.birthMonth)}-${pad(p.birthDay)}`;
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

export function upcoming({ people: everyone, gifts, today }: Pick<State, 'people' | 'gifts' | 'today'>): Upcoming[] {
  // Une personne « anniversaire seulement » n'a pas d'occasion à préparer.
  const people = everyone.filter((p) => p.giftTracking);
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

/** Ce que montre le suivi des cadeaux : les personnes suivies, et les cadeaux qui ont au moins un destinataire suivi. */
export function tracked<T extends Pick<State, 'people' | 'gifts'>>({ people, gifts }: T): Pick<State, 'people' | 'gifts'> {
  const kept = people.filter((p) => p.giftTracking);
  const ids = new Set(kept.map((p) => p.id));
  return { people: kept, gifts: gifts.filter((g) => g.personIds.some((id) => ids.has(id))) };
}

/**
 * Un anniversaire à venir. `gift` : `null` pour une personne sans suivi des cadeaux, sinon ce qui est prêt
 * pour cet anniversaire-là (« bought » : acheté, « idea » : une idée notée pour lui, « none » : rien).
 */
export type Birthday = { person: Person; date: string; days: number; age: number | null; gift: 'bought' | 'idea' | 'none' | null };

/** Les prochains anniversaires de tout le monde, suivi des cadeaux ou non, du plus proche au plus lointain ; `days` borne la fenêtre. */
export function birthdays({ people, gifts, today }: Pick<State, 'people' | 'gifts' | 'today'>, days: number = WINDOW_DAYS + 2): Birthday[] {
  const out: Birthday[] = [];
  for (const p of people) {
    const date = nextBirthday(p, today);
    if (!date) continue;
    const left = daysUntil(date, today);
    if (left > days) continue;
    const year = Number(date.slice(0, 4));
    const mine = gifts.filter((g) => g.occasion === 'birthday' && g.year === year && g.personIds.includes(p.id));
    const gift = !p.giftTracking ? null : mine.some((g) => g.status === 'bought') ? 'bought' : mine.length ? 'idea' : 'none';
    out.push({ person: p, date, days: left, age: ageAt(p, year), gift });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || byName(a.person, b.person));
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

/** The budget set for this person and this occasion, or `null`. A "just because" gift never has one. */
export function budgetFor(budgets: Budget[], personId: number, occasion: Occasion): number | null {
  return budgets.find((b) => b.personId === personId && b.occasion === occasion)?.amount ?? null;
}

/** What is left of a budget (never below zero) and by how much it is overspent (never below zero). */
export function budgetLeft(budget: number, spent: number): { left: number; over: number } {
  const diff = Math.round((budget - spent) * 100) / 100;
  return { left: Math.max(diff, 0), over: Math.max(-diff, 0) };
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
