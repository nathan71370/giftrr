import { GiftLine } from '../components/GiftBits.tsx';
import { buyWhen, defaultWhen } from '../giftForm.ts';
import { formatDate, formatDayMonth, formatPrice, formatRating, inDays, plural } from '../labels.ts';
import { openGift, openPerson, useApp } from '../state.ts';
import { ageAt, average, daysUntil, giftDate, isGiven, nextBirthday, type Gift, type Person } from '../types.ts';

function birthdayLine(p: Person, today: string): string | null {
  const next = nextBirthday(p, today);
  if (!next) return null;
  const age = ageAt(p, Number(next.slice(0, 4)));
  return `${formatDate(next)} · ${inDays(daysUntil(next, today))}${age !== null ? ` · ${age} ans` : ''}`;
}

export function People() {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      {people.length === 0 && <div className="empty"><p>Personne dans ta liste pour l’instant.</p></div>}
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
                <span className="member-sub">{birthdayLine(p, today) ?? 'Date d’anniversaire inconnue'}</span>
                <span className="member-avg">
                  {avg !== null && <span className="sticker">{formatRating(Math.round(avg * 10) / 10)}</span>}
                  <span className="muted">{plural(given, 'cadeau offert', 'cadeaux offerts')}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <button type="button" className="btn" onClick={() => openPerson('new')}>Ajouter une personne</button>
        <a className="link" href="/api/export" download>Exporter mes données</a>
      </div>
    </div>
  );
}

export function PersonPage({ id }: { id: number }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const p = people.find((x) => x.id === id);
  if (!p) return <div className="empty"><p>Cette personne n’est plus dans ta liste.</p><a className="btn" href="#/personnes">Voir tout le monde</a></div>;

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
          <p className="muted">{[p.relation, born ? `né·e le ${born}` : null, birthdayLine(p, today) ? `anniversaire ${inDays(daysUntil(nextBirthday(p, today)!, today))}` : null].filter(Boolean).join(' · ') || 'Date d’anniversaire inconnue'}</p>
        </div>
        <div className="profile-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => openPerson(id)}>Modifier</button>
          <a className="btn btn-quiet btn-sm" href={`#/idees/${id}`}>Trouver des idées</a>
          <button type="button" className="btn btn-sm" onClick={() => openGift({ personIds: [id], status: 'bought', ...defaultWhen(people, [id], today) })}>Ajouter un cadeau</button>
        </div>
      </header>

      <section className="block">
        <div className="block-head"><h2>Ses goûts</h2><button type="button" className="link" onClick={() => openPerson(id)}>{p.tastes ? 'Modifier' : 'Renseigner'}</button></div>
        {p.tastes ? <p className="tastes">{p.tastes}</p> : <p className="muted">Ce qu’elle ou il aime, ses tailles, ce qu’il ne faut surtout pas offrir. L’IA s’en sert pour ses idées.</p>}
      </section>

      <section className="block">
        <div className="block-head"><h2>Boîte à idées</h2><button type="button" className="link" onClick={() => openGift({ personIds: [id], status: 'idea' })}>Noter une idée</button></div>
        {ideas.length === 0 ? <p className="muted">Aucune idée de côté pour l’instant.</p> : (
          <ul className="lines">
            {ideas.map((g) => (
              <li key={g.id} className="line" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto auto' }}>
                <button type="button" className="line-main" onClick={() => openGift({ gift: g })}>
                  <b>{g.title}</b>
                  {(g.note || g.place || g.personIds.length > 1) && <small>{[g.personIds.length > 1 ? 'idée commune' : '', g.place, g.note].filter(Boolean).join(' · ')}</small>}
                </button>
                <span className="line-price" style={{ display: 'inline' }}>{g.price !== null ? formatPrice(g.price) : ''}</span>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => buy(g)}>Acheté</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {avg !== null && <p className="year-total"><b>{formatRating(Math.round(avg * 10) / 10)}</b><span className="muted">de moyenne sur {plural(mine.filter((g) => g.rating !== null).length, 'cadeau noté', 'cadeaux notés')}</span></p>}
      {years.length === 0 && <p className="muted">Aucun cadeau acheté pour {p.name} pour l’instant.</p>}
      {years.map((y) => (
        <section key={y} className="block">
          <div className="block-head"><h2>{y}</h2></div>
          <ul className="lines">{bought.filter((g) => g.year === y).sort(byDate).map((g) => <GiftLine key={g.id} gift={g} forPerson={id} showOccasion />)}</ul>
        </section>
      ))}
    </div>
  );
}
