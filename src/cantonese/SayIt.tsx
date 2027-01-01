import { useEffect, useMemo, useRef, useState } from 'react';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { Choice } from './parts';
import { keepTake, setSettings, sorry, speak, useSoundDoc, useTakes, type Phrase, type Settings } from './data';
import { SIGN_WORDS, hardIn, saidFrom, useSaying, verdictOf, type Said } from './say';
import { SoundPicture } from './SoundPicture';
import { TimingPicture } from './TimingPicture';
import { usePlayer, voiceFrom, type Turn } from './sound';
import { TONE_WORDS } from './ToneMark';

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
const NUMBERS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** A few honest words about a recording. */
export function Summary({ said, picked }: { said: Said; picked: number | null }) {
  const tones = said.melody.tones, all = tones.map((t, i) => ({ ...t, v: verdictOf(said, i) })), wrong = all.filter((t) => ['tone', 'other', 'missing'].includes(t.v.kind)), unsure = all.filter((t) => t.v.kind === 'unsure').length, one = picked === null ? null : all[picked];
  if (said.checking) return <p className="cy-says" role="status">Listening to what you said…</p>;
  const first = !wrong.length ? (unsure === all.length ? 'We couldn’t tell this time. Try again a little closer to the microphone.' : unsure ? 'What we could hear came through.' : 'All of it came through.') : wrong.length === 1 ? 'One syllable to try again.' : `${NUMBERS[wrong.length] ?? wrong.length} syllables to try again.`;
  return (
    <div className="cy-says" role="status">
      <p>{first}{said.melody.stops.length > 0 && ' You stopped where the voice runs on.'}</p>
      {one && <p className="cy-one"><b>{one.syllable}</b> {one.v.kind === 'tone' ? `Tone ${one.tone}: ${TONE_WORDS[one.tone]}. Yours: ${SIGN_WORDS[one.v.sign!].toLowerCase()}${one.v.as ? `, more like tone ${one.v.as}` : ''}.` : one.v.kind === 'clear' ? 'This one came through.' : one.v.kind === 'missing' ? 'We didn’t hear this one.' : one.v.kind === 'other' ? `It was heard as ${[one.v.heard, one.v.heardAs].filter(Boolean).join(', ')}.` : 'We couldn’t tell with this one.'}</p>}
      {said.problem ? <small>{said.problem}</small> : <small>This shows what a listener would probably understand. It isn’t a mark.</small>}
    </div>
  );
}

