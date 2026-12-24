import { useCallback, useState } from 'react';
import { DateField, Select } from '@azrodorza/inkrr/react';
import { RatingInput } from '../components/RatingInput.tsx';
import { Pop, Sheet } from '../components/Sheet.tsx';
import { lang, t } from '../i18n.ts';
import { formatDateLong, formatPrice, months, parsePrice, priceInput, weekdays } from '../labels.ts';
import { go } from '../nav.ts';
import { appStore, closeAll, uiStore, useApp, type BudgetSeed, type GiftSeed, type ReceivedSeed } from '../state.ts';
import { useMask, useNames, useOccasionName } from '../components/GiftBits.tsx';
import { defaultWhen, yearFor } from '../giftForm.ts';
import { alreadyGiven } from '../similar.ts';
import { budgetFor, cleanLink, customDateIn, isGiven, nextCustom, OCCASIONS, type Gift, type Occasion } from '../types.ts';

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : t.errors.save);

/** Formulaire d'un cadeau : une idée ou un achat, pour une ou plusieurs personnes. */
export function GiftSheet({ seed }: { seed: GiftSeed }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const mask = useMask();
  const names = useNames();
  const occasionName = useOccasionName();
  const customs = useApp((s) => s.customs);
  const me = useApp((s) => s.me);
  const accounts = useApp((s) => s.accounts);
  const g = seed.gift;
  // Only the account that noted a gift chooses who it is made with.
  const mine = !g || !me || g.ownerId === me.id;
  const [withIds, setWithIds] = useState<number[]>(g?.withIds ?? []);
  const thisYear = Number(today.slice(0, 4));
  const firstIds = seed.personIds ?? g?.personIds ?? (people.length === 1 ? [people[0].id] : []);
  const firstStatus = seed.status ?? g?.status ?? 'bought';
  // Un achat a forcément une occasion : sans indication, on propose la prochaine de la personne.
  const firstOccasion: Occasion | '' = seed.occasion ?? g?.occasion ?? (firstStatus === 'bought' ? defaultWhen(people, firstIds, today).occasion : '');
  const givenYear = seed.year ?? g?.year ?? null;
  const person = (ids: number[]) => people.find((x) => x.id === ids[0]);
  const firstCustom = seed.customId !== undefined ? seed.customId : seed.occasion === undefined ? g?.customId ?? null : null;
  const nextYear = (o: Occasion | '', ids: number[], customId: number | null = null) => {
    const own = customs.find((c) => c.id === customId);
    if (own) return nextCustom(own, today).slice(0, 4);
    return String(o === 'birthday' || o === 'christmas' ? yearFor(o, person(ids), today) : thisYear);
  };
  const [personIds, setPersonIds] = useState<number[]>(firstIds);
  const [title, setTitle] = useState(seed.title ?? g?.title ?? '');
  const [status, setStatus] = useState<'idea' | 'bought'>(firstStatus);
  const [occasion, setOccasion] = useState<Occasion | ''>(firstOccasion);
  // An occasion of one's own: the gift is filed as a "treat" on the day that occasion falls on, that year.
  const [customId, setCustomId] = useState<number | null>(firstCustom);
  const [year, setYear] = useState(givenYear !== null ? String(givenYear) : nextYear(firstOccasion, firstIds, firstCustom));
  // Tant que l'année n'a pas été choisie (par l'écran d'où l'on vient ou à la main), elle suit l'occasion et la personne.
  const [yearChosen, setYearChosen] = useState(givenYear !== null);
  const [date, setDate] = useState(seed.date ?? g?.date ?? today);
  const [price, setPrice] = useState(g?.price !== null && g?.price !== undefined ? priceInput(g.price) : '');
  const [place, setPlace] = useState(g?.place ?? '');
  const [link, setLink] = useState(seed.link ?? g?.link ?? '');
  const [note, setNote] = useState(g?.note ?? '');
  const [rating, setRating] = useState<number | null>(g?.rating ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => closeAll(), []);

  const custom = customs.find((c) => c.id === customId);
  // The list offers the occasions of one's own that everyone picked is part of (and the one already chosen); "c3" is occasion 3.
  const offered = customs.filter((c) => c.id === customId || personIds.every((id) => c.personIds.includes(id)));
  const pickOccasion = (v: string, ids = personIds) => {
    const own = /^c\d+$/.test(v) ? Number(v.slice(1)) : null;
    const o = own !== null ? 'treat' : (v as Occasion | '');
    setOccasion(o);
    setCustomId(own);
    // Leaving an occasion of one's own for a plain "just because" gift: the date field starts from that occasion's day.
    if (own === null && o === 'treat' && custom && Number(year)) setDate(customDateIn(custom, Number(year)));
    if (!yearChosen) setYear(nextYear(o, ids, own));
  };
  const toggle = (id: number) => {
    const ids = personIds.includes(id) ? personIds.filter((x) => x !== id) : [...personIds, id];
    setPersonIds(ids);
    if (!yearChosen) setYear(nextYear(occasion, ids, customId));
  };
  const pickStatus = (s: 'idea' | 'bought') => {
    setStatus(s);
    if (s === 'bought' && !occasion) pickOccasion(defaultWhen(people, personIds, today).occasion);
  };

  const draft: Gift = {
    id: g?.id ?? 0, createdAt: 0, personIds, title, status, occasion: occasion || null,
    year: custom ? Number(year) : occasion === 'treat' ? Number(date.slice(0, 4)) : occasion ? Number(year) : null,
    date: custom ? (Number(year) >= 2000 && Number(year) <= 2100 ? customDateIn(custom, Number(year)) : null) : occasion === 'treat' ? date : null,
    price: null, place: null, link: null, note: null, rating, customId: custom ? custom.id : null, ownerId: g?.ownerId ?? 0, withIds,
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
        title, personIds, status, occasion: draft.occasion, year: draft.year, date: draft.date, customId: draft.customId,
        price: p, place: place || null, link: link.trim() || null, note: note || null, ...(given ? { rating } : {}), ...(me && mine ? { withIds } : {}),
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
            {before.map((m) => <li key={m.gift.id}>{t.form.alreadyGiven(names(m.personIds), m.gift.title, `${occasionName(m.gift)} ${m.date.slice(0, 4)}`)}</li>)}
          </ul>
        )}
        <fieldset>
          <legend>{t.form.who} {personIds.length > 1 && <span className="muted">· {t.form.sharedGift}</span>}</legend>
          <div className="chips">
            {people.map((p) => <button type="button" key={p.id} className="chip" aria-pressed={personIds.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</button>)}
            {people.length === 0 && <span className="muted">{t.form.addPersonFirst}</span>}
          </div>
        </fieldset>
        {me && mine && accounts.length > 0 && (
          <fieldset>
            <legend>{t.account.with}</legend>
            <div className="chips">
              {accounts.map((a) => <button type="button" key={a.id} className="chip" aria-pressed={withIds.includes(a.id)} onClick={() => setWithIds(withIds.includes(a.id) ? withIds.filter((x) => x !== a.id) : [...withIds, a.id])}>{a.name}</button>)}
            </div>
            <p className="muted hint" style={{ margin: '6px 0 0' }}>{t.account.withHint}</p>
          </fieldset>
        )}
        {me && !mine && <p className="note" style={{ margin: 0 }}>{t.account.notedBy(accounts.find((a) => a.id === g!.ownerId)?.name ?? '?')}</p>}
        <div className="seg" role="group" aria-label={t.form.status}>
          <button type="button" aria-pressed={status === 'idea'} onClick={() => pickStatus('idea')}>{t.form.idea}</button>
          <button type="button" aria-pressed={status === 'bought'} onClick={() => pickStatus('bought')}>{t.form.bought}</button>
        </div>
        <div className="form-row">
          <label><span>{t.form.occasion}</span>
            <Select
              value={custom ? `c${custom.id}` : occasion}
              onChange={(v) => pickOccasion(v)}
              options={[...(status === 'idea' ? [{ value: '', label: t.form.undecided }] : []), ...OCCASIONS.map((o) => ({ value: o as string, label: t.occasion[o] })), ...offered.map((c) => ({ value: `c${c.id}`, label: c.name }))]}
            />
          </label>
          {occasion === 'treat' && !custom && <label><span>{t.form.date}</span><DateField required value={date} onChange={setDate} lang={lang} /></label>}
          {(occasion === 'birthday' || occasion === 'christmas' || custom) && <label><span>{t.form.year}</span><input className="field" type="number" required min={2000} max={2100} value={year} onChange={(e) => { setYear(e.target.value); setYearChosen(true); }} /></label>}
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
            <Select aria-label={t.form.monthLabel} value={month} onChange={setMonth} options={[{ value: '', label: t.form.month }, ...months().map((m, i) => ({ value: String(i + 1), label: m }))]} />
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

/** An occasion of one's own: its name, when it falls every year, and for whom. */
export function CustomSheet({ id }: { id: number | 'new' }) {
  const everyone = useApp((s) => s.everyone);
  const today = useApp((s) => s.today);
  const c = useApp((s) => s.customs).find((x) => x.id === id);
  // People with gift tracking, plus anyone already part of the occasion.
  const people = everyone.filter((p) => p.giftTracking || c?.personIds.includes(p.id));
  const [name, setName] = useState(c?.name ?? '');
  const [mode, setMode] = useState<'fixed' | 'weekday'>(c && c.day === null ? 'weekday' : 'fixed');
  const [day, setDay] = useState(c?.day ? String(c.day) : '');
  const [month, setMonth] = useState(c ? String(c.month) : '');
  const [week, setWeek] = useState(String(c?.week ?? 5));
  const [weekday, setWeekday] = useState(String(c?.weekday ?? 0));
  const [personIds, setPersonIds] = useState<number[]>(c?.personIds ?? (people.length === 1 ? [people[0].id] : []));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => closeAll(), []);

  const rule = mode === 'fixed'
    ? { month: Number(month), day: day.trim() === '' ? 0 : Number(day), week: null, weekday: null }
    : { month: Number(month), day: null, week: Number(week), weekday: Number(weekday) };
  const complete = Number.isInteger(rule.month) && rule.month >= 1 && rule.month <= 12 && (rule.day === null || (Number.isInteger(rule.day) && rule.day >= 1 && rule.day <= new Date(Date.UTC(2024, rule.month, 0)).getUTCDate()));
  const days = weekdays();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complete) { setError(t.errors.customDay); return; }
    if (personIds.length === 0) { setError(t.errors.customWho); return; }
    setBusy(true); setError(null);
    try {
      await appStore.getState().saveCustom({ name, ...rule, personIds }, c?.id);
      close();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };
  const remove = () => {
    if (!c || !confirm(t.custom.confirm(c.name))) return;
    void appStore.getState().removeCustom(c.id);
    close();
  };

  return (
    <Sheet title={c ? t.custom.editNamed(c.name) : t.custom.add} onClose={close}>
      <form className="form" onSubmit={save}>
        <label><span>{t.custom.name}</span><input className="field" autoFocus={!c} required maxLength={60} placeholder={t.custom.nameExample} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <fieldset>
          <legend>{t.custom.when}</legend>
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="seg" role="group" aria-label={t.custom.when}>
              <button type="button" aria-pressed={mode === 'fixed'} onClick={() => setMode('fixed')}>{t.custom.fixed}</button>
              <button type="button" aria-pressed={mode === 'weekday'} onClick={() => setMode('weekday')}>{t.custom.weekday}</button>
            </div>
            {mode === 'fixed' ? (
              <div className="form-row">
                <input className="field" type="number" min={1} max={31} placeholder={t.custom.day} aria-label={t.custom.dayLabel} value={day} onChange={(e) => setDay(e.target.value)} />
                <Select aria-label={t.custom.monthLabel} value={month} onChange={setMonth} options={[{ value: '', label: t.form.month }, ...months().map((m, i) => ({ value: String(i + 1), label: m }))]} />
              </div>
            ) : (
              <div className="form-row3">
                <Select aria-label={t.custom.weekLabel} value={week} onChange={setWeek} options={t.custom.weeks.map((w, i) => ({ value: String(i + 1), label: w }))} />
                <Select aria-label={t.custom.weekdayLabel} value={weekday} onChange={setWeekday} options={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: days[d] }))} />
                <Select aria-label={t.custom.monthLabel} value={month} onChange={setMonth} options={[{ value: '', label: t.form.month }, ...months().map((m, i) => ({ value: String(i + 1), label: m }))]} />
              </div>
            )}
            {complete && <p className="muted hint" role="status">{t.custom.next(formatDateLong(nextCustom(rule, today)))}</p>}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t.custom.who}</legend>
          <div className="chips">
            {people.map((p) => <button type="button" key={p.id} className="chip" aria-pressed={personIds.includes(p.id)} onClick={() => setPersonIds(personIds.includes(p.id) ? personIds.filter((x) => x !== p.id) : [...personIds, p.id])}>{p.name}</button>)}
            {people.length === 0 && <span className="muted">{t.form.addPersonFirst}</span>}
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>{t.form.save}</button>
          {c && <button type="button" className="link danger" onClick={remove}>{t.custom.remove}</button>}
        </div>
      </form>
    </Sheet>
  );
}

