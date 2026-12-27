import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { teacherPanel } from '../../ai/teacherPanel';
import { useAuth } from '../../lib/auth';
import { setLook } from '../../lib/soundOnWay';
import type { SoundSource } from '../SoundEditor';
import { handToEditor, useMakers, type MakePlace } from './maker';

// Shows what openMaker() asked for, over whatever page is open. Its code comes when it is first asked for.
const MakeSound = lazy(() => import('./MakeSound').then((m) => ({ default: m.MakeSound })));
const MediaDialog = lazy(() => import('../MediaDialog').then((m) => ({ default: m.MediaDialog })));

export const MakeHost = teacherPanel(function MakeHostPanel() {
  const makers = useMakers(), { user } = useAuth(), navigate = useNavigate();
  const [editing, setEditing] = useState<{ source: SoundSource; place: MakePlace } | null>(null);
  // A recording that was still going up when its tab closed goes up now.
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    const look = async (key?: string) => (localStorage.getItem('ll.recordingDrafts') ? (await import('./put')).sendKept(uid, key) : false);
    setLook(look);
    const t = window.setTimeout(() => void look().catch((e) => console.warn(e)), 2500);
    return () => { window.clearTimeout(t); setLook(async () => false); };
  }, [uid]);
  if (!user || (!makers.length && !editing)) return null;
  // For a lesson it opens over it, with Add to the task; from Media Editor it opens as any new recording does.
  const edit = (place: MakePlace) => (source: SoundSource) => {
    if (place.into === 'files' || place.into === 'recording') navigate('/media/recording/new', { state: { handed: handToEditor(source) } });
    else setEditing({ source, place });
  };
  const over = editing?.place;
  return <Suspense fallback={null}>
    {makers.map((m) => <MakeSound key={m.kind} maker={m} uid={user.uid} onEdit={edit(m.place)} />)}
    {editing && over && over.into !== 'files' && over.into !== 'recording' && <MediaDialog classId={over.classId} folder={over.folder} into={over.into} source={editing.source} onClose={() => setEditing(null)} onPick={(p) => { setEditing(null); over.onPick(p); }} />}
  </Suspense>;
});
