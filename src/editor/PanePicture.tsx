import { useState } from 'react';
import { PictureDialog } from './Picture';
import { useImageSrc } from '../lib/imageSrc';
import { useEditorClass } from './context';

// A picture in an item's settings: the picture itself, small. Press it to change it in the one picture
// window (Picture.tsx); the × takes it out. With no picture yet it is a tile to press.
export function PanePicture({ value, label, add, plain = false, own = false, onChange }: { value: string; /** “Photo 1”. */ label: string; /** “Add a photo”. */ add: string; /** The picture shows just above: only a button to change it. */ plain?: boolean; /** It stays private to the activity it is in, not the class's own. */ own?: boolean; onChange: (src: string, alt?: string) => void }) {
  const { classId } = useEditorClass();
  const url = useImageSrc(classId, value);
  const [choosing, setChoosing] = useState(false);
  const chooser = choosing && <PictureDialog classId={classId} onClose={() => setChoosing(false)} pick={{ title: value ? 'Change the picture' : 'Add a picture', options: null, task: !own, onPick: (src, about) => onChange(src, about.alt) }} />;
  if (plain && value) return <><button type="button" className="btn small-btn el-wide" onClick={() => setChoosing(true)}>Change the picture</button>{chooser}</>;
  return (
    <span className={'el-pic' + (value ? '' : ' is-empty')}>
      <button type="button" className="el-pic-open" disabled={!classId} aria-label={value ? `Change ${label.toLowerCase()}` : add} data-tip={value ? 'Change it' : undefined} onClick={() => setChoosing(true)}>
        {value ? url && <img src={url} alt="" draggable={false} /> : `+ ${add}`}
      </button>
      {value && <button type="button" className="el-pic-x" aria-label={`Remove ${label.toLowerCase()}`} onClick={() => onChange('')}>×</button>}
      {chooser}
    </span>
  );
}
