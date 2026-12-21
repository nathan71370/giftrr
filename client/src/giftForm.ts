// Valeurs de départ du formulaire d'un cadeau : quelle occasion, quelle année.
import { nextBirthday, nextChristmas, nextCustom, nextOccasion, type CustomOccasion, type Gift, type Occasion, type Person } from './types.ts';

type Fixed = Exclude<Occasion, 'treat'>;
export type When = { occasion: Fixed; year: number } | { occasion: 'treat'; date: string } | { occasion: 'treat'; customId: number; year: number };

/** L'année de la prochaine fois que tombe l'occasion (aujourd'hui compris). */
export function yearFor(occasion: Fixed, person: Person | undefined, today: string): number {
  const next = occasion === 'christmas' ? nextChristmas(today) : (person && nextBirthday(person, today)) || today;
  return Number(next.slice(0, 4));
}

/** L'occasion proposée pour un achat qui n'en a pas : la prochaine de la personne, Noël pour un cadeau commun. */
export function defaultWhen(people: Person[], personIds: number[], today: string): { occasion: Fixed; year: number } {
  const p = personIds.length === 1 ? people.find((x) => x.id === personIds[0]) : undefined;
  if (p) {
    const next = nextOccasion(p, today);
    if (next.occasion !== 'treat') return { occasion: next.occasion, year: next.year };
  }
  return { occasion: 'christmas', year: yearFor('christmas', undefined, today) };
}

/** Une idée qu'on achète : on garde son occasion, mais jamais dans le passé. */
export function buyWhen(idea: Gift, people: Person[], today: string, customs: CustomOccasion[] = []): When {
  const custom = customs.find((c) => c.id === idea.customId);
  if (custom) {
    const next = Number(nextCustom(custom, today).slice(0, 4));
    return { occasion: 'treat', customId: custom.id, year: idea.year && idea.year > next ? idea.year : next };
  }
  if (idea.occasion === 'treat') return { occasion: 'treat', date: idea.date && idea.date >= today ? idea.date : today };
  if (!idea.occasion) return defaultWhen(people, idea.personIds, today);
  const next = yearFor(idea.occasion, people.find((x) => x.id === idea.personIds[0]), today);
  return { occasion: idea.occasion, year: idea.year && idea.year > next ? idea.year : next };
}
