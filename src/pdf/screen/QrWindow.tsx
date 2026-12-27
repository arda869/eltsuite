import { useEffect, useState } from 'react';
import { AddWindow } from '../../components/AddWindow';
import { ArchivePicker } from '../../editor/Picture';
import { mediaIn, type ArchiveItem } from '../../lib/archive';
import { useTeacherClasses } from '../../lib/coteach';
import { learnOrigin } from '../../lib/site';
import { ArtBody, type Art } from '../Art';

// A recording or a video as a QR code. A learner opens it on a phone without signing in, so a file from
// My Files is kept with a class first: only a class's sounds and videos open that way.
type Code = Extract<Art, { kind: 'qr' }>;
export function QrWindow({ uid, onAdd, onClose }: { uid: string; onAdd: (a: Code) => void; onClose: () => void }) {
  const [from, setFrom] = useState<'files' | 'link'>('files'), [item, setItem] = useState<ArchiveItem | null>(null), [cls, setCls] = useState(''), [title, setTitle] = useState(''), [link, setLink] = useState(''), [video, setVideo] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const { classes } = useTeacherClasses(uid), open = (classes ?? []).filter((c) => (c as { status?: string }).status !== 'deleted' && (c as { status?: string }).status !== 'archived');
  useEffect(() => { if (!cls && open.length === 1) setCls(open[0].id); }, [open.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const web = (() => { try { const u = new URL(/^https?:/i.test(link.trim()) ? link.trim() : 'https://' + link.trim()); return u.hostname.includes('.') ? u.href : ''; } catch { return ''; } })();
  const ready = !busy && !!title.trim() && (from === 'link' ? !!web : !!item && !!cls);
  const add = async () => {
    setError('');
    if (from === 'link') return onAdd({ kind: 'qr', url: web, title: title.trim(), video });
    setBusy('Making the code…');
    try {
      const id = await mediaIn(uid, item!, cls);
      onAdd({ kind: 'qr', url: `${learnOrigin()}/play/${cls}/${id}`, title: title.trim(), video: item!.kind === 'video' });
    } catch (e) { console.error('pdf qr', e); setBusy(''); setError('We couldn’t make a code for that one. Check your connection and try again, or choose another recording.'); }
  };
  return (
    <AddWindow title="Add a sound or video as a QR code" source={from} onSource={(k) => { setFrom(k); setError(''); }} onClose={onClose} status={busy || error || undefined}
      sources={[{ k: 'files', label: 'My Files', icon: 'folder', about: 'Your recordings and videos.' }, { k: 'link', label: 'A link', icon: 'link', about: 'A page on the web: a video, a song or a recording.' }]}
      options={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!ready} onClick={() => void add()}>Add the code</button></>}>
      {from === 'files' && !item ? <ArchivePicker uid={uid} kind="sound" busy={!!busy} onPick={(l) => { if (l[0]) { setItem(l[0]); setTitle(l[0].name.replace(/\.\w{2,4}$/, '')); } }} /> : (
        <div className="qrw">
          <div className="qrw-f">
            {from === 'link' ? <>
              <label className="field"><span>Link</span><input className="input" type="url" inputMode="url" value={link} placeholder="https://" onChange={(e) => setLink(e.target.value)} />{link.trim() && !web && <small role="status">That doesn’t look like a web address yet.</small>}</label>
              <div className="field"><span>What does the code open?</span><span className="seg" role="radiogroup" aria-label="What does the code open?">{([[false, 'Something to listen to'], [true, 'Something to watch']] as const).map(([v, t]) => <button key={t} type="button" role="radio" aria-checked={video === v} className={video === v ? 'on' : ''} onClick={() => setVideo(v)}>{t}</button>)}</span></div>
            </> : <>
              <p className="qrw-file"><b>{item!.name}</b><button type="button" className="btn small-btn" onClick={() => setItem(null)}>Choose another</button></p>
              <label className="field"><span>Keep the sound or video with</span><select className="input" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Choose a class</option>{open.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><small>{classes && !open.length ? 'You have no classes yet. Make a class first, or use a link.' : 'Anyone with the code can play the recording, without signing in. If you delete the class, the code stops working.'}</small></label>
            </>}
            <label className="field"><span>Title</span><input className="input" value={title} maxLength={80} placeholder="Listening 1" onChange={(e) => setTitle(e.target.value)} /></label>
          </div>
          <div className="qrw-see" aria-label="How the code looks" role="group"><ArtBody a={{ kind: 'qr', url: from === 'link' ? web || 'https://' : learnOrigin() + '/play', title: title.trim() || 'Title', video: from === 'link' ? video : item?.kind === 'video' }} /></div>
        </div>
      )}
    </AddWindow>
  );
}
