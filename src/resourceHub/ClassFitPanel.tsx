import { classFacts, classFit, classNames, isChecked, type FitActivity, type FitClass, type FitLine } from './classFit';

/** The fit line's mark: a drawn tick when it fits, an “i” when it doesn't quite. */
export function FitMark({ tone }: { tone: FitLine['tone'] }) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{tone === 'fits' ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>}</svg>;
}

const SHOWN = 6;

/** On an activity's page (board 16 D): each of the teacher's classes and whether the activity fits it,
 *  the class picked first. When only the level is a step off, Adapt for my class can close the gap. */
export function ClassFitPanel({ activity, classes, pickedClassId, canAdapt }: { activity: FitActivity; classes: FitClass[]; pickedClassId?: string; canAdapt: boolean }) {
  const language = classes.filter(c => c.kind !== 'training');
  if (!language.length) return null;
  const picked = language.find(c => c.id === pickedClassId);
  const ordered = picked ? [picked, ...language.filter(c => c !== picked)] : language;
  const rows = ordered.map(c => ({ c, f: classFit(activity, c) }));
  const fitting = rows.filter(r => r.f.fit === 'yes').map(r => r.c.name);
  const near = rows.find(r => r.f.fit === 'near' && r.f.adaptLevel);
  return <section className="rh-fit-panel" aria-labelledby="rh-fit-title">
    <h2 id="rh-fit-title">{fitting.length ? `Fits ${classNames(fitting)}` : 'Your classes'}</h2>
    <ul>{rows.slice(0, SHOWN).map(({ c, f }) => {
      const tone = f.fit === 'yes' ? 'fits' : f.fit;
      return <li key={c.id} className={tone}><FitMark tone={tone} /><span><b>{c.name}</b> · {f.fit === 'yes' ? 'Fits' : f.reason}{classFacts(c) && <small>{classFacts(c)}</small>}</span></li>;
    })}</ul>
    {rows.length > SHOWN && <p>And {rows.length - SHOWN} more {rows.length - SHOWN === 1 ? 'class' : 'classes'}.</p>}
    {near && canAdapt && <p>The level is {near.f.reason === 'Level a little low' ? 'a little low' : 'a little high'} for {near.c.name}. Adapt for my class can make it {near.f.adaptLevel}.</p>}
    {!isChecked(activity.suits) && <p>Suitability not checked yet. An editor hasn’t checked which kinds of class this suits, so the match uses the level only.</p>}
  </section>;
}
