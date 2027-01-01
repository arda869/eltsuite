import { useEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../../components/UiIcon';
import { Window } from '../../components/Window';
import { countOf, coveredBy, coveredByEach, dayOf, daysText, type Holiday, type New } from '../../lib/holidays';
import { between, yearLater, type PublicDay } from '../../lib/publicHolidays';
import type { Session } from '../../lib/sessions';
import { PublicCountry, useCountries } from './PublicCountry';
import type { PublicList } from './publicDays';

const lessons = (n: number) => `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
const week = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long' });
/** “Monday 30 August”, “Tuesday 9 to Thursday 11 March”; with the year when it isn't this one. */
const whenText = (d: PublicDay, year: string) => `${daysText(d)}${d.to.slice(0, 4) !== year && d.from.slice(0, 4) === d.to.slice(0, 4) ? ` ${d.to.slice(0, 4)}` : ''} · ${d.from === d.to ? week(d.from) : `${week(d.from)} to ${week(d.to)}`}`;
const keyOf = (d: PublicDay) => `${d.from} ${d.name}`;
const asNew = (d: PublicDay): New => ({ name: d.name, from: d.from, to: d.to, classes: 'all' });

/** The public holidays of the next twelve months, to add as days without lessons. Nothing is chosen until the teacher chooses it. */
export function PublicHolidays({ pub, list, sessions, onAdd, onBack }: { pub: PublicList; /** The days without lessons there are. */ list: Holiday[]; sessions: Session[]; onAdd: (days: New[]) => Promise<boolean>; onBack: () => void }) {
  const [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false), [tries, setTries] = useState(0), ul = useRef<HTMLUListElement>(null);
  const today = dayOf(Date.now()), at = pub.at || today, all = useCountries(tries), c = all?.countries[pub.country];
  // Opened at a day further on or already over, the list goes as far as that day.
  const from = at < today ? at : today, year = yearLater(today), to = at > year ? at : year;
  const rows = useMemo(() => between(pub.days ?? [], from, to).map((d) => {
    const there = list.find((h) => h.classes === 'all' && h.from <= d.from && h.to >= d.to), over = d.to < today;
    return { d, key: keyOf(d), n: countOf(coveredBy(asNew(d), sessions)), there, over, free: !there && !over };
  }), [pub.days, list, sessions, from, to, today]);
  const free = rows.filter((r) => r.free), chosen = free.filter((r) => picked.includes(r.key)), every = free.length > 0 && chosen.length === free.length;
  const total = coveredByEach(chosen.map((r) => asNew(r.d)), sessions).reduce((n, x) => n + countOf(x.times), 0);
  const days = new Set(chosen.flatMap(({ d }) => { const out: string[] = []; for (let t = Date.parse(d.from); t <= Date.parse(d.to); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10)); return out; })).size;
  // The day it was opened at is in sight, with the keys on it.
  const shown = useRef(false), here = rows.find((r) => r.d.to >= at)?.key;
  useEffect(() => {
    if (shown.current || !pub.days || !ul.current) return;
    shown.current = true;
    if (!rows.some((r) => r.d.from <= at && r.d.to >= at)) return;
    const row = ul.current.querySelector<HTMLElement>('[data-here]');
    row?.scrollIntoView({ block: 'center' });
    row?.querySelector('input')?.focus({ preventScroll: true });
  }, [pub.days, rows, at]);
  const add = async () => { setBusy(true); if (!(await onAdd(chosen.map((r) => asNew(r.d))))) setBusy(false); };
  const again = () => { setTries((n) => n + 1); pub.again(); };
  return (
    <Window title="Add public holidays" steady className="pubh" up={onBack} onClose={pub.close} closeDisabled={busy} onSubmit={() => chosen.length && !busy && void add()}
      actions={<>
        <button type="button" className="btn" onClick={onBack} disabled={busy}>Back</button>
        <button type="submit" className="btn primary" disabled={!chosen.length || busy}>{busy ? 'Saving…' : days ? `Add ${days} ${days === 1 ? 'day' : 'days'} without lessons` : 'Add days without lessons'}</button>
      </>}>
      <div className="pubh-top">
        <PublicCountry country={pub.country} region={pub.region} tries={tries} onChange={(country, region) => { setPicked([]); void pub.save({ country, region }); }} />
        {free.length > 0 && <button type="button" className="btn small-btn" disabled={busy} onClick={() => setPicked(every ? [] : free.map((r) => r.key))}>{every ? 'Choose none' : 'Choose all'}</button>}
      </div>
      {!!c?.gaps && Number(to.slice(0, 4)) >= c.gaps && <p className="hint pubh-note">Some holidays in {c.n} have a new date every year, and a few of those aren’t in this list. Add them under Days without lessons.</p>}
      {!!c?.late && <p className="hint pubh-note">{c.n} announces its exact days off each year. Check them before you add them here.</p>}
      {pub.failed ? <div className="pubh-none" role="alert"><p>We couldn’t load the public holidays. Check your connection and try again. Your calendar is fine.</p><button type="button" className="btn small-btn" onClick={again}>Try again</button></div>
        : !pub.country ? <p className="pubh-none">{all ? 'Choose your country, and its public holidays appear here.' : 'One moment…'}</p>
        : !pub.days ? <p className="pubh-none" role="status">One moment…</p>
        : !rows.length ? <p className="pubh-none">We have no public holidays for these months. Add your own under Days without lessons.</p>
        : <ul className="pubh-list" ref={ul} aria-label="Public holidays in the next twelve months">
          {rows.map(({ d, key, n, there, over, free }) => (
            <li key={key} data-here={key === here ? '' : undefined}>
              <label className={'pubh-row' + (n && free ? ' has-lessons' : '')}>
                {there ? <UiIcon name="check" size={18} /> : <input type="checkbox" checked={free && picked.includes(key)} disabled={!free || busy} onChange={() => setPicked((l) => (l.includes(key) ? l.filter((k) => k !== key) : [...l, key]))} />}
                <span className="pubh-what"><b>{d.name}</b><span className="hint">{whenText(d, today.slice(0, 4))}{d.moves && <span className="pubh-moves">The date may change by a day</span>}</span></span>
                <span className="pubh-n">{there ? (there.from === d.from && there.to === d.to ? 'Added' : `In “${there.name}”`) : over ? 'Over' : n ? lessons(n) : 'No lessons'}</span>
              </label>
            </li>
          ))}
        </ul>}
      <p className="hint pubh-total" role="status">{!chosen.length ? 'Tick the days you don’t teach. Nothing is cancelled until you add them.' : total ? `This cancels ${lessons(total)}. Meetings stay. You can change the days or take them out later.` : `No lessons to come on ${days === 1 ? 'this day' : 'these days'}. ${chosen.length === 1 ? 'The name' : 'The names'} still ${chosen.length === 1 ? 'shows' : 'show'} in your calendar.`}</p>
    </Window>
  );
}
