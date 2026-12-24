// "Share" a product page from the phone to the installed app (Web Share Target, see manifest.webmanifest):
// the app opens on /share?title=…&text=…&url=… and starts an idea with the name and the link already filled in.
import { cleanLink } from './types.ts';

export type SharedIdea = { title: string; link: string };

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/i;

/** Reads what was shared. Phones often put the address in `text`, after or instead of the page's name. `null` when nothing usable came. */
export function sharedIdea(params: URLSearchParams): SharedIdea | null {
  const get = (k: string) => (params.get(k) ?? '').trim();
  const text = get('text');
  const found = get('url') || get('title').match(URL_IN_TEXT)?.[0] || text.match(URL_IN_TEXT)?.[0] || '';
  // A sentence often ends right after the address: "Look at this https://shop.example/teapot."
  const link = cleanLink(found.replace(/[.,;:!?)\]]+$/, '')) ?? '';
  const strip = (s: string) => s.replace(URL_IN_TEXT, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—:|·]+|[\s\-–—:|·]+$/g, '');
  const title = (strip(get('title')) || strip(text)).slice(0, 120).trim();
  return title || link ? { title, link } : null;
}

/** What was shared to the app when it opened, read once; the address bar then goes back to the home page. */
export function takeShared(loc: Pick<Location, 'pathname' | 'search'> = location): SharedIdea | null {
  if (loc.pathname !== '/share') return null;
  const shared = sharedIdea(new URLSearchParams(loc.search));
  try { history.replaceState(null, '', '/'); } catch { /* the form still opens */ }
  return shared;
}
