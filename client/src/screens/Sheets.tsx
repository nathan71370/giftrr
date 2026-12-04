import { useCallback, useState } from 'react';
import { RatingInput } from '../components/RatingInput.tsx';
import { Pop, Sheet } from '../components/Sheet.tsx';
import { MONTHS, OCCASION_LABEL, parsePrice } from '../labels.ts';
import { go } from '../nav.ts';
import { appStore, closeAll, uiStore, useApp, type GiftSeed } from '../state.ts';
import { defaultWhen, yearFor } from '../giftForm.ts';
import { isGiven, OCCASIONS, type Gift, type Occasion } from '../types.ts';

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'L’enregistrement a échoué. Réessaie.');

/** Formulaire d'un cadeau : une idée ou un achat, pour une ou plusieurs personnes. */
export function GiftSheet({ seed }: { seed: GiftSeed }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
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
  const [price, setPrice] = useState(g?.price !== null && g?.price !== undefined ? String(g.price).replace('.', ',') : '');
  const [place, setPlace] = useState(g?.place ?? '');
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
    date: occasion === 'treat' ? date : null, price: null, place: null, note: null, rating,
  };
  const given = isGiven(draft, people, today);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = parsePrice(price);
    if (p === undefined) { setError('Le prix doit être un montant en euros, par exemple 12,50.'); return; }
    setBusy(true); setError(null);
    try {
      await appStore.getState().saveGift({
        title, personIds, status, occasion: draft.occasion, year: draft.year, date: draft.date,
        price: p, place: place || null, note: note || null, ...(given ? { rating } : {}),
      }, g?.id);
      close();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };
  const remove = () => {
    if (!g || !confirm(`Supprimer « ${g.title} » ?`)) return;
    void appStore.getState().removeGift(g.id);
    close();
  };

  return (
    <Sheet title={g ? 'Modifier le cadeau' : status === 'idea' ? 'Nouvelle idée' : 'Nouveau cadeau'} onClose={close}>
      <form className="form" onSubmit={save}>
        <label><span>Cadeau</span><input className="field" autoFocus={!g} required maxLength={120} placeholder="Sac en cuir, week-end à Annecy…" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <fieldset>
          <legend>Pour qui {personIds.length > 1 && <span className="muted">· cadeau commun</span>}</legend>
          <div className="chips">
            {people.map((p) => <button type="button" key={p.id} className="chip" aria-pressed={personIds.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</button>)}
            {people.length === 0 && <span className="muted">Ajoute d’abord une personne.</span>}
          </div>
        </fieldset>
        <div className="seg" role="group" aria-label="État">
          <button type="button" aria-pressed={status === 'idea'} onClick={() => pickStatus('idea')}>Idée</button>
          <button type="button" aria-pressed={status === 'bought'} onClick={() => pickStatus('bought')}>Acheté</button>
        </div>
        <div className="form-row">
          <label className="select"><span>Occasion</span>
            <select value={occasion} onChange={(e) => pickOccasion(e.target.value as Occasion | '')}>
              {status === 'idea' && <option value="">Pas encore décidé</option>}
              {OCCASIONS.map((o) => <option key={o} value={o}>{OCCASION_LABEL[o]}</option>)}
            </select>
          </label>
          {occasion === 'treat' && <label><span>Date</span><input className="field" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>}
          {(occasion === 'birthday' || occasion === 'christmas') && <label><span>Année</span><input className="field" type="number" required min={2000} max={2100} value={year} onChange={(e) => { setYear(e.target.value); setYearChosen(true); }} /></label>}
        </div>
        <div className="form-row">
          <label><span>Prix</span><input className="field" inputMode="decimal" placeholder="45 €" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          <label><span>Où</span><input className="field" maxLength={300} placeholder="magasin ou lien" value={place} onChange={(e) => setPlace(e.target.value)} /></label>
        </div>
        <label><span>Remarque</span><textarea className="textarea" maxLength={2000} style={{ minHeight: 72 }} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {given && <fieldset><legend>Alors, ça a plu ?</legend><RatingInput value={rating} onChange={setRating} /></fieldset>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>Enregistrer</button>
          {g && <button type="button" className="link danger" onClick={remove}>Supprimer</button>}
        </div>
      </form>
    </Sheet>
  );
}

/** Fiche d'une personne : prénom, anniversaire, goûts. */
export function PersonSheet({ id }: { id: number | 'new' }) {
  const people = useApp((s) => s.people);
  const p = id === 'new' ? undefined : people.find((x) => x.id === id);
  const [name, setName] = useState(p?.name ?? '');
  const [day, setDay] = useState(p?.birthDay ? String(p.birthDay) : '');
  const [month, setMonth] = useState(p?.birthMonth ? String(p.birthMonth) : '');
  const [year, setYear] = useState(p?.birthYear ? String(p.birthYear) : '');
  const [relation, setRelation] = useState(p?.relation ?? '');
  const [tastes, setTastes] = useState(p?.tastes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => closeAll(), []);
  const num = (s: string) => (s.trim() === '' ? null : Number(s));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const saved = await appStore.getState().savePerson({ name, birthDay: num(day), birthMonth: num(month), birthYear: num(year), relation: relation || null, tastes: tastes || null }, p?.id);
      close();
      if (!p) go(`#/personne/${saved.id}`);
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };
  const remove = () => {
    if (!p || !confirm(`Retirer ${p.name} et tous ses cadeaux ? Les cadeaux communs restent chez les autres.`)) return;
    void appStore.getState().removePerson(p.id);
    close();
    go('#/personnes');
  };

  return (
    <Sheet title={p ? `Modifier ${p.name}` : 'Nouvelle personne'} onClose={close}>
      <form className="form" onSubmit={save}>
        <div className="form-row">
          <label><span>Prénom</span><input className="field" autoFocus={!p} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label><span>Lien</span><input className="field" maxLength={60} placeholder="compagne, maman, neveu…" value={relation} onChange={(e) => setRelation(e.target.value)} /></label>
        </div>
        <fieldset>
          <legend>Anniversaire</legend>
          <div className="form-row3">
            <input className="field" type="number" min={1} max={31} placeholder="Jour" aria-label="Jour de naissance" value={day} onChange={(e) => setDay(e.target.value)} />
            <span className="select"><select aria-label="Mois de naissance" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">Mois</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select></span>
            <input className="field" type="number" min={1900} max={2100} placeholder="Année (facultatif)" aria-label="Année de naissance" value={year} onChange={(e) => setYear(e.target.value)} />
          </div>
        </fieldset>
        <label><span>Ses goûts</span><textarea className="textarea" maxLength={2000} placeholder="Ce qu’elle ou il aime, ses tailles, ce qu’il ne faut surtout pas offrir…" value={tastes} onChange={(e) => setTastes(e.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>Enregistrer</button>
          {p && <button type="button" className="link danger" onClick={remove}>Retirer de la liste</button>}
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
      <p className="muted">Alors, ça a plu ?</p>
      <RatingInput value={gift.rating} onChange={(v) => void appStore.getState().rate(id, v)} />
      <div><button type="button" className="btn" onClick={close}>C’est noté</button></div>
    </Pop>
  );
}
