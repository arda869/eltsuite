import { usePhone } from '../../lib/useMedia';
import { Chevron } from '../../components/Chevron';
import { DateField } from '../../components/DateField';
import { ClassSelect } from '../../components/ClassPick';
import { notice } from '../../schwa/store';
import { Window } from '../../components/Window';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addSession, changeFrom, replaceOccurrence, saveSession, useZones, zoneOf, type Cut, type Guest, type Session, type Undo } from '../../lib/sessions';
import { editSeries, followDay } from '../../lib/series';
import { nthOf, repeatOf, repeatText, timeAt, type Freq, type Repeat } from '../../lib/repeat';
import { callLinkUrl, guestLink } from '../../lib/calls';
import { currentOrg } from '../../lib/admin';
import { hasVideoRoom, modeOfItem } from '../../lib/lessonMode';
import { notSent, reserveCode, saveInvites, useSessionInvites } from '../../lib/visitors';
import { NotesEditor } from '../../editor/NotesEditor';
import { notesText } from '../../../functions/notifications/rich-text.js';
import { LinkRow } from './LinkRow';
import { allZones, cityOf, clockIn, fromFields, localZone, sameClock, toFields, zoneLabel } from '../../lib/tz';
import { Select, MultiSelect } from '../../components/Select';
import { useDirectory } from '../../lib/directory';
import { closeUnlessTyped, tell } from '../../lib/ask';
import type { ClassDoc, Item } from '../../lib/classes';
import { clock, lengthText, MINS, niceStart, shortDay } from './dates';
import { cleanUrl, defaultVideo, looksZoom, makeTeamsMeeting, prepareMicrosoft, saveVideoPrefs, useVideoPrefs, VIDEO_KINDS, warmTeams, type VideoKind } from '../../lib/meetings';
import { useGcalSetting } from '../../lib/gcal';
import { useMove, type Scope } from './Pop';

// The full form, for everything: a class or a meeting, the lesson, when and in which time zone,
// how often, where. The day and time are on the session's own clock.

const wallText = (hm: string) => {
  const [h, m] = hm.split(':').map(Number);
  return new Date(Date.UTC(2020, 0, 1, h || 0, m || 0)).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
};

