import { PField, PFold, PSeg } from '../editor/ElementPanel';
import { PanePicture } from '../editor/PanePicture';
import type { ActivityPicture } from './model';

/** A picture on a card, in the activity's tab: the picture itself, what it shows in words, and how it fits its
 * frame and prints, folded. It is added from the one picture window and stays private to the activity. */
export function ActivityPictureSettings({ label = 'Picture', add = 'Add a picture', words = label === 'Picture' ? 'Picture description' : 'Description of this picture', picture, about, onChange }: { label?: string; add?: string; /** The label of its description. */ words?: string; picture?: ActivityPicture; /** The words the picture goes with, for a description to start from. */ about: string; onChange: (picture: ActivityPicture | undefined) => void }) {
  const fit = picture?.fit ?? 'cover', at = (picture?.position ?? '50% 50%').split(' ').map(v => Number.parseFloat(v));
  const change = (patch: Partial<ActivityPicture>) => onChange({ ...picture!, ...patch });
  return <>
    <div className="el-field"><span className="el-label">{label}</span>
      <PanePicture own value={picture?.src ?? ''} label={label} add={add} onChange={(src, alt) => onChange(src ? { fit: 'cover', ...picture, src, alt: alt || picture?.alt || about } : undefined)} /></div>
    {picture?.src && <PField label={words} value={picture.alt} placeholder="Describe the picture for learners who can’t see it" set={alt => change({ alt })} />}
    {picture?.src && <PFold title="Fit and print" name="activity-picture" now={fit === 'contain' ? 'The whole picture' : picture.bw ? 'Fills the frame, in black and white too' : 'Fills the frame'}>
      <PSeg label="Fit" value={fit} options={[['cover', 'Fill the frame'], ['contain', 'Show the whole picture']] as const} set={v => change({ fit: v })} />
      {fit === 'cover' && ['Horizontal framing', 'Vertical framing'].map((name, n) => <label key={name} className="el-field"><span className="el-label">{name}</span><input type="range" min="0" max="100" aria-label={name} value={at[n] ?? 50} onChange={e => { const next = [at[0] ?? 50, at[1] ?? 50]; next[n] = Number(e.target.value); change({ position: next.map(v => `${v}%`).join(' ') }); }} /></label>)}
      <div className="el-field"><span className="el-label">Black-and-white version, for printing</span><PanePicture own value={picture.bw ?? ''} label="Black-and-white version" add="Add a version" onChange={bw => change({ bw })} /></div>
    </PFold>}
  </>;
}
