import { CantOpen } from '../components/CantOpen';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { useManifest } from '../lib/archive';
import { spanOf } from '../lib/recordingPart';
import type { Credit } from '../lib/credit';
import { MediaPlayer, type ScriptMode } from '../media/Player';
import { PlayShell } from './PlayShell';

// The page a code for one sound or video opens (a Collab document's, a PDF's, an older worksheet's), with its
// script, on any phone, without signing in. The server says whether it is still there, and whose work it is.
export function PlayPage() {
  const { classId = '', mediaId = '' } = useParams();
  const [q] = useSearchParams();
  const s = q.get('s') as ScriptMode | null;
  // Only a part of the recording: p=20.5-65.
  const p = q.get('p') ?? '', part = useMemo(() => { const [a, b] = p.split('-').map(Number); return p ? spanOf({ a, b }) : null; }, [p]);
  const m = useManifest(classId, mediaId);
  const [page, setPage] = useState<{ credit: Credit } | null | undefined>();
  useEffect(() => {
    let off = false;
    setPage(undefined);
    httpsCallable<{ classId: string; mediaId: string }, { credit: Credit }>(getFunctions(app, 'us-central1'), 'mediaPage')({ classId, mediaId }).then(
      ({ data }) => !off && setPage(data),
      // Only the server’s own “it isn’t here” closes it: on a weak connection the sound can still play.
      (e) => !off && setPage(String((e as { code?: string }).code ?? '').includes('not-found') ? null : { credit: { name: '' } }),
    );
    return () => void (off = true);
  }, [classId, mediaId]);
  useEffect(() => { if (m?.title) document.title = m.title; }, [m?.title]);
  if (m === null || page === null) return <CantOpen title="We couldn’t find this sound or video">Your teacher may have deleted it. Ask them for a new link.</CantOpen>;
  return (
    <PlayShell accent={q.get('c') ?? ''} credit={page && m ? page.credit : undefined}>
      {m === undefined || page === undefined ? (
        <p className="placeholder" role="status">One moment…</p>
      ) : (
        <div className="pl-one">
          {m.title && <h1 className="pl-title">{m.title}</h1>}
          <MediaPlayer bare classId={classId} mediaId={mediaId} itemId={q.get('i') || undefined} taskId={q.get('t') || undefined} qrGrant={q.get('g') || undefined} manifest={m} part={part} scriptMode={s && ['karaoke', 'after', 'button', 'none'].includes(s) ? s : 'karaoke'} />
        </div>
      )}
    </PlayShell>
  );
}
