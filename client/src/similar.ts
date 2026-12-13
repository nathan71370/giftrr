// "Already given": spots a gift with a close name among those a person has already received.
import { fold, giftDate, isGiven, type Gift, type Person } from './types.ts';

// Small words that say nothing about the gift, in French and in English.
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'en', 'et', 'au', 'aux', 'pour', 'avec', 'sur', 'the', 'of', 'for', 'and', 'with', 'in', 'on', 'an', 'to']);

/** The words that carry the meaning of a title: no accents, no small words, no plural mark. */
export function words(title: string): string[] {
  const all = fold(title).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 1 && !SMALL.has(w));
  return [...new Set(all.map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)))];
}

/** At most one letter added, removed or changed between the two words. */
function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const rest = (s: string, from: number) => s.slice(from);
  if (a.length === b.length) return rest(a, i + 1) === rest(b, i + 1);
  return a.length > b.length ? rest(a, i + 1) === rest(b, i) : rest(a, i) === rest(b, i + 1);
}
// A typo is only forgiven on a word long enough to stay recognisable.
const same = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && oneLetterApart(a, b));

/**
 * Two titles are close when one holds every meaningful word of the other ("Teapot" and "Cast-iron teapot"),
 * or when they share most of their words.
 */
export function closeTitles(a: string, b: string): boolean {
  const [short, long] = [words(a), words(b)].sort((x, y) => x.length - y.length);
  if (short.length === 0) return false;
  const shared = short.filter((w) => long.some((x) => same(w, x))).length;
  return shared === short.length || shared / (short.length + long.length - shared) >= 0.6;
}

export type GivenMatch = { gift: Gift; /** the day it was given, YYYY-MM-DD */ date: string; /** who, among the people asked about, received it */ personIds: number[] };

/** The gifts already given to one of these people whose name is close to `title`, latest first, three at most. */
export function alreadyGiven(title: string, personIds: number[], gifts: Gift[], people: Person[], today: string, exceptId?: number): GivenMatch[] {
  const out: GivenMatch[] = [];
  for (const gift of gifts) {
    if (gift.id === exceptId || !isGiven(gift, people, today)) continue;
    const who = gift.personIds.filter((id) => personIds.includes(id));
    if (who.length === 0 || !closeTitles(title, gift.title)) continue;
    out.push({ gift, date: giftDate(gift, people)!, personIds: who });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
}
