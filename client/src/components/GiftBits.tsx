import { t } from '../i18n.ts';
import { formatDate, formatDateYear, formatPrice, formatRating, linkHost, names as joinNames } from '../labels.ts';
import { openGift, openRating, openReceived, useApp, useUi } from '../state.ts';
import { giftDate, isGiven, type Gift, type Received } from '../types.ts';

/**
 * Le mode masqué : une personne masquée (et pas dévoilée sur cet appareil) cache ses cadeaux,
 * y compris ceux qu'elle partage avec d'autres.
 */
export function useMask(): { person(id: number): boolean; gift(g: Gift): boolean } {
  const people = useApp((s) => s.people);
  const revealed = useUi((s) => s.revealed);
  const masked = new Set(people.filter((p) => p.hidden && !revealed.includes(p.id)).map((p) => p.id));
  return { person: (id) => masked.has(id), gift: (g) => g.personIds.some((id) => masked.has(id)) };
}

/** La pastille de note d'un cadeau offert, ou l'invitation à le noter. Rien tant qu'il n'est pas offert. */
export function RatingBadge({ gift }: { gift: Gift }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  if (!isGiven(gift, people, today)) return null;
  if (gift.rating === null) return <button type="button" className="to-rate" onClick={() => openRating(gift.id)} aria-label={t.gift.rate(gift.title)}>{t.gift.toRate}</button>;
  return <button type="button" className="sticker" onClick={() => openRating(gift.id)} aria-label={t.gift.rated(gift.title, formatRating(gift.rating))}>{formatRating(gift.rating)}</button>;
}

/** Opens the product page of a gift in a new tab; with `site`, the name of the site is written next to the arrow. */
export function LinkOut({ gift, site }: { gift: Gift; site?: boolean }) {
  if (!gift.link) return null;
  return (
    <a className="gift-link" href={gift.link} target="_blank" rel="noopener noreferrer" aria-label={t.gift.openLink(gift.title)} title={gift.link}>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6.5 3.5h-3v9h9v-3M9.5 2.5h4v4M13.5 2.5 7.5 8.5" /></svg>
      {site && <span>{linkHost(gift.link)}</span>}
    </a>
  );
}

/** The occasion of a gift as one names it: "Christmas", or the name of an occasion of one's own. Empty with no occasion. */
export function useOccasionName(): (g: Gift) => string {
  const customs = useApp((s) => s.customs);
  return (g) => customs.find((c) => c.id === g.customId)?.name ?? (g.occasion ? t.occasion[g.occasion] : '');
}

/** The other accounts a gift is made with (the one that noted it included), by name; empty for a gift of one's own. */
export function useMadeWith(): (g: Gift) => string {
  const me = useApp((s) => s.me);
  const accounts = useApp((s) => s.accounts);
  return (g) => (me ? joinNames(accounts.filter((a) => a.id === g.ownerId || g.withIds.includes(a.id)).map((a) => a.name)) : '');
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
  const mask = useMask();
  const occasionName = useOccasionName();
  const madeWith = useMadeWith()(gift);
  const date = giftDate(gift, people);
  if (mask.gift(gift)) {
    // Ni titre, ni prix, ni note, et rien à ouvrir : seulement la date et pour qui.
    return (
      <li className={showYear ? 'line line-dated' : 'line'}>
        <span className="line-date">{date ? (showYear ? formatDateYear(date) : formatDate(date)) : ''}</span>
        <span className="line-main masked"><b>{t.mask.gift}</b>{forPerson === undefined && <small>{names(gift.personIds)}</small>}</span>
        <span className="line-price" />
        <span className="line-end" />
      </li>
    );
  }
  const bits: string[] = [];
  if (forPerson === undefined) bits.push(names(gift.personIds));
  else if (gift.personIds.length > 1) bits.push(t.gift.sharedWith(names(gift.personIds, forPerson)));
  // An occasion of one's own is always named: the lists file it under "just because".
  if ((showOccasion && gift.occasion) || gift.customId !== null) bits.push(occasionName(gift));
  if (gift.status === 'idea') bits.push(t.gift.idea);
  else if (date && date > today) bits.push(t.gift.notGivenYet);
  if (madeWith) bits.push(t.account.madeWith(madeWith));
  if (gift.place) bits.push(gift.place);
  return (
    <li className={showYear ? 'line line-dated' : 'line'}>
      <span className="line-date">{date ? (showYear ? formatDateYear(date) : formatDate(date)) : ''}</span>
      <button type="button" className="line-main" onClick={() => openGift({ gift })}>
        <b>{gift.title}</b>
        {bits.length > 0 && <small>{bits.join(' · ')}</small>}
      </button>
      <span className="line-price">{gift.price !== null ? formatPrice(gift.price) : ''}</span>
      <span className="line-end"><LinkOut gift={gift} /><RatingBadge gift={gift} /></span>
    </li>
  );
}

/** The gifts a person gave, most recent first: the year, the gift, the occasion and who gave it with them. */
export function ReceivedLines({ list, from }: { list: Received[]; /** the person whose page this is: their name is not repeated */ from: number }) {
  const everyone = useApp((s) => s.everyone);
  return (
    <ul className="lines">
      {list.map((r) => {
        const others = joinNames(everyone.filter((p) => r.personIds.includes(p.id) && p.id !== from).map((p) => p.name));
        const bits = [t.received.occasion[r.occasion], others ? t.received.with(others) : '', r.note ?? ''].filter(Boolean);
        return (
          <li key={r.id} className="line line-received">
            <span className="line-date">{r.year}</span>
            <button type="button" className="line-main" onClick={() => openReceived({ item: r })}>
              <b>{r.title}</b>
              <small>{bits.join(' · ')}</small>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
