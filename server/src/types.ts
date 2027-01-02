// Types partagés entre le serveur et le client (le client les réexporte).
export type Lang = 'fr' | 'en';
export const LANGS: Lang[] = ['fr', 'en'];

export type Occasion = 'birthday' | 'christmas' | 'treat';
export const OCCASIONS: Occasion[] = ['birthday', 'christmas', 'treat'];

export type Person = {
  id: number;
  name: string;
  birthDay: number | null;
  birthMonth: number | null;
  birthYear: number | null;
  /** « compagne », « maman »… */
  relation: string | null;
  /** goûts, tailles, ce qu'il ne faut pas offrir : lu par l'IA */
  tastes: string | null;
  /** mode masqué : ses cadeaux et leurs montants sont cachés à l'écran, sur tous les appareils */
  hidden: boolean;
  /** suivi des cadeaux ; faux = « anniversaire seulement » : la personne n'apparaît que dans Anniversaires */
  giftTracking: boolean;
};

export type Gift = {
  id: number;
  /** une personne, ou plusieurs pour un cadeau commun */
  personIds: number[];
  title: string;
  status: 'idea' | 'bought';
  occasion: Occasion | null;
  year: number | null;
  /** AAAA-MM-JJ, seulement pour un plaisir d'offrir */
  date: string | null;
  price: number | null;
  /** the shop */
  place: string | null;
  /** address of the product page (http or https), to open it again on the day one buys */
  link: string | null;
  note: string | null;
  rating: number | null;
  /** the occasion of one's own this gift is for (then `occasion` is "treat" and `date` is that occasion's day in `year`) */
  customId: number | null;
  /** the account that noted it (0 without sign-in) */
  ownerId: number;
  /** the other accounts it is made with: they see it and can change it */
  withIds: number[];
  createdAt: number;
};

/** Someone who signs in to this Giftrr. */
export type Account = { id: number; name: string };
/** The account reading the state. `personId`: the person of the list they are, whose gifts they never see. */
export type Me = Account & { admin: boolean; personId: number | null; /** address of the account page at the sign-in provider */ accountHref: string | null };

/**
 * An occasion of one's own that comes back every year, for one or several people: Valentine's Day, a wedding
 * anniversary (a fixed `day` of the `month`), Mother's Day (the `week`-th `weekday` of the `month`).
 */
export type CustomOccasion = {
  id: number;
  name: string;
  month: number;
  /** day of the month, for a fixed date; `null` for a weekday rule */
  day: number | null;
  /** 1 to 4 for the first to the fourth, 5 for the last one of the month; `null` for a fixed date */
  week: number | null;
  /** 0 for Sunday to 6 for Saturday; `null` for a fixed date */
  weekday: number | null;
  personIds: number[];
};

/**
 * A gift one received: who gave it (several people for a gift given together), for which occasion
 * ("birthday" is one's own birthday, "treat" is no occasion in particular) and in which year.
 */
export type Received = {
  id: number;
  /** who gave it */
  personIds: number[];
  title: string;
  occasion: Occasion;
  year: number;
  note: string | null;
  createdAt: number;
};

/** The occasions that come back every year: the ones a budget can be set for. */
export type YearlyOccasion = Exclude<Occasion, 'treat'>;
export const YEARLY_OCCASIONS: YearlyOccasion[] = ['birthday', 'christmas'];
/** What one plans to spend on a person for an occasion, every year. */
export type Budget = { personId: number; occasion: YearlyOccasion; amount: number };

export type State = { people: Person[]; gifts: Gift[]; budgets: Budget[]; /** occasions of one's own */ customs: CustomOccasion[]; /** gifts one received */ received: Received[]; /** AAAA-MM-JJ, dans le fuseau du serveur */ today: string; ai: boolean; /** code ISO 4217 des prix : « EUR », « USD »… */ currency: string; /** who is signed in; `null` when Giftrr runs without sign-in */ me: Me | null; /** where the home button of the header leads; `null`: no button */ homeHref: string | null; /** the other accounts, to make a gift with them */ accounts: Account[] };

export const DEFAULT_CURRENCY = 'EUR';
/** Vrai pour un code de devise que l'affichage sait écrire (« EUR », « usd » non : majuscules attendues). */
export function validCurrency(code: unknown): code is string {
  if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) return false;
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return Intl.supportedValuesOf('currency').includes(code);
  } catch {
    return false;
  }
}

/**
 * Reads a pasted web address: "www.shop.example/teapot" gets its https://. Returns `null` for nothing,
 * `undefined` for something that is not an http(s) address.
 */
export function cleanLink(v: unknown): string | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') return undefined;
  const raw = v.trim();
  if (!raw) return null;
  if (raw.length > 2000 || /\s/.test(raw)) return undefined;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname.includes('.')) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

export type Idea = { title: string; why: string; price: number | null };
/** The last ideas suggested for a person, with what was asked; `at` is when (ms), `null` when nothing is kept. */
export type SavedIdeas = { ideas: Idea[]; occasion: Occasion | null; budget: number | null; hint: string | null; at: number | null };
export type IdeaRequest = { personId: number; occasion?: Occasion; budget?: number; hint?: string };
