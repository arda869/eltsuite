import { useWeekOn, type AiUse } from '../../ai/week';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AiLive } from '../../ai/live/AiLive';
import { suiteWork } from '../../ai/live/words';
import { AiButton } from '../../components/AiMark';
import { useAiActivity } from '../../components/AiActivity';
import { Chevron } from '../../components/Chevron';
import { PhoneSheet } from '../../components/phone/PhoneSheet';
import { NSelect } from '../../components/Select';
import { showToast, Window, WinMinimiseIcon } from '../../components/Window';
import { askChoice } from '../../lib/ask';
import type { Manifest } from '../../lib/archive';
import { encodeMp3, savedQ } from '../../lib/audioEncode';
import { useTeacherClasses } from '../../lib/coteach';
import { keyLabel } from '../../lib/keys';
import { recordingEditorUrl } from '../../lib/recordingScript';
import { decodeSound } from '../../lib/sound';
import { exactMp3, fileName, wavFile } from '../../lib/soundFiles';
import { loadSongLesson } from '../../lib/songs';
import { lengthName, nameFrom, rowsOf, STEPS, styleName, styleReady, written, type Step } from '../../lib/makeSound';
import { useMedia, usePhone } from '../../lib/useMedia';
import { WAYS, type Way } from '../../lib/listeningWays';
import { WAY_NAMES, wayTitle } from '../../../functions/speech/ways.js';
import type { KeptMake } from '../draftStore';
import { MediaPlayer } from '../Player';
import type { SoundSource } from '../SoundEditor';
import { short } from '../Timeline';
import { WayChoice } from '../WayChoice';
import { Field, Head, More, Rule } from './bits';
import { lines as nLines, songUse, voices as nVoices } from './cost';
import { useKeptWork } from './kept';
import { LinePane, Script, VoicesPane } from './ListeningWords';
import { closeMaker, makerShown, type Maker } from './maker';
import { buildListening, buildSong, editorSource, mixOf, sendUp, songLines, type Built, type Sent } from './put';
import { Another, Hearing, SongSettings, Versions } from './SongParts';
import { MoreWho, Topic } from './Topic';
import { useListening, type ListeningWork } from './useListening';
import { useSong, type SongMode, type SongWork } from './useSong';
import { anyone, contextOf, songAudience, useLessons, whoIn, type Who } from './useWho';
import './make.css';

// “Make a listening” and “Make a song”: one window with the same three steps. Topic says what it is about, Words is the
// script or the lyrics, to read and change before anything costly is made, and Listen plays it and puts it where it was
// asked for. The left of each step is the page itself; the right has its settings, as in the rest of the suite. On a
// phone the settings fold into one row that opens a sheet.
//
// Nothing here spends a credit without a press on a button that says what it costs. What was paid for is kept
// (kept.ts) until it has been saved somewhere.

