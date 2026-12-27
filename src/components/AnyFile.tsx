import { Opening } from './Waiting';
import { useEffect, useState } from 'react';
import type { SharedDoc } from '../lib/sharedDocs';
import { downloadAnyFile, extOf, fileKindName, sizeText } from '../lib/fileStore';
import { isImageFile, openPictures, pictureOfDoc } from '../lib/pictures';
import { FileIcon } from './FileIcon';
import { UiIcon } from './UiIcon';

// A file ELT Suite doesn't open itself: what it is, and a button to download it. A picture shows, for
// someone who comes to it by its link; in a list it opens over the page instead (lib/pictures.ts).
export function AnyFile({ d }: { d: SharedDoc }) {
  const f = d.file;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const picture = isImageFile(d);
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!picture) return;
    let on = true, made = '';
    pictureOfDoc(d).load().then((u) => { made = u; if (on) setSrc(u); else URL.revokeObjectURL(u); }, () => on && setErr('We couldn’t show this picture just now. You can still download it.'));
    return () => { on = false; if (made) URL.revokeObjectURL(made); };
  }, [d.id, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return <Opening />;
  const x = extOf(f.name);
  const name = d.title.toLowerCase().endsWith('.' + x) || !x ? d.title : `${d.title}.${x}`;
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      await downloadAnyFile(d.id, { ...f, name }, name);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'We couldn’t download the file just now. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="anyf">
      <div className="anyf-card">
        {picture && src ? <button type="button" className="anyf-pic" aria-label={`See ${name} larger`} onClick={() => openPictures([pictureOfDoc(d)], 'd:' + d.id)}><img src={src} alt={d.title} /></button> : <FileIcon kind="file" size={72} sub={x || 'file'} />}
        <h1 className="anyf-name">{name}</h1>
        <p className="anyf-meta">
          {fileKindName(f.name)} · {sizeText(f.bytes)} · from {d.ownerName}
        </p>
        {!picture && <p className="anyf-about">ELT Suite can’t show this kind of file. Download it and open it in the app you use for it.</p>}
        <button type="button" className="btn primary" onClick={() => void go()} disabled={busy}>
          <UiIcon name="import" size={16} /> {busy ? 'Downloading…' : 'Download'}
        </button>
        {err && <p className="anyf-err" role="alert">{err}</p>}
      </div>
    </div>
  );
}
