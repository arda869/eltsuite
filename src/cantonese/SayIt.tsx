import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { levelOf, type Did } from '../../functions/cantonese/levels.js';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { Choice } from './parts';
import { change, keepTake, setSettings, sorry, speak, useSoundDoc, useTakes, type Phrase, type Settings } from './data';
import { useStudies, type Doing } from './log';
import { hardIn, partTurns, saidFrom, unsureIn, useSaying, verdictOf, type Said } from './say';
import { Jyut, SoundPicture, cellsOf } from './SoundPicture';
import { TimingPicture } from './TimingPicture';
import { usePlayer, voiceFrom, type Turn } from './sound';
import { soundWords, toneWords, tryWhat } from './words';

// Listening to a phrase and saying it: the sound picture with its buttons. The phrase's page and practice both use it.

/** The phrase's sound in the chosen voice. It is asked for when it isn't there yet, and once more when the owner asks. */
export function useVoice(uid: string, p: Phrase | undefined, voiceId: string | undefined) {
  const doc = useSoundDoc(uid, p, voiceId), [problem, setProblem] = useState(''), asked = useRef(''), ready = !!p?.text && !!p.jyutping && p.state !== 'waiting', key = p ? `${p.id}|${voiceId ?? ''}|${p.text}|${p.jyutping}` : '';
  const ask = () => { if (!p) return; asked.current = key; setProblem(''); void speak({ phrase: p.id, ...(voiceId ? { voice: voiceId } : {}) }).catch((e) => setProblem(sorry(e, 'We couldn’t make the sound just now. Check your connection and try again.'))); };
  useEffect(() => { if (doc === null && ready && asked.current !== key) ask(); });
  const sound = useMemo(() => { if (!doc || !p) return null; try { return voiceFrom(`${p.id}|${doc.voice}|${doc.text}|${doc.jyutping}|${doc.made}`, doc.audio, syllablesOf(doc.jyutping), doc.spans); } catch (e) { console.error(e); return null; } }, [doc, p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return { sound, problem, waiting: !sound && !problem, again: ask };
}

const SlowMark = () => <svg className="ui-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4.5 17.500a8.500 8.500 0 1 1 15 0M12 15.500 8 10.500" /><circle cx="12" cy="15.500" r="1.500" /></svg>;
const PARTS: Record<NonNullable<ReturnType<typeof tryWhat>>, string> = { all: '', tone: 'the tone of', start: 'the start of', vowel: 'the vowel of', end: 'the end of', sound: 'the sound of' };
/** One line about a recording, above its picture so that it is seen at once: what came through, and what to try again. Each of
 *  those plays the voice's, then the owner's own, and says what was different in the line's place, so the picture stays where it is. */
export function Summary({ said, chars, learn, picked, onPick }: { said: Said; chars: string[]; learn: boolean; picked: number | null; onPick: (i: number | null) => void }) {
  if (said.checking) return <div className="cy-says cy-sum" role="status"><p>Listening to what you said…</p></div>;
  const all = said.melody.tones.map((t, i) => { const v = verdictOf(said, i); return { ...t, i, v, what: tryWhat(v) }; }), off = all.filter((t) => t.what), one = picked === null ? null : all[picked];
  const tones = all.every((t) => t.v.tone.kind === 'clear'), sounds = all.every((t) => t.v.sound.kind === 'clear'), none = all.every((t) => t.v.tone.kind === 'unsure' && t.v.sound.kind === 'unsure');
  const few = off.slice(0, 4), name = (t: (typeof all)[number]) => <button key={t.i} type="button" className="cy-try" lang={learn && chars[t.i] ? 'yue-Hant-HK' : undefined} aria-label={`Hear ${t.syllable} again, then your own`} onClick={() => onPick(t.i)}>{learn && chars[t.i] ? chars[t.i] : t.syllable}</button>;
  // The same thing to do for several is said once: “the tone of 杯 and 茶”.
  const groups: { what: string; list: typeof all }[] = [];
  if (off.length <= 4) for (const t of few) { const g = groups.find((x) => x.what === t.what); if (g) g.list.push(t); else groups.push({ what: t.what!, list: [t] }); }
  const join = (n: number, k: number) => (k === 0 ? '' : k === n - 1 ? ' and ' : ', ');
  return (
    <div className="cy-says cy-sum" role="status">
      {one ? <p className="cy-one"><Jyut syllable={one.syllable} v={one.v} /><span>{one.v.missing ? 'We didn’t hear this one.' : [one.v.sound.kind === 'off' ? soundWords(one.syllable, one.v.sound) : one.v.sound.kind === 'clear' ? (one.v.sound.also ? 'The sounds came through. People say it this way too.' : 'The sounds came through.') : 'We couldn’t tell about the sounds.', one.v.tone.kind === 'off' ? toneWords(one.tone, one.v.tone) : one.v.tone.kind === 'clear' ? (one.v.sound.kind === 'clear' ? 'So did the tone.' : 'The tone came through.') : 'We couldn’t tell about the tone.'].join(' ')}</span>{off.length > 1 && <button type="button" className="cy-link" onClick={() => onPick(null)}>Show all</button>}</p>
        : <p>{none ? 'We couldn’t tell this time. Try again a little closer to the microphone.'
        : !off.length ? (tones && sounds ? 'The sounds and the tones all came through.' : tones ? 'The tones all came through.' : 'What we could tell came through.')
          : <>{tones ? 'Tones all right. ' : sounds ? 'Sounds all right. ' : ''}Try {off.length > 4 ? <>{few.map((t, k) => <span key={t.i}>{k ? ', ' : ''}{name(t)}</span>)} and {off.length - 4} more</>
            : groups.map((g, k) => <span key={g.what}>{join(groups.length, k)}{PARTS[g.what as 'tone'] && `${PARTS[g.what as 'tone']} `}{g.list.map((t, n) => <span key={t.i}>{join(g.list.length, n)}{name(t)}</span>)}</span>)} again.</>}</p>}
    </div>
  );
}

export type SaidNow = { clear: boolean; result: 'clear' | 'some parts unclear' | 'recorded'; said: Said };
type Props = {
  uid: string; p: Phrase; settings: Settings; learn?: boolean; /** Play the voice as soon as it is there. */ auto?: boolean;
  /** The front of a card: 'say' shows nothing of the phrase, 'hear' only what can be heard. onShow turns it. */ front?: 'say' | 'hear' | null; onShow?: () => void;
  /** Inside practice: what is pressed there comes first in the bar, and listening is a part of that exercise, not a line of its own. */ foot?: ReactNode; practising?: boolean; /** Where the bar goes: outside a card that moves. */ bar?: HTMLElement | null;
  onSaid?: (s: SaidNow) => void;
};
/** Listen, say it, and see one over the other. */
export function SayIt({ uid, p, settings, learn = p.learn, auto, front = null, onShow, foot, practising = false, bar, onSaid }: Props) {
  const { sound, problem, waiting, again } = useVoice(uid, p, settings.voice), player = usePlayer(), [slow, setSlow] = useState(false), [view, setView] = useState<'lined' | 'time'>('lined'), [picked, setPicked] = useState<number | null>(null), [takes, setTakes] = useTakes(uid, p.id), [old, setOld] = useState(false);
  const { log, speak: study } = useStudies(), lines = useRef<Partial<Record<Did, Doing>>>({}), level = levelOf(study.progress[p.id]), chars = useMemo(() => cellsOf(p.text, p.jyutping).cells.map((c) => c.char), [p.text, p.jyutping]);
  /** A line for each kind of thing done here: done again, it is counted in the same one. */
  const mark = (did: Did, wait = false) => { const was = lines.current[did]; if (was && !was.ended && !wait) was.again(); else lines.current[did] = log.begin(p, did, {}, { wait }); return lines.current[did]!; };
  const levelNow = useRef(level); levelNow.current = level;
  useEffect(() => () => { for (const d of Object.values(lines.current)) if (!d.ended) d.end({ level: levelNow.current }); lines.current = {}; }, [p.id]);

  const saying = useSaying(p, sound, settings.range, (s, take) => {
    const hard = hardIn(s), checked = s.heard !== null, parts = hard.filter((h) => h.what !== 'stop'), clear = checked && !parts.length, result = !checked && !parts.length ? 'recorded' : parts.length ? 'some parts unclear' : 'clear';
    void keepTake(uid, p, take).catch((e) => console.error(e)); setTakes((t) => ({ first: t?.first ?? take, last: take }));
    const of = (w: string) => hard.filter((h) => h.what === w);
    void change(uid, p.id, { tries: [{ at: s.at, clear, tones: of('tone').map((h) => ({ i: h.i, syllable: h.syllable, tone: h.tone!, as: h.as as number | undefined, sign: h.sign })), sounds: of('sound').map((h) => ({ i: h.i, syllable: h.syllable, as: h.as as string | undefined, part: h.part, ...(h.missing ? { missing: true } : {}) })), missed: of('missing').map((h) => h.i), stops: of('stop').map((h) => h.i) }, ...(p.tries ?? [])].slice(0, 5) }).catch((e) => console.error(e));
    lines.current.said?.end({ result, hard, unsure: unsureIn(s), level: levelNow.current });
    // The speaker's own range, slowly, from every recording.
    const r = s.melody.range, was = settings.range;
    if (r) void setSettings(uid, { range: was ? { mid: was.mid * 0.8 + r.mid * 0.2, wide: was.wide * 0.8 + r.wide * 0.2 } : r }).catch(() => {});
    onSaid?.({ clear, result, said: s });
  });
  const { said, setSaid, state } = saying, recording = state === 'on' || state === 'asking', busy = state === 'working';
  useEffect(() => { if (busy) onShow?.(); }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  // A recording that couldn't be used is no line in the log.
  useEffect(() => { if (saying.error) lines.current.said?.drop(); }, [saying.error]);
  // The latest recording is there when the phrase is opened again, in its picture.
  useEffect(() => { if (practising || !sound || said || !takes?.last || state !== 'idle') return; const s = saidFrom(takes.last, p, sound, settings.range); if (s) { setSaid(s); setOld(true); } }, [sound, takes]); // eslint-disable-line react-hooks/exhaustive-deps
  const voiceTurn = (): Turn[] => (sound ? [{ who: 'voice', sound, from: 0, to: sound.secs }] : []), myTurn = (s = said): Turn[] => (s ? [{ who: 'me', sound: s.sound, from: Math.max(0, s.melody.mine.spans[0].start - 0.15), to: s.sound.secs }] : []);
  const play = (t: Turn[], how: { loop?: boolean } = {}) => {
    if (!t.length) return;
    player.play(t, { slow, ...how });
    if (!practising) { if (t.some((x) => x.who === 'voice')) mark(slow ? 'listened-slowly' : 'listened'); if (t.some((x) => x.who === 'me')) mark('listened-back'); }
  };
  useEffect(() => { if (!player.playing) for (const k of ['listened', 'listened-slowly', 'listened-back'] as const) lines.current[k]?.pause(); }, [player.playing]);
  const began = useRef(false);
  useEffect(() => { if (auto && sound && !began.current && !said && !recording) { began.current = true; play(voiceTurn()); } }, [auto, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = player.playing, whole = now && !now.loop && now.to - now.from > 0.6 * (now.who === 'voice' ? sound?.secs ?? 1 : said?.sound.secs ?? 1);
  const voiceOn = !!whole && now?.who === 'voice', meOn = !!whole && now?.who === 'me';
  const first = takes?.first && takes.last && takes.first.at !== takes.last.at ? takes.first : null;
  const hearFirst = () => { if (!first || !sound) return; const s = saidFrom(first, p, sound, settings.range); if (s) play(myTurn(s)); };
  const hearPart = (i: number | null) => { setPicked(i); if (i === null) return; play(partTurns(sound, said, i)); };
  const shown = said && !recording;
  const buttons = (
    <>
        {foot}
        <div className="cy-acts" role="group" aria-label="Listen and say it">
          {front !== 'say' && <>
            <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}><SlowMark /><span>Slower</span></button>
            <button type="button" className={practising && !front ? '' : 'cy-listen'} disabled={!sound || recording || busy} onClick={() => (voiceOn || now?.loop ? player.stop() : play(voiceTurn()))}><UiIcon name={voiceOn || now?.loop ? 'pause' : 'play'} size={24} /><span>{now?.loop ? 'Stop' : 'Listen'}</span></button>
          </>}
          {shown && !front && <>
            <button type="button" aria-pressed={meOn} disabled={busy} aria-label="Listen to you" onClick={() => (meOn ? player.stop() : play(myTurn()))}><UiIcon name={meOn ? 'pause' : 'person'} size={24} /><span>You</span></button>
            <button type="button" disabled={busy} aria-label="Listen to the voice, then to you" onClick={() => play([...voiceTurn(), ...myTurn()])}><UiIcon name="bothSides" size={24} /><span>Both</span></button>
          </>}
          {front !== 'hear' && <button type="button" className={'cy-mic' + (recording ? ' on' : '')} disabled={!saying.can || busy || state === 'asking'} onClick={() => { if (recording) saying.stop(); else { player.stop(); setOld(false); setPicked(null); if (lines.current.said && !lines.current.said.ended) lines.current.said.drop(); mark('said', true); saying.start(); } }}><UiIcon name={recording ? 'videoStop' : 'mic'} size={24} /><span>{recording ? 'Stop' : 'Say it'}</span></button>}
          {front && onShow && !recording && <button type="button" className="cy-show" onClick={onShow}><UiIcon name="eye" size={24} /><span>Show</span></button>}
        </div>
    </>
  );
  return (
    <section className={'cy-say' + (foot ? ' has-foot' : '')}>
      {/* One place for what is said about a recording, so that the picture stays where it is when the answer comes. */}
      {(recording || busy) && <div className="cy-says cy-sum" role="status"><p>{busy ? 'One moment…' : state === 'asking' ? 'Waiting for your microphone…' : 'Say it now. Press Stop when you finish.'}</p></div>}
      {shown && !busy && !front && <Summary said={said} chars={chars} learn={learn} picked={picked} onPick={hearPart} />}
      {front === 'say' ? null : shown && view === 'time' && sound && !front ? <TimingPicture text={p.text} jyutping={p.jyutping} learn={learn} voice={sound} said={said} player={player} slow={slow} />
        : <SoundPicture text={p.text} jyutping={p.jyutping} learn={learn} blind={front === 'hear'} voice={sound} said={recording ? null : said} live={saying.live} recording={recording} player={player} picked={picked} onPart={(t, loop, i) => { if (!loop) setPicked(i); play(t, { loop }); }} />}
      {problem ? <p className="cy-says is-off" role="alert">{problem} <button type="button" className="cy-link" onClick={again}>Try again</button></p> : waiting && p.state !== 'waiting' && front !== 'say' ? <p className="cy-says" role="status">Making the voice…</p> : null}
      {player.failed && <p className="cy-says is-off" role="alert">The sound didn’t play. Press Listen again.</p>}
      {shown && !front && <Choice label="How the two are shown" value={view} onChange={setView} options={[{ v: 'lined', label: 'Lined up' }, { v: 'time', label: 'Real timing' }]} className="cy-view" />}
      {shown && !busy && !front && !said.checking && <p className="cy-isnt">{said.problem || 'This shows what a listener would probably understand. It isn’t a mark.'}</p>}
      {saying.error && <p className="cy-says is-off" role="alert">{saying.error}</p>}
      {!practising && shown && old && !busy && <p className="cy-when">Recorded {new Date(said.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</p>}
      {!practising && first && !recording && !busy && <button type="button" className="cy-link" onClick={hearFirst}><UiIcon name="history" size={18} />Play your first recording</button>}
      {bar === undefined ? <div className="cy-bar">{buttons}</div> : bar && createPortal(buttons, bar)}
    </section>
  );
}
