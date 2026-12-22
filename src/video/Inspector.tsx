import type { ReactNode } from 'react';
import { NSelect } from '../components/Select';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import { sizeName, VIDEO_SIZES } from './finish';
import { length, type VideoAsset, type VideoClip, type VideoProject, type VideoTrack } from './model';

// The right column: the clip that is picked, else the track that is picked, else the whole video.
export function Inspector({ p, clip, clipTrack, asset, track, locked, setClip, moveTo, setTrack, moveTrack, setVideo }: {
  p: VideoProject;
  clip?: VideoClip;
  clipTrack?: VideoTrack;
  asset?: VideoAsset;
  track?: VideoTrack;
  locked: boolean;
  setClip: (patch: Partial<VideoClip>, group?: string) => void;
  moveTo: (track: string) => void;
  setTrack: (id: string, patch: Partial<VideoTrack>, group?: string) => void;
  moveTrack: (id: string, by: -1 | 1) => void;
  setVideo: (patch: Partial<Pick<VideoProject, 'width' | 'height' | 'background'>>, group?: string) => void;
}) {
  const n = (label: string, value: number, key: keyof VideoClip) => <ClipNumber label={label} value={value} disabled={locked} change={(v) => setClip({ [key]: v })} />;
  const words = clip?.text !== undefined;
  return (
    <aside className="sx-insp" aria-label={clip ? 'Clip settings' : track ? 'Track settings' : 'This video'}>
      {clip ? (
        <>
          <h4>Clip settings</h4>
          <div className="vx-fields">
            <b>{words ? 'Caption' : asset?.name || 'Media clip'}</b>
            {words && <label>Caption<textarea value={clip.text} rows={3} maxLength={2000} disabled={locked} onChange={(e) => setClip({ text: e.target.value }, 'text' + clip.id)} /></label>}
            <div className="vx-pair">
              {n('Timeline start', clip.at, 'at')}
              <ClipNumber label="Duration" value={length(clip)} disabled={locked} change={(v) => setClip({ out: clip.in + v * (clip.speed || 1) })} />
            </div>
            {!words && (
              <>
                <label>Playback speed
                  <NSelect value={clip.speed || 1} disabled={locked} onChange={(e) => setClip({ speed: Number(e.target.value), fadeIn: 0, fadeOut: 0 })}>
                    {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((v) => <option value={v} key={v}>{v}×</option>)}
                  </NSelect>
                </label>
                <label>Volume · {Math.round(clip.gain * 100)}%
                  <input type="range" min={0} max={2} step={0.05} value={clip.gain} disabled={locked} onChange={(e) => setClip({ gain: Number(e.target.value) }, 'gain' + clip.id)} />
                </label>
              </>
            )}
            {clipTrack?.kind === 'video' && (
              <label>Frame
                <NSelect value={clip.fit} disabled={locked} onChange={(e) => setClip({ fit: e.target.value as VideoClip['fit'] })}>
                  <option value="contain">Fit whole picture</option>
                  <option value="cover">Crop to fill</option>
                </NSelect>
              </label>
            )}
            <More name="Position and fades">
              <div className="vx-pair">{n('Scale', clip.scale, 'scale')}{n('Opacity', clip.opacity, 'opacity')}</div>
              <div className="vx-pair">{n('Horizontal position', clip.x, 'x')}{n('Vertical position', clip.y, 'y')}</div>
              <div className="vx-pair">{n('Fade in', clip.fadeIn, 'fadeIn')}{n('Fade out', clip.fadeOut, 'fadeOut')}</div>
            </More>
            <More name="Source and track">
              <div className="vx-pair">{n('Source in', clip.in, 'in')}{n('Source out', clip.out, 'out')}</div>
              <label>Move to track
                <NSelect value={clipTrack?.id} disabled={locked} onChange={(e) => moveTo(e.target.value)}>
                  {p.tracks.filter((t) => t.kind === clipTrack?.kind).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </NSelect>
              </label>
            </More>
          </div>
        </>
      ) : track ? (
        <>
          <h4>Track</h4>
          <div className="vx-fields">
            <label>Track name<input value={track.name} maxLength={80} disabled={locked} onChange={(e) => setTrack(track.id, { name: e.target.value }, 'name' + track.id)} /></label>
            {track.kind !== 'audio' && <span className="hint">Upper tracks appear in front.</span>}
            <div className="vx-actions">
              <button type="button" className="vx-button" disabled={locked || p.tracks[0].id === track.id} onClick={() => moveTrack(track.id, -1)}><UiIcon name="moveUp" size={16} /> Move up</button>
              <button type="button" className="vx-button" disabled={locked || p.tracks[p.tracks.length - 1].id === track.id} onClick={() => moveTrack(track.id, 1)}><UiIcon name="moveDown" size={16} /> Move down</button>
            </div>
          </div>
        </>
      ) : (
        <>
          <h4>This video</h4>
          <div className="vx-fields">
            <label>Size
              <NSelect value={`${p.width}x${p.height}`} disabled={locked} onChange={(e) => { const [width, height] = e.target.value.split('x').map(Number); setVideo({ width, height }); }}>
                {VIDEO_SIZES.map(([w, h]) => <option key={`${w}x${h}`} value={`${w}x${h}`}>{sizeName(w, h)}</option>)}
              </NSelect>
            </label>
            <label>Background<input type="color" value={p.background} disabled={locked} onChange={(e) => setVideo({ background: e.target.value }, 'background')} /></label>
            <span className="hint">The background shows wherever a picture doesn’t fill the video.</span>
            <span className="hint">Click a clip to change it, or a track’s name to rename or move it. Drag a clip to move it, and drag either edge to trim it.</span>
          </div>
        </>
      )}
    </aside>
  );
}

function More({ name, children }: { name: string; children: ReactNode }) {
  return <details className="vx-inspector-more" onToggle={(e) => (e.currentTarget.dataset.open = String(e.currentTarget.open))}><summary>{name}<Chevron /></summary>{children}</details>;
}

function ClipNumber({ label, value, change, disabled }: { label: string; value: number; change: (n: number) => void; disabled: boolean }) {
  return (
    <label>
      {label}
      <input aria-label={label} type="number" step={0.1} min={0} value={Number(value.toFixed(3))} disabled={disabled} onChange={(e) => { if (e.target.value !== '') change(Number(e.target.value)); }} />
    </label>
  );
}
