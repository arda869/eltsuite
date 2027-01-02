import { TimeField } from '../../components/TimeField';
import { MultiSelect, Select } from '../../components/Select';
import { ClassSelect } from '../../components/ClassPick';
import { useState, type CSSProperties } from 'react';
import { theme } from '../../lib/themes';
import { addSession, useZones, type Session, type SessionKind } from '../../lib/sessions';
import { cityOf, clockIn, localZone, sameClock } from '../../lib/tz';
import { defaultVideo, makeTeamsMeeting, videoLabel, warmTeams, type VideoPrefs } from '../../lib/meetings';
import { UiIcon } from '../../components/UiIcon';
import { usePhone } from '../../lib/useMedia';
import { tell } from '../../lib/ask';
import type { ClassDoc } from '../../lib/classes';
import { atMinutes, clock, clockRange, lengthText, longDay, MINS, startOfDay } from './dates';
import type { GridEv } from './TimeGrid';

type Person = { key: string; name: string };

// The same moment on other clocks: the session's own zone, and each colleague's.
export function otherClocks(t: number, people: { name: string; tz?: string }[], own?: string) {
  const here = localZone();
  const out: string[] = [];
  if (own && !sameClock(own, here, t)) out.push(`${clockIn(t, own)} in ${cityOf(own)}`);
  for (const p of people) if (p.tz && !sameClock(p.tz, here, t)) out.push(`${clockIn(t, p.tz)} for ${p.name}, ${cityOf(p.tz)}`);
  return [...new Set(out)];
}

