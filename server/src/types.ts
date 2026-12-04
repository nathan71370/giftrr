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

export type State = { people: Person[]; gifts: Gift[]; /** AAAA-MM-JJ, heure de Paris */ today: string; ai: boolean };

export type Idea = { title: string; why: string; price: number | null };
export type IdeaRequest = { personId: number; occasion?: Occasion; budget?: number; hint?: string };
