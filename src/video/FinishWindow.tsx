import { useEffect, useState } from 'react';
import { NSelect } from '../components/Select';
import { findUses, formatBytes, type ArchiveItem } from '../lib/archive';
import { Window } from '../components/Window';
import { captionScript, LIBRARY_LIMIT, minutes, mp4Possible, pictureEnd, sameShape, sizeName, sizeOf, VIDEO_SIZES, type FinishChoices, type VideoFormat } from './finish';
import { usePhone } from '../lib/useMedia';
import { duration, type VideoProject } from './model';

// Finish (Ctrl E): one window that makes the finished video, for My Files and lessons, to download, or both.
// before: this project's finished video, if there is one already.
export function FinishWindow({ project: p, before, onMake, onClose }: { project: VideoProject; before: ArchiveItem | null; onMake: (c: FinishChoices) => void; onClose: () => void }) {
  const [c, setC] = useState<FinishChoices>({ library: true, download: false, format: 'mp4', width: p.width, height: p.height, smaller: false, captions: 'script', replace: false });
  const set = (x: Partial<FinishChoices>) => setC((v) => ({ ...v, ...x }));
  const [uses, setUses] = useState<Awaited<ReturnType<typeof findUses>> | null>(null);
  useEffect(() => {
    if (!before) return;
    let on = true;
    void findUses(before).then((u) => on && setUses(u), () => on && setUses([]));
    return () => void (on = false);
  }, [before?.id, Object.keys(before?.copies ?? {}).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const long = duration(p), size = sizeOf(long, c.width, c.height, c.smaller), full = sizeOf(long, c.width, c.height);
  const words = captionScript(p).length, seen = pictureEnd(p);
  const tooBig = c.library && size > LIBRARY_LIMIT;
  const mp4 = mp4Possible(long, c.width, c.height, c.smaller);
  return (
    <Window steady title="Finish the video" className="vf" contained="keys" onClose={onClose} onSubmit={() => onMake(mp4 ? c : { ...c, format: 'webm' })}
      note={<>{minutes(long)} · about {formatBytes(size)}{words > 0 ? (c.captions === 'script' ? ' · captions kept as the script' : ' · captions in the picture') : ''}</>}
      actions={<>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={(!c.library && !c.download) || tooBig || (!!before && c.library && uses === null)}>Make the video</button>
      </>}>
        <p>Make a video from this project. The project stays as it is, so you can change it and make the video again.</p>
        <div className="vf-list">
          <label className="vf-choice"><input type="checkbox" checked={c.library} onChange={(e) => set({ library: e.target.checked })} /><b>Add to My Files and lessons</b><small>Saved in My Files, ready for any lesson.{words > 0 && c.captions === 'script' ? ' Learners can turn the captions on or off.' : ''}</small></label>
          <label className="vf-choice"><input type="checkbox" checked={c.download} onChange={(e) => set({ download: e.target.checked })} /><b>Download a copy</b><small>To send, or to use outside ELT Suite.</small></label>
        </div>
        {before && c.library && (
          <div className="vf-list" role="radiogroup" aria-label="Your current video">
            <h3>You’ve already made a video from this project</h3>
            {uses === null ? <span role="status">Finding the lessons that use it…</span> : uses.length ? <><span>“{before.name}” is used in:</span><ul className="vf-uses">{uses.map((u, i) => <li key={i}>{u.lesson} · {u.task} ({u.cls})</li>)}</ul></> : <span>“{before.name}” is in My Files. No lesson uses it.</span>}
            <label className="vf-choice"><input type="radio" name="vf-again" checked={!c.replace} onChange={() => set({ replace: false })} /><b>Keep it and add a new one</b><small>{uses?.length ? 'Those lessons keep the old video.' : 'Both will be in My Files.'}</small></label>
            <label className="vf-choice"><input type="radio" name="vf-again" checked={c.replace} disabled={uses === null} onChange={() => set({ replace: true })} /><b>Replace it everywhere</b><small>{`Your current video will be deleted, ${uses?.length ? 'and those lessons will use the new one' : 'and the new one will replace it'}. You can’t undo this.`}</small></label>
          </div>
        )}
        {words > 0 && (
          <div className="vf-list" role="radiogroup" aria-label="Captions">
            <h3>Captions</h3>
            <label className="vf-choice"><input type="radio" name="vf-captions" checked={c.captions === 'script'} onChange={() => set({ captions: 'script' })} /><b>Learners turn the captions on or off</b><small>The captions are saved as the script, so learners can read along and loop a line.</small></label>
            <label className="vf-choice"><input type="radio" name="vf-captions" checked={c.captions === 'picture'} onChange={() => set({ captions: 'picture' })} /><b>Always in the picture</b><small>The captions are part of the picture, and they’re saved as the script too.</small></label>
          </div>
        )}
        <div className="vf-two">
          <label>Format
            <NSelect value={mp4 ? c.format : 'webm'} disabled={!mp4} onChange={(e) => set({ format: e.target.value as VideoFormat })}>
              <option value="mp4">MP4</option>
              <option value="webm">WebM</option>
            </NSelect>
          </label>
          <label>Size
            <NSelect value={`${c.width}x${c.height}`} onChange={(e) => { const [width, height] = e.target.value.split('x').map(Number); set({ width, height }); }}>
              {VIDEO_SIZES.map(([w, h]) => <option key={`${w}x${h}`} value={`${w}x${h}`}>{sizeName(w, h)}</option>)}
            </NSelect>
          </label>
        </div>
        {seen > 0 && long - seen > 0.5 && <p className="vf-warn">The pictures end at {minutes(seen)} and the video at {minutes(long)}. After that, you only see the background colour.</p>}
        {!sameShape(p, c.width, c.height) && <p className="vf-warn">This size is a different shape. The whole video fits inside it, with the background colour around it.</p>}
        <label className="vf-choice"><input type="checkbox" checked={c.smaller} onChange={(e) => set({ smaller: e.target.checked })} /><b>Smaller file</b><small>For email and phones. About {formatBytes(sizeOf(long, c.width, c.height, true))} instead of {formatBytes(full)}.</small></label>
        {!mp4 && <p className="vf-warn">We can’t make an MP4 of a video this long in this browser, so we’ll make a WebM. {c.smaller ? 'You can open it in Google Chrome or Edge.' : 'Choose Smaller file to try for an MP4.'}</p>}
        {tooBig && <p className="vf-warn" role="alert">This video is larger than 100 MB. {c.smaller ? 'Download it, or make it shorter.' : 'Choose Smaller file, or download it.'}</p>}
    </Window>
  );
}

export type Making = { stage: 'record' | 'up' | 'convert' | 'down' | 'save'; p: number; seconds: number };
const WHAT: Record<Making['stage'], string> = { record: 'Putting the pictures and sound together', up: 'Sending it to our servers for the MP4', convert: 'Making the MP4 on our servers', down: 'Getting the MP4', save: 'Adding it to My Files' };
export const makingWords = (m: Making) => WHAT[m.stage];

// While it is made. Only the first part needs this tab: after that the teacher can go on working.
export function MakingWindow({ m, onStop, onHide }: { m: Making; onStop: () => void; onHide: () => void }) {
  const here = m.stage === 'record', phone = usePhone();
  return (
    <Window title="Making your video…" label="Making your video" size="sm" className="vf" contained="keys" onClose={onHide} closeDisabled={here}
      actions={here ? <button type="button" className="btn" onClick={onStop}>Stop</button> : <button type="button" className="btn primary" onClick={onHide}>Carry on working</button>}>
        <div className="vf-bar" role="progressbar" aria-label="Making your video" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(m.p * 100)}><span style={{ width: `${Math.round(m.p * 100)}%` }} /></div>
        <div className="vf-now" role="status"><span>{WHAT[m.stage]}</span>{here ? <span>{minutes(m.p * m.seconds)} of {minutes(m.seconds)}</span> : m.stage !== 'convert' && <span>{Math.round(m.p * 100)}%</span>}</div>
        <p>{here ? phone ? 'Stay on this page until the video is ready.' : 'Keep this tab open and in front until it’s ready.' : phone ? 'You can carry on working here, and we’ll tell you when the video is ready.' : 'You can carry on working. Keep this tab open, and we’ll tell you when the video is ready.'}</p>
    </Window>
  );
}
