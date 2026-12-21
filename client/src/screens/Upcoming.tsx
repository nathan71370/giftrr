import { GiftLine, useMask } from '../components/GiftBits.tsx';
import { t } from '../i18n.ts';
import { customRule, formatDate, formatDateYear, formatPrice, inDays, names } from '../labels.ts';
import { openBudget, openCustom, openGift, openPerson, useApp } from '../state.ts';
import { budgetFor, budgetLeft, giftDate, isGiven, nextCustom, sumPrices, upcoming, type Upcoming as Card, type UpcomingRow } from '../types.ts';

const Plus = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
);

/** Le titre d'une carte : « Anniversaire de Camille », « Noël », « Plaisir d'offrir pour Tom et Léa ». */
function cardTitle(card: Card): string {
  if (card.custom) return card.custom.name;
  if (card.kind === 'birthday') return t.upcoming.birthdayOf(card.rows[0].person.name);
  if (card.kind === 'christmas') return t.occasion.christmas;
  return t.upcoming.treatFor(names(card.rows.map((r) => r.person.name)));
}

/** "€35 left", "€15 over" (in red) or "budget reached". */
function Left({ budget, spent }: { budget: number; spent: number }) {
  const { left, over } = budgetLeft(budget, spent);
  if (over > 0) return <span className="budget-over">{t.budget.over(formatPrice(over))}</span>;
  return <span>{left > 0 ? t.budget.left(formatPrice(left)) : t.budget.reached}</span>;
}

function Row({ card, row, solo }: { card: Card; row: UpcomingRow; solo: boolean }) {
  const add = () => openGift(card.custom
    ? { personIds: [row.person.id], status: 'bought', occasion: 'treat', customId: card.custom.id, year: card.year }
    : card.kind === 'treat' ? { personIds: [row.person.id], status: 'bought', occasion: 'treat', date: card.date }
    : { personIds: [row.person.id], status: 'bought', occasion: card.kind, year: card.year });
  const mask = useMask();
  const hidden = mask.person(row.person.id);
  const spent = hidden ? 0 : sumPrices(row.bought.filter((g) => !mask.gift(g)));
  const budget = useApp((s) => budgetFor(s.budgets, row.person.id, card.kind));
  return (
    <li className={solo ? 'occ-row solo' : 'occ-row'}>
      {!solo && (
        <a className="occ-who" href={`#/personne/${row.person.id}`}>
          {row.person.name}
          {/* Ce qui est dépensé pour cette personne à cette occasion ; un cadeau commun y compte en entier. */}
          {!hidden && budget !== null
            ? <><small>{t.budget.of(formatPrice(spent), formatPrice(budget))}</small><small><Left budget={budget} spent={spent} /></small></>
            : spent > 0 && <small>{formatPrice(spent)}</small>}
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
  const budgets = useApp((s) => s.budgets);
  const customs = useApp((s) => s.customs);
  if (people.length === 0) {
    return (
      <div className="empty">
        <p>{t.upcoming.nobody}</p>
        <p className="muted">{t.upcoming.nobodyHint}</p>
        <button type="button" className="btn" onClick={() => openPerson('new')}>{t.upcoming.addPerson}</button>
      </div>
    );
  }
  const cards = upcoming({ people, gifts, today, customs });
  const ownOnes = customs.map((c) => ({ c, next: nextCustom(c, today) })).sort((a, b) => a.next.localeCompare(b.next) || a.c.name.localeCompare(b.c.name));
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
        // The budget of the occasion is only summed up when everyone on the card has one and nothing is hidden.
        const kind = card.kind;
        const planned = card.rows.map((r) => (mask.person(r.person.id) ? null : budgetFor(budgets, r.person.id, kind)));
        const budget = planned.every((b) => b !== null) ? planned.reduce<number>((sum, b) => sum + b!, 0) : null;
        return (
        <section key={card.key} className={card.days <= 30 ? 'occ occ-soon' : 'occ'}>
          <header className="occ-head">
            <h2>{cardTitle(card)}</h2>
            {card.age !== null && <span className="muted">{t.age(card.age)}</span>}
            {budget !== null
              ? <span className="occ-total">{t.budget.of(formatPrice(total), formatPrice(budget))} · <Left budget={budget} spent={total} /></span>
              : total > 0 && <span className="occ-total">{t.upcoming.total(formatPrice(total))}</span>}
            {kind !== 'treat' && <button type="button" className="occ-budget" onClick={() => openBudget({ occasion: kind, personIds: card.rows.map((r) => r.person.id), title: cardTitle(card) })}>{planned.some((b) => b !== null) ? t.budget.edit : t.budget.set}</button>}
            {card.custom && <button type="button" className="occ-budget" onClick={() => openCustom(card.custom!.id)}>{t.custom.edit}</button>}
            <span className="occ-when">{formatDate(card.date)} · <b>{inDays(card.days)}</b></span>
          </header>
          <ul className="occ-rows">
            {card.rows.map((row) => <Row key={row.person.id} card={card} row={row} solo={card.kind === 'birthday'} />)}
          </ul>
        </section>
        );
      })}
      <section className="surface-block" aria-label={t.custom.title}>
        <div className="block-head"><h2>{t.custom.title}</h2><button type="button" className="link" onClick={() => openCustom('new')}>{t.custom.add}</button></div>
        <p className="muted hint">{t.custom.hint}</p>
        {ownOnes.length > 0 && (
          <ul className="lines own-occasions">
            {ownOnes.map(({ c, next }) => (
              <li key={c.id} className="line line-dated">
                <span className="line-date">{formatDateYear(next)}</span>
                <button type="button" className="line-main" onClick={() => openCustom(c.id)} aria-label={t.custom.editNamed(c.name)}>
                  <b>{c.name}</b>
                  <small>{[customRule(c), names(people.filter((p) => c.personIds.includes(p.id)).map((p) => p.name))].filter(Boolean).join(' · ')}</small>
                </button>
                <span className="line-price" />
                <span className="line-end" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
