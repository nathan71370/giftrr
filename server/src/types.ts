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
  /** magasin ou lien */
  place: string | null;
  note: string | null;
  rating: number | null;
  createdAt: number;
};

export type State = { people: Person[]; gifts: Gift[]; /** AAAA-MM-JJ, dans le fuseau du serveur */ today: string; ai: boolean; /** code ISO 4217 des prix : « EUR », « USD »… */ currency: string };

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

export type Idea = { title: string; why: string; price: number | null };
export type IdeaRequest = { personId: number; occasion?: Occasion; budget?: number; hint?: string };
