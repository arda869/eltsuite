import { tapWords } from '../lib/tapWords';
import { NSelect } from '../components/Select';
import { PlayIcon } from './Timeline';
import type { ReactNode } from 'react';
import type { Project, Line, Clip } from '../lib/mix';

// The script in the pane: who speaks, what they say, and the sound cues between, in the order they are heard.
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function RecordingTranscript({ project, onLine, onEffect, onSeek, onAdd, tool }: { project: Project; onLine: (id: string, patch: Partial<Line>) => void; onEffect: (track: string, id: string, patch: Partial<Clip>) => void; onSeek: (at: number) => void; onAdd: () => void; /** What a line can do besides being played. */ tool?: (l: Line) => ReactNode }) {
  const voices = project.tracks.filter((t) => t.kind === 'voice');
  const rows = [
    ...project.lines.map((l) => ({ at: l.a, id: l.id, line: l as Line | null, effect: null as null | { track: string; clip: Clip } })),
    ...project.tracks.filter((t) => t.kind === 'sfx').flatMap((t) => t.clips.filter((c) => c.caption).map((c) => ({ at: c.at, id: c.id, line: null, effect: { track: t.id, clip: c } }))),
  ].sort((a, b) => a.at - b.at);
  if (!rows.length) return <div className="sx-script-empty"><p>{tapWords('No script yet. Click a clip and choose Write a script from this clip, or type it yourself.')}</p><button type="button" className="btn" onClick={onAdd}>Add a line</button></div>;
  return (
    <div className="sx-lines" aria-label="Recording script" role="group">
      {rows.map((row) => (
        <div key={row.id} className={'sx-lineof' + (row.effect ? ' effect' : '')}>
          <header>
            {row.line
              ? voices.length > 1 || row.line.who
                ? <NSelect aria-label="Speaker" value={row.line.track ?? voices[0]?.id ?? ''} onChange={(e) => onLine(row.id, { track: e.target.value, who: undefined })}>{voices.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</NSelect>
                : <b>{voices[0]?.name}</b>
              : <b>Sound effect</b>}
            <button type="button" className="sx-playline" onClick={() => onSeek(row.at)} aria-label={`Play from ${clock(row.at)}`}><PlayIcon size={11} />{clock(row.at)}</button>
            {row.line && tool?.(row.line)}
          </header>
          {row.line
            ? <textarea aria-label={`Script at ${clock(row.at)}`} value={row.line.text} rows={1} onChange={(e) => onLine(row.id, { text: e.target.value })} />
            : <input aria-label={`Sound cue at ${clock(row.at)}`} value={row.effect!.clip.caption ?? ''} onChange={(e) => onEffect(row.effect!.track, row.id, { caption: e.target.value })} />}
        </div>
      ))}
    </div>
  );
}
