import { GiftLine, useMask } from '../components/GiftBits.tsx';
import { t } from '../i18n.ts';
import { formatDate, formatPrice, inDays, names } from '../labels.ts';
import { openGift, openPerson, useApp } from '../state.ts';
import { giftDate, isGiven, sumPrices, upcoming, type Upcoming as Card, type UpcomingRow } from '../types.ts';

const Plus = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
);

/** Le titre d'une carte : « Anniversaire de Camille », « Noël », « Plaisir d'offrir pour Tom et Léa ». */
function cardTitle(card: Card): string {
  if (card.kind === 'birthday') return t.upcoming.birthdayOf(card.rows[0].person.name);
  if (card.kind === 'christmas') return t.occasion.christmas;
  return t.upcoming.treatFor(names(card.rows.map((r) => r.person.name)));
}

function Row({ card, row, solo }: { card: Card; row: UpcomingRow; solo: boolean }) {
  const add = () => openGift(card.kind === 'treat'
    ? { personIds: [row.person.id], status: 'bought', occasion: 'treat', date: card.date }
    : { personIds: [row.person.id], status: 'bought', occasion: card.kind, year: card.year });
  const mask = useMask();
  const hidden = mask.person(row.person.id);
  const spent = hidden ? 0 : sumPrices(row.bought.filter((g) => !mask.gift(g)));
  return (
    <li className={solo ? 'occ-row solo' : 'occ-row'}>
      {!solo && (
        <a className="occ-who" href={`#/personne/${row.person.id}`}>
          {row.person.name}
          {/* Ce qui est dépensé pour cette personne à cette occasion ; un cadeau commun y compte en entier. */}
          {spent > 0 && <small>{formatPrice(spent)}</small>}
        </a>
      )}
      <div className="occ-gifts">
        {hidden && <span className="masked-chip">{t.mask.row}</span>}
        {!hidden && row.bought.length === 0 && <span className="nothing">{t.upcoming.nothing}</span>}
        {!hidden && row.bought.map((g) => mask.gift(g) ? <span key={g.id} className="masked-chip">{t.mask.gift}</span> : (
          <button type="button" key={g.id} className="gift-chip" onClick={() => openGift({ gift: g })}>
            <span>{g.title}</span>
            {(g.price !== null || g.personIds.length > 1) && <small>{[g.personIds.length > 1 ? t.gift.shared : '', g.price !== null ? formatPrice(g.price) : ''].filter(Boolean).join(' · ')}</small>}
          </button>
        ))}
        {!hidden && row.ideas > 0 && <a className="ideas-count" href={`#/personne/${row.person.id}`}>{t.upcoming.ideasWaiting(row.ideas)}</a>}
      </div>
      <button type="button" className="plus" onClick={add} aria-label={t.upcoming.addFor(row.person.name, cardTitle(card))}><Plus /></button>
    </li>
  );
}

export function Upcoming() {
  const mask = useMask();
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  if (people.length === 0) {
    return (
      <div className="empty">
        <p>{t.upcoming.nobody}</p>
        <p className="muted">{t.upcoming.nobodyHint}</p>
        <button type="button" className="btn" onClick={() => openPerson('new')}>{t.upcoming.addPerson}</button>
      </div>
    );
  }
  const cards = upcoming({ people, gifts, today });
  const toRate = gifts
    .filter((g) => g.rating === null && isGiven(g, people, today) && !mask.gift(g))
    .sort((a, b) => (giftDate(b, people) ?? '').localeCompare(giftDate(a, people) ?? ''));
  return (
    <div className="page">
      {toRate.length > 0 && (
        <section className="surface-block" aria-label={t.upcoming.toRateLabel}>
          <h2>{t.upcoming.toRate(toRate.length)}</h2>
          <p className="muted hint">{t.upcoming.toRateHint}</p>
          <ul className="lines">{toRate.slice(0, 5).map((g) => <GiftLine key={g.id} gift={g} showOccasion />)}</ul>
          {toRate.length > 5 && <p className="muted hint" style={{ marginTop: 8 }}>{t.upcoming.more(toRate.length - 5)}</p>}
        </section>
      )}
      {cards.map((card) => {
        // Le total de l'occasion : chaque cadeau une seule fois, même commun à plusieurs personnes.
        const total = sumPrices(card.rows.flatMap((r) => r.bought).filter((g) => !mask.gift(g)));
        return (
        <section key={card.key} className={card.days <= 30 ? 'occ occ-soon' : 'occ'}>
          <header className="occ-head">
            <h2>{cardTitle(card)}</h2>
            {card.age !== null && <span className="muted">{t.age(card.age)}</span>}
            {total > 0 && <span className="occ-total">{t.upcoming.total(formatPrice(total))}</span>}
            <span className="occ-when">{formatDate(card.date)} · <b>{inDays(card.days)}</b></span>
          </header>
          <ul className="occ-rows">
            {card.rows.map((row) => <Row key={row.person.id} card={card} row={row} solo={card.kind === 'birthday'} />)}
          </ul>
        </section>
        );
      })}
    </div>
  );
}
