import { GiftLine } from '../components/GiftBits.tsx';
import { formatDate, formatPrice, inDays, plural } from '../labels.ts';
import { openGift, openPerson, useApp } from '../state.ts';
import { giftDate, isGiven, upcoming, type Upcoming as Card, type UpcomingRow } from '../types.ts';

const Plus = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
);

function Row({ card, row, solo }: { card: Card; row: UpcomingRow; solo: boolean }) {
  const add = () => openGift(card.kind === 'treat'
    ? { personIds: [row.person.id], status: 'bought', occasion: 'treat', date: card.date }
    : { personIds: [row.person.id], status: 'bought', occasion: card.kind, year: card.year });
  return (
    <li className={solo ? 'occ-row solo' : 'occ-row'}>
      {!solo && <a className="occ-who" href={`#/personne/${row.person.id}`}>{row.person.name}</a>}
      <div className="occ-gifts">
        {row.bought.length === 0 && <span className="nothing">Rien d’acheté</span>}
        {row.bought.map((g) => (
          <button type="button" key={g.id} className="gift-chip" onClick={() => openGift({ gift: g })}>
            <span>{g.title}</span>
            {(g.price !== null || g.personIds.length > 1) && <small>{[g.personIds.length > 1 ? 'commun' : '', g.price !== null ? formatPrice(g.price) : ''].filter(Boolean).join(' · ')}</small>}
          </button>
        ))}
        {row.ideas > 0 && <a className="ideas-count" href={`#/personne/${row.person.id}`}>{plural(row.ideas, 'idée en attente', 'idées en attente')}</a>}
      </div>
      <button type="button" className="plus" onClick={add} aria-label={`Ajouter un cadeau pour ${row.person.name}, ${card.title}`}><Plus /></button>
    </li>
  );
}

export function Upcoming() {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  if (people.length === 0) {
    return (
      <div className="empty">
        <p>Personne dans ta liste pour l’instant.</p>
        <p className="muted">Ajoute une première personne, avec sa date d’anniversaire, pour voir ce qui arrive.</p>
        <button type="button" className="btn" onClick={() => openPerson('new')}>Ajouter une personne</button>
      </div>
    );
  }
  const cards = upcoming({ people, gifts, today });
  const toRate = gifts
    .filter((g) => g.rating === null && isGiven(g, people, today))
    .sort((a, b) => (giftDate(b, people) ?? '').localeCompare(giftDate(a, people) ?? ''));
  return (
    <div className="page">
      {toRate.length > 0 && (
        <section className="block" aria-label="Cadeaux à noter">
          <h2>{plural(toRate.length, 'cadeau offert à noter', 'cadeaux offerts à noter')}</h2>
          <p className="muted hint">Alors, ça a plu ? Une note sur 10 t’aidera la prochaine fois.</p>
          <ul className="lines">{toRate.slice(0, 5).map((g) => <GiftLine key={g.id} gift={g} showOccasion />)}</ul>
          {toRate.length > 5 && <p className="muted hint" style={{ marginTop: 8 }}>Et {toRate.length - 5} de plus dans Années.</p>}
        </section>
      )}
      {cards.map((card) => (
        <section key={card.key} className={card.days <= 30 ? 'occ occ-soon' : 'occ'}>
          <header className="occ-head">
            <h2>{card.title}</h2>
            {card.age !== null && <span className="muted">{card.age} ans</span>}
            <span className="occ-when">{formatDate(card.date)} · <b>{inDays(card.days)}</b></span>
          </header>
          <ul className="occ-rows">
            {card.rows.map((row) => <Row key={row.person.id} card={card} row={row} solo={card.kind === 'birthday'} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
