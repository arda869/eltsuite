import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ComputerOnly } from '../../components/ComputerOnly';
import { Loader } from '../../components/Loader';
import { tell } from '../../lib/ask';
import { archiveUpdate, loadTeacherManifest, soundUrl, useArchive, type Manifest } from '../../lib/archive';
import { nameFailed } from '../../lib/fileNames';
import type { From } from '../../lib/openFile';
import { SoundStudio } from '../../pages/Studio';
import { ListenView, PhoneMediaBar, SoundCard } from './ListenView';
import { useRecordingMenu } from './useRecordingMenu';

// A recording in My Files, opened on a phone: it plays.
export function PhoneListen({ uid }: { uid: string }) {
  const { id = '' } = useParams(), [query] = useSearchParams(), navigate = useNavigate();
  const sent = useLocation().state as { from?: From } | null, back = { label: sent?.from?.label ?? 'Media Editor', to: sent?.from?.to ?? '/media', state: sent?.from?.state };
  const items = useArchive(uid), item = items?.find((i) => i.id === id) ?? null;
  const classId = query.get('class') || item?.home?.classId || '', mediaId = query.get('media') || item?.home?.mediaId || '';
  const [m, setM] = useState<Manifest | null>(null), [url, setUrl] = useState<string | null>(null), [bad, setBad] = useState<'' | 'gone' | 'failed'>(''), [go, setGo] = useState(0);
  useEffect(() => {
    if (!classId || !mediaId) return;
    let live = true;
    setBad(''); setUrl(null);
    void (async () => {
      try {
        const found = await loadTeacherManifest(classId, mediaId);
        if (!live) return;
        if (!found) return setBad('gone');
        setM(found);
        if (found.video || found.kind === 'link') return;
        const at = await soundUrl(classId, mediaId, found);
        if (live) setUrl(at);
      } catch { if (live) setBad('failed'); }
    })();
    return () => { live = false; };
  }, [classId, mediaId, go]);
  const extra = useRecordingMenu(uid, item, () => navigate(back.to, { state: back.state }));
  if (bad === 'gone' || (items && !item && !mediaId)) return (
    <div className="pm"><PhoneMediaBar title="Recording" {...back} /><main className="pm-ready"><h2>We couldn’t find this recording</h2><p>The recording may have been deleted, or may not be shared with you.</p><Link className="btn primary" to="/media">Open Media Editor</Link></main></div>
  );
  if (!items || (!m && !bad)) return <div className="pm"><PhoneMediaBar title="Recording" {...back} /><Loader label="Opening the recording" /></div>;
  // A link or a film kept as a recording has only its script to work on, as before.
  if (m && (m.video || m.kind === 'link')) return <ComputerOnly what="Media Editor"><SoundStudio /></ComputerOnly>;
  const name = item?.name || m?.title || 'Recording';
  return (
    <>
      <ListenView name={name} onName={(to) => { if (item) void archiveUpdate(uid, item, { name: to }).catch((e) => void tell(nameFailed(e))); }}
        card={<SoundCard title={name} url={url} length={m?.duration ?? item?.duration ?? 0} begin={!!sent?.from} failed={bad === 'failed'} onAgain={() => setGo((n) => n + 1)} />}
        script={m?.script?.length ? m.script : item?.script ?? []} note="This recording is in My Files. To cut the recording or add sounds, use a computer."
        onMenu={item ? extra.open : undefined} back={back} onAnother={() => navigate('/media/recording/new', { state: { record: true } })} onAdd={item ? extra.add : undefined} />
      {extra.windows}
    </>
  );
}
