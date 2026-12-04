import { formatDate, formatPrice, formatRating, OCCASION_LABEL } from '../labels.ts';
import { openGift, openRating, useApp } from '../state.ts';
import { giftDate, isGiven, listNames, type Gift } from '../types.ts';

/** La pastille de note d'un cadeau offert, ou l'invitation à le noter. Rien tant qu'il n'est pas offert. */
export function RatingBadge({ gift }: { gift: Gift }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  if (!isGiven(gift, people, today)) return null;
  if (gift.rating === null) return <button type="button" className="to-rate" onClick={() => openRating(gift.id)} aria-label={`Noter ${gift.title}`}>à noter</button>;
  return <button type="button" className="sticker" onClick={() => openRating(gift.id)} aria-label={`${gift.title} : ${formatRating(gift.rating)} sur 10, modifier la note`}>{formatRating(gift.rating)}</button>;
}

/** Les prénoms des destinataires ; `except` retire celui dont on regarde déjà la page. */
export function useNames(): (ids: number[], except?: number) => string {
  const people = useApp((s) => s.people);
  return (ids, except) => listNames(people.filter((p) => ids.includes(p.id) && p.id !== except).map((p) => p.name));
}

/** Une ligne de cadeau : date, titre, précisions, prix, note. */
export function GiftLine({ gift, forPerson, showOccasion }: { gift: Gift; /** page d'une personne : on ne répète pas son prénom */ forPerson?: number; showOccasion?: boolean }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  const names = useNames();
  const date = giftDate(gift, people);
  const bits: string[] = [];
  if (forPerson === undefined) bits.push(names(gift.personIds));
  else if (gift.personIds.length > 1) bits.push(`commun avec ${names(gift.personIds, forPerson)}`);
  if (showOccasion && gift.occasion) bits.push(OCCASION_LABEL[gift.occasion]);
  if (gift.status === 'idea') bits.push('idée');
  else if (date && date > today) bits.push('acheté, pas encore offert');
  if (gift.place) bits.push(gift.place);
  return (
    <li className="line">
      <span className="line-date">{date ? formatDate(date) : ''}</span>
      <button type="button" className="line-main" onClick={() => openGift({ gift })}>
        <b>{gift.title}</b>
        {bits.length > 0 && <small>{bits.join(' · ')}</small>}
      </button>
      <span className="line-price">{gift.price !== null ? formatPrice(gift.price) : ''}</span>
      <span className="line-end"><RatingBadge gift={gift} /></span>
    </li>
  );
}
