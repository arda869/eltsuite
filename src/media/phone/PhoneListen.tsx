import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ComputerOnly } from '../../components/ComputerOnly';
import { Loader } from '../../components/Loader';
import { tell } from '../../lib/ask';
import { archiveUpdate, loadTeacherManifest, soundUrl, useArchive, usesOf, type Manifest, type ScriptLine } from '../../lib/archive';
import { nameFailed } from '../../lib/fileNames';
import { useLeaveGuard } from '../../lib/leaveGuard';
import { makeKeeper, type Why } from '../keeper';
import { useUnloadWarning } from '../unsavedWork';
import type { From } from '../../lib/openFile';
import { SoundStudio } from '../../pages/Studio';
import { ListenView, PhoneMediaBar, SoundCard } from './ListenView';
import { namesNobody, openSaved, savedProject, scriptOf, type Kept } from './takes';
import { recordingEditorUrl } from '../../lib/recordingScript';
import { showToast } from '../../components/Window';
import { PhoneEdit } from './PhoneEdit';
import { askLeaveChange, IN_FILES, IN_LESSON, NOT_SENT, useChanges, type Offer } from './useChanges';
import { useRecordingMenu } from './useRecordingMenu';

// A recording in My Files, opened on a phone: it plays, and it can be tidied up or have a sentence recorded again.
export function PhoneListen({ uid }: { uid: string }) {
  const { id = '' } = useParams(), [query] = useSearchParams(), navigate = useNavigate();
  const sent = useLocation().state as { from?: From; quiet?: boolean } | null, back = { label: sent?.from?.label ?? 'Media Editor', to: sent?.from?.to ?? '/media', state: sent?.from?.state };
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
  // A song keeps its parts, tracks still on their way aren’t all here, and what a lesson plays stays as learners know it.
  const mine = !!item?.home && item.home.classId === 'user:' + uid && item.home.classId === classId && item.home.mediaId === mediaId;
  const fixed = !m || !mine || m.kind !== 'audio' || !!m.video || !!m.stems || (!!m.tracksComing && !m.project);
  const [used, setUsed] = useState<boolean | null>(null), picked = item ? `${item.id}|${!!item.kept}|${item.usedAt ?? 0}` : '';
  useEffect(() => {
    if (fixed || !item) return;
    if (item.kept && !item.usedAt) return setUsed(false); // nobody has picked it for anything
    let live = true;
    void usesOf(uid, item).then((all) => { if (live) setUsed(all.length > 0); }, () => {});
    return () => { live = false; };
  }, [fixed, picked]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = useMemo(() => (m?.script?.length ? m.script : item?.script ?? []), [m, item?.script]), length = m?.duration ?? item?.duration ?? 0, can = !fixed && used !== null;
  const offer = useMemo<Offer | null>(() => {
    if (!can || !m || !length) return null;
    const p = savedProject(m, words, length);
    return p.tracks.some((t) => t.songRole) ? null : { p, aiMade: !!m.aiGenerated, open: (mixer) => openSaved(classId, mediaId, m, p, words, mixer) };
  }, [can, m]); // eslint-disable-line react-hooks/exhaustive-deps
  // The words as they were kept. Only a script that no longer matches the tracks is shown as the tracks have it.
  const shown = useMemo(() => { const own = offer ? scriptOf(offer.p) : words; return own.length === words.length && own.every((l, i) => l.text === words[i].text) ? words : own; }, [offer, words]);
  const [said, setSaid] = useState<ScriptLine[] | null>(null), own = useRef(''), [stuck, setStuck] = useState<Why | null>(null);
  const changes = useChanges((x) => { setSaid(scriptOf(x.p, namesNobody(words))); if (own.current) URL.revokeObjectURL(own.current); setUrl((own.current = URL.createObjectURL(x.blob))); }, () => void keeper.flush(), offer, used === true);
  const latest = useRef(changes);
  latest.current = changes;
  const [keeper] = useState(() => makeKeeper({ keep: () => latest.current.put(uid, id), dirty: () => latest.current.dirty(), settle: () => 200, told: setStuck }));
  useEffect(() => {
    const online = () => void keeper.flush();
    keeper.start(); window.addEventListener('online', online);
    return () => { window.removeEventListener('online', online); keeper.stop(); void keeper.flush(); if (own.current) URL.revokeObjectURL(own.current); };
  }, [keeper]);
  const unsent = !!stuck && changes.dirty();
  useLeaveGuard(unsent, (go) => void askLeaveChange(go));
  useUnloadWarning(unsent);
  const extra = useRecordingMenu(uid, item, () => navigate(back.to, { state: back.state }));
  const [editing, setEditing] = useState(false), here = useLocation();
  /** A recording made from this one opens, and Back comes here again. */
  const opened = (k: Kept) => { showToast(`“${k.name}” is in My Files.`); navigate(recordingEditorUrl('user:' + uid, k.mediaId, k.archiveId), { state: { from: { label: item?.name || 'Recording', to: here.pathname + here.search, state: here.state }, quiet: true } }); };
  if (bad === 'gone' || (items && !item && !mediaId)) return (
    <div className="pm"><PhoneMediaBar title="Recording" {...back} /><main className="pm-ready"><h2>We couldn’t find this recording</h2><p>The recording may have been deleted, or may not be shared with you.</p><Link className="btn primary" to="/media">Open Media Editor</Link></main></div>
  );
  if (!items || (!m && !bad)) return <div className="pm"><PhoneMediaBar title="Recording" {...back} /><Loader label="Opening the recording" /></div>;
  // A link or a film kept as a recording has only its script to work on, as before.
  if (m && (m.video || m.kind === 'link')) return <ComputerOnly what="Media Editor"><SoundStudio /></ComputerOnly>;
  const name = item?.name || m?.title || 'Recording';
  if (editing) return <><PhoneEdit changes={changes} name={name} uid={uid} onOpen={opened} onClose={() => setEditing(false)} />{changes.window}</>;
  const lent = changes.lent && !changes.busy ? [{ words: IN_LESSON, label: 'Make a copy', go: () => void changes.asNew(uid, `${name} 2`).then((k) => { if (k) opened(k); }) }] : [];
  return (
    <>
      <ListenView name={name} onName={(to) => { if (item) void archiveUpdate(uid, item, { name: to }).catch((e) => void tell(nameFailed(e))); }}
        card={<SoundCard title={name} url={url} length={changes.shape?.duration ?? length} begin={!!sent?.from && !sent.quiet} failed={bad === 'failed'} onAgain={() => setGo((n) => n + 1)} />}
        script={said ?? shown} changes={[...changes.cards, ...lent]} onEdit={changes.can ? () => setEditing(true) : undefined} lineAt={changes.can ? changes.lineAt : undefined} onAgain={changes.onAgain}
        note={changes.lent ? IN_FILES : changes.stopped || (unsent ? NOT_SENT : used ? 'A lesson plays this recording.' : IN_FILES)} onBack={unsent ? () => void askLeaveChange(() => navigate(back.to, { state: back.state })) : undefined}
        onMenu={item ? extra.open : undefined} back={back} onAnother={() => navigate('/media/recording/new', { state: { record: true } })} onAdd={item ? extra.add : undefined} />
      {extra.windows}
      {changes.window}
    </>
  );
}
