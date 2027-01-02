import { TimeField } from '../../components/TimeField';
import { useMemo, type ReactNode } from 'react';
import { DateField } from '../../components/DateField';
import { tell } from '../../lib/ask';
import { inWeek, pickDay, seriesOf, slotOf, split, type ClassTimes, type Series, type Slot } from '../../lib/classTimes';
import { useTeacherClasses } from '../../lib/coteach';
import { localDay } from '../../lib/days';
import { defaultVideo, makeTeamsMeeting, useVideoPrefs, videoLabel, warmTeams, type VideoPrefs } from '../../lib/meetings';
import { useTeacherSessions, type Session } from '../../lib/sessions';
import { localZone } from '../../lib/tz';
import { inHolidays, useHolidays } from '../../lib/holidays';
import { clashLine } from './clash';
import { longDay, sameDay } from './dates';
import { DAY_NAMES, DayPicks, LengthSelect, PLACE, WherePick } from './FormParts';

/** When a class meets: the same part in the window that makes a class and in its settings. Only the days show until one is
 *  chosen. `from` and `until` are the first and last day; no first day is from now on. */
export function ClassTimesFields({ value: t, onChange, uid, from, until, setFrom, setUntil, title, hint, classId = 'new', without, days, min }: { /** The first day that can be the first day. */ min?: string; /** What is in the calendar apart from the times being changed. */ without?: (all: Session[]) => Session[]; /** What to say when days without lessons are among them. */ days?: string; /** The class, once it is made: some days without lessons are for some classes only. */ classId?: string; value: ClassTimes; onChange: (t: ClassTimes) => void; uid: string; from: string; until: string; setFrom: (v: string) => void; setUntil: (v: string) => void; title: ReactNode; hint: string }) {
  const on = t.days.length > 0, { classes } = useTeacherClasses(on ? uid : undefined), prefs = useVideoPrefs(on ? uid : undefined);
  const active = useMemo(() => (classes ?? []).filter((c) => c.status === 'active'), [classes]), sessions = useTeacherSessions(on ? uid : undefined, active.map((c) => c.id));
  const holidays = useHolidays(on ? uid : undefined);
  const tz = localZone(), series = on ? seriesOf(t, { from, until, tz }) : [];
  const there = without ? without(sessions) : sessions;
  const clashes = [...new Set(series.flatMap((s) => [clashLine(s, there, classes ?? []), inHolidays(holidays, classId, s, undefined, days)].flatMap((l) => l ?? [])))];
  const set = (p: Partial<ClassTimes>) => onChange({ ...t, ...p });
  const setSlot = (day: number, p: Partial<Slot>) => set({ each: { ...t.each, [day]: { ...slotOf(t, day), ...p } } });
  const video = t.online ? defaultVideo(prefs, uid) : undefined;
  return (
    <div className="clt">
      <div className="field"><span>{title}</span><DayPicks label="Days" days={t.days} onToggle={(d) => onChange(pickDay(t, d))} />{!on && <span className="hint">{hint}</span>}</div>
      {on && <>
        {t.each ? <div className="field clt-each">{inWeek(t.days).map((d) => { const s = slotOf(t, d); return [
          <b key={`${d}b`}>{DAY_NAMES[d]}</b>,
          <TimeField key={`${d}t`} step={300} label={`${DAY_NAMES[d]} starts`} value={s.time} onChange={(time) => setSlot(d, { time })} />,
          <LengthSelect key={`${d}m`} label={`How long on ${DAY_NAMES[d]}`} mins={s.mins} onChange={(mins) => setSlot(d, { mins })} />,
        ]; })}</div> : <div className="clt-slots">
          <label className="field"><span>Starts</span><TimeField label="Starts" step={300} value={t.time} onChange={(time) => set({ time })} /></label>
          <div className="field"><span>How long</span><LengthSelect mins={t.mins} onChange={(mins) => set({ mins })} /></div>
        </div>}
        {t.days.length > 1 && <button type="button" className="btn link small clt-split" onClick={() => onChange(split(t))}>{t.each ? 'The same time every day' : 'Different times'}</button>}
        {clashes.map((c) => <span key={c} className="hint" role="status">{c}</span>)}
        <div className="field"><span>Where</span><WherePick online={t.online} onChange={(online) => set({ online })} />
          {t.online ? <span className="hint">{video ? `On ${videoLabel(video.kind)}, as you chose in Settings.` : 'In the class video room. Learners join from their home page, so you don’t need to send a link.'}</span>
            : <input value={t.place} onChange={(e) => set({ place: e.target.value })} placeholder={PLACE} aria-label="Place" maxLength={120} />}
        </div>
        <div className="clt-slots">
          <div className="field"><span>First day</span><DateField label="First day" value={from || localDay()} min={min} max={until || undefined} onChange={setFrom} /></div>
          <div className="field"><span>Last day (optional)</span><DateField label="Last day" quick="none" empty="No last day" value={until} min={from || localDay()} onChange={setUntil} /></div>
        </div>
        {series[0] && !sameDay(series[0].start, new Date(`${from || localDay()}T00:00`).getTime()) && <span className="hint">The first lesson is on {longDay(series[0].start)}.</span>}
      </>}
    </div>
  );
}

/** What is wrong with the times, in words, or nothing. */
export const timesFault = (t: ClassTimes, from: string, until: string) => (t.days.length && seriesOf(t, { from, until, tz: localZone() }).flatMap((s) => s.repeat.days ?? []).length < t.days.length ? 'The last day comes before the first lesson. Choose a later last day.' : '');

/** The video of each series, as the teacher chose in Settings. A new Teams meeting is made now: Microsoft's window opens
 *  from this press, if it is needed. Nothing: our own room. */
export async function videosFor(series: Series[], prefs: VideoPrefs, uid: string, title: string): Promise<Session['video'][]> {
  const video = defaultVideo(prefs, uid);
  if (video?.kind !== 'teams') return series.map(() => video ?? null);
  try {
    await warmTeams();
    const out: Session['video'][] = [];
    for (const s of series) out.push({ kind: 'teams', url: await makeTeamsMeeting({ title, ...s, weeks: 1 }), by: uid });
    return out;
  } catch (e) {
    void tell(`${e instanceof Error ? e.message : 'We couldn’t make the Teams meeting.'} The class uses the ELT Suite video room for now.`);
    return series.map(() => null);
  }
}
