import './way.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AiButton } from '../components/AiMark';
import { Window } from '../components/Window';
import { AiLiveLine } from '../ai/live/AiLive';
import type { Line, Project } from '../lib/mix';
import { againLines, voicedLines, type AgainLine } from '../lib/remake';
import { createSpeech, recordingVoiceOptions, type SpeechTake } from '../lib/speech';
import { performanceText, spokenText } from '../lib/performanceText';
import { WAYS, type Way } from '../lib/listeningWays';
import { WAY_NAMES, wayTitle } from '../../functions/speech/ways.js';
import { WayChoice } from './WayChoice';

/** How the AI voices speak, in a recording's or a line's details. */
export const WayNow = ({ way }: { way: Way }) => <dl className="way-now"><dt>How people speak</dt><dd>{WAY_NAMES[way]}</dd></dl>;

// “Make it again as…”: the same words in another way of speaking (or Fast and messy once more, as no two are the same), one line or the whole recording. It is always a new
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
  const keyOf = (l: Line) => `${way}:${l.id}`;
  const left = lines.filter((l) => !takes.current.has(keyOf(l))).length;
  const name = way ? wayTitle(title, way, line ? all.findIndex((l) => l.id === line.id) + 1 || 1 : undefined) : '';
  const make = async () => {
    if (!way || busy) return;
    setError('');
    setBusy('Getting the voices…');
    try {
      const o = await recordingVoiceOptions(), rows = againLines(p, lines, way, o.voices.map((v) => v.id));
      for (const [i, r] of rows.entries()) {
        if (takes.current.has(keyOf(r.line))) continue;
        setBusy(rows.length > 1 ? `Recording line ${i + 1} of ${rows.length}…` : 'Recording the line…');
        const take = await createSpeech({ text: o.supportsDirections ? performanceText(r.text) : spokenText(r.text), voice: r.voice, accent: o.supportsAccent ? r.accent : '', direction: o.supportsDirections ? r.direction : '', expectedModel: o.model, way });
        takes.current.set(keyOf(r.line), take);
        if (off.current) return;
      }
      setBusy('Saving the new recording…');
      await onMake(rows, rows.map((r) => takes.current.get(keyOf(r.line))!), way, name, (q) => off.current || setBusy(`Saving the new recording… ${Math.round(q * 100)}%`));
    } catch (e) {
      console.error(e);
      if (!off.current) setError(`${(e as Error).message || 'We couldn’t make it just now.'} Your recording is still here, and the lines that are ready are kept while this is open.`);
    }
    if (!off.current) setBusy('');
  };
  return (
    <Window title="Make it again as…" size="sm" onClose={onClose} closeDisabled={!!busy}
      actions={<>
        <button type="button" className="btn" disabled={!!busy} onClick={onClose}>Cancel</button>
        <AiButton type="button" className="btn primary" disabled={!!busy || !way || !lines.length} working={!!busy} credits={left || undefined} onClick={() => void make()}>{line ? 'Make the line again' : 'Make it again'}</AiButton>
      </>}>
      <div className="way-again">
        {line && <p>“{spokenText(line.text)}”</p>}
        <WayChoice value={way} onChange={setChosen} only={other} disabled={!!busy} />
        <p className="hint">The words stay the same.{way === 'messy' ? ' A few hesitations are added.' : ' Any hesitations are taken out.'} It is a new recording called “{name}”, and this one stays as it is.</p>
        {busy && <AiLiveLine>{busy}</AiLiveLine>}
        {error && <span className="error" role="alert">{error}</span>}
      </div>
    </Window>
  );
}
