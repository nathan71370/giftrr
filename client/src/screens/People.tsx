import { GiftLine } from '../components/GiftBits.tsx';
import { buyWhen, defaultWhen } from '../giftForm.ts';
import { t } from '../i18n.ts';
import { CURRENCIES, currencyLabel, formatDate, formatDayMonth, formatPrice, formatRating, inDays } from '../labels.ts';
import { appStore, openGift, openPerson, useApp } from '../state.ts';
import { ageAt, average, daysUntil, giftDate, isGiven, nextBirthday, type Gift, type Person } from '../types.ts';

function birthdayLine(p: Person, today: string): string | null {
  const next = nextBirthday(p, today);
  if (!next) return null;
  const age = ageAt(p, Number(next.slice(0, 4)));
  return `${formatDate(next)} · ${inDays(daysUntil(next, today))}${age !== null ? ` · ${t.age(age)}` : ''}`;
}

export function People() {
  const people = useApp((s) => s.people);
  const currency = useApp((s) => s.currency);
  // La devise du serveur peut ne pas être dans la liste proposée : on la montre quand même.
  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      {people.length === 0 && <div className="empty"><p>{t.upcoming.nobody}</p></div>}
      <ul className="members">
        {people.map((p) => {
          const mine = gifts.filter((g) => g.personIds.includes(p.id));
          const given = mine.filter((g) => isGiven(g, people, today)).length;
          const avg = average(gifts, p.id);
          return (
            <li key={p.id}>
              <a href={`#/personne/${p.id}`}>
                <span className="avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
                <span className="member-name">{p.name}</span>
                <span className="member-sub">{birthdayLine(p, today) ?? t.people.birthdayUnknown}</span>
                <span className="member-avg">
                  {avg !== null && <span className="sticker">{formatRating(Math.round(avg * 10) / 10)}</span>}
                  <span className="muted">{t.people.given(given)}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <button type="button" className="btn" onClick={() => openPerson('new')}>{t.upcoming.addPerson}</button>
        <a className="link" href="/api/export" download>{t.people.export}</a>
        <label className="select currency"><span>{t.people.currency}</span>
          <select value={currency} onChange={(e) => void appStore.getState().saveCurrency(e.target.value)}>{currencies.map((c) => <option key={c} value={c}>{currencyLabel(c)}</option>)}</select>
        </label>
      </div>
    </div>
  );
}

export function PersonPage({ id }: { id: number }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const p = people.find((x) => x.id === id);
  if (!p) return <div className="empty"><p>{t.people.gone}</p><a className="btn" href="#/personnes">{t.people.seeEveryone}</a></div>;

  const mine = gifts.filter((g) => g.personIds.includes(id));
  const ideas = mine.filter((g) => g.status === 'idea');
  const bought = mine.filter((g) => g.status === 'bought');
  const years = [...new Set(bought.map((g) => g.year!))].sort((a, b) => b - a);
  const byDate = (a: Gift, b: Gift) => (giftDate(b, people) ?? '').localeCompare(giftDate(a, people) ?? '');
  const avg = average(gifts, id);
  const born = p.birthDay && p.birthMonth ? `${formatDayMonth(p.birthDay, p.birthMonth)}${p.birthYear ? ` ${p.birthYear}` : ''}` : null;
  const buy = (g: Gift) => openGift({ gift: g, status: 'bought', ...buyWhen(g, people, today) });

  return (
    <div className="page">
      <header className="profile-head" style={{ marginBottom: 0 }}>
        <span className="avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
        <div>
          <h2>{p.name}</h2>
          <p className="muted">{[p.relation, born ? t.people.born(born) : null, birthdayLine(p, today) ? t.people.birthday(inDays(daysUntil(nextBirthday(p, today)!, today))) : null].filter(Boolean).join(' · ') || t.people.birthdayUnknown}</p>
        </div>
        <div className="profile-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => openPerson(id)}>{t.people.edit}</button>
          <a className="btn btn-quiet btn-sm" href={`#/idees/${id}`}>{t.people.findIdeas}</a>
          <button type="button" className="btn btn-sm" onClick={() => openGift({ personIds: [id], status: 'bought', ...defaultWhen(people, [id], today) })}>{t.nav.add}</button>
        </div>
      </header>

      <section className="block">
        <div className="block-head"><h2>{t.people.tastes}</h2><button type="button" className="link" onClick={() => openPerson(id)}>{p.tastes ? t.people.edit : t.people.fill}</button></div>
        {p.tastes ? <p className="tastes">{p.tastes}</p> : <p className="muted">{t.people.tastesHint}</p>}
      </section>

      <section className="block">
        <div className="block-head"><h2>{t.people.ideaBox}</h2><button type="button" className="link" onClick={() => openGift({ personIds: [id], status: 'idea' })}>{t.people.noteIdea}</button></div>
        {ideas.length === 0 ? <p className="muted">{t.people.noIdeas}</p> : (
          <ul className="lines">
            {ideas.map((g) => (
              <li key={g.id} className="line" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto auto' }}>
                <button type="button" className="line-main" onClick={() => openGift({ gift: g })}>
                  <b>{g.title}</b>
                  {(g.note || g.place || g.personIds.length > 1) && <small>{[g.personIds.length > 1 ? t.people.sharedIdea : '', g.place, g.note].filter(Boolean).join(' · ')}</small>}
                </button>
                <span className="line-price" style={{ display: 'inline' }}>{g.price !== null ? formatPrice(g.price) : ''}</span>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => buy(g)}>{t.people.bought}</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {avg !== null && <p className="year-total"><b>{formatRating(Math.round(avg * 10) / 10)}</b><span className="muted">{t.people.average(mine.filter((g) => g.rating !== null).length)}</span></p>}
      {years.length === 0 && <p className="muted">{t.people.noneFor(p.name)}</p>}
      {years.map((y) => (
        <section key={y} className="block">
          <div className="block-head"><h2>{y}</h2></div>
          <ul className="lines">{bought.filter((g) => g.year === y).sort(byDate).map((g) => <GiftLine key={g.id} gift={g} forPerson={id} showOccasion />)}</ul>
        </section>
      ))}
    </div>
  );
}
