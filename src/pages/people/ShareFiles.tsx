import { usePhone } from '../../lib/useMedia';
import { useEffect, useMemo, useState } from 'react';
import '../../components/add-window.css';
import './share-files.css';
import { FileIcon, FolderIcon, type FileKind } from '../../components/FileIcon';
import { UiIcon } from '../../components/UiIcon';
import { Window } from '../../components/Window';
import { useArchive } from '../../lib/archive';
import { useAuth } from '../../lib/auth';
import { sendMsg, type Chat, type Person } from '../../lib/chat';
import { gameMessage, gameReady } from '../../lib/chatGames';
import { ago } from '../../lib/activity';
import { KIND_LABEL, sharedWhat, shareToRead, useMyDocs, type SharedDoc } from '../../lib/sharedDocs';
import { fileCard, shareCard } from '../../lib/sendMaterial';
import { createShare } from '../../lib/sharing';
import { useLibrary } from '../../lib/library';

// A file for a chat: My Files, as in its own window (folders, then what is in them, newest first), with
// the lessons in your classes beside them as one more folder. Colleagues get what they can use and
// copy; learners get what they can open.

const CLASSES = '~classes';
const parentOf = (f: string) => f.split('/').slice(0, -1).join('/');
const leafOf = (f: string) => f.split('/').pop() ?? f;
const MEDIA: Record<string, string> = { image: 'Picture', audio: 'Recording', video: 'Video' };
type Row = { id: string; title: string; what: string; folder: string; at: number; icon: FileKind; sub?: string; thumb?: string; send: () => Promise<void> };

