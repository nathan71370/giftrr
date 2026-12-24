import { useState } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { GiftLine, LinkOut, ReceivedLines, useMask } from '../components/GiftBits.tsx';
import { buyWhen, defaultWhen } from '../giftForm.ts';
import { t } from '../i18n.ts';
import { formatDate, formatDayMonth, formatPrice, formatRating, inDays } from '../labels.ts';
import { appStore, openGift, openPerson, openReceived, reveal, useApp } from '../state.ts';
import { ageAt, average, daysUntil, giftDate, isGiven, meanRating, nextBirthday, OCCASIONS, sumPrices, type Gift, type Person } from '../types.ts';

// Le regroupement choisi sur la page d'une personne est gardé sur cet appareil.
const GROUP_KEY = 'giftrr-person-group';
type Group = 'year' | 'occasion';
const storedGroup = (): Group => { try { return localStorage.getItem(GROUP_KEY) === 'occasion' ? 'occasion' : 'year'; } catch { return 'year'; } };

function birthdayLine(p: Person, today: string): string | null {
  const next = nextBirthday(p, today);
  if (!next) return null;
  const age = ageAt(p, Number(next.slice(0, 4)));
  return `${formatDate(next)} · ${inDays(daysUntil(next, today))}${age !== null ? ` · ${t.age(age)}` : ''}`;
}

// Bascule une personne entre « cadeaux suivis » et « anniversaire seulement », sans rien perdre.
const setTracking = (p: Person, giftTracking: boolean) =>
  appStore.getState().savePerson({ name: p.name, birthDay: p.birthDay, birthMonth: p.birthMonth, birthYear: p.birthYear, relation: p.relation, tastes: p.tastes, hidden: p.hidden, giftTracking }, p.id).catch(() => {});

