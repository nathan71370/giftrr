import { t } from '../i18n.ts';
import { formatDate, formatDateYear, formatPrice, formatRating, names as joinNames } from '../labels.ts';
import { openGift, openRating, useApp } from '../state.ts';
import { giftDate, isGiven, type Gift } from '../types.ts';

/** La pastille de note d'un cadeau offert, ou l'invitation à le noter. Rien tant qu'il n'est pas offert. */
export function RatingBadge({ gift }: { gift: Gift }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  if (!isGiven(gift, people, today)) return null;
  if (gift.rating === null) return <button type="button" className="to-rate" onClick={() => openRating(gift.id)} aria-label={t.gift.rate(gift.title)}>{t.gift.toRate}</button>;
  return <button type="button" className="sticker" onClick={() => openRating(gift.id)} aria-label={t.gift.rated(gift.title, formatRating(gift.rating))}>{formatRating(gift.rating)}</button>;
}

/** Les prénoms des destinataires ; `except` retire celui dont on regarde déjà la page. */
export function useNames(): (ids: number[], except?: number) => string {
  const people = useApp((s) => s.people);
  return (ids, except) => joinNames(people.filter((p) => ids.includes(p.id) && p.id !== except).map((p) => p.name));
}

/** Une ligne de cadeau : date, titre, précisions, prix, note. */
export function GiftLine({ gift, forPerson, showOccasion, showYear }: { gift: Gift; /** page d'une personne : on ne répète pas son prénom */ forPerson?: number; showOccasion?: boolean; /** liste qui mélange les années : la date porte la sienne */ showYear?: boolean }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  const names = useNames();
  const date = giftDate(gift, people);
  const bits: string[] = [];
  if (forPerson === undefined) bits.push(names(gift.personIds));
  else if (gift.personIds.length > 1) bits.push(t.gift.sharedWith(names(gift.personIds, forPerson)));
  if (showOccasion && gift.occasion) bits.push(t.occasion[gift.occasion]);
  if (gift.status === 'idea') bits.push(t.gift.idea);
  else if (date && date > today) bits.push(t.gift.notGivenYet);
  if (gift.place) bits.push(gift.place);
  return (
    <li className={showYear ? 'line line-dated' : 'line'}>
      <span className="line-date">{date ? (showYear ? formatDateYear(date) : formatDate(date)) : ''}</span>
      <button type="button" className="line-main" onClick={() => openGift({ gift })}>
        <b>{gift.title}</b>
        {bits.length > 0 && <small>{bits.join(' · ')}</small>}
      </button>
      <span className="line-price">{gift.price !== null ? formatPrice(gift.price) : ''}</span>
      <span className="line-end"><RatingBadge gift={gift} /></span>
    </li>
  );
}
