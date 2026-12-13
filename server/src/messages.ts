// Les messages que le serveur renvoie, dans la langue demandée par le client (en-tête Accept-Language).
import type { Context } from 'hono';
import type { Lang } from './types.ts';

const fr = {
  crossSite: 'Cette demande vient d’un autre site.',
  notFound: 'Introuvable.',
  personName: 'Donne un prénom à cette personne.',
  birthInvalid: 'La date de naissance n’est pas valide.',
  birthTogether: 'Indique le jour et le mois de naissance ensemble.',
  birthUnreal: 'Cette date de naissance n’existe pas.',
  birthYear: 'L’année de naissance n’est pas valide.',
  birthNeedsDay: 'Indique aussi le jour et le mois de naissance.',
  taken: (name: string) => `${name} est déjà dans la liste.`,
  personGone: 'Cette personne n’existe plus.',
  keepBirthday: (name: string) => `${name} a des cadeaux d’anniversaire : garde sa date de naissance.`,
  giftTitle: 'Donne un nom à ce cadeau.',
  giftWho: 'Choisis au moins une personne.',
  giftTwice: 'La même personne est choisie deux fois.',
  giftWhoGone: 'Une des personnes choisies n’existe plus.',
  giftStatus: 'Ce cadeau est une idée ou un achat.',
  giftOccasion: 'Cette occasion n’existe pas.',
  giftNeedsOccasion: 'Pour un cadeau acheté, choisis l’occasion.',
  giftNeedsDate: 'Pour un plaisir d’offrir, indique la date.',
  giftNeedsYear: 'Indique l’année de l’occasion.',
  birthdayOne: 'Un cadeau d’anniversaire est pour une seule personne.',
  birthdayNeedsDate: (name: string) => `Renseigne d’abord la date de naissance de ${name}.`,
  price: 'Le prix n’est pas valide.',
  rating: 'La note va de 0 à 10, par demi-points.',
  ratingLater: 'Tu pourras noter ce cadeau une fois offert.',
  giftGone: 'Ce cadeau n’existe plus.',
  currency: 'Cette devise n’est pas reconnue.',
  giftNoTracking: (name: string) => `${name} est en « anniversaire seulement » : active d’abord le suivi de ses cadeaux.`,
  daysInvalid: 'Le nombre de jours va de 0 à 366.',
  importInvalid: 'Envoie une liste de 1 à 1000 anniversaires : [{"name": "…", "birthday": "AAAA-MM-JJ" ou "--MM-JJ"}].',
  budgetInvalid: 'Envoie une liste de budgets : une personne, « birthday » ou « christmas », et un montant (ou rien pour le retirer).',
  budgetAmount: 'Le budget doit être un montant positif.',
  aiOff: 'L’IA n’est pas configurée : il manque la clé.',
  aiDown: 'L’IA ne répond pas, réessaie plus tard.',
};
export type Messages = typeof fr;

const en: Messages = {
  crossSite: 'This request comes from another site.',
  notFound: 'Not found.',
  personName: 'Give this person a name.',
  birthInvalid: 'The date of birth is not valid.',
  birthTogether: 'Enter the day and the month of birth together.',
  birthUnreal: 'This date of birth does not exist.',
  birthYear: 'The year of birth is not valid.',
  birthNeedsDay: 'Enter the day and the month of birth too.',
  taken: (name) => `${name} is already in the list.`,
  personGone: 'This person no longer exists.',
  keepBirthday: (name) => `${name} has birthday gifts: keep their date of birth.`,
  giftTitle: 'Give this gift a name.',
  giftWho: 'Pick at least one person.',
  giftTwice: 'The same person is picked twice.',
  giftWhoGone: 'One of the people picked no longer exists.',
  giftStatus: 'This gift is either an idea or a purchase.',
  giftOccasion: 'This occasion does not exist.',
  giftNeedsOccasion: 'For a bought gift, pick the occasion.',
  giftNeedsDate: 'For a “just because” gift, enter the date.',
  giftNeedsYear: 'Enter the year of the occasion.',
  birthdayOne: 'A birthday gift is for one person only.',
  birthdayNeedsDate: (name) => `Enter ${name}’s date of birth first.`,
  price: 'The price is not valid.',
  rating: 'The score goes from 0 to 10, in half points.',
  ratingLater: 'You can score this gift once it has been given.',
  giftGone: 'This gift no longer exists.',
  currency: 'This currency is not recognised.',
  giftNoTracking: (name) => `${name} is “birthday only”: turn on gift tracking for them first.`,
  daysInvalid: 'The number of days goes from 0 to 366.',
  importInvalid: 'Send a list of 1 to 1000 birthdays: [{"name": "…", "birthday": "YYYY-MM-DD" or "--MM-DD"}].',
  budgetInvalid: 'Send a list of budgets: a person, “birthday” or “christmas”, and an amount (or nothing to remove it).',
  budgetAmount: 'The budget must be a positive amount.',
  aiOff: 'The AI is not set up: its key is missing.',
  aiDown: 'The AI is not answering, try again later.',
};

export const MESSAGES: Record<Lang, Messages> = { fr, en };

/** La langue demandée : le français si le client le demande, l'anglais sinon. */
export const langOf = (c: Context): Lang => (/^\s*fr\b/i.test(c.req.header('accept-language') ?? '') ? 'fr' : 'en');
export const messagesFor = (c: Context): Messages => MESSAGES[langOf(c)];