export function ShareFiles({ c, me, onClose }: { c: Chat; me: Person; onClose: () => void }) {
  const phone = usePhone(); // the files first, not the keyboard
  const { user } = useAuth();
  const uid = user?.uid;
  const { docs, folders, ready } = useThings(uid);
  const { lib } = useLibrary(uid);
  const [at, setAt] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const others = c.members.filter((k) => k !== me.key);
  const people: Person[] = others.map((k) => ({ key: k, name: c.names[k] ?? '', role: c.roles[k], classId: c.classId }) as Person);
  const learners = others.some((k) => c.roles[k] === 'learner');
  const first = c.kind === 'dm' ? (c.names[others[0]] ?? 'They').split(' ')[0] : 'Everyone here';

  const sendFile = async (d: SharedDoc) => {
    // A game that learners get is played in the chat: they aren't given the file.
    const plays = d.kind === 'minigame' && gameReady(d);
    if (!plays || !learners) await shareToRead(d, people);
    if (plays) return sendMsg(c, me, await gameMessage(d, me, c.id, '', !learners));
    await sendMsg(c, me, fileCard(d, me, `I shared ${sharedWhat(d)} with you: ${d.title}.`));
  };
  const share = async (s: Parameters<typeof createShare>[0]) => {
    const id = await createShare(s);
    await sendMsg(c, me, shareCard({ id, title: s.title, kind: s.kind }, me));
  };
  const base = { owner: me.key, ownerName: me.name, ownerEmail: user?.email ?? '', mode: 'people' as const, people: others, notes: false, about: '' };
  const archive = useArchive(uid);
  const rows = useMemo<Row[]>(() => [
    ...docs.map((d) => ({ id: d.id, title: d.title, what: KIND_LABEL[d.kind] ?? 'File', folder: d.path ?? '', at: ms(d.updatedAt), icon: d.kind as FileKind, sub: d.kind === 'file' ? d.file?.name.split('.').pop() : undefined, send: () => sendFile(d) })),
    ...(archive ?? []).filter((a) => !a.deletedAt).map((a) => ({
      id: a.id, title: a.name, what: MEDIA[a.kind] ?? 'File', folder: a.folder, at: a.updatedAt ?? a.createdAt, icon: a.kind as FileKind, thumb: a.thumb,
      send: () => share({ ...base, kind: 'media', title: a.name, src: { archiveId: a.id }, archive: JSON.parse(JSON.stringify({ kind: a.kind, name: a.name, tags: a.tags, size: a.size, link: a.link, home: a.home, thumb: a.thumb, script: a.script, duration: a.duration })) }),
    })),
    // Lessons in classes are for colleagues: a learner already has theirs in the class.
    ...(learners ? [] : [...new Map((lib?.tasks ?? []).map((t) => [t.classId + t.itemId, t] as const)).values()].map((t) => ({
      id: t.classId + t.itemId, title: t.itemTitle, what: 'Lesson', folder: `${CLASSES}/${t.className}`, at: t.updated, icon: 'lesson' as FileKind,
      send: () => share({ ...base, kind: 'lesson', title: t.itemTitle, src: { classId: t.classId, itemId: t.itemId } }),
    }))),
  ], [docs, archive, lib]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = q.trim().toLowerCase();
  const all = useMemo(() => {
    const set = new Set<string>();
    for (const f of [...folders, ...rows.map((r) => r.folder)]) for (let x = f; x; x = parentOf(x)) set.add(x);
    return [...set].sort((a, b) => (b.startsWith(CLASSES) ? 1 : 0) - (a.startsWith(CLASSES) ? 1 : 0) || a.localeCompare(b));
  }, [folders, rows]);
  const nameOf = (f: string) => (f === CLASSES ? 'Lessons in my classes' : leafOf(f));
  const sub = s ? [] : all.filter((f) => parentOf(f) === at);
  const shown = (s ? rows.filter((r) => `${r.title} ${r.what} ${r.folder.replace(CLASSES, '')}`.toLowerCase().includes(s)) : rows.filter((r) => r.folder === at)).sort((a, b) => b.at - a.at).slice(0, 120);
  const path = at ? at.split('/').map((_, i, l) => l.slice(0, i + 1).join('/')) : [];
  const toggle = (r: Row) => setPicked((l) => (l.some((x) => x.id === r.id) ? l.filter((x) => x.id !== r.id) : [...l, r]));
  const go = async () => {
    setBusy(true);
    setError('');
    for (const r of picked) {
      try {
        await r.send();
        setPicked((l) => l.filter((x) => x.id !== r.id));
      } catch (e) {
        console.error(e);
        setError(`We couldn’t share “${r.title}”. It’s still selected. Check your connection and try again.`);
        return setBusy(false);
      }
    }
    onClose();
  };
  const note = learners ? `${first} can open ${picked.length > 1 ? 'them' : 'it'}. Only you can change ${picked.length > 1 ? 'them' : 'it'}.` : `${first} can open ${picked.length > 1 ? 'them' : 'it'} and make a copy. Yours stays as it is.`;
  return (
    <Window steady initial={phone ? 'window' : undefined} title="Share a file" size="lg" className="sf-win" onClose={onClose} closeDisabled={busy}
      note={error ? <span className="error" role="alert">{error}</span> : picked.length ? note : 'Choose one file or more'}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || !picked.length} onClick={() => void go()}>{busy ? 'Sharing…' : picked.length > 1 ? `Share ${picked.length} files` : 'Share'}</button>
      </>}
    >
      <div className="fb">
        <div className="fb-bar">
          <nav className="fb-path" aria-label="Folder">
            <button type="button" className={!at ? 'on' : ''} onClick={() => (setAt(''), setQ(''))}><UiIcon name="folder" size={15} /> My Files</button>
            {path.map((f, i) => (
              <span key={f} className="fb-crumb">
                <span aria-hidden="true">›</span>
                <button type="button" className={i === path.length - 1 ? 'on' : ''} onClick={() => (setAt(f), setQ(''))}>{nameOf(f)}</button>
              </span>
            ))}
          </nav>
          <span className="fb-search">
            <UiIcon name="search" size={15} />
            <input type="search" data-autofocus={phone ? undefined : ''} aria-label="Search your files and lessons" enterKeyHint="search" value={q} placeholder="Search files and lessons" onChange={(e) => setQ(e.target.value)} />
          </span>
        </div>
        <div className="fb-scroll">
          {sub.length > 0 && (
            <div className="fb-folders">
              {sub.map((f) => (
                <button key={f} type="button" className="fb-folder" onClick={() => setAt(f)}>
                  <FolderIcon size={18} /> <span>{nameOf(f)}</span>
                </button>
              ))}
            </div>
          )}
          {shown.length ? (
            <div className="fb-items list" role="group" aria-label={s ? 'Found' : 'Files'}>
              {shown.map((r) => {
                const on = picked.some((x) => x.id === r.id);
                return (
                  <button key={r.id} type="button" className={'fb-item' + (on ? ' on' : '')} aria-pressed={on} disabled={busy} onClick={() => toggle(r)}>
                    {r.thumb ? <img className="sf-thumb" src={r.thumb} alt="" loading="lazy" /> : <span className="sf-ic"><FileIcon kind={r.icon} size={27} sub={r.sub} /></span>}
                    <span className="sf-t"><span className="fb-name">{r.title}</span><span className="fb-meta">{[r.what, r.folder.startsWith(CLASSES) ? leafOf(r.folder) : s && r.folder ? r.folder.split('/').join(' › ') : '', r.at ? ago(r.at) : ''].filter(Boolean).join(' · ')}</span></span>
                    <span className="sf-tick" aria-hidden="true">{on && <UiIcon name="check" size={14} />}</span>
                  </button>
                );
              })}
            </div>
          ) : !sub.length && (
            <div className="fb-empty">
              {!ready ? <span role="status">Opening My Files…</span> : <>
                <b>{s ? `Nothing matches “${q.trim()}”.` : at ? 'Nothing in this folder yet.' : 'No files yet.'}</b>
                <span>{s ? 'Try another word, or part of a name.' : 'Your lessons, documents, recordings and uploads will be here.'}</span>
              </>}
            </div>
          )}
        </div>
      </div>
    </Window>
  );
}

const ms = (v: unknown) => (typeof v === 'number' ? v : (v as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0);
function useThings(uid?: string) {
  const found = useMyDocs(uid);
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 8000); return () => window.clearTimeout(t); }, []);
  const docs = useMemo(() => (found.mine ?? []).filter((d) => !d.deletedAt && !d.folder), [found.mine]);
  return { docs, folders: [] as string[], ready: found.mine !== null || slow };
}
