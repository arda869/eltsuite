import { useState } from 'react';
import { NSelect } from '../components/Select';
import { Fold } from '../components/Fold';
import { Choice, Do, Row } from '../media/PaneRows';
import { sizeName, VIDEO_SIZES } from './finish';
import { end, length, time, type VideoAsset, type VideoClip, type VideoProject, type VideoTrack } from './model';

// The pane at the right: the whole video, or what was clicked (a clip or a track) and nothing else.

export function VideoSettings({ p, locked, setVideo }: { p: VideoProject; locked: boolean; setVideo: (patch: Partial<Pick<VideoProject, 'width' | 'height' | 'background'>>, group?: string) => void }) {
  return (
    <>
      <label className="field"><span>Size</span>
        <NSelect aria-label="Size" value={`${p.width}x${p.height}`} disabled={locked} onChange={(e) => { const [width, height] = e.target.value.split('x').map(Number); setVideo({ width, height }); }}>
          {VIDEO_SIZES.map(([w, h]) => <option key={`${w}x${h}`} value={`${w}x${h}`}>{sizeName(w, h)}</option>)}
        </NSelect>
      </label>
      <label className="field"><span>Background</span><input type="color" value={p.background} disabled={locked} onChange={(e) => setVideo({ background: e.target.value }, 'background')} /></label>
    </>
  );
}

export function TrackSettings({ p, track, locked, setTrack, moveTrack }: {
  p: VideoProject; track: VideoTrack; locked: boolean;
  setTrack: (id: string, patch: Partial<VideoTrack>, group?: string) => void;
  moveTrack: (id: string, by: -1 | 1) => void;
}) {
  const at = p.tracks.findIndex((t) => t.id === track.id);
  return (
    <>
      <label className="field"><span>Name</span><input aria-label="Track name" value={track.name} maxLength={80} disabled={locked} onChange={(e) => setTrack(track.id, { name: e.target.value }, 'name' + track.id)} /></label>
      {track.kind !== 'audio' && <span className="hint">Tracks higher in the list appear in front.</span>}
      <div className="sx-dos">
        <Do icon="moveUp" off={locked || at === 0} onClick={() => moveTrack(track.id, -1)}>Move up</Do>
        <Do icon="moveDown" off={locked || at === p.tracks.length - 1} onClick={() => moveTrack(track.id, 1)}>Move down</Do>
      </div>
    </>
  );
}

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
export function ClipSettings({ p, clip, clipTrack, asset, name, locked, setClip, moveTo, dos }: {
  p: VideoProject; name: string; clip: VideoClip; clipTrack?: VideoTrack; asset?: VideoAsset; locked: boolean;
  setClip: (patch: Partial<VideoClip>, group?: string) => void;
  moveTo: (track: string) => void;
  dos: { label: string; icon: string; off: boolean; danger?: boolean; run: () => void }[];
}) {
  const [open, setOpen] = useState('');
  const words = clip.text !== undefined, seen = clipTrack?.kind !== 'audio', sounds = !words && asset?.kind !== 'image';
  const slide = (label: string, key: 'gain' | 'scale' | 'opacity' | 'x' | 'y' | 'fadeIn' | 'fadeOut', max: number, say: (v: number) => string, step = 0.05, min = 0) => (
    <Row label={label} value={say(clip[key])}>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={clip[key]} disabled={locked} onChange={(e) => setClip({ [key]: Number(e.target.value) }, key + clip.id)} />
    </Row>
  );
  const percent = (v: number) => `${Math.round(v * 100)}%`, seconds = (v: number) => (v ? `${v.toFixed(1)} s` : 'None');
  const number = (label: string, value: number, change: (v: number) => void) => (
    <label className="field"><span>{label}</span><input aria-label={label} type="number" step={0.1} min={0} value={Number(value.toFixed(2))} disabled={locked} onChange={(e) => { if (e.target.value !== '') change(Number(e.target.value)); }} /></label>
  );
  const tracks = p.tracks.filter((t) => t.kind === clipTrack?.kind), fade = Math.max(0.1, Math.min(5, length(clip)));
  return (
    <>
      <h4>{words ? 'Caption' : name || 'Clip'}</h4>
      <span className="sx-when">{time(clip.at)} to {time(end(clip))}</span>
      {words && <label className="field"><span className="sr">Words</span><textarea aria-label="Caption" value={clip.text} rows={3} maxLength={2000} disabled={locked} onChange={(e) => setClip({ text: e.target.value }, 'text' + clip.id)} /></label>}
      {sounds && slide('Volume', 'gain', 2, percent)}
      {sounds && (
        <label className="field"><span>Speed</span>
          <NSelect aria-label="Speed" value={clip.speed || 1} disabled={locked} onChange={(e) => setClip({ speed: Number(e.target.value), fadeIn: 0, fadeOut: 0 })}>
            {SPEEDS.map((v) => <option value={v} key={v}>{v === 1 ? 'Normal' : `${v}×`}</option>)}
          </NSelect>
        </label>
      )}
      {seen && !words && <Choice label="In the frame" names={['Show the whole picture', 'Fill']} value={clip.fit === 'cover' ? 1 : 0} off={locked} onPick={(i) => setClip({ fit: i ? 'cover' : 'contain' })} />}
      <div>
        {seen && (
          <Fold id="place" title="Size and place" open={open} setOpen={setOpen}>
            {slide('Size', 'scale', 3, percent, 0.05, 0.1)}
            {slide('Across', 'x', 1, percent, 0.01)}
            {slide('Down', 'y', 1, percent, 0.01)}
            {slide('Opacity', 'opacity', 1, percent)}
          </Fold>
        )}
        <Fold id="fade" title="Fade in and out" open={open} setOpen={setOpen}>
          {slide('Fade in', 'fadeIn', fade, seconds, 0.1)}
          {slide('Fade out', 'fadeOut', fade, seconds, 0.1)}
        </Fold>
        <Fold id="times" title="Exact times" open={open} setOpen={setOpen}>
          <div className="vx-pair">
            {number('Starts at', clip.at, (at) => setClip({ at }))}
            {number('Lasts', length(clip), (v) => setClip({ out: clip.in + v * (clip.speed || 1) }))}
          </div>
          {sounds && <div className="vx-pair">
            {number('Use from', clip.in, (v) => setClip({ in: v }))}
            {number('Use to', clip.out, (out) => setClip({ out }))}
          </div>}
          {tracks.length > 1 && (
            <label className="field"><span>Track</span>
              <NSelect aria-label="Move to track" value={clipTrack?.id} disabled={locked} onChange={(e) => moveTo(e.target.value)}>
                {tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </NSelect>
            </label>
          )}
        </Fold>
      </div>
      {asset?.credit && <div className="vx-credit"><b>Credit</b><span>{asset.credit}</span><small>Added to the finished video’s details for you.</small></div>}
      <div className="sx-dos vx-dos">{dos.map((d) => <Do key={d.label} icon={d.icon} off={d.off} danger={d.danger} onClick={d.run}>{d.label}</Do>)}</div>
    </>
  );
}