/** A gift one received: what, from whom, for which occasion and in which year. */
export function ReceivedSheet({ seed }: { seed: ReceivedSeed }) {
  const everyone = useApp((s) => s.everyone);
  const today = useApp((s) => s.today);
  const r = seed.item;
  // People with gift tracking, plus anyone who already gave this one.
  const people = everyone.filter((p) => p.giftTracking || r?.personIds.includes(p.id));
  const [personIds, setPersonIds] = useState<number[]>(seed.personIds ?? r?.personIds ?? []);
  const [title, setTitle] = useState(r?.title ?? '');
  const [occasion, setOccasion] = useState<Occasion>(r?.occasion ?? 'christmas');
  const [year, setYear] = useState(String(r?.year ?? today.slice(0, 4)));
  const [note, setNote] = useState(r?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => closeAll(), []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await appStore.getState().saveReceived({ title, personIds, occasion, year: Number(year), note: note || null }, r?.id);
      close();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };
  const remove = () => {
    if (!r || !confirm(t.received.confirm(r.title))) return;
    void appStore.getState().removeReceived(r.id);
    close();
  };

  return (
    <Sheet title={r ? t.received.edit : t.received.new} onClose={close}>
      <form className="form" onSubmit={save}>
        <label><span>{t.received.gift}</span><input className="field" autoFocus={!r} required maxLength={120} placeholder={t.received.giftExample} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <fieldset>
          <legend>{t.received.who} {personIds.length > 1 && <span className="muted">· {t.received.together}</span>}</legend>
          <div className="chips">
            {people.map((p) => <button type="button" key={p.id} className="chip" aria-pressed={personIds.includes(p.id)} onClick={() => setPersonIds(personIds.includes(p.id) ? personIds.filter((x) => x !== p.id) : [...personIds, p.id])}>{p.name}</button>)}
            {people.length === 0 && <span className="muted">{t.form.addPersonFirst}</span>}
          </div>
        </fieldset>
        <div className="form-row">
          <label><span>{t.form.occasion}</span><Select value={occasion} onChange={(v) => setOccasion(v as Occasion)} options={OCCASIONS.map((o) => ({ value: o as string, label: t.received.occasion[o] }))} /></label>
          <label><span>{t.form.year}</span><input className="field" type="number" required min={1950} max={2100} value={year} onChange={(e) => setYear(e.target.value)} /></label>
        </div>
        <label><span>{t.form.note}</span><textarea className="textarea" maxLength={2000} style={{ minHeight: 72 }} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>{t.form.save}</button>
          {r && <button type="button" className="link danger" onClick={remove}>{t.form.remove}</button>}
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
