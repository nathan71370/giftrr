import { useCallback, useState } from 'react';
import { DateField } from '@azrodorza/inkrr/react';
import { RatingInput } from '../components/RatingInput.tsx';
import { Pop, Sheet } from '../components/Sheet.tsx';
import { lang, t } from '../i18n.ts';
import { formatPrice, months, parsePrice, priceInput } from '../labels.ts';
import { go } from '../nav.ts';
import { appStore, closeAll, uiStore, useApp, type BudgetSeed, type GiftSeed } from '../state.ts';
import { useMask, useNames } from '../components/GiftBits.tsx';
import { defaultWhen, yearFor } from '../giftForm.ts';
import { alreadyGiven } from '../similar.ts';
import { budgetFor, cleanLink, isGiven, OCCASIONS, type Gift, type Occasion } from '../types.ts';

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : t.errors.save);

/** Formulaire d'un cadeau : une idée ou un achat, pour une ou plusieurs personnes. */
export function GiftSheet({ seed }: { seed: GiftSeed }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const mask = useMask();
  const names = useNames();
  const g = seed.gift;
  const thisYear = Number(today.slice(0, 4));
  const firstIds = seed.personIds ?? g?.personIds ?? (people.length === 1 ? [people[0].id] : []);
  const firstStatus = seed.status ?? g?.status ?? 'bought';
  // Un achat a forcément une occasion : sans indication, on propose la prochaine de la personne.
  const firstOccasion: Occasion | '' = seed.occasion ?? g?.occasion ?? (firstStatus === 'bought' ? defaultWhen(people, firstIds, today).occasion : '');
  const givenYear = seed.year ?? g?.year ?? null;
  const person = (ids: number[]) => people.find((x) => x.id === ids[0]);
  const nextYear = (o: Occasion | '', ids: number[]) => String(o === 'birthday' || o === 'christmas' ? yearFor(o, person(ids), today) : thisYear);
  const [personIds, setPersonIds] = useState<number[]>(firstIds);
  const [title, setTitle] = useState(g?.title ?? '');
  const [status, setStatus] = useState<'idea' | 'bought'>(firstStatus);
  const [occasion, setOccasion] = useState<Occasion | ''>(firstOccasion);
  const [year, setYear] = useState(givenYear !== null ? String(givenYear) : nextYear(firstOccasion, firstIds));
  // Tant que l'année n'a pas été choisie (par l'écran d'où l'on vient ou à la main), elle suit l'occasion et la personne.
  const [yearChosen, setYearChosen] = useState(givenYear !== null);
  const [date, setDate] = useState(seed.date ?? g?.date ?? today);
  const [price, setPrice] = useState(g?.price !== null && g?.price !== undefined ? priceInput(g.price) : '');
  const [place, setPlace] = useState(g?.place ?? '');
  const [link, setLink] = useState(g?.link ?? '');
  const [note, setNote] = useState(g?.note ?? '');
  const [rating, setRating] = useState<number | null>(g?.rating ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => closeAll(), []);

  const pickOccasion = (o: Occasion | '', ids = personIds) => {
    setOccasion(o);
    if (!yearChosen) setYear(nextYear(o, ids));
  };
  const toggle = (id: number) => {
    const ids = personIds.includes(id) ? personIds.filter((x) => x !== id) : [...personIds, id];
    setPersonIds(ids);
    if (!yearChosen) setYear(nextYear(occasion, ids));
  };
  const pickStatus = (s: 'idea' | 'bought') => {
    setStatus(s);
    if (s === 'bought' && !occasion) pickOccasion(defaultWhen(people, personIds, today).occasion);
  };

  const draft: Gift = {
    id: g?.id ?? 0, createdAt: 0, personIds, title, status, occasion: occasion || null,
    year: occasion === 'treat' ? Number(date.slice(0, 4)) : occasion ? Number(year) : null,
    date: occasion === 'treat' ? date : null, price: null, place: null, link: null, note: null, rating,
  };
  // The link as it will be saved, to open it straight from the form.
  const href = cleanLink(link);
  // Gifts with a close name that these people already received; a hidden gift stays hidden.
  const before = alreadyGiven(title, personIds, gifts, people, today, g?.id).filter((m) => !mask.gift(m.gift));
  const given = isGiven(draft, people, today);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = parsePrice(price);
    if (p === undefined) { setError(t.errors.price); return; }
    setBusy(true); setError(null);
    try {
      await appStore.getState().saveGift({
        title, personIds, status, occasion: draft.occasion, year: draft.year, date: draft.date,
        price: p, place: place || null, link: link.trim() || null, note: note || null, ...(given ? { rating } : {}),
      }, g?.id);
      close();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };
  const remove = () => {
    if (!g || !confirm(t.form.confirmGift(g.title))) return;
    void appStore.getState().removeGift(g.id);
    close();
  };

  return (
    <Sheet title={g ? t.form.editGift : status === 'idea' ? t.form.newIdea : t.form.newGift} onClose={close}>
      <form className="form" onSubmit={save}>
        <label><span>{t.form.gift}</span><input className="field" autoFocus={!g} required maxLength={120} placeholder={t.form.giftExample} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        {before.length > 0 && (
          <ul className="already" role="status">
            {before.map((m) => <li key={m.gift.id}>{t.form.alreadyGiven(names(m.personIds), m.gift.title, `${t.occasion[m.gift.occasion!]} ${m.date.slice(0, 4)}`)}</li>)}
          </ul>
        )}
        <fieldset>
          <legend>{t.form.who} {personIds.length > 1 && <span className="muted">· {t.form.sharedGift}</span>}</legend>
          <div className="chips">
            {people.map((p) => <button type="button" key={p.id} className="chip" aria-pressed={personIds.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</button>)}
            {people.length === 0 && <span className="muted">{t.form.addPersonFirst}</span>}
          </div>
        </fieldset>
        <div className="seg" role="group" aria-label={t.form.status}>
          <button type="button" aria-pressed={status === 'idea'} onClick={() => pickStatus('idea')}>{t.form.idea}</button>
          <button type="button" aria-pressed={status === 'bought'} onClick={() => pickStatus('bought')}>{t.form.bought}</button>
        </div>
        <div className="form-row">
          <label className="select"><span>{t.form.occasion}</span>
            <select value={occasion} onChange={(e) => pickOccasion(e.target.value as Occasion | '')}>
              {status === 'idea' && <option value="">{t.form.undecided}</option>}
              {OCCASIONS.map((o) => <option key={o} value={o}>{t.occasion[o]}</option>)}
            </select>
          </label>
          {occasion === 'treat' && <label><span>{t.form.date}</span><DateField required value={date} onChange={setDate} lang={lang} /></label>}
          {(occasion === 'birthday' || occasion === 'christmas') && <label><span>{t.form.year}</span><input className="field" type="number" required min={2000} max={2100} value={year} onChange={(e) => { setYear(e.target.value); setYearChosen(true); }} /></label>}
        </div>
        <div className="form-row">
          <label><span>{t.form.price}</span><input className="field" inputMode="decimal" placeholder={formatPrice(45)} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          <label><span>{t.form.where}</span><input className="field" maxLength={300} placeholder={t.form.whereExample} value={place} onChange={(e) => setPlace(e.target.value)} /></label>
        </div>
        <div className="link-field">
          <label><span>{t.form.link}</span><input className="field" type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={2000} placeholder={t.form.linkExample} value={link} onChange={(e) => setLink(e.target.value)} /></label>
          {href && <a className="btn btn-quiet" href={href} target="_blank" rel="noopener noreferrer">{t.form.openLink}</a>}
        </div>
        <label><span>{t.form.note}</span><textarea className="textarea" maxLength={2000} style={{ minHeight: 72 }} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {given && <fieldset><legend>{t.rating.liked}</legend><RatingInput value={rating} onChange={setRating} /></fieldset>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>{t.form.save}</button>
          {g && <button type="button" className="link danger" onClick={remove}>{t.form.remove}</button>}
        </div>
      </form>
    </Sheet>
  );
}

/** Fiche d'une personne : prénom, anniversaire, goûts. */
export function PersonSheet({ id }: { id: number | 'new' }) {
  const people = useApp((s) => s.everyone);
  const p = id === 'new' ? undefined : people.find((x) => x.id === id);
  const [name, setName] = useState(p?.name ?? '');
  const [day, setDay] = useState(p?.birthDay ? String(p.birthDay) : '');
  const [month, setMonth] = useState(p?.birthMonth ? String(p.birthMonth) : '');
  const [year, setYear] = useState(p?.birthYear ? String(p.birthYear) : '');
  const [relation, setRelation] = useState(p?.relation ?? '');
  const [tastes, setTastes] = useState(p?.tastes ?? '');
  const [hidden, setHidden] = useState(p?.hidden ?? false);
  const [giftTracking, setGiftTracking] = useState(p?.giftTracking ?? true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => closeAll(), []);
  const num = (s: string) => (s.trim() === '' ? null : Number(s));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const saved = await appStore.getState().savePerson({ name, birthDay: num(day), birthMonth: num(month), birthYear: num(year), relation: relation || null, tastes: tastes || null, hidden, giftTracking }, p?.id);
      close();
      if (!p) go(saved.giftTracking ? `#/personne/${saved.id}` : '#/anniversaires');
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };
  const remove = () => {
    if (!p || !confirm(t.form.confirmPerson(p.name))) return;
    void appStore.getState().removePerson(p.id);
    close();
    go(p.giftTracking ? '#/personnes' : '#/anniversaires');
  };

  return (
    <Sheet title={p ? t.form.editPerson(p.name) : t.form.newPerson} onClose={close}>
      <form className="form" onSubmit={save}>
        <div className="form-row">
          <label><span>{t.form.name}</span><input className="field" autoFocus={!p} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label><span>{t.form.relation}</span><input className="field" maxLength={60} placeholder={t.form.relationExample} value={relation} onChange={(e) => setRelation(e.target.value)} /></label>
        </div>
        <fieldset>
          <legend>{t.form.birthday}</legend>
          <div className="form-row3">
            <input className="field" type="number" min={1} max={31} placeholder={t.form.day} aria-label={t.form.dayLabel} value={day} onChange={(e) => setDay(e.target.value)} />
            <span className="select"><select aria-label={t.form.monthLabel} value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">{t.form.month}</option>
              {months().map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select></span>
            <input className="field" type="number" min={1900} max={2100} placeholder={t.form.birthYear} aria-label={t.form.birthYearLabel} value={year} onChange={(e) => setYear(e.target.value)} />
          </div>
        </fieldset>
        <label className="switch"><input type="checkbox" checked={giftTracking} onChange={(e) => setGiftTracking(e.target.checked)} /><b>{t.form.tracking}</b><small>{t.form.trackingHint}</small></label>
        {/* Sans suivi des cadeaux, ni goûts ni mode masqué à régler ; ce qui était saisi est gardé. */}
        {giftTracking && <label><span>{t.form.tastes}</span><textarea className="textarea" maxLength={2000} placeholder={t.form.tastesExample} value={tastes} onChange={(e) => setTastes(e.target.value)} /></label>}
        {giftTracking && <label className="switch"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /><b>{t.mask.toggle}</b><small>{t.mask.hint}</small></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>{t.form.save}</button>
          {p && <button type="button" className="link danger" onClick={remove}>{t.form.removePerson}</button>}
        </div>
      </form>
    </Sheet>
  );
}

/** Noter un cadeau offert, en un geste. */
export function RatingPop({ id }: { id: number }) {
  const gift = useApp((s) => s.gifts.find((g) => g.id === id));
  const close = useCallback(() => uiStore.setState({ rating: null }), []);
  if (!gift) return null;
  return (
    <Pop title={gift.title} onClose={close}>
      <p className="muted">{t.rating.liked}</p>
      <RatingInput value={gift.rating} onChange={(v) => void appStore.getState().rate(id, v)} />
      <div><button type="button" className="btn" onClick={close}>{t.rating.done}</button></div>
    </Pop>
  );
}

/** Budgets of one occasion: an amount per person of the card, the same every year. */
export function BudgetPop({ seed }: { seed: BudgetSeed }) {
  const people = useApp((s) => s.people).filter((p) => seed.personIds.includes(p.id));
  const budgets = useApp((s) => s.budgets);
  const [amounts, setAmounts] = useState<Record<number, string>>(() => Object.fromEntries(people.map((p) => {
    const b = budgetFor(budgets, p.id, seed.occasion);
    return [p.id, b === null ? '' : priceInput(b)];
  })));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => uiStore.setState({ budget: null }), []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = people.map((p) => ({ personId: p.id, occasion: seed.occasion, amount: parsePrice(amounts[p.id] ?? '') }));
    if (parsed.some((b) => b.amount === undefined)) { setError(t.errors.budget); return; }
    setBusy(true); setError(null);
    try {
      await appStore.getState().saveBudgets(parsed.map((b) => ({ ...b, amount: b.amount ?? null })));
      close();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <Pop title={t.budget.title(seed.title)} onClose={close}>
      <p className="muted">{t.budget.hint}</p>
      <form className="form" onSubmit={save}>
        <div className="budget-list">
          {people.map((p, i) => (
            <label key={p.id} className="budget-line"><span>{p.name}</span><input className="field" autoFocus={i === 0} inputMode="decimal" placeholder={formatPrice(50)} aria-label={t.budget.amountFor(p.name)} value={amounts[p.id] ?? ''} onChange={(e) => setAmounts({ ...amounts, [p.id]: e.target.value })} /></label>
          ))}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div><button type="submit" className="btn" disabled={busy}>{t.form.save}</button></div>
      </form>
    </Pop>
  );
}
