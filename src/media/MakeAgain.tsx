import { saidOr } from '../lib/saidOr';
import type { AiUse } from '../ai/week';
import './way.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AiButton } from '../components/AiMark';
import { Window } from '../components/Window';
import { AiLiveLine } from '../ai/live/AiLive';
import type { Line, Project } from '../lib/mix';
import { againLines, calmLines, isMessyTalk, voicedLines, type AgainLine } from '../lib/remake';
import { createSpeech, messyRewrite, recordingVoiceOptions, type SpeechTake } from '../lib/speech';
import { performanceText, spokenText } from '../lib/performanceText';
import { WAYS, type Way } from '../lib/listeningWays';
import { WAY_NAMES, wayTitle } from '../../functions/speech/ways.js';
import { messyScript, type MessyLine } from '../../functions/speech/messy.js';
import { WayChoice } from './WayChoice';

/** How the AI voices speak, in a recording's or a line's details. */
export const WayNow = ({ way }: { way: Way }) => <dl className="way-now"><dt>How people speak</dt><dd>{WAY_NAMES[way]}</dd></dl>;

// “Make it again as…”: the same talk in another way of speaking (or Fast and messy once more, as no two are the same), one line or the whole recording.
// A whole recording made Fast and messy gets a new script first, which the teacher reads before the voices are paid for. It is always a new
// recording, named after its way. A line that is ready is kept while the window is open, so trying again never pays twice.
export function MakeAgain({ p, made, title, line, now, onMake, onClose }: {
  p: Project; /** A lesson's own listening: every line is an AI voice's. */ made: boolean; title: string; line?: Line; now?: Way;
  onMake: (rows: AgainLine[], takes: SpeechTake[], way: Way, name: string, step: (q: number) => void) => Promise<void>; onClose: () => void;
}) {
  const all = useMemo(() => voicedLines(p, made), [p, made]), lines = line ? [line] : all;
  const other = WAYS.filter((w) => w !== now || w === 'messy');
  const [chosen, setChosen] = useState<Way | undefined>();
  const way = chosen && other.includes(chosen) ? chosen : other.find((w) => w !== now)!;
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const takes = useRef(new Map<string, SpeechTake>()), off = useRef(false);
  useEffect(() => { off.current = false; return () => { off.current = true; }; }, []);
  // Real talk isn’t the calm words with an “um”: the whole script is written again. A messy one there already is stays.
  const [script, setScript] = useState<{ lines: MessyLine[]; plain: boolean } | null>(null);
  const calm = useMemo(() => calmLines(p, lines).map((l) => ({ speaker: l.who, text: spokenText(l.words) })), [p, lines]); // eslint-disable-line react-hooks/exhaustive-deps
  const rewrites = way === 'messy' && !line && !isMessyTalk(lines), write = rewrites && !script;
  const plan = (voices: string[]) => againLines(p, lines, way, voices, rewrites ? script?.lines : undefined);
  const keyOf = (r: AgainLine, i: number) => `${way}:${i}:${r.who}:${r.text}`;
  const rows = plan([]), missing = rows.filter((r, i) => !takes.current.has(keyOf(r, i))), left = missing.length;
  const writeScript = async () => {
    if (busy) return;
    setError('');
    setBusy('Writing the new script…');
    const made = await messyRewrite(calm, p.keep).catch((e) => { console.error(e); return { lines: messyScript(calm, p.keep), by: 'code' as const }; });
    if (off.current) return;
    setScript({ lines: made.lines, plain: made.by === 'code' });
    setBusy('');
  };
  const name = way ? wayTitle(title, way, line ? all.findIndex((l) => l.id === line.id) + 1 || 1 : undefined) : '';
  const make = async () => {
    if (!way || busy) return;
    setError('');
    setBusy('Getting the voices…');
    try {
      const o = await recordingVoiceOptions(), rows = plan(o.voices.map((v) => v.id));
      for (const [i, r] of rows.entries()) {
        if (takes.current.has(keyOf(r, i))) continue;
        setBusy(rows.length > 1 ? `Recording line ${i + 1} of ${rows.length}…` : 'Recording the line…');
        const take = await createSpeech({ text: o.supportsDirections ? performanceText(r.text) : spokenText(r.text), voice: r.voice, accent: o.supportsAccent ? r.accent : '', direction: o.supportsDirections ? r.direction : '', expectedModel: o.model, way });
        takes.current.set(keyOf(r, i), take);
        if (off.current) return;
      }
      setBusy('Putting the new recording together…');
      await onMake(rows, rows.map((r, i) => takes.current.get(keyOf(r, i))!), way, name, (q) => off.current || setBusy(`Putting the new recording together… ${Math.round(q * 100)}%`));
    } catch (e) {
      console.error(e);
      if (!off.current) setError(`${saidOr(e, 'We couldn’t make the recording.')} Your recording is still here. Keep this window open to keep the lines that are ready.`);
    }
    if (!off.current) setBusy('');
  };
  const about = way !== 'messy' ? (lines.some((l) => l.ai?.from) ? 'The words go back to the version before Fast and messy.' : isMessyTalk(lines) ? 'Hesitations and listening noises are removed.' : 'The words stay the same. Any hesitations are removed.')
    : line ? 'The words stay the same. A few hesitations are added.'
    : !rewrites ? 'The words stay the same, and the voices say them again.'
    : `People hesitate, cut in and talk over each other, so the words change a little. The facts stay the same.${script ? '' : ' You read the new script before the voices are made.'}`;
  return (
    <Window title="Make it again as…" size="sm" steady={!line} onClose={onClose} closeDisabled={!!busy}
      actions={<>
        <button type="button" className="btn" disabled={!!busy} onClick={onClose}>Cancel</button>
        {write
          ? <AiButton type="button" className="btn primary" disabled={!!busy || !calm.length} working={!!busy} credits={1} uses="messyScript" onClick={() => void writeScript()}>Write the new script</AiButton>
          : <AiButton type="button" className="btn primary" disabled={!!busy || !way || !lines.length} working={!!busy} credits={left || undefined} uses={missing.map((r): AiUse => ['speech', r.text.length])} onClick={() => void make()}>{line ? 'Make the line again' : 'Make it again'}</AiButton>}
      </>}>
      <div className="way-again">
        {line && <p>“{spokenText(line.text)}”</p>}
        <WayChoice value={way} onChange={setChosen} only={other} disabled={!!busy} />
        {rewrites && script && <>
          {script.plain && <p role="status">We couldn’t use AI for the new script, so we made some simple changes. You can still use this script.</p>}
          <ol className="way-script" aria-label="The new script">{script.lines.map((l, i) => <li key={i} className={l.begins === 'over' ? 'over' : undefined}><b>{l.speaker}</b> {l.text}{l.begins !== 'after' && <small> ({l.begins === 'cuts' ? 'cuts in' : 'at the same time'})</small>}</li>)}</ol>
        </>}
        <p className="hint">{about} You get a new recording called “{name}”, and your original stays as it is.</p>
        {busy && <AiLiveLine>{busy}</AiLiveLine>}
        {error && <span className="error" role="alert">{error}</span>}
      </div>
    </Window>
  );
}
