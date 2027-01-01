import { useRef, useState } from 'react';
import { photoNamed } from '../../lib/picturePrepare';
import { usePhone } from '../../lib/useMedia';
import type { MenuItem } from '../ContextMenu';
import { PhoneSheet, SheetRow } from './PhoneSheet';

type Row = Exclude<MenuItem, 'sep'>;
/** Adding a photo, the same everywhere. On a phone `open` is a sheet with Take a photo and Photos from this phone; on a
 *  computer it is the file chooser, as ever. `fields` stays on the page while either is open, never inside what closes.
 *  The camera is the phone's own (`capture`): many phones don't offer it in their file chooser. */
export function usePhotos(onFiles: (files: File[]) => void, { title, many, front, label, accept = 'image/*', also }: {
  /** The sheet's name. */ title: string; /** Several can be chosen at once. */ many?: boolean; /** A photo of yourself. */ front?: boolean;
  /** What a screen reader calls the chooser. */ label?: string; accept?: string; /** Another way, under the two. */ also?: Row;
}) {
  const phone = usePhone(), camera = useRef<HTMLInputElement>(null), file = useRef<HTMLInputElement>(null), [asking, setAsking] = useState(false);
  const take = () => camera.current?.click(), choose = () => file.current?.click(), close = () => setAsking(false);
  const rows: Row[] = [{ label: 'Take a photo', icon: 'camera', onClick: take }, { label: 'Photos from this phone', icon: 'picture', onClick: choose }];
  const fields = <>
    {phone && <input ref={camera} type="file" accept="image/*" capture={front ? 'user' : 'environment'} hidden aria-label="Take a photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFiles([photoNamed(f)]); }} />}
    <input ref={file} type="file" accept={accept} multiple={many} hidden aria-label={label} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) onFiles(l); }} />
    {asking && phone && <PhoneSheet title={title} overClass="over-windows" onClose={close}>{[...rows, ...(also ? [also] : [])].map((r) => <SheetRow key={r.label} icon={r.icon} label={r.label} onClick={() => { close(); r.onClick(); }} />)}</PhoneSheet>}
  </>;
  return { phone, rows, take, choose, open: () => (phone ? setAsking(true) : choose()), fields };
}
export type Photos = ReturnType<typeof usePhotos>;

/** The same two rows in a window or a sheet that is already open. `again`: one is in, so the camera is offered for the next. */
export function PhotoRows({ photos, again, disabled }: { photos: Photos; again?: boolean; disabled?: boolean }) {
  return <div className="photo-rows">{photos.rows.map((r, i) => <SheetRow key={i} icon={r.icon} label={again && !i ? 'Take another photo' : r.label} disabled={disabled} onClick={r.onClick} />)}</div>;
}