type Kept = { work: ListeningWork | SongWork; who: Who };
export function MakeSound({ maker, uid, onEdit }: { maker: Maker; uid: string; /** Opens it in Media Editor, with its tracks. */ onEdit: (source: SoundSource) => void }) {
  const weekOn = useWeekOn();
  const { kind, place } = maker, song = kind === 'song', thing = song ? 'song' : 'listening', title = song ? 'Make a song' : 'Make a listening';
  const navigate = useNavigate(), phone = usePhone(), narrow = useMedia('(max-width: 860px)') || phone;
  const keep = useKeptWork(uid, kind);
  const goRef = useRef<(s: Step) => void>(() => {}), go = useCallback((s: Step) => goRef.current(s), []);
  const l = useListening({ keep, step: go }), whoNow = useRef<Who>(anyone);
  const s = useSong({ keep: { ...keep, keep: (t: string, work: unknown) => keep.keep(t, { work, who: whoNow.current }) }, step: go });
  const step = song ? s.work.step : l.work.step, busy = song ? s.busy : l.busy, error = song ? s.error : l.error;
  const box = useRef<HTMLElement | null>(null);
  goRef.current = (to) => {
    if (song) s.patch({ step: to }); else l.patch({ step: to });
    if (to !== 1) setLine('');
    setSheet(false);
    // A new step is read out from its heading.
    requestAnimationFrame(() => { const el = box.current; if (el && !el.contains(document.querySelector('.mks input:focus, .mks textarea:focus'))) el.querySelector<HTMLElement>('.mks-steps [aria-current]')?.focus({ preventScroll: true }); });
  };

  // ---------------------------------------------------------------- who it is for
  const { classes } = useTeacherClasses(uid);
  const live = useMemo(() => (classes ?? []).filter((c) => c.status === 'active' && c.kind !== 'training').sort((a, b) => a.name.localeCompare(b.name)), [classes]);
  const [who, setWhoState] = useState<Who>(anyone), chosen = useRef(false), [lessonProblem, setLessonProblem] = useState('');
  whoNow.current = who;
  const setWho = (w: Who) => { chosen.current = true; setLessonProblem(''); setWhoState(w); };
  // From a lesson, its class is filled in.
  useEffect(() => { const c = !chosen.current && live.find((x) => x.id === place.classId); if (c) { chosen.current = true; setWhoState(whoIn(c, place.lessonId)); } }, [live, place]);
  const lessons = useLessons(who.classId), lesson = lessons?.lessons.find((x) => x.id === who.lessonId), cls = live.find((c) => c.id === who.classId);
  useEffect(() => { if (song) s.edit({ audience: songAudience(who.ageGroup), level: who.level, lesson: who.classId && who.lessonId ? { classId: who.classId, itemId: who.lessonId } : null }); }, [song, who]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!song || !who.classId || !who.lessonId) return;
    let on = true;
    loadSongLesson({ classId: who.classId, itemId: who.lessonId }).catch(() => { if (on) { setWhoState((w) => ({ ...w, lessonId: '' })); setLessonProblem('We couldn’t open that lesson. Choose another, or go on without one.'); } });
    return () => { on = false; };
  }, [song, who.classId, who.lessonId]);

  // ---------------------------------------------------------------- keeping it
  const some = song ? !!(s.work.brief.prompt.trim() || s.words || s.work.own?.trim() || s.work.versions.length || s.work.pending) : !!(l.work.topic.trim() || l.work.own?.trim() || written(l.work.lines).length);
  const name = (song ? (step === 2 ? s.version?.brief.title : s.work.brief.title) ?? '' : l.work.title).trim();
  const called = name || nameFrom(song ? s.work.brief.prompt || s.work.own || s.words : l.work.topic || l.work.own || l.work.lines[0]?.text || '', song ? 'Song' : 'Listening');
  const work = song ? s.work : l.work, first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (some) keep.keep(called, { work, who } satisfies Kept); }, [work, who]); // eslint-disable-line react-hooks/exhaustive-deps
  const carryOn = async (m: KeptMake) => {
    const sounds = await keep.open(m).catch(() => new Map()), was = m.state as Kept;
    chosen.current = true;
    setWhoState(was.who);
    setStored(null);
    if (song) s.open(was.work as SongWork, sounds); else l.open(was.work as ListeningWork, sounds);
  };
  // A song that was asked for and not back yet is looked up again, free.
  useEffect(() => { if (s.work.pending && !s.busy && !s.error) void s.run('recover'); }, [s.work.pending?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- the finished sound
  const [stored, setStored] = useState<{ key: string; it: Sent } | null>(null);
  const [mode, setMode] = useState<SongMode>('full'), songSound = song && s.version ? s.blobOf(mode) ?? s.full : undefined;
  const soundIs = song ? JSON.stringify([s.version?.id, s.version?.asOne, s.stems?.status === 'complete']) : l.key, savedIs = JSON.stringify([soundIs, called]);
  const [mixed, setOut] = useState<{ of: string; key: string; url: string; script: Manifest['script']; seconds: number; samples?: Float32Array; rate?: number; built?: Built } | null>(null);
  // Never the sound from before a change: a quick press would play it, or add it.
  const now = song ? s.version?.id ?? '' : l.key, out = mixed?.of === now ? mixed : null;
  const [mixing, setMixing] = useState(''), [press, setPress] = useState(0);
  const listenOk = song ? !!s.full : l.ready;
  useEffect(() => { setMode('full'); }, [s.version?.id]);
  useEffect(() => {
    if (step !== 2 || !listenOk) return;
    let on = true, url = '';
    setMixing('');
    void (async () => {
      if (song) {
        const { duration } = await decodeSound(songSound!);
        if (on) setOut({ of: now, key: soundIs, url: s.urlOf(songSound!), script: songLines(s.version!.brief.lyrics, duration), seconds: duration });
      } else {
        const built = buildListening(rowsOf(l.work.lines, l.cast, l.takes), l.work.way), m = await mixOf(built);
        if (!on) return;
        url = URL.createObjectURL(wavFile(m.samples, m.rate));
        setOut({ of: now, key: soundIs, url, script: m.script, seconds: m.seconds, samples: m.samples, rate: m.rate, built });
        if (built.plain) l.setNote('We couldn’t put the voices over each other, so people take turns.');
      }
    })().catch((e) => { console.error(e); if (on) setMixing('We couldn’t put the sound together. Your work is still here.'); });
    return () => { on = false; if (url) { URL.revokeObjectURL(url); setOut(null); } };
  }, [step, listenOk, song ? songSound : l.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const manifest = useMemo<Manifest | null>(() => out && { kind: 'link', url: out.url, size: 0, title: called, duration: out.seconds, script: out.script }, [out, called]);
  const listenFirst = !song && l.unheard;

  // ---------------------------------------------------------------- where it goes
  const [failed, setFailed] = useState('');
  // The last choice is the one chosen next time.
  const [where, setWhereNow] = useState<'head' | 'end'>(() => { try { return localStorage.getItem(`ll.addAt.${kind}`) === 'end' ? 'end' : 'head'; } catch { return 'head'; } });
  const setWhere = (w: 'head' | 'end') => { setWhereNow(w); try { localStorage.setItem(`ll.addAt.${kind}`, w); } catch { /* private window */ } };
  const head = place.into === 'recording' ? place.head() : null;
  // It is in the lesson or My Files at once, and goes up in the panel at the bottom right. What was made stays kept
  // in this browser until it is up.
  const doneWith = (it?: Sent) => { if (it) { it.from(keep.now()); void it.whenIn.then(keep.handOver()); } else void keep.done(); closeMaker(kind); };
  const build = async () => (song ? buildSong(await s.made()) : out?.built ?? buildListening(rowsOf(l.work.lines, l.cast, l.takes), l.work.way));
  const send = (): Sent => {
    if (stored?.key === savedIs) return stored.it;
    const blob = song ? s.full! : wavFile(out!.samples!, out!.rate!);
    const it = sendUp(build, { uid, classId: place.classId, folder: place.folder ?? '', name: called }, { blob, script: out!.script ?? [], seconds: out!.seconds },
      phone || place.into !== 'files' ? undefined : (p) => navigate(recordingEditorUrl(place.classId, p.mediaId, p.archiveId)));
    setStored({ key: savedIs, it });
    return it;
  };
  const finish = async () => {
    setFailed('');
    if (place.into === 'recording') {
      try { if (song) place.onSong(await s.made(), head === null ? 'end' : where); else place.onSpeech(rowsOf(l.work.lines, l.cast, l.takes), head === null ? 'end' : where, l.work.way); }
      catch (e) { console.error(e); return setFailed(`We couldn’t add your ${thing}. It’s still here. Try again.`); }
      return doneWith();
    }
    const it = send();
    if (place.into !== 'files') { place.onPick(it.picked); showToast(`“${it.picked.title}” is in ${place.into === 'class' ? 'My Files' : `your ${place.into}`}.`); }
    doneWith(it);
  };
  const toEditor = async () => { setFailed(''); try { const b = await build(); await keep.flush(); onEdit(editorSource(b, called)); closeMaker(kind); } catch (e) { console.error(e); setFailed('We couldn’t open Media Editor. Try again.'); } };
  const download = async () => {
    setFailed('');
    try {
      const blob = song ? songSound! : await exactMp3(await encodeMp3(out!.samples!, out!.rate!, savedQ()), out!.seconds);
      const a = document.createElement('a'), url = URL.createObjectURL(blob);
      a.href = url; a.download = `${fileName(called)}${mode === 'vocals' && song ? ' · singing' : mode === 'instrumental' && song ? ' · sing-along' : ''}.${blob.type.includes('wav') ? 'wav' : 'mp3'}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { console.error(e); setFailed('We couldn’t make the file. Try again.'); }
  };

  // ---------------------------------------------------------------- closing and minimising
  const working = busy || (song && step === 2 && s.separating);
  const run = l.run, detail = song ? (s.making === 'lyrics' ? 'Writing the lyrics…' : s.busy ? 'Making the song…' : 'Making the sing-along…') : run ? `Making the voices… ${Math.min(run.done + 1, run.ids.length)} of ${run.ids.length}` : 'Writing the script…';
  const activity = useAiActivity({ inWindow: true, active: working, title: song ? 'Your song' : 'Your listening', detail, error, progress: run ? run.done / run.ids.length : song && s.separating && !s.busy ? s.stems?.progress : undefined, enabled: true });
  useEffect(() => { makerShown(kind, !activity.minimised); }, [kind, activity.minimised]);
  // Its recording was closed while this carried on out of sight: it goes in My Files without being asked for again.
  // Fast and messy is heard first, so that one waits in the corner.
  const arrives = place.into === 'files' && !!place.alone && activity.minimised && !working && !failed && !error && step === 2 && !!out && !listenFirst && (!song || !!s.version?.asOne || s.stems?.status === 'complete');
  useEffect(() => { if (arrives) void finish(); }, [arrives]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (activity.minimised) activity.restore(); }, [maker.asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = async () => {
    if (busy) return activity.minimise();
    l.stop();
    if (stored?.key === savedIs) return doneWith(stored.it);
    if (!some) return doneWith();
    await keep.flush();
    if (keep.failed && await askChoice(`Close without “${called}”? This browser couldn’t keep it, so the words and sounds will be deleted. You can’t undo this.`, { ok: 'Close and delete', cancel: 'Stay here', danger: true }) !== 'ok') return;
    showToast(`“${called}” is saved. Open ${title} to carry on.`);
    closeMaker(kind);
  };

  // ---------------------------------------------------------------- the steps
  const topic = song ? s.work.brief.prompt : l.work.topic, own = song ? s.work.own : l.work.own;
  const hasWords = song ? !!s.words : written(l.work.lines).length > 0, off = busy;
  const writeOk = !off && !!(topic.trim() || song && (s.work.brief.focus.trim() || who.lessonId)) && (song ? styleReady(s.work.brief.style) : true);
  const write = () => (song ? void s.run('lyrics') : void l.draft({ level: who.level, context: contextOf(who, cls, lesson) }));
  const useOwn = () => { if (!song) return l.useOwn(); s.setError(''); const b = s.work.brief; s.patch({ brief: { ...b, lyrics: s.work.own!.replace(/\r\n?/g, '\n'), title: b.title || nameFrom(b.prompt || s.work.own!, 'Song') }, before: s.words ? { title: b.title, lyrics: b.lyrics } : undefined }); go(1); };
  const voices = async () => { setLine(''); if (await l.make()) go(2); };
  const [line, setLine] = useState(''), [sheet, setSheet] = useState(false);
  const at = !song && step === 1 ? l.work.lines.find((x) => x.id === line) : undefined;

  const main = step === 0
    ? own === null
      ? <AiButton type="button" className="btn primary mks-main" credits={1} uses={song ? 'lyrics' : 'dialogue'} disabled={!writeOk} onClick={write}>{song ? 'Write the lyrics' : 'Write the script'}</AiButton>
      : <button type="button" className="btn primary mks-main" disabled={off || song && !own.trim()} onClick={useOwn}>{song ? 'Use these lyrics' : own.trim() ? 'Use this script' : 'Start with an empty script'}</button>
    : step === 1
      ? song
        ? s.current ? <button type="button" className="btn primary mks-main" disabled={off} onClick={() => go(2)}>Listen to it</button> : <AiButton type="button" className="btn primary mks-main" credits={1} uses={songUse(s.work.brief)} disabled={off || !s.wordsReady} onClick={() => void s.run('song')}>Make the song</AiButton>
        : l.ready ? <button type="button" className="btn primary mks-main" disabled={off} onClick={() => go(2)}>Listen to it</button>
          : <AiButton type="button" className="btn primary mks-main" credits={l.need.length || undefined} uses={l.need.map((x): AiUse => ['speech', x.text.length])} disabled={off || l.noVoices || !l.need.length || l.work.people.some((p) => !p.name.trim())} onClick={() => void voices()}>{l.need.length === written(l.work.lines).length || !l.need.length ? 'Make the voices' : `Make ${nVoices(l.need.length)}`}</AiButton>
      : listenFirst ? <button type="button" className="btn primary mks-main" disabled={off || !out} onClick={() => setPress((n) => n + 1)}>Listen to it</button>
        : <button type="button" className="btn primary mks-main" disabled={off || !out || song && !s.version?.asOne && s.stems?.status !== 'complete'} onClick={() => void finish()}>{place.into === 'files' ? 'Save to My Files' : `Add to the ${place.into}`}</button>;

  const said = written(l.work.lines).length, problem = failed || mixing || error;
  // On a phone the window has no corner to go to: a button at the foot says what it does.
  const carry = phone ? 'You can do something else while we make this.' : 'You can minimise this window and carry on.';
  const tell = problem ? '' : busy ? (song ? carry : run ? `${carry} Finished lines are kept.` : carry)
    : step === 0 ? own !== null ? 'Free. You can change the words in the next step.' : hasWords ? 'The new words replace your current ones. You can restore the old words.' : song ? `You read the lyrics first. ${weekOn ? 'Making the song is a separate step.' : 'The song then costs 1 credit.'}` : `You read the script first. ${weekOn ? 'Making the voices is a separate step.' : 'Voices then cost 1 credit a line.'}`
    : step === 1 ? song ? (s.current ? 'This is your current song.' : 'Change anything. The song uses these words.')
      : l.voiceState !== 'ready' && l.voiceState !== 'loading' ? 'We couldn’t get the voices. Try again under Voices.' : !said ? 'Write a line first.' : l.work.people.some((p) => !p.name.trim()) ? 'Give everyone a name first.' : l.ready ? 'Every line has its voice.' : l.need.length < said ? `${nLines(l.need.length)} ${l.need.length === 1 ? 'needs' : 'need'} a voice${weekOn ? '.' : ', 1 credit each.'}` : `${nLines(said)}, 1 credit each.`
    : l.note && !song ? l.note : listenFirst ? 'Fast and messy is different every time, so listen before you add it.' : song && s.separating ? 'Wait for the sing-along, or go on without it.' : song ? 'Listen before your learners do.' : 'Press a line to hear it again.';
  const steps = <nav className="mks-steps" aria-label="Steps">{STEPS.map((label, i) => <button type="button" key={label} className={i < step ? 'done' : ''} aria-label={`${label}${i < step ? ', done' : ''}`} aria-current={i === step ? 'step' : undefined} disabled={off || i !== step && (i === 1 ? !hasWords : i === 2 ? !(song ? s.version : l.ready) : false)} onClick={() => go(i as Step)}><span aria-hidden="true">{i < step ? '✓' : i + 1}</span><b>{label}</b></button>)}</nav>;

  const moreWho = <MoreWho who={who} onWho={setWho} lessons={lessons?.lessons ?? null} song={song} disabled={off} problem={lessonProblem}>{!song && <>
    <Field label="Language to practise"><input value={l.work.focus} maxLength={1000} disabled={off} placeholder="Polite requests, clarifying" onChange={(e) => l.patch({ focus: e.target.value })} /></Field>
    <Field label="People"><NSelect aria-label="People" disabled={off} value={l.work.people_n} onChange={(e) => l.patch({ people_n: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n === 1 ? 'One person' : `${n} people`}</option>)}</NSelect></Field>
  </>}</MoreWho>;
  const again = topic.trim() || song && (s.work.brief.focus.trim() || who.lessonId);
  const pane = step === 0
    ? <><Head>Settings</Head>{song ? <SongSettings brief={s.work.brief} edit={s.edit} disabled={off}>{moreWho}</SongSettings> : own === null ? <>
      <WayChoice value={l.work.way} onChange={(way) => l.recast({ way })} disabled={off} />
      <Field label="Length"><NSelect aria-label="Length" disabled={off} value={l.work.turns} onChange={(e) => l.patch({ turns: Number(e.target.value) })}>{[6, 12, 20].map((n) => <option key={n} value={n}>{n} lines</option>)}</NSelect></Field>
      <More>{moreWho}</More></> : <WayChoice value={l.work.way} onChange={(way) => l.recast({ way })} disabled={off} />}</>
    : step === 1 ? song ? <><Head>Settings</Head><SongSettings brief={s.work.brief} edit={s.edit} disabled={off} />{again && <AiButton type="button" className="btn" credits={1} uses={song ? 'lyrics' : 'dialogue'} disabled={!writeOk} onClick={write}>Write again</AiButton>}</>
      : at ? <LinePane l={l} line={at} onAll={() => setLine('')} /> : <VoicesPane l={l}>{again && <AiButton type="button" className="btn" credits={1} uses={song ? 'lyrics' : 'dialogue'} disabled={!writeOk} onClick={write}>Write again</AiButton>}</VoicesPane>
    : <><Head>{`This ${thing}`}</Head>
      <Field label="Name"><input value={song ? s.version?.brief.title ?? '' : l.work.title} maxLength={100} disabled={off} onChange={(e) => { const t = e.target.value; if (!song) return l.patch({ title: t }); s.patch({ brief: { ...s.work.brief, title: t }, versions: s.work.versions.map((v, i) => (i === s.work.at ? { ...v, brief: { ...v.brief, title: t } } : v)) }); }} /></Field>
      {song && <Versions s={s} />}
      {song && !s.current && <button type="button" className="mks-link" disabled={off} onClick={() => s.choose(s.work.at)}>Use this song’s words and settings again</button>}
      {head !== null && <fieldset className="mks-where" disabled={off}><legend>Position</legend>{([['head', `At the ${phone ? 'line' : 'playhead'} · ${short(head)}`], ['end', 'At the end']] as const).map(([k, label]) => <label key={k}><input type="radio" name={'mks-where-' + kind} checked={where === k} onChange={() => setWhere(k)} />{label}</label>)}</fieldset>}
      <div className="mks-stack">
        {place.into !== 'recording' && place.into !== 'files' && <button type="button" className="btn" disabled={off || !out || listenFirst || stored?.key === savedIs} onClick={send}>{stored?.key === savedIs ? 'In My Files' : 'Save to My Files'}</button>}
        {place.into !== 'recording' && !phone && <button type="button" className="btn" disabled={off || !out} onClick={() => void toEditor()}>Open in Media Editor</button>}
        <button type="button" className="btn" disabled={!out} onClick={() => void download()}>Download</button>
      </div>
      <Rule />
      {song ? <Another s={s} /> : <More label="Make it again as…"><div className="mks-stack">{WAYS.filter((w) => w !== l.work.way).map((w: Way) => <button key={w} type="button" className="btn" disabled={off} onClick={() => { l.recast({ way: w }); l.patch({ title: wayTitle(l.work.title || called, w) }); go(1); }}>{WAY_NAMES[w]}</button>)}</div><p className="mks-hint">{stored ? 'You’re making a new listening. Your saved one stays as it is.' : 'The voices you have stay until the new ones are made.'}</p></More>}
    </>;
  const row = step === 0 ? song ? `${styleName(s.work.brief.style)} · ${lengthName(s.work.brief.duration)}` : own === null ? `${WAY_NAMES[l.work.way]} · ${l.work.turns} lines` : WAY_NAMES[l.work.way]
    : step === 1 ? song ? `${styleName(s.work.brief.style)} · ${lengthName(s.work.brief.duration)}` : 'Voices and settings' : song ? 'Name, download and versions' : 'Name, download and more';

  const card = song ? s.live.showing : l.live.showing;
  const left = card
    ? song ? <AiLive live={s.live} {...(s.making === 'lyrics' ? suiteWork.lyrics : s.making === 'recover' ? suiteWork.findSong : suiteWork.song)} stoppable={false} /> : <AiLive live={l.live} {...suiteWork.dialogue} className="is-small" />
    : step === 0 ? <Topic kind={kind} topic={topic} onTopic={(t) => (song ? s.edit({ prompt: t }) : l.patch({ topic: t }))} own={own} onOwn={(t) => { if (song) { s.setError(''); s.patch({ own: t }); } else { l.setError(''); l.patch({ own: t }); } }} who={who} onWho={setWho} classes={live} kept={keep.list} disabled={off}
      onCarry={(m) => void carryOn(m)} onForget={(m) => void askChoice(`Delete “${m.title}”? The words and sounds will be deleted too. You can’t undo this.`, { ok: 'Delete', cancel: 'Keep it', danger: true }).then((a) => { if (a === 'ok') keep.remove(m); })} />
    : step === 1 ? <>
      <input className="mks-title" aria-label="Title" value={song ? s.work.brief.title : l.work.title} maxLength={100} disabled={off} placeholder={song ? 'Name your song' : 'Name your listening'} onChange={(e) => (song ? s.edit({ title: e.target.value }) : l.patch({ title: e.target.value }))} />
      {song ? <>{s.work.before && <div className="mks-again" role="status"><span>New words.</span><button type="button" className="mks-link" onClick={s.putBack}>Restore the old words</button></div>}
        <textarea className="mks-lyrics" aria-label="Lyrics" maxLength={6000} disabled={off} value={s.work.brief.lyrics} placeholder="Write every word you want to hear, with the lines that repeat." onChange={(e) => s.edit({ lyrics: e.target.value })} /></>
        : <Script l={l} at={at?.id ?? ''} onAt={setLine} onSheet={narrow ? () => setSheet(true) : undefined} />}
    </>
    : manifest ? <>
      <MediaPlayer key={out!.key + mode} classId={`user:${uid}`} mediaId={`make-${kind}-${out!.url}`} manifest={manifest} title={called} teacher scriptMode="button" press={press} onPlay={() => { if (!song) l.hear(); }} active={!activity.minimised} />
      {song && <Hearing s={s} mode={mode} onMode={setMode} />}
    </> : <p className="mks-hint" role="status">{mixing || 'One moment…'}</p>;

  return <Window title={title} steady className={'mks mks-' + kind + ' mks-at-' + step} bodyClassName="mks-body" hidden={activity.minimised} contained="keys" outsideCloses={false} onClose={() => void close()} initial=".mks-topic"
    box={{ ref: (el) => { box.current = el; },
      // The second click of a double click never spends: the button may already be asking for something else.
      onClickCapture: (e) => { if (e.detail > 1 && (e.target as Element).closest('.ai-button')) { e.preventDefault(); e.stopPropagation(); } },
      onKeyDown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); box.current?.querySelector<HTMLButtonElement>('.mks-main:not(:disabled)')?.click(); } if (e.key === ' ' && step === 2 && !(e.target as Element).closest('button, input, textarea, select, a, [role="slider"]')) { e.preventDefault(); box.current?.querySelector<HTMLButtonElement>('.mp-play')?.click(); } } }}
    headActions={phone ? undefined : <button type="button" className="win-btn" onClick={activity.minimise} aria-label="Minimise" title="Minimise to the corner while you work"><WinMinimiseIcon /></button>}
    note={problem ? <span className="mks-problem" role="alert">{problem}</span> : <span role="status">{tell}</span>}
    actions={<>{phone && busy && <button type="button" className="btn" onClick={activity.minimise}>Carry on in the background</button>}{step > 0 && !busy && <button type="button" className="btn" disabled={off} onClick={() => go((step - 1) as Step)}>Back</button>}{!(busy && (phone || step !== 0)) && <span className="mks-go" data-tip={phone ? undefined : keyLabel('Ctrl+Enter')}>{main}</span>}</>}>
    {steps}
    <div className="mks-two">
      <div className="mks-left">{left}</div>
      {narrow ? !card && <button type="button" className="mks-more mks-fold" aria-haspopup="dialog" onClick={() => { setLine(''); setSheet(true); }}><span>{row}</span><Chevron /></button>
        : <aside className={'mks-right' + (busy ? ' is-off' : '')} aria-label={at ? `Line ${l.work.lines.indexOf(at) + 1}` : 'Settings'}>{pane}</aside>}
    </div>
    {narrow && sheet && <PhoneSheet title={at ? 'This line' : step === 1 && !song ? 'Voices and settings' : 'Settings'} className="mks-sheet mks" onClose={() => setSheet(false)}>{pane}<button type="button" className="btn primary mks-done" onClick={() => setSheet(false)}>Done</button></PhoneSheet>}
  </Window>;
}