export function People() {
  const people = useApp((s) => s.people);
  const mask = useMask();
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const everyone = useApp((s) => s.everyone);
  const only = everyone.filter((p) => !p.giftTracking);
  const me = useApp((s) => s.me);
  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      {people.length === 0 && <div className="empty"><p>{t.upcoming.nobody}</p></div>}
      {only.length > 0 && people.length > 0 && <h2 className="members-title">{t.people.trackedTitle}</h2>}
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
                  {mask.person(p.id) ? <span className="muted"><i>{t.mask.person}</i></span> : (
                    <>
                      {avg !== null && <span className="sticker">{formatRating(Math.round(avg * 10) / 10)}</span>}
                      <span className="muted">{t.people.given(given)}</span>
                    </>
                  )}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <button type="button" className="btn" onClick={() => openPerson('new')}>{t.upcoming.addPerson}</button>
        <a className="link" href="/api/export" download>{t.people.export}</a>
      </div>
      {only.length > 0 && (
        <section aria-label={t.people.onlyTitle}>
          <h2 className="members-title">{t.people.onlyTitle}</h2>
          <p className="muted hint">{t.people.onlyHint} <a className="link" href="#/anniversaires">{t.people.seeBirthdays}</a></p>
          <ul className="members members-only">
            {only.map((p) => (
              <li key={p.id}>
                <button type="button" className="member-open" onClick={() => openPerson(p.id)}>
                  <span className="avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
                  <span className="member-name">{p.name}</span>
                  <span className="member-sub">{birthdayLine(p, today) ?? t.people.birthdayUnknown}</span>
                </button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setTracking(p, true)}>{t.people.track}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {me && (
        <section className="surface-block account" aria-label={t.account.title}>
          <div className="block-head"><h2>{t.account.title}</h2><span className="muted">{t.account.signedIn(me.name)}</span></div>
          <p className="muted hint">{t.account.privacy}</p>
          <label className="account-who"><span>{t.account.who}</span>
            <Select value={me.personId === null ? '' : String(me.personId)} onChange={(v) => void appStore.getState().saveMe(v ? Number(v) : null)} options={[{ value: '', label: t.account.nobody }, ...everyone.map((p) => ({ value: String(p.id), label: p.name }))]} />
          </label>
          <p className="muted hint">{t.account.whoHint}</p>
          <form className="account-links" method="post" action="/auth/logout">
            {me.accountHref && <a className="btn btn-quiet btn-sm" href={me.accountHref}>{t.account.account}</a>}
            <button type="submit" className="btn btn-quiet btn-sm">{t.account.signOut}</button>
          </form>
        </section>
      )}
    </div>
  );
}

export function PersonPage({ id }: { id: number }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const mask = useMask();
  const received = useApp((s) => s.received).filter((r) => r.personIds.includes(id));
  const [group, setGroup] = useState<Group>(storedGroup);
  const pickGroup = (g: Group) => { setGroup(g); try { localStorage.setItem(GROUP_KEY, g); } catch { /* navigation privée */ } };
  const birthdayOnly = useApp((s) => s.everyone.find((x) => x.id === id && !x.giftTracking));
  const p = people.find((x) => x.id === id);
  const self = useApp((s) => (s.me?.personId === id ? s.everyone.find((x) => x.id === id) : undefined));
  if (self) {
    return (
      <div className="page">
        <header className="profile-head" style={{ marginBottom: 0 }}>
          <span className="avatar" aria-hidden="true">{self.name.slice(0, 1).toUpperCase()}</span>
          <div><h2>{self.name}</h2><p className="muted">{t.account.you(self.name)}</p></div>
          <div className="profile-actions"><button type="button" className="btn btn-quiet btn-sm" onClick={() => openPerson(id)}>{t.people.edit}</button></div>
        </header>
        <p className="note">{t.account.youHint}</p>
      </div>
    );
  }
  if (birthdayOnly) {
    return (
      <div className="page">
        <header className="profile-head" style={{ marginBottom: 0 }}>
          <span className="avatar" aria-hidden="true">{birthdayOnly.name.slice(0, 1).toUpperCase()}</span>
          <div><h2>{birthdayOnly.name}</h2><p className="muted">{[birthdayOnly.relation, birthdayLine(birthdayOnly, today)].filter(Boolean).join(' · ') || t.people.birthdayUnknown}</p></div>
          <div className="profile-actions"><button type="button" className="btn btn-quiet btn-sm" onClick={() => openPerson(id)}>{t.people.edit}</button></div>
        </header>
        <p className="note">{t.people.onlyNotice(birthdayOnly.name)} <a className="link" href="#/anniversaires">{t.people.seeBirthdays}</a></p>
        <p><button type="button" className="btn" onClick={() => setTracking(birthdayOnly, true)}>{t.people.track}</button></p>
      </div>
    );
  }
  if (!p) return <div className="empty"><p>{t.people.gone}</p><a className="btn" href="#/personnes">{t.people.seeEveryone}</a></div>;

  const mine = gifts.filter((g) => g.personIds.includes(id));
  const ideas = mine.filter((g) => g.status === 'idea');
  const bought = mine.filter((g) => g.status === 'bought');
  const years = [...new Set(bought.map((g) => g.year!))].sort((a, b) => b - a);
  const byDate = (a: Gift, b: Gift) => (giftDate(b, people) ?? '').localeCompare(giftDate(a, people) ?? '');
  const avg = average(gifts, id);
  const born = p.birthDay && p.birthMonth ? `${formatDayMonth(p.birthDay, p.birthMonth)}${p.birthYear ? ` ${p.birthYear}` : ''}` : null;
  // Les sections de l'historique : une par année, ou une par occasion (toutes années mêlées).
  const sections = group === 'year'
    ? years.map((y) => ({ key: String(y), title: String(y), list: bought.filter((g) => g.year === y) }))
    : OCCASIONS.map((o) => ({ key: o, title: t.occasions[o], list: bought.filter((g) => g.occasion === o) })).filter((s) => s.list.length > 0);
  const buy = (g: Gift) => openGift({ gift: g, status: 'bought', ...buyWhen(g, people, today, appStore.getState().customs) });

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

      <section className="surface-block">
        <div className="block-head"><h2>{t.people.tastes}</h2><button type="button" className="link" onClick={() => openPerson(id)}>{p.tastes ? t.people.edit : t.people.fill}</button></div>
        {p.tastes ? <p className="tastes">{p.tastes}</p> : <p className="muted">{t.people.tastesHint}</p>}
      </section>

      {mask.person(id) && (
        <section className="surface-block">
          <p>{t.mask.notice(p.name)}</p>
          <p style={{ marginTop: 10 }}><button type="button" className="btn btn-quiet btn-sm" onClick={() => reveal(id, true)}>{t.mask.reveal}</button></p>
        </section>
      )}
      {p.hidden && !mask.person(id) && <p className="note">{t.mask.revealed(p.name)} <button type="button" className="link" onClick={() => reveal(id, false)}>{t.mask.hideAgain}</button></p>}
      {!mask.person(id) && (
        <>
      <section className="surface-block">
        <div className="block-head"><h2>{t.people.ideaBox}</h2><button type="button" className="link" onClick={() => openGift({ personIds: [id], status: 'idea' })}>{t.people.noteIdea}</button></div>
        {ideas.length === 0 ? <p className="muted">{t.people.noIdeas}</p> : (
          <ul className="lines">
            {ideas.map((g) => (
              <li key={g.id} className="line" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto auto auto' }}>
                <button type="button" className="line-main" onClick={() => openGift({ gift: g })}>
                  <b>{g.title}</b>
                  {(g.note || g.place || g.personIds.length > 1) && <small>{[g.personIds.length > 1 ? t.people.sharedIdea : '', g.place, g.note].filter(Boolean).join(' · ')}</small>}
                </button>
                <span><LinkOut gift={g} site /></span>
                <span className="line-price" style={{ display: 'inline' }}>{g.price !== null ? formatPrice(g.price) : ''}</span>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => buy(g)}>{t.people.bought}</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {bought.length > 0 && (
        <div className="totals">
          {avg !== null && <p className="year-total"><b>{formatRating(Math.round(avg * 10) / 10)}</b><span className="muted">{t.people.average(mine.filter((g) => g.rating !== null).length)}</span></p>}
          <p className="year-total"><b>{formatPrice(sumPrices(bought))}</b><span className="muted">{t.people.spent(bought.length)}</span></p>
        </div>
      )}
      {years.length === 0 && <p className="muted">{t.people.noneFor(p.name)}</p>}
      {years.length > 0 && (
        <div className="seg seg-inline" role="group" aria-label={t.people.groupBy}>
          <button type="button" aria-pressed={group === 'year'} onClick={() => pickGroup('year')}>{t.people.byYear}</button>
          <button type="button" aria-pressed={group === 'occasion'} onClick={() => pickGroup('occasion')}>{t.people.byOccasion}</button>
        </div>
      )}
      {sections.map((s) => {
        const mean = meanRating(s.list);
        const score = mean === null ? null : formatRating(Math.round(mean * 10) / 10);
        return (
        <section key={s.key} className="surface-block">
          <div className="block-head">
            <h2>{s.title}</h2>
            <span className="block-sum">
              {score !== null && <span className="sticker" role="img" aria-label={t.people.sectionAverage(score)}>{score}</span>}
              <span className="muted">{formatPrice(sumPrices(s.list))}</span>
            </span>
          </div>
          <ul className="lines">{[...s.list].sort(byDate).map((g) => <GiftLine key={g.id} gift={g} forPerson={id} showOccasion={group === 'year'} showYear={group === 'occasion'} />)}</ul>
        </section>
        );
      })}
        </>
      )}
      {/* The other way round: what this person gave. Not part of the hidden mode, they know what they gave. */}
      <section className="surface-block">
        <div className="block-head"><h2>{t.received.title(p.name)}</h2><button type="button" className="link" onClick={() => openReceived({ personIds: [id] })}>{t.received.add}</button></div>
        {received.length === 0 ? <p className="muted">{t.received.hint(p.name)}</p> : <ReceivedLines list={received} from={id} />}
      </section>
      <p className="muted hint untrack"><button type="button" className="link" onClick={() => setTracking(p, false).then(() => { location.hash = '#/personnes'; })}>{t.people.untrack}</button> · {t.people.untrackHint}</p>
    </div>
  );
}