// A repeating session being changed, opened on one of its times: that one on its own, that one and the ones after (cut), or all.
export type Changing = { s: Session; week: number; start: number; which: Scope; cut?: Cut };
// onlineFor: for a new one, whether a class meets online. It follows the class until the teacher chooses.
// clash: what else is in the calendar at that time, in words.
// startFor: for a new one with no time chosen, the time to offer for a class. It follows the class until the teacher sets one.
export function SessionDialog({ init, of, startFor, onlineFor, clash, classes, items, me, onClose, onSaved }: { init: Partial<Session>; of?: Changing; startFor?: (classId: string) => number; onlineFor?: (classId: string) => boolean; clash?: (at: Pick<Session, 'start' | 'mins' | 'repeat' | 'tz'>, classId?: string | null) => string | undefined; classes: ClassDoc[]; items: Record<string, Pick<Item, 'id' | 'title' | 'type' | 'mode'>[]>; me: { uid: string; name: string }; onClose: () => void; onSaved?: (title: string, start: number, session: Session, undo?: Undo) => void }) {
  const mv = useMove();
  const dir = useDirectory();
  const colleagues = dir?.groups.find((g) => g.id === 'colleagues')?.people ?? [];
  const first = init.start ?? niceStart(Date.now());
  const [s, setS] = useState<Partial<Session>>({ kind: 'class', mins: 60, weeks: 1, online: true, ...init });
  const [tz, setTz] = useState(init.tz ? zoneOf(init) : localZone());
  const [date, setDate] = useState(toFields(first, tz).date);
  const [time, setTime] = useState(toFields(first, tz).time);
  const zones = useMemo(() => allZones().map((z) => ({ v: z, label: zoneLabel(z, first) })), [first]);
  const others = useZones(s.kind === 'meeting' ? s.attendees ?? [] : []);
  const [rep, setRepNow] = useState<Repeat | null>(() => repeatOf(init));
  // A weekly session follows the day chosen last: a new date moves that day of the rule, a day pressed in it wins over that.
  const [week, setWeek] = useState({ days: rep?.days, date });
  const setRep = (r: Repeat | null) => (setRepNow(r), setWeek({ days: r?.days, date }));
  const pickDate = (v: string) => {
    setDate(v);
    if (v && rep?.freq === 'week' && week.days?.length) setRepNow({ ...rep, days: followDay(week.days, week.date, v) });
  };
  // On a phone: what is asked for most first, the rest a tap away.
  const phone = usePhone(), [rest, setRest] = useState(!!init.notes || (!!init.tz && !sameClock(init.tz, localZone(), init.start ?? Date.now())));
  const [timed, setTimed] = useState(false); // the day or time was set by the teacher
  const [placed, setPlaced] = useState(!onlineFor || (init.kind === 'class' && !!init.classId && init.online !== onlineFor(init.classId))); // where was chosen by the teacher
  const pickWhere = (online: boolean) => (setPlaced(true), set({ online }));
  const whereFor = (id?: string | null) => (!placed && id ? { online: onlineFor!(id) } : {});
  const pickClass = (v: string) => {
    set({ classId: v, itemId: null, ...whereFor(v) });
    if (timed || !startFor) return;
    const now = toFields(startFor(v), tz);
    pickDate(now.date);
    setTime(now.time);
  };
  const [guests, setGuests] = useState<Guest[]>(init.guests ?? []);
  // Who can join a class's video: the class, or anyone with the link. Read from the server, as the class's learners can read
  // the session. One time of a series starts with what the series has, and gets a link of its own.
  const saved = useSessionInvites(init.id ?? of?.s.id);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [read, setRead] = useState(false);
  useEffect(() => {
    if (!saved || read) return;
    setRead(true);
    setOpen(saved.open);
    if (!of || of.which === 'all') setCode(saved.code);
    if (saved.guests.length) setGuests(saved.guests);
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const org = currentOrg(), shut = org?.outside === 'org' ? org.name || 'Your organisation' : '';
  // Ready before the session is saved, so the link can be copied from here. It opens nothing until then.
  useEffect(() => {
    if (open && !code && read) void reserveCode().then(setCode, () => {});
  }, [open, code, read]);
  const [showNotes, setShowNotes] = useState(init.showNotes ?? !!(init.guests?.length && init.notes));
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Session>) => setS((x) => ({ ...x, ...p }));
  // Closing by mistake never throws away what was filled in. The kind of video set in Settings comes in later, so
  // a video counts only when the teacher chose it here.
  const filled = JSON.stringify([s, tz, date, time, rep, guests.map((g) => g.email), open, showNotes]);
  const [opened, setOpened] = useState(filled);
  const settled = useRef(false);
  useEffect(() => { if (read && !settled.current) (settled.current = true, setOpened(filled)); }, [read]); // eslint-disable-line react-hooks/exhaustive-deps
  const [videoTouched, setVideoTouched] = useState(false);
  const close = () => void closeUnlessTyped(filled !== opened || videoTouched, onClose);
  // The video: ELT Suite's own room, or Meet, Teams, Zoom or another link.
  const prefs = useVideoPrefs(me.uid);
  const google = useGcalSetting(me.uid);
  const [vk, setVk] = useState<VideoKind>(init.video?.kind ?? 'eltsuite');
  const [vurl, setVurl] = useState(init.video?.url ?? '');
  const [picked, setPicked] = useState(!!init.id || !!of || !!init.video);
  useEffect(() => {
    if (picked || !prefs.kind) return;
    const d = defaultVideo(prefs, me.uid);
    setVk(prefs.kind);
    setVurl(d?.url ?? (prefs.kind === 'zoom' ? prefs.zoom ?? '' : prefs.kind === 'link' ? prefs.link ?? '' : ''));
  }, [prefs, picked, me.uid]);
  useEffect(() => void (vk === 'teams' && prepareMicrosoft()), [vk]);
  const pickVideo = (k: VideoKind) => {
    setPicked(true);
    setVideoTouched(true);
    setVk(k);
    setVurl(k === init.video?.kind ? init.video?.url ?? '' : k === 'zoom' ? prefs.zoom ?? '' : k === 'link' ? prefs.link ?? '' : '');
  };
  const needsUrl = s.online && (vk === 'zoom' || vk === 'link');
  const goodUrl = !needsUrl || !!cleanUrl(vurl);
  const c = classes.find((x) => x.id === s.classId);
  const lessons = (items[s.classId ?? ''] ?? []).filter((i) => i.type === 'lesson');
  const title = s.title?.trim() || (s.kind === 'class' ? (!rep && lessons.find((l) => l.id === s.itemId)?.title) || c?.name || '' : '');
  const ok = !!title && !!date && !!time && (s.kind === 'meeting' || !!c) && goodUrl;
  const mins = s.mins ?? 60;
  const lesson = lessons.find((l) => l.id === s.itemId);
  // Our own room, and only for an online lesson: a visitor could join nothing else.
  const room = s.kind === 'class' && !!s.online && vk === 'eltsuite' && (!!rep || !lesson || hasVideoRoom(modeOfItem(lesson)));
  const byLink = room && open && !shut;
  const invites = s.kind === 'meeting' || (!shut && (byLink || (!!s.online && vk !== 'eltsuite')));
  const outside = byLink || (invites && guests.length > 0);
  const changing = !!s.id || !!of;
  const lengths = [...new Set([...MINS, mins])].sort((a, b) => a - b);
  const at = date && time ? fromFields(date, time, tz) : NaN;
  const clashes = clash && Number.isFinite(at) ? clash({ start: at, mins, repeat: rep, tz }, s.kind === 'class' ? s.classId : null) : undefined;
  const here = localZone();
  const away = !sameClock(tz, here, at || Date.now());
  const theirs = Number.isFinite(at)
    ? (s.attendees ?? [])
        .filter((a) => others[a] && !sameClock(others[a], here, at))
        .map((a) => `${clockIn(at, others[a])} for ${colleagues.find((p) => p.key === a)?.name ?? s.names?.[a] ?? 'a colleague'}, ${cityOf(others[a])}`)
    : [];
  const save = async () => {
    // A new Teams meeting: Microsoft's window opens from this click, if it is needed.
    const teams = s.online && vk === 'teams' && !(init.video?.kind === 'teams' && init.video.url) ? warmTeams() : null;
    setBusy(true);
    const picked0 = fromFields(date, time, tz);
    const all = of && of.which !== 'one' ? editSeries(of.cut?.after ?? of.s, of.start, picked0, rep, tz) : null;
    // The first time by its rule. For a series already going, where it is now is the time that was opened.
    const start = all?.start ?? (rep ? timeAt({ start: picked0, repeat: rep }, tz, 0) ?? picked0 : picked0);
    let video: Session['video'] = null;
    if (s.online && vk !== 'eltsuite') {
      if (vk === 'zoom' || vk === 'link') video = { kind: vk, url: cleanUrl(vurl), by: me.uid };
      else if (vk === init.video?.kind && init.video?.url) video = init.video;
      else video = { kind: vk, by: me.uid };
    }
    if (teams && video) {
      try {
        await teams;
        video = { kind: 'teams', url: await makeTeamsMeeting({ title, start, mins: s.mins ?? 60, weeks: 1, repeat: rep, tz }), by: me.uid };
      } catch (e) {
        setBusy(false);
        return void tell(e instanceof Error ? e.message : 'We couldn’t make the Teams meeting.');
      }
    }
    const meet = s.kind === 'meeting';
    const kept = meet ? guests : [];
    // A session of its own: whoever isn't invited to it was never told about it.
    const gone = of && of.which !== 'all' ? [] : [...(init.gone ?? []), ...(init.guests ?? []).filter((g) => g.sent && !kept.some((k) => k.email === g.email))];
    const base = { ...s, showNotes: outside && showNotes, video, tz, title, start, weeks: 1, repeat: rep, skip: all?.skip ?? [], off: all?.off, guests: kept, gone, hasGuests: kept.length > 0 || gone.length > 0, classId: s.kind === 'class' ? s.classId : null, itemId: s.kind === 'class' ? s.itemId ?? null : null, attendees: s.kind === 'meeting' ? s.attendees ?? [] : [], names: Object.fromEntries((s.attendees ?? []).flatMap((a) => { const name = colleagues.find((p) => p.key === a)?.name ?? s.names?.[a]; return name ? [[a, name]] : []; })) };
    try {
      let id = s.id;
      let undo: Undo | undefined;
      if (of?.which === 'one') ({ id, undo } = await replaceOccurrence(of.s, of.week, { ...base, live: null } as Omit<Session, 'id'>));
      else if (of?.cut) ({ id, undo } = await changeFrom(of.s, of.cut, { ...base, live: null } as Omit<Session, 'id'>));
      else if (id) undo = await saveSession(base as Session, true);
      else id = await addSession({ ...base, owner: me.uid, ownerName: me.name, live: null } as Omit<Session, 'id'>);
      // Guests join an ELT Suite room with the meeting's guest link, made once.
      if (kept.length && s.online && vk === 'eltsuite' && !init.guest) await guestLink({ id, title, guest: init.guest, live: init.live ?? null }, me.name).catch(() => '');
      // The invitations go at once. The session is saved whatever happens to them.
      const asked = meet ? kept.length > 0 || gone.length > 0 : byLink || (invites && guests.length > 0) || !!saved?.open || !!saved?.guests.length;
      if (asked) await saveInvites(meet ? { id } : { id, open: byLink, guests: invites ? guests.map((g) => g.email) : [], code: byLink ? code : null }).then((x) => { const why = notSent(x); if (why) void tell(why); }, (e: { code?: string; message?: string }) => {
        console.error(e);
        void tell(/permission|argument|precondition|not-found/.test(e.code ?? '') && e.message ? e.message : 'The session is in your calendar, but we couldn’t save who can join. Open the session and save it again.');
      });
      if (base.classId) notice(['session-made', { cls: base.classId, start, repeats: !!rep }], { item: id });
      onSaved?.(title, all ? picked0 : start, { ...base, id } as Session, undo);
      onClose();
    } catch (e) {
      console.error(e);
      void tell('We couldn’t save it. Try again.');
      setBusy(false);
    }
  };
  return (
    <Window steady title={changing ? 'Change the session' : 'Add to Calendar'} label={changing ? 'Change the session' : 'A new session'} size="sm" className="ttb-dialog" onClose={close} closeDisabled={busy} onSubmit={() => ok && void save()} onHeadPointerDown={mv.onPointerDown} box={{ style: mv.style }}
      actions={<>
        <button type="button" className="btn" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!ok || busy}>
            {busy ? (changing ? 'One moment…' : 'Adding…') : changing ? 'Save' : 'Add'}
          </button>
      </>}
    >
      <span className="seg" role="radiogroup" aria-label="What">
          {(
            [
              ['class', 'A class'],
              ['meeting', 'A meeting'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={s.kind === k} className={s.kind === k ? 'on' : ''} onClick={() => set({ kind: k, online: k === 'meeting' ? true : s.online, ...(k === 'class' ? whereFor(s.classId) : {}) })}>
              {l}
            </button>
          ))}
        </span>
        {s.kind === 'class' ? (
          <div className="ttb-two">
            <div className="field">
              <span>Class</span>
              <ClassSelect value={s.classId ?? ''} classes={classes} onChange={pickClass} />
            </div>
            <div className="field">
              <span>Lesson to teach</span>
              <Select label="Lesson" value={s.itemId ?? ''} options={[{ v: '', label: 'Choose later' }, ...lessons.map((l) => ({ v: l.id, label: l.title }))]} onChange={(v) => set({ itemId: v || null })} />
            </div>
            <span className="hint ttb-span">{rep ? 'This lesson is for the first time only. Choose the others in the calendar as you plan them.' : `Learners see when the class is. If you choose a lesson, they see its name too, unless the lesson is hidden.${phone ? '' : ' Start teaching then opens the lesson live.'}`}</span>
          </div>
        ) : (
          <div className="field">
            <span>Who</span>
            <MultiSelect label="Colleagues" value={s.attendees ?? []} options={colleagues.map((p) => ({ v: p.key, label: p.name }))} onChange={(v) => set({ attendees: v })} none="Nobody yet" foot="" />
            <span className="hint">They see the meeting in their calendar and get a call when it starts.</span>
            <GuestsField guests={guests} onChange={setGuests} />
          </div>
        )}
        <label className="field">
          <span>Title{s.kind === 'class' ? ' (optional)' : ''}</span>
          <input value={s.title ?? ''} onChange={(e) => set({ title: e.target.value })} placeholder={s.kind === 'class' ? title || 'The lesson or class name' : 'For example: Team planning'} maxLength={90} autoFocus={!phone} />
        </label>
        <div className="ttb-when">
          <label className="field">
            <span>Day</span>
            <DateField label="Day" value={date} onChange={(d) => (setTimed(true), pickDate(d))} required />
          </label>
          <label className="field">
            <span>Starts</span>
            <input type="time" step={300} value={time} onChange={(e) => (setTimed(true), setTime(e.target.value))} required />
          </label>
          <div className="field">
            <span>How long</span>
            <Select label="How long" value={String(mins)} options={lengths.map((m) => ({ v: String(m), label: lengthText(m) }))} onChange={(v) => set({ mins: Number(v) })} />
          </div>
        </div>
        {clashes && <span className="hint" role="status">{clashes}</span>}
        {of?.cut && <span className="hint">The sessions before {shortDay(of.start)} stay as they are.</span>}
        {of?.which === 'one' ? <span className="hint">Only this session changes.</span> : <RepeatField rep={rep} onChange={setRep} date={date} time={time} tz={tz} />}
        {(!phone || rest) && <div className="field ttb-tzf">
          <span>Time zone</span>
          <Select label="Time zone" value={tz} options={zones} onChange={setTz} search />
          {Number.isFinite(at) && (away || theirs.length > 0) && (
            <span className="hint ttb-yours">
              {[away ? `${shortDay(at)}, ${clock(at)} your time` : '', ...theirs].filter(Boolean).join(' · ')}
            </span>
          )}
          {rep && <span className="hint">The session is always at {wallText(time)} on this clock, even when the clocks change.</span>}
        </div>}
        <div className="field">
          <span>Where</span>
          <span className="seg small-seg" role="radiogroup" aria-label="Where">
            <button type="button" role="radio" aria-checked={!!s.online} className={s.online ? 'on' : ''} onClick={() => pickWhere(true)}>
              Online
            </button>
            <button type="button" role="radio" aria-checked={!s.online} className={!s.online ? 'on' : ''} onClick={() => pickWhere(false)}>
              In person
            </button>
          </span>
          {s.online ? (
            <div className="ttb-video">
              <Select label="Video" value={vk} options={VIDEO_KINDS.map((v) => ({ v: v.k, label: v.label }))} onChange={pickVideo} />
              {vk === 'eltsuite' && !byLink && <span className="hint">{s.kind === 'class' ? (c?.video?.url ? 'In the class video room. Learners join from their home page, so you don’t need to send a link.' : 'In the class video room, which will be ready within a few minutes.') : guests.length ? 'A video room opens when the meeting starts. Guests can join with a link and don’t need an account.' : 'A video room opens when the meeting starts. You don’t need to send a link.'}</span>}
              {room && (
                <div className="ttb-who">
                  <span className="ttb-guests-l">Who can join the video</span>
                  <span className="seg small-seg" role="radiogroup" aria-label="Who can join the video">
                    <button type="button" role="radio" aria-checked={!byLink} className={byLink ? '' : 'on'} onClick={() => setOpen(false)}>Your class</button>
                    <button type="button" role="radio" aria-checked={byLink} className={byLink ? 'on' : ''} disabled={!!shut} onClick={() => setOpen(true)}>Anyone with the link</button>
                  </span>
                  {shut && <span className="hint">{shut} only allows its own teachers and learners to join.</span>}
                  {byLink && <><LinkRow url={code ? callLinkUrl(code) : ''} /><span className="hint">Visitors type their name, and wait until you let them in. They join the video only. Learners join as usual.</span></>}
                  {!byLink && !shut && saved?.open && <span className="hint">When you save, the link stops working.{saved.guests.length ? ' The people you invited get an email to tell them.' : ''}</span>}
                </div>
              )}
              {s.kind === 'class' && invites && <GuestsField label="Invite by email" hint="Each person gets an email with the link and a calendar invitation. If you change or cancel the class, they get an update." guests={guests} onChange={setGuests} />}
              {vk === 'meet' && <span className="hint">{init.video?.kind === 'meet' && init.video.url ? `Google Meet: ${init.video.url.replace('https://', '')}` : google?.on ? 'When you save, a Google Meet link is made in your Google Calendar. Learners see it on their home page.' : 'To make Google Meet links, turn on Add my classes and meetings to Google Calendar in Settings.'}</span>}
              {vk === 'teams' && <span className="hint">{init.video?.kind === 'teams' && init.video.url ? 'The Teams meeting is ready. Learners see its link on their home page.' : 'A Teams meeting is made when you save. You need a work or school Microsoft account.'}</span>}
              {(vk === 'zoom' || vk === 'link') && (
                <>
                  <input value={vurl} onChange={(e) => (setVideoTouched(true), setVurl(e.target.value))} placeholder={vk === 'zoom' ? 'Your Zoom link, for example https://zoom.us/j/1234567890' : 'https://'} aria-label={vk === 'zoom' ? 'Zoom link' : 'Link'} inputMode="url" spellCheck={false} />
                  {vk === 'zoom' && vurl && cleanUrl(vurl) && !looksZoom(cleanUrl(vurl)) && <span className="hint">Your link doesn’t look like a Zoom link. You can use it if it opens your meeting.</span>}
                  {cleanUrl(vurl) && cleanUrl(vurl) !== (vk === 'zoom' ? prefs.zoom : prefs.link) && (
                    <button type="button" className="btn link small ttb-keep" onClick={() => void saveVideoPrefs(me.uid, { ...prefs, kind: vk, [vk]: cleanUrl(vurl) })}>
                      Use this for my new sessions
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <input value={s.place ?? ''} onChange={(e) => set({ place: e.target.value })} placeholder="Room 4, or the address" aria-label="Where" />
          )}
        </div>
        {phone && !rest && <button type="button" className="ttb-rest" onClick={() => setRest(true)}><span>Time zone and notes</span><Chevron side size={16} /></button>}
        {(!phone || rest) && <div className="field">
          <span>Notes (optional)</span>
          <NotesEditor className="ttb-notes-in" doc={s.notesDoc} text={s.notes ?? ''} placeholder="What to bring, or what you’ll talk about" onChange={(doc) => { const text = notesText(doc); set({ notes: text, notesDoc: text ? doc : null }); }} />
          {outside && <label className="ttb-tick"><input type="checkbox" checked={showNotes} onChange={(e) => setShowNotes(e.target.checked)} /> Show visitors these notes</label>}
        </div>}
    </Window>
  );
}

// How it repeats, as in a calendar: the kind, how often, on which days, and until when.
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NTH = ['first', 'second', 'third', 'fourth', 'fifth'];
const UNIT: Record<Freq, [string, string]> = { day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'], year: ['year', 'years'] };
function RepeatField({ rep, onChange, date, time, tz }: { rep: Repeat | null; onChange: (r: Repeat | null) => void; date: string; time: string; tz: string }) {
  const [y, mo, d] = date.split('-').map(Number);
  const d0 = { y: y || 2026, mo: mo || 1, d: d || 1 };
  const wd = new Date(Date.UTC(d0.y, d0.mo - 1, d0.d)).getUTCDay();
  const nth = nthOf(d0);
  const set = (p: Partial<Repeat>) => rep && onChange({ ...rep, ...p });
  const kind = !rep ? 'none' : rep.freq === 'day' && rep.weekdays ? 'weekdays' : rep.freq;
  const pick = (k: string) => {
    if (k === 'none') return onChange(null);
    const end = rep?.end ?? 'never'; // a class goes on until the teacher says when it stops
    const keep = { end, count: rep?.count ?? 10, until: rep?.until };
    if (k === 'weekdays') return onChange({ freq: 'day', every: 1, weekdays: true, ...keep });
    const f = k as Freq;
    onChange({ freq: f, every: rep?.freq === f ? rep.every : 1, ...(f === 'week' ? { days: rep?.days?.length ? rep.days : [wd] } : {}), ...(f === 'month' || f === 'year' ? { by: rep?.by ?? 'date' } : {}), ...keep });
  };
  const at = date && time ? fromFields(date, time, tz) : NaN;
  const days = rep?.days?.length ? rep.days : [wd];
  return (
    <div className="field ttb-rep">
      <span>Repeat</span>
      <Select
        label="Repeat"
        value={kind}
        options={[
          { v: 'none', label: 'Doesn’t repeat' },
          { v: 'day', label: 'Every day' },
          { v: 'weekdays', label: 'Every weekday (Monday to Friday)' },
          { v: 'week', label: rep?.freq === 'week' ? 'Every week' : `Every week on ${DAY_NAMES[wd]}` },
          { v: 'month', label: 'Every month' },
          { v: 'year', label: 'Every year' },
        ]}
        onChange={pick}
      />
      {rep && (
        <div className="ttb-rep-box">
          {!rep.weekdays && (
            <label className="ttb-rep-row">
              Every
              <input type="number" min={1} max={99} value={rep.every} onChange={(e) => set({ every: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} aria-label="How often" />
              {UNIT[rep.freq][rep.every === 1 ? 0 : 1]}
            </label>
          )}
          {rep.freq === 'week' && (
            <span className="ttb-days" role="group" aria-label="On these days">
              {DAYS.map((l, i) => {
                const on = days.includes(i);
                return (
                  <button key={i} type="button" className={on ? 'on' : ''} aria-pressed={on} aria-label={DAY_NAMES[i]} onClick={() => set({ days: on ? (days.length > 1 ? days.filter((x) => x !== i) : days) : [...days, i].sort((a, b) => a - b) })}>
                    {l}
                  </button>
                );
              })}
            </span>
          )}
          {(rep.freq === 'month' || rep.freq === 'year') && (
            <span className="seg small-seg" role="radiogroup" aria-label="On which day">
              {(
                [
                  ['date', rep.freq === 'year' ? `On ${d0.d} ${new Date(Date.UTC(2020, d0.mo - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })}` : `On day ${d0.d}`],
                  ...(nth.n <= 4 ? [['nth', `On the ${NTH[nth.n - 1]} ${DAY_NAMES[wd]}`]] : []),
                  ...(nth.last ? [['last', `On the last ${DAY_NAMES[wd]}`]] : []),
                ] as [Repeat['by'], string][]
              ).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={(rep.by ?? 'date') === k} className={(rep.by ?? 'date') === k ? 'on' : ''} onClick={() => set({ by: k })}>
                  {l}
                </button>
              ))}
            </span>
          )}
          <span className="ttb-rep-row">
            Ends
            <span className="seg small-seg" role="radiogroup" aria-label="Ends">
              {(
                [
                  ['count', 'After'],
                  ['until', 'On a day'],
                  ['never', 'Never'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={rep.end === k} className={rep.end === k ? 'on' : ''} onClick={() => set({ end: k, ...(k === 'until' && !rep.until ? { until: plusMonths(date, 3) } : {}) })}>
                  {l}
                </button>
              ))}
            </span>
            {rep.end === 'count' && (
              <>
                <input type="number" min={2} max={730} value={rep.count ?? 10} onChange={(e) => set({ count: Math.max(2, Math.min(730, Number(e.target.value) || 2)) })} aria-label="How many times" /> times
              </>
            )}
            {rep.end === 'until' && <DateField label="The last day" quick="none" value={rep.until ?? ''} min={date} onChange={(d) => set({ until: d })} />}
          </span>
          {Number.isFinite(at) && <span className="hint">{repeatText({ start: at, repeat: rep }, tz)}.{rep.end === 'never' ? ' Sessions show for the next two years.' : ''}</span>}
        </div>
      )}
    </div>
  );
}
const plusMonths = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, d));
  return t.toISOString().slice(0, 10);
};

// People from outside, by email: they get the link and a calendar invitation.
const MOST_GUESTS = 30; // as on the server (session-invitations-logic.js)
function GuestsField({ guests, onChange, label = 'Guests from outside', hint = 'They get an email with the link and a calendar invitation. If you change or cancel the session, they get another email.' }: { guests: Guest[]; onChange: (g: Guest[]) => void; label?: string; hint?: string }) {
  const phone = usePhone(), [text, setText] = useState('');
  const [err, setErr] = useState('');
  const add = () => {
    const list = text.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!list.length) return;
    const bad = list.filter((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (bad.length) return setErr(`“${bad[0]}” doesn’t look like an email address.`);
    if (guests.length + list.length > MOST_GUESTS) return setErr(`You can invite up to ${MOST_GUESTS} people to one session.`);
    onChange([...guests, ...list.filter((e) => !guests.some((g) => g.email === e)).map((email) => ({ email }))]);
    setText('');
    setErr('');
  };
  return (
    <div className="ttb-guests">
      <span className="ttb-guests-l">{label}</span>
      {guests.length > 0 && (
        <span className="ttb-chips">
          {guests.map((g) => (
            <span key={g.email} className="ttb-chip">
              {g.email}
              <button type="button" aria-label={`Remove ${g.email}`} onClick={() => onChange(guests.filter((x) => x !== g))}>
                ×
              </button>
            </span>
          ))}
        </span>
      )}
      <span className="ttb-guest-in"><input
        value={text}
        onChange={(e) => (setText(e.target.value), setErr(''))}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ',') && (e.preventDefault(), add())}
        onBlur={add}
        placeholder={phone ? 'Their email' : 'Their email, then Enter'}
        aria-label="A guest’s email"
        inputMode="email"
        autoComplete="off"
        spellCheck={false}
      />{phone && <button type="button" className="btn" disabled={!text.trim()} onMouseDown={(e) => e.preventDefault()} onClick={add}>Add</button>}</span>
      {err ? <span className="error">{err}</span> : <span className="hint">{hint}</span>}
    </div>
  );
}
