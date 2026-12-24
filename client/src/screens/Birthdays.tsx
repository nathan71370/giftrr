import { useState } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { groupBirthdays } from '../birthdayGroups.ts';
import { useMask } from '../components/GiftBits.tsx';
import { t } from '../i18n.ts';
import { formatDate, inDays, months } from '../labels.ts';
import { appStore, openPerson, useApp } from '../state.ts';
import { birthdays, type Birthday } from '../types.ts';

/** « janvier 2027 » : le titre d'une section au-delà du mois en cours. */
const monthTitle = (key: string): string => new Intl.DateTimeFormat(t.locale, { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${key}-01T00:00:00Z`));
const groupTitle = (key: string): string => (key === 'today' ? t.birthdays.today : key === 'week' ? t.birthdays.week : key === 'month' ? t.birthdays.month : monthTitle(key));

/** Ajout rapide : un nom et une date, pour une personne « anniversaire seulement ». */
function QuickAdd() {
  const [name, setName] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!day || !month) { setError(t.birthdays.needDate); return; }
    setBusy(true); setError(null);
    try {
      await appStore.getState().savePerson({ name, birthDay: Number(day), birthMonth: Number(month), birthYear: year.trim() ? Number(year) : null, giftTracking: false });
      setName(''); setDay(''); setMonth(''); setYear('');
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.errors.save);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="surface-block form bday-add" onSubmit={add}>
      <div><h2>{t.birthdays.addTitle}</h2><p className="muted hint">{t.birthdays.addHint}</p></div>
      <div className="bday-add-row">
        <input className="field" required maxLength={60} placeholder={t.birthdays.name} aria-label={t.birthdays.name} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="form-row3">
          <input className="field" type="number" min={1} max={31} placeholder={t.form.day} aria-label={t.form.dayLabel} value={day} onChange={(e) => setDay(e.target.value)} />
          <Select aria-label={t.form.monthLabel} value={month} onChange={setMonth} options={[{ value: '', label: t.form.month }, ...months().map((m, i) => ({ value: String(i + 1), label: m }))]} />
          <input className="field" type="number" min={1900} max={2100} placeholder={t.form.birthYear} aria-label={t.form.birthYearLabel} value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <button type="submit" className="btn" disabled={busy}>{t.birthdays.add}</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}

function Row({ b }: { b: Birthday }) {
  const mask = useMask();
  const p = b.person;
  const [day, month] = formatDate(b.date).split(/\s+/);
  const sub = [b.age !== null ? t.age(b.age) : null, p.relation].filter(Boolean).join(' · ');
  const main = <><b>{p.name}</b>{sub && <small>{sub}</small>}</>;
  return (
    <li className={b.days === 0 ? 'bday bday-today' : 'bday'}>
      <span className="bday-date" aria-hidden="true"><b>{day}</b><small>{month}</small></span>
      <div className="bday-main">
        {/* Une personne suivie ouvre sa page de cadeaux ; les autres, leur fiche. */}
        {p.giftTracking
          ? <a className="line-main" href={`#/personne/${p.id}`}>{main}</a>
          : <button type="button" className="line-main" aria-label={t.birthdays.open(p.name)} onClick={() => openPerson(p.id)}>{main}</button>}
        {b.gift !== null && (
          mask.person(p.id) ? <span className="bday-gift muted"><i>{t.mask.row}</i></span>
            : b.gift === 'none' ? <span className="bday-gift nothing">{t.birthdays.nothing}</span>
              : <span className="bday-gift bday-ready">{b.gift === 'bought' ? t.birthdays.bought : t.birthdays.idea}</span>
        )}
      </div>
      <span className="bday-when"><span className="sr">{formatDate(b.date)}, </span><b>{inDays(b.days)}</b></span>
    </li>
  );
}

export function Birthdays() {
  // Everyone but oneself: no need to be reminded of one's own birthday, nor of a gift for it.
  const self = useApp((s) => s.me?.personId ?? null);
  const people = useApp((s) => s.everyone).filter((p) => p.id !== self);
  const gifts = useApp((s) => s.allGifts);
  const today = useApp((s) => s.today);
  const groups = groupBirthdays(birthdays({ people, gifts, today }), today);
  return (
    <div className="page">
      <QuickAdd />
      {groups.length === 0 && <p className="muted">{t.birthdays.none}</p>}
      {groups.map((g) => (
        <section key={g.key} className="surface-block" aria-labelledby={`bday-${g.key}`}>
          <h2 id={`bday-${g.key}`} className="bday-title">{groupTitle(g.key)}</h2>
          <ul className="lines">{g.list.map((b) => <Row key={b.person.id} b={b} />)}</ul>
        </section>
      ))}
    </div>
  );
}
