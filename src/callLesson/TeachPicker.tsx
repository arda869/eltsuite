import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { AddWindow, type AddSource } from '../components/AddWindow';
import { FileIcon, FolderIcon, type FileKind } from '../components/FileIcon';
import { UiIcon } from '../components/UiIcon';
import { libName, useDrive, useMyOrg } from '../lib/admin';
import { inTree, leafOf, parentOf, useArchive, useFolders as useMyFolders } from '../lib/archive';
import { useAuth } from '../lib/auth';
import type { CallTeaching } from '../lib/callLesson';
import type { OpenCall } from '../lib/calls';
import type { Item } from '../lib/classes';
import { db } from '../lib/firebase';
import { canTeachLive, modeOfItem } from '../lib/lessonMode';
import { KIND_LABEL, useFolders, useMyDocs, type SharedDoc } from '../lib/sharedDocs';
import { startInCall, whyNot, type Chosen } from './teach';

// What to teach in the call: one window, the picker window (AddWindow) everywhere else uses. My Files with its folders,
// the organisation's library, what colleagues shared, and in a class's call its own lessons. One press on the button opens it for everybody.

type Place = 'mine' | 'library' | 'shared' | 'class';
type Row = { key: string; name: string; path: string; what: string; icon: FileKind; sub?: string; why: string; x: Chosen };
const MEDIA = { image: 'Picture', audio: 'Recording', video: 'Video' } as const;

