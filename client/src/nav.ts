import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'upcoming' } | { name: 'birthdays' } | { name: 'years'; year?: number } | { name: 'people' } | { name: 'person'; id: number } | { name: 'ideas'; personId?: number };

export function parse(hash: string): Route {
  const [, a, b] = hash.replace(/^#/, '').split('/');
  const n = b ? Number(b) : NaN;
  switch (a) {
    case 'anniversaires': return { name: 'birthdays' };
    case 'annees': return { name: 'years', year: Number.isInteger(n) ? n : undefined };
    case 'personnes': return { name: 'people' };
    case 'personne': return Number.isInteger(n) ? { name: 'person', id: n } : { name: 'people' };
    case 'idees': return { name: 'ideas', personId: Number.isInteger(n) ? n : undefined };
    default: return { name: 'upcoming' };
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
let cached = { hash: '', route: { name: 'upcoming' } as Route };
function snapshot(): Route {
  if (cached.hash !== location.hash) cached = { hash: location.hash, route: parse(location.hash) };
  return cached.route;
}
export const useRoute = (): Route => useSyncExternalStore(subscribe, snapshot);
export const go = (hash: string) => { location.hash = hash; };