// Quick add: the title, the time you dragged, a class or a meeting. More options opens the full form.
export function QuickCreate({ start: from, end: till, classes, colleagues, lastClass, me, prefs, onlineFor, clash, onDone, onMore, onTitle, onTime }: { /** The time was typed here. */ onTime?: (start: number, end: number) => void; onlineFor: (classId: string) => boolean; clash: (start: number, mins: number, classId?: string) => string | undefined; start: number; end: number; classes: ClassDoc[]; colleagues: Person[]; lastClass: string | null; me: { uid: string; name: string }; prefs: VideoPrefs; onDone: (title: string, added: Session) => void; onMore: (init: Partial<Session>) => void; onTitle?: (t: string) => void }) {
  // A press gives the hour; the exact time is chosen here.
  const [time, setTime] = useState<{ start: number; mins: number } | null>(null), start = time?.start ?? from, end = start + (time?.mins ?? Math.round((till - from) / 60000)) * 60000;
  const [kind, setKind] = useState<SessionKind>(classes.length ? 'class' : 'meeting');
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState(lastClass && classes.some((c) => c.id === lastClass) ? lastClass : classes[0]?.id ?? '');
  const [who, setWho] = useState<string[]>([]);
  // Where it was last time, until the teacher says otherwise.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const online = chosen ?? (kind === 'meeting' || onlineFor(classId));
  const [busy, setBusy] = useState(false);
  const zones = useZones(kind === 'meeting' ? who : []);
  const theirs = kind === 'meeting' ? otherClocks(start, who.map((k) => ({ name: colleagues.find((p) => p.key === k)?.name ?? 'a colleague', tz: zones[k] }))) : [];
  const mins = Math.round((end - start) / 60000), clashes = clash(start, mins, kind === 'class' ? classId : undefined);
  const set = (from: number, mins: number) => { setTime({ start: from, mins }); onTime?.(from, from + mins * 60000); };
  const c = classes.find((x) => x.id === classId);
  const name = title.trim() || (kind === 'class' ? c?.name ?? '' : 'Meeting');
  const ok = kind === 'meeting' || !!c;
  const video = online ? defaultVideo(prefs, me.uid) : null;
  const init = (): Partial<Session> => ({ kind, title: title.trim(), start, mins, weeks: 1, online, video: video ?? null, classId: kind === 'class' ? classId || null : null, attendees: kind === 'meeting' ? who : [] });
  const save = async () => {
    if (!ok || busy) return;
    // Teams by default: Microsoft's window may open from this click.
    const teams = video?.kind === 'teams' ? warmTeams() : null;
    setBusy(true);
    let v: Session['video'] = video ?? null;
    if (teams) {
      try {
        await teams;
        v = { kind: 'teams', url: await makeTeamsMeeting({ title: name, start, mins, weeks: 1 }), by: me.uid };
      } catch (e) {
        v = null;
        void tell(`${e instanceof Error ? e.message : 'We couldn’t make the Teams meeting.'} The session uses the ELT Suite video room for now.`);
      }
    }
    try {
      const added: Omit<Session, 'id'> = { owner: me.uid, ownerName: me.name, kind, title: name, start, mins, weeks: 1, online, video: v, classId: kind === 'class' ? classId : null, itemId: null, attendees: kind === 'meeting' ? who : [], names: Object.fromEntries(colleagues.filter((p) => who.includes(p.key)).map((p) => [p.key, p.name])), live: null };
      onDone(name, { ...added, id: await addSession(added) });
    } catch (e) {
      console.error(e);
      setBusy(false);
      void tell('We couldn’t add the session. Check your connection and try again.');
    }
  };
  return (
    <form className="ttb-quick" onSubmit={(e) => (e.preventDefault(), void save())}>
      <input className="ttb-quick-title" data-autofocus value={title} onChange={(e) => (setTitle(e.target.value), onTitle?.(e.target.value))} placeholder={kind === 'class' ? (c ? `${c.name}, or a title` : 'Add a title') : 'Add a title'} aria-label="Title" maxLength={90} />
      <span className="seg ttb-quick-seg" role="radiogroup" aria-label="What">
        {(
          [
            ['class', 'A class'],
            ['meeting', 'A meeting'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {l}
          </button>
        ))}
      </span>
      <div className="ttb-quick-when">
        <UiIcon name="timer" size={16} />
        <span>
          {longDay(start)}
          <br />
          <span className="ttb-quick-times">
            <TimeField label="Starts" step={300} value={clock(start).padStart(5, '0')} onChange={(v) => { const [h, m] = v.split(':').map(Number); if (v) set(atMinutes(startOfDay(start), h * 60 + m), mins); }} />
            <Select label="How long" value={String(mins)} options={[...new Set([...MINS, mins])].sort((a, b) => a - b).map((m) => ({ v: String(m), label: lengthText(m) }))} onChange={(v) => set(start, Number(v))} />
          </span>
          {theirs.length > 0 && (
            <>
              <br />
              <span className="hint">{theirs.join(' · ')}</span>
            </>
          )}
          {clashes && <><br /><span className="hint" role="status">{clashes}</span></>}
        </span>
      </div>
      {kind === 'class' ? (
        classes.length ? (
          <div className="ttb-quick-row" style={{ ['--ev' as string]: theme(c?.themeColor).accent } as CSSProperties}>
            <i className="ttb-dot" aria-hidden="true" />
            <ClassSelect value={classId} classes={classes} onChange={setClassId} />
          </div>
        ) : (
          <span className="hint">You don’t have any classes yet. Add one first, or make this a meeting.</span>
        )
      ) : (
        <div className="ttb-quick-row">
          <UiIcon name="person" size={16} />
          <MultiSelect label="Who" value={who} options={colleagues.map((p) => ({ v: p.key, label: p.name }))} onChange={setWho} none={colleagues.length ? 'Invite colleagues' : 'No colleagues yet'} foot="" />
        </div>
      )}
      <div className="ttb-quick-row">
        <UiIcon name={online ? 'video' : 'classes'} size={16} />
        <span className="ttb-quick-where">
          <span className="seg ttb-quick-seg" role="radiogroup" aria-label="Where">
            {([['Online', true], ['In person', false]] as const).map(([l, v]) => (
              <button key={l} type="button" role="radio" aria-checked={online === v} className={online === v ? 'on' : ''} onClick={() => setChosen(v)}>
                {l}
              </button>
            ))}
          </span>
          {video && <span className="hint">{videoLabel(video.kind)}</span>}
        </span>
      </div>
      <div className="ttb-quick-foot">
        <button type="button" className="btn link small" onClick={() => onMore(init())}>
          More options
        </button>
        <button type="submit" className="btn primary" disabled={!ok || busy}>
          {busy ? 'Adding…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

// "3 more" in the month: that day's sessions.
export function MoreList({ day, list, onPick }: { day: number; list: GridEv[]; onPick: (ev: GridEv, at: DOMRect) => void }) {
  return (
    <div className="ttb-morelist" data-hold>
      {!usePhone() && <b className="ttb-morelist-d">{longDay(day)}</b>}
      {list.map((ev) => (
        <button key={ev.key} type="button" data-occ={ev.key} className={'ttb-chip' + (ev.off ? ' off' : '')} style={{ ['--ev' as string]: ev.color } as CSSProperties} onClick={(e) => onPick(ev, e.currentTarget.getBoundingClientRect())}>
          <i aria-hidden="true" />
          <span className="ttb-chip-t">{clockRange(ev.o.start, ev.o.end)}</span>
          <b>{ev.title}</b>
        </button>
      ))}
    </div>
  );
}