export function TeachPicker({ call, t, onClose, onStarted }: { call: OpenCall; t: CallTeaching; onClose: () => void; onStarted: (at: { classId: string; itemId: string }) => void }) {
  const { user } = useAuth(), uid = user?.uid;
  const { mine, withMe, failed, retry } = useMyDocs(uid), archive = useArchive(uid), marks = useMyFolders(uid), folders = useFolders(uid);
  const org = useMyOrg(), drive = useDrive(org);
  const [items, setItems] = useState<Item[] | null>(null);
  const classId = t.cls?.id;
  useEffect(() => {
    if (!classId) return;
    return onSnapshot(collection(db, 'classes', classId, 'items'), (s) => setItems(s.docs.map((x) => ({ ...(x.data() as Item), id: x.id })).filter((i) => i.type === 'lesson' && canTeachLive(modeOfItem(i))).sort((a, b) => b.order - a.order)), () => setItems([]));
  }, [classId]);
  const [place, setPlace] = useState<Place>(classId ? 'class' : 'mine');
  const [path, setPath] = useState(''), [q, setQ] = useState(''), [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');

  const inLibrary = useMemo(() => new Map((drive ?? []).map((f) => [f.id, f.name])), [drive]);
  const rows = useMemo((): Record<Place, Row[] | null> => {
    const named = new Map([...(folders.mine ?? []), ...(folders.withMe ?? [])].map((f) => [f.id, f.name]));
    const row = (d: SharedDoc, at: string): Row => ({ key: 'd' + d.id, name: d.title, path: at, what: KIND_LABEL[d.kind], icon: d.kind as FileKind, sub: d.kind === 'lesson' ? d.mode ?? d.ltype : d.file?.name.split('.').pop(), why: whyNot({ d }, t), x: { d } });
    const known = (d: SharedDoc) => !!KIND_LABEL[d.kind] && d.kind !== 'game' && d.kind !== 'pd';
    const own = (mine ?? []).filter(known), others = (withMe ?? []).filter(known);
    return {
      mine: mine && archive ? [
        ...own.filter((d) => !d.folder || !inLibrary.has(d.folder)).map((d) => row(d, d.folder ? named.get(d.folder) ?? '' : d.path ?? '')),
        ...archive.map((m): Row => ({ key: 'm' + m.id, name: m.name, path: m.folder, what: MEDIA[m.kind], icon: m.kind, why: '', x: { media: m } })),
      ] : null,
      library: mine && withMe && drive ? [...own, ...others].filter((d) => d.folder && inLibrary.has(d.folder)).map((d) => row(d, inLibrary.get(d.folder!)!)) : null,
      shared: withMe && (!org || drive) ? others.filter((d) => !d.folder || !inLibrary.has(d.folder)).map((d) => row(d, d.folder ? named.get(d.folder) ?? '' : '')) : null,
      class: items?.map((i) => ({ key: 'i' + i.id, name: i.title, path: '', what: i.hidden ? 'Lesson · Hidden from learners' : 'Lesson', icon: 'lesson' as const, sub: modeOfItem(i) ?? undefined, why: '', x: { lesson: { id: i.id, title: i.title } } })) ?? null,
    };
  }, [mine, withMe, archive, folders.mine, folders.withMe, inLibrary, drive, org, items, t]);
  const all = rows[place];
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (all ?? []).filter((r) => (words.length ? words.every((w) => `${r.name} ${r.what}`.toLowerCase().includes(w)) : r.path === path))
    .sort((a, b) => Number(!!a.why) - Number(!!b.why));
  const inside = words.length ? [] : [...new Set([...(all ?? []).map((r) => r.path), ...(place === 'mine' ? marks : [])].filter((p) => p !== path && inTree(p, path) && p)
    .map((p) => { const rest = path ? p.slice(path.length + 1) : p; return (path ? path + '/' : '') + rest.split('/')[0]; }))].sort();
  const pick = (all ?? []).find((r) => r.key === chosen);
  const sources: AddSource<Place>[] = [
    ...(t.cls ? [{ k: 'class' as const, label: t.cls.name, icon: 'classes', about: 'The lessons in this class' }] : []),
    { k: 'mine', label: 'My Files', icon: 'folder', about: 'Everything you’ve made or uploaded' },
    ...(org ? [{ k: 'library' as const, label: libName(org), icon: 'bank', about: 'Shared by your organisation' }] : []),
    { k: 'shared', label: 'Shared with me', icon: 'person', about: 'From your colleagues' },
  ];
  const go = async (r = pick) => {
    if (!r || r.why || busy || !uid) return;
    setBusy(true); setError('');
    try { onStarted(await startInCall(r.x, call, t.cls, uid)); } catch (e) {
      console.error('teach in a call', e);
      const said = (e as Error).message;
      setError(/^[A-Z“].* .*\.$/.test(said ?? '') && !/firebase|permission/i.test(said) ? said : 'We couldn’t open that in the call. Check your connection and try again. The call is still on.');
      setBusy(false);
    }
  };
  const open = (k: Place) => { setPlace(k); setPath(''); setChosen(''); setError(''); };
  const empty = words.length ? 'Nothing here has that name. Try another word, or look in another place.'
    : place === 'mine' ? 'Nothing here yet. Lessons, games and other files you make appear here.' : place === 'library' ? 'Nothing in the library yet. Files your organisation adds appear here.'
      : place === 'shared' ? 'Nothing yet. Files colleagues share with you appear here.' : 'No lessons in this class yet. Choose something from My Files and a copy goes into the class.';
  return (
    <AddWindow title="Teach live in this call" sources={sources} source={place} onSource={open} onClose={onClose} closeDisabled={busy} railLabel="Where to look" wide className="tc-pick"
      sub={t.cls ? `Everyone in the call goes to what you choose. Answers are kept in ${t.cls.name}.` : 'Everyone in the call sees what you choose beside the call, and can take part.'}
      status={error ? <span role="alert" className="tc-error">{error}</span> : busy ? <span role="status">Opening “{pick?.name}” in the call…</span> : pick ? <>“{pick.name}”{t.cls && place !== 'class' ? ` · a copy goes into ${t.cls.name}` : ''}</> : 'Choose what to teach.'}
      options={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!pick || busy} onClick={() => void go()}>{busy ? 'One moment…' : 'Teach live'}</button></>}>
      <div className="fb">
        <div className="fb-bar">
          <nav className="fb-path" aria-label="Folder">
            <button type="button" className={path ? '' : 'on'} onClick={() => setPath('')}>{sources.find((s) => s.k === place)!.label}</button>
            {path.split('/').filter(Boolean).map((_, i, parts) => { const p = parts.slice(0, i + 1).join('/'); return <span key={p} className="fb-crumb">/<button type="button" className={p === path ? 'on' : ''} onClick={() => setPath(p)}>{leafOf(p)}</button></span>; })}
          </nav>
          <label className="fb-search"><UiIcon name="search" size={16} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`Search ${sources.find((s) => s.k === place)!.label}`} /></label>
        </div>
        <div className="fb-scroll">
          {failed && place !== 'class' ? <div className="fb-empty"><b>We couldn’t open your files</b><span>Check your connection and try again. The call is still on.</span><button type="button" className="fb-up" onClick={retry}>Try again</button></div>
            : !all ? <p className="fb-wait" role="status">One moment…</p> : <>
              {(path || inside.length > 0) && !words.length && <div className="fb-folders">
                {path && <button type="button" className="fb-folder up" onClick={() => setPath(parentOf(path))}><UiIcon name="back" size={16} /><span>{parentOf(path) ? leafOf(parentOf(path)) : sources.find((s) => s.k === place)!.label}</span></button>}
                {inside.map((p) => <button key={p} type="button" className="fb-folder" onClick={() => setPath(p)}><FolderIcon size={22} /><span>{leafOf(p)}</span></button>)}
              </div>}
              {shown.length > 0 ? <div className="fb-items list" role="radiogroup" aria-label="What to teach">
                {shown.map((r) => <button key={r.key} type="button" role="radio" aria-checked={chosen === r.key} disabled={!!r.why || busy} className={'fb-item' + (chosen === r.key ? ' on' : '')} onClick={() => setChosen(r.key)} onDoubleClick={() => void go(r)}>
                  <FileIcon kind={r.icon} sub={r.sub} size={28} /><span className="tc-name"><span className="fb-name">{r.name}</span><span className="fb-meta">{r.what}{r.why && ` · ${r.why}`}{words.length > 0 && r.path && ` · ${r.path}`}</span></span>{chosen === r.key ? <UiIcon name="check" size={18} /> : <span />}
                </button>)}
              </div> : !inside.length && <div className="fb-empty"><span>{empty}</span></div>}
            </>}
        </div>
      </div>
    </AddWindow>
  );
}
