import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/activity';
import { ask } from '../lib/ask';
import { newId } from '../lib/tasks';
import type { Ctx } from './Editor';
import { DzWindow, PagePreview } from './DzWindow';
import { loadPicture } from './model';
import { saveAsNewDesign } from './saveCopy';
import { packVersion, snapshot, unpackVersion, versionCopy, type Snapshot, type VersionInfo } from './versions';

// Saved versions (D08). Undo takes back your own changes while the design is open; a saved version is
// kept with the design for everyone who can edit it. A version is never put back over the design: it
// opens as a new copy of your own, so the latest design always stays as it is.

const infoCol = (id: string) => collection(db, 'sharedDocs', id, 'dversions');
const partRef = (id: string, v: string, k: number) => doc(db, 'sharedDocs', id, 'dversionParts', `${v}-${k}`);

export async function loadVersion(designId: string, v: VersionInfo): Promise<Snapshot> {
  const parts = await Promise.all(Array.from({ length: v.parts }, (_, k) => getDoc(partRef(designId, v.id, k))));
  return unpackVersion(parts.map((p) => String(p.data()?.data ?? '')));
}

export function VersionsDrawer({ cx }: { cx: Ctx }) {
  const { user, profile } = useAuth();
  const me = { uid: user?.uid ?? '', name: profile?.displayName || user?.displayName || 'Someone' };
  const [list, setList] = useState<VersionInfo[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [seeing, setSeeing] = useState<{ v: VersionInfo; s: Snapshot } | null>(null);
  useEffect(() => onSnapshot(query(infoCol(cx.d.id), orderBy('at', 'desc')), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VersionInfo, 'id'>) }))), () => setList([])), [cx.d.id]);
  const save = async () => {
    setBusy('save');
    setError('');
    setNote('');
    const label = name.trim() || `Version ${(list?.length ?? 0) + 1}`;
    try {
      const s = snapshot(cx.pages, cx.els, cx.meta);
      const parts = packVersion(s);
      const v = newId() + newId();
      const b = writeBatch(db);
      parts.forEach((data, k) => b.set(partRef(cx.d.id, v, k), { v, k, data }));
      b.set(doc(infoCol(cx.d.id), v), { name: label.slice(0, 80), at: Date.now(), by: me.uid, byName: me.name, pages: s.pages.length, things: s.els.length, parts: parts.length });
      await b.commit();
      setName('');
      setNote(`Saved “${label}”.`);
    } catch {
      setError('We couldn’t save the version just now. Check your connection and try again. Your design is still here.');
    } finally {
      setBusy('');
    }
  };
  const see = async (v: VersionInfo) => {
    setBusy(v.id);
    setError('');
    try {
      setSeeing({ v, s: await loadVersion(cx.d.id, v) });
    } catch {
      setError('We couldn’t open that version just now. Try again.');
    } finally {
      setBusy('');
    }
  };
  const remove = async (v: VersionInfo) => {
    if (!(await ask(`Delete the version “${v.name}”? The design stays as it is. You can’t undo this.`, { ok: 'Delete the version' }))) return;
    try {
      await Promise.all([deleteDoc(doc(infoCol(cx.d.id), v.id)), ...Array.from({ length: v.parts }, (_, k) => deleteDoc(partRef(cx.d.id, v.id, k)))]);
    } catch {
      setError('We couldn’t delete that version just now. Try again.');
    }
  };
  return (
    <div className="dz-vs">
      <p className="dz-dr-note">Undo takes back your own changes while the design is open. A saved version keeps every page as it is now. Opening one makes a new copy for you, and this design stays as it is.</p>
      <form className="dz-vs-new" onSubmit={(e) => (e.preventDefault(), void save())}>
        <label className="dz-field">
          <span>Name of the version</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Version ${(list?.length ?? 0) + 1}`} maxLength={80} />
        </label>
        <button type="submit" className="btn primary dz-dr-btn" disabled={!!busy || !cx.canEdit}>{busy === 'save' ? 'Saving…' : 'Save a version'}</button>
      </form>
      {note && <p className="dz-dr-note" role="status">{note}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {list === null ? (
        <p className="dz-dr-note">One moment…</p>
      ) : !list.length ? (
        <p className="dz-dr-note">No saved versions yet. Save one before a big change, and it appears here.</p>
      ) : (
        <ul className="dz-vs-list" aria-label="Saved versions">
          {list.map((v) => (
            <li key={v.id}>
              <strong>{v.name}</strong>
              <span>{v.byName}, {ago(v.at)} · {v.pages === 1 ? '1 page' : `${v.pages} pages`}</span>
              <div className="dz-cm-acts">
                <button type="button" className="btn small-btn" onClick={() => void see(v)} disabled={!!busy}>{busy === v.id ? 'Opening…' : 'See it'}</button>
                <button type="button" className="btn link small" onClick={() => void remove(v)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {seeing && <VersionWindow cx={cx} v={seeing.v} s={seeing.s} me={me} onClose={() => setSeeing(null)} />}
    </div>
  );
}

function VersionWindow({ cx, v, s, me, onClose }: { cx: Ctx; v: VersionInfo; s: Snapshot; me: { uid: string; name: string }; onClose: () => void }) {
  const [imgs, setImgs] = useState(cx.imgs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState('');
  // Pictures the version has that the design no longer shows are loaded for the previews.
  useEffect(() => {
    const need = [...new Set(s.els.filter((e) => e.t === 'image' && e.img && !cx.imgs.has(e.img)).map((e) => e.img!))];
    if (!need.length) return;
    let on = true;
    void Promise.all(need.map((id) => loadPicture(cx.d.id, id).then((im) => [id, im] as const, () => null))).then((got) => {
      if (!on) return;
      const m = new Map(cx.imgs);
      for (const g of got) if (g) m.set(g[0], g[1]);
      setImgs(m);
    });
    return () => void (on = false);
  }, [s, cx.imgs, cx.d.id]);
  const copy = async () => {
    setBusy(true);
    setError('');
    try {
      const c = versionCopy(s, () => newId() + newId());
      setMade(await saveAsNewDesign(me, `${cx.d.title || 'Design'} – ${v.name}`, { id: cx.d.id, meta: { ...s.meta } }, c));
    } catch {
      setError('We couldn’t make the copy just now. Check your connection and try again. Your design is unchanged.');
    } finally {
      setBusy(false);
    }
  };
  const env = { imgs, view: 'all' as const, accent: s.meta.accent ?? cx.accent };
  if (made)
    return (
      <DzWindow key="made" id="dz-version-h" title="Your copy is ready" onClose={onClose} className="dz-small" actions={<><button type="button" className="btn" onClick={onClose}>Close</button><a className="btn primary" href={`/doc/${made}`} target="_blank" rel="noopener noreferrer">Open the copy</a></>}>
        <p className="dz-win-note">“{v.name}” is a new design in My Files, only for you until you share it. This design is unchanged.</p>
      </DzWindow>
    );
  return (
    <DzWindow
      id="dz-version-h"
      title={v.name}
      sub={`Saved by ${v.byName}, ${ago(v.at)}. To use it, make a copy: this design stays as it is.`}
      onClose={onClose}
      busy={busy}
      className="dz-version"
      status={error ? <p className="error" role="alert">{error}</p> : null}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Close</button>{!cx.learnerUser && <button type="button" className="btn primary" onClick={() => void copy()} disabled={busy}>{busy ? 'Making the copy…' : 'Make a copy of this version'}</button>}</>}
    >
      <ul className="dz-thumbs dz-vs-pages" aria-label={`The pages of ${v.name}`}>
        {s.pages.map((p, i) => (
          <li key={p.id}>
            <figure>
              <PagePreview page={p} els={s.els} env={env} max={150} label={`Page ${i + 1}${p.name ? `, ${p.name}` : ''}, as saved`} />
              <figcaption className="dz-thumb-name">{p.name || `Page ${i + 1}`}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </DzWindow>
  );
}