export type SaidNow = { clear: boolean; result: 'clear' | 'some parts unclear' | 'recorded'; hard: ReturnType<typeof hardIn> };
/** Listen, say it, and see one over the other. onSaid: a recording was made and looked at. onHeard: the voice was listened to. */
export function SayIt({ uid, p, settings, learn = p.learn, onSaid, onHeard, keep = true, small, auto }: { uid: string; p: Phrase; settings: Settings; learn?: boolean; onSaid?: (s: SaidNow) => void; onHeard?: () => void; /** Show and keep the first and the latest recording. */ keep?: boolean; small?: boolean; /** Play the voice as soon as it is there. */ auto?: boolean }) {
  const { sound, problem, waiting, again } = useVoice(uid, p, settings.voice), player = usePlayer(), [slow, setSlow] = useState(false), [view, setView] = useState<'lined' | 'time'>('lined'), [picked, setPicked] = useState<number | null>(null), [takes, setTakes] = useTakes(uid, p.id), [old, setOld] = useState(false);
  const saying = useSaying(p, sound, settings.range, (s, take) => {
    const hard = hardIn(s), checked = s.heard !== null;
    if (keep) { void keepTake(uid, p, take).catch((e) => console.error(e)); setTakes((t) => ({ first: t?.first ?? take, last: take })); }
    // The speaker's own range, slowly, from every recording.
    const r = s.melody.range, was = settings.range;
    if (r) void setSettings(uid, { range: was ? { mid: was.mid * 0.8 + r.mid * 0.2, wide: was.wide * 0.8 + r.wide * 0.2 } : r }).catch(() => {});
    onSaid?.({ clear: checked && !hard.length, result: !checked && !hard.length ? 'recorded' : hard.length ? 'some parts unclear' : 'clear', hard });
  });
  const { said, setSaid, state } = saying, recording = state === 'on' || state === 'asking', busy = state === 'working';
  // The latest recording is there when the phrase is opened again, in its picture.
  useEffect(() => { if (!sound || said || !takes?.last || state !== 'idle') return; const s = saidFrom(takes.last, p, sound, settings.range); if (s) { setSaid(s); setOld(true); } }, [sound, takes]); // eslint-disable-line react-hooks/exhaustive-deps
  const voiceTurn = (): Turn[] => (sound ? [{ who: 'voice', sound, from: 0, to: sound.secs }] : []), myTurn = (s = said): Turn[] => (s ? [{ who: 'me', sound: s.sound, from: Math.max(0, s.melody.mine.spans[0].start - 0.15), to: s.sound.secs }] : []);
  const play = (t: Turn[]) => { player.play(t, { slow }); if (t.some((x) => x.who === 'voice')) onHeard?.(); };
  const began = useRef(false);
  useEffect(() => { if (auto && sound && !began.current) { began.current = true; play(voiceTurn()); } }, [auto, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = player.playing, whole = now && !now.loop && now.to - now.from > 0.6 * (now.who === 'voice' ? sound?.secs ?? 1 : said?.sound.secs ?? 1);
  const voiceOn = !!whole && now?.who === 'voice', meOn = !!whole && now?.who === 'me';
  const first = takes?.first && takes.last && takes.first.at !== takes.last.at ? takes.first : null;
  const hearFirst = () => { if (!first || !sound) return; const s = saidFrom(first, p, sound, settings.range); if (s) player.play(myTurn(s), { slow }); };
  return (
    <section className={'cy-say' + (small ? ' is-small' : '')}>
      {said && !recording && <Choice label="How the two are shown" value={view} onChange={setView} options={[{ v: 'lined', label: 'Lined up' }, { v: 'time', label: 'Real timing' }]} className="cy-view" />}
      {said && view === 'time' && !recording && sound ? <TimingPicture text={p.text} jyutping={p.jyutping} learn={learn} voice={sound} said={said} player={player} slow={slow} />
        : <SoundPicture text={p.text} jyutping={p.jyutping} learn={learn} voice={sound} said={recording ? null : said} live={saying.live} recording={recording} player={player} slow={slow} small={small} picked={picked} onPick={(i) => { setPicked(i); onHeard?.(); }} />}
      {problem ? <p className="cy-says is-off" role="alert">{problem} <button type="button" className="cy-link" onClick={again}>Try again</button></p> : waiting && p.state !== 'waiting' ? <p className="cy-says" role="status">Making the voice…</p> : null}
      {player.failed && <p className="cy-says is-off" role="alert">The sound didn’t play. Press Listen again.</p>}
      {said && !recording && !busy && <>{old && !said.checking && <p className="cy-when">Your latest recording, {new Date(said.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</p>}<Summary said={said} picked={picked} /></>}
      {recording && <p className="cy-says" role="status">{state === 'asking' ? 'Waiting for your microphone…' : 'Say it now. Press Stop when you finish.'}</p>}
      {busy && <p className="cy-says" role="status">One moment…</p>}
      {saying.error && <p className="cy-says is-off" role="alert">{saying.error}</p>}
      {first && !recording && !busy && <button type="button" className="cy-link" onClick={hearFirst}><UiIcon name="history" size={18} />Play your first recording</button>}
      <div className={'cy-acts' + (said && !recording ? ' is-full' : '')} role="group" aria-label="Listen and say it">
        <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}><SlowMark /><span>Slower</span></button>
        <button type="button" className="cy-listen" disabled={!sound || recording || busy} onClick={() => (voiceOn || now?.loop ? player.stop() : play(voiceTurn()))}><UiIcon name={voiceOn || now?.loop ? 'pause' : 'play'} size={24} /><span>{now?.loop ? 'Stop' : 'Listen'}</span></button>
        {said && !recording && <>
          <button type="button" aria-pressed={meOn} disabled={busy} aria-label="Listen to you" onClick={() => (meOn ? player.stop() : play(myTurn()))}><UiIcon name={meOn ? 'pause' : 'person'} size={24} /><span>You</span></button>
          <button type="button" disabled={busy} aria-label="Listen to the voice, then to you" onClick={() => play([...voiceTurn(), ...myTurn()])}><UiIcon name="bothSides" size={24} /><span>Both</span></button>
        </>}
        <button type="button" className={'cy-mic' + (recording ? ' on' : '')} disabled={!saying.can || busy || state === 'asking'} onClick={() => { if (recording) saying.stop(); else { player.stop(); setOld(false); setPicked(null); saying.start(); } }}><UiIcon name={recording ? 'videoStop' : 'mic'} size={24} /><span>{recording ? 'Stop' : 'Say it'}</span></button>
      </div>
    </section>
  );
}
