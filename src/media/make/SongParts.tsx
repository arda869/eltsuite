import { songUse } from './cost';
import { AiButton } from '../../components/AiMark';
import { NSelect } from '../../components/Select';
import type { SongBrief } from '../../lib/songs';
import { lengthName, MUSIC_STYLES, OWN_STYLE, SONG_LENGTHS } from '../../lib/makeSound';
import { Field, More } from './bits';
import type { Song, SongMode } from './useSong';

// The parts only a song has: its settings, its lyrics on the page, and hearing the singing and the music apart.
export function SongSettings({ brief, edit, disabled, children }: { brief: SongBrief; edit: (p: Partial<SongBrief>) => void; disabled: boolean; children?: React.ReactNode }) {
  const known = MUSIC_STYLES.find((s) => s.value === brief.style);
  return <>
    <div className="mks-pair">
      <Field label="Music style"><NSelect aria-label="Music style" disabled={disabled} value={known ? known.value : OWN_STYLE} onChange={(e) => edit({ style: e.target.value })}>{MUSIC_STYLES.map((s) => <option key={s.name} value={s.value}>{s.name}</option>)}<option value={OWN_STYLE}>Your own style</option></NSelect></Field>
      {known ? <p className="mks-hint">{known.hint}</p> : <input className="mks-in" aria-label="Your own style" autoFocus maxLength={190} disabled={disabled} value={brief.style.replace(OWN_STYLE, '')} placeholder="Relaxed jazz with piano and clear vocals" onChange={(e) => edit({ style: OWN_STYLE + e.target.value })} />}
    </div>
    <Field label="Length"><NSelect aria-label="Length" disabled={disabled} value={brief.duration} onChange={(e) => edit({ duration: Number(e.target.value) })}>{SONG_LENGTHS.map((n) => <option key={n} value={n}>{lengthName(n)}</option>)}</NSelect></Field>
    <More>
      <Field label="Singing"><NSelect aria-label="Singing" disabled={disabled} value={brief.delivery} onChange={(e) => edit({ delivery: e.target.value })}><option value="Solo singer">One singer</option><option value="Group singing">A group</option><option value="Call and response">Call and response</option></NSelect></Field>
      {children}
      <Field label="Language to practise"><input value={brief.focus} maxLength={1000} disabled={disabled} placeholder="Daily routines, the present simple" onChange={(e) => edit({ focus: e.target.value })} /></Field>
    </More>
  </>;
}

const MODES: [SongMode, string][] = [['full', 'Full song'], ['instrumental', 'Sing-along'], ['vocals', 'Singing only']];
export function Hearing({ s, mode, onMode }: { s: Song; mode: SongMode; onMode: (m: SongMode) => void }) {
  const st = s.stems, one = s.version?.asOne;
  return <div className="mks-hearing">
    <div className="seg mks-seg" role="group" aria-label="What to play">{MODES.map(([k, label]) => <button key={k} type="button" aria-pressed={mode === k} className={mode === k ? 'on' : ''} disabled={k !== 'full' && st?.status !== 'complete'} onClick={() => onMode(k)}>{label}</button>)}</div>
    {st?.status === 'working' && <p className="mks-hint" role="status">Making the sing-along… {Math.round(st.progress * 100)}% <button type="button" className="mks-link" onClick={() => s.asOne(true)}>Go on without the sing-along</button></p>}
    {st?.status === 'failed' && <p className="mks-hint" role="alert">{st.error} <button type="button" className="mks-link" onClick={s.again}>Try again</button> <button type="button" className="mks-link" onClick={() => s.asOne(true)}>Go on without the sing-along</button></p>}
    {one && <p className="mks-hint">This song is one track, with no sing-along. <button type="button" className="mks-link" onClick={() => s.asOne(false)}>Make the sing-along</button></p>}
  </div>;
}
export const Versions = ({ s }: { s: Song }) => s.work.versions.length > 1 ? <Field label="Version"><NSelect aria-label="Version" value={s.work.at} onChange={(e) => s.choose(Number(e.target.value))}>{s.work.versions.map((v, i) => <option key={v.id} value={i}>{i + 1}{i === s.work.versions.length - 1 ? ' · newest' : ''}</option>)}</NSelect></Field> : null;
export const Another = ({ s }: { s: Song }) => <AiButton type="button" className="btn" credits={1} uses={songUse(s.work.brief)} disabled={s.busy || !s.wordsReady} onClick={() => void s.run('song')}>Make another version</AiButton>;
