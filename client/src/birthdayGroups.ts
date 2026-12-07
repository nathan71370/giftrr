// Les sections de l'écran Anniversaires : aujourd'hui, dans les 7 jours, le reste du mois, puis mois par mois.
import type { Birthday } from './types.ts';

export type BirthdayGroup = { /** 'today', 'week', 'month', ou le mois « AAAA-MM » */ key: string; list: Birthday[] };

/** `list` est déjà triée par date : les sections sortent dans l'ordre, sans section vide. */
export function groupBirthdays(list: Birthday[], today: string): BirthdayGroup[] {
  const out: BirthdayGroup[] = [];
  for (const b of list) {
    const key = b.days === 0 ? 'today' : b.days <= 7 ? 'week' : b.date.slice(0, 7) === today.slice(0, 7) ? 'month' : b.date.slice(0, 7);
    const last = out[out.length - 1];
    if (last?.key === key) last.list.push(b);
    else out.push({ key, list: [b] });
  }
  return out;
}
