import { ask, tell } from '../lib/ask';
import { GeneralAccess } from './ShareShell';
import { SharePeople } from './SharePeople';
import { NSelect } from './Select';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ArchiveItem } from '../lib/archive';
import { useAuth } from '../lib/auth';
import { copiesOfLesson, copiesOfMedia } from '../lib/emailCopies';
import { sendEach, shareCard } from '../lib/sendMaterial';
import { createShare, refreshShare, setShareAccess, shareLink, stopShare, useColleagues, useMyShares, type Share } from '../lib/sharing';
import { ROLES } from '../lib/sharedDocs';

// Share with colleagues: a read-only copy, for chosen colleagues or anyone with the link. It is made when the first
// person is added, or the link is asked for. Opened again for the same thing, it shows the share as it is, to change or stop.

export type ShareWhat = Pick<Share, 'kind' | 'title' | 'about' | 'src' | 'item' | 'archive'>;
/** What the window shares for a picture, recording or video in My Files, wherever it is opened from. */
export const shareOfMedia = (item: ArchiveItem): ShareWhat => ({
  kind: 'media', title: item.name, src: { archiveId: item.id },
  archive: Object.fromEntries(Object.entries({ kind: item.kind, name: item.name, tags: item.tags, size: item.size, link: item.link, home: item.home, thumb: item.thumb, script: item.script, duration: item.duration }).filter(([, v]) => v !== undefined)) as ShareWhat['archive'],
});
const KIND: Record<Share['kind'], string> = { lesson: 'lesson', task: 'task', doc: 'shared document', media: 'file' };
const READ = ROLES.filter((r) => r.k === 'view');

export function ShareDialog({ what, onClose, toClass }: { what: ShareWhat; onClose: () => void; toClass?: { label: string; run: () => void } }) {
  const { user } = useAuth();
  const colleagues = useColleagues(user?.uid);
  const mine = useMyShares(user?.uid);
  const same = (s: Share) => s.kind === what.kind && s.src.classId === what.src.classId && s.src.itemId === what.src.itemId && s.src.taskId === what.src.taskId && s.src.docKey === what.src.docKey && s.src.archiveId === what.src.archiveId;
  const existing = mine?.find(same);
  // The share as it is this moment: sharing and then sending the card happen in one press, before the list has the new one.
  const now = useRef<Pick<Share, 'id' | 'mode' | 'people'> | null>(null);
  useEffect(() => { now.current = existing ? { id: existing.id, mode: existing.mode, people: existing.people ?? [] } : null; }, [existing]);
  const [notes, setNotes] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});

  const mode = existing?.mode ?? 'people';
  const run = async (label: string, f: () => Promise<unknown>) => {
    setBusy(label);
    setErr('');
    try {
      await f();
    } catch (e) {
      console.error(e);
      setErr('Something went wrong. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  };
  /** The share itself: the one there is, with these people as well, or a new one. */
  const give = async (people: string[], as?: Share['mode']): Promise<string> => {
    if (!user) throw new Error('signed out');
    const was = now.current;
    if (was) {
      const next = { id: was.id, mode: as ?? was.mode, people: [...new Set([...was.people, ...people])] };
      if (next.mode !== was.mode || next.people.length !== was.people.length) await setShareAccess(next.id, next.mode, next.people);
      now.current = next;
      return next.id;
    }
    const share = { mode: as ?? 'people' as const, people };
    const id = await createShare({ ...what, ...share, owner: user.uid, ownerName: user.displayName || 'A colleague', ownerEmail: user.email ?? '', notes, about: what.about ?? '' });
    now.current = { id, ...share };
    return id;
  };
  // Copy link: share first if it isn't shared yet, with anyone who has the link.
  const linkFor = async () => shareLink(await give([], now.current ? undefined : 'link'));
  const byId = new Map((colleagues ?? []).map((c) => [c.id, c.name]));
  const { src } = what, lesson = what.kind === 'lesson' && src.classId && src.itemId ? { classId: src.classId, itemId: src.itemId } : null;
  const media = what.kind === 'media' && src.archiveId ? { ...what.archive, id: src.archiveId } as ArchiveItem : null;
  return (
    <SharePeople
      itemName={what.title}
      ownerId={user?.uid}
      ownerName={user?.displayName || 'You'}
      members={Object.fromEntries((existing?.people ?? []).map((id) => [id, { role: 'view' as const, name: byId.get(id) ?? names[id] ?? 'Colleague', kind: 'teacher' as const }]))}
      teachersOnly
      roles={READ}
      about={`Colleagues get a read-only copy of this ${KIND[what.kind]}. They can make their own copy and change it. Learners’ work is never shared.`}
      onShare={async (people) => { setNames((n) => ({ ...n, ...Object.fromEntries(people.map((p) => [p.key, p.name])) })); await give(people.map((p) => p.key)); }}
      onTell={async (people, note, me) => { const id = await give([]); return sendEach(me, people, () => shareCard({ id, title: what.title, kind: what.kind }, me, note)); }}
      onRemove={(k) => { if (existing) void setShareAccess(existing.id, mode, (existing.people ?? []).filter((x) => x !== k)).catch(() => tell('We couldn’t change the sharing. Check your connection and try again.')); }}
      onClose={onClose}
      toClass={toClass}
      link={linkFor}
      linkNote={existing ? 'Link copied' : 'Shared, and the link is copied'}
      email={{
        icon: what.kind === 'media' ? what.archive?.kind ?? 'media' : what.kind, open: mode === 'link' ? 'anyone' : null, teachersOnly: true,
        link: async (people) => ({ type: 'share', id: await give(people.map((p) => p.key)) }),
        linkNote: 'They get a read-only copy.',
        copies: lesson ? copiesOfLesson(lesson.classId, lesson.itemId, what.title) : media ? copiesOfMedia(media) : [],
        copyOf: lesson ? { type: 'lesson', ...lesson } : media ? { type: 'media', id: media.id } : undefined,
      }}
      accessPanel={<>
        {colleagues?.length === 0 && <p className="s2-msg">No colleagues yet. <Link to="/people?invite">Invite a colleague</Link> first, or share with anyone who has the link.</p>}
        <GeneralAccess open={mode === 'link'} about={mode === 'link' ? 'Any teacher signed in to ELT Suite with the link can open it' : 'Only the colleagues you add can open it'}>
          <NSelect value={mode} disabled={!!busy || mine === null} onChange={(e) => { const to = e.target.value as Share['mode']; if (to !== mode) void run('Saving…', () => give([], to)); }} aria-label="Who can open it">
            <option value="people">Only people you add</option>
            <option value="link">Anyone with the link</option>
          </NSelect>
        </GeneralAccess>
      </>}
      more={<>
        {(what.kind === 'lesson' || what.kind === 'task') && !existing && mine !== null && (
          <label className="s2-check"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} />Include my teacher notes</label>
        )}
        {existing && (
          <div className="s2-more">
            {what.kind !== 'doc' && <button type="button" className="s2-link" disabled={!!busy} onClick={() => run('Updating…', () => refreshShare(existing))}>Update the shared copy</button>}
            <button type="button" className="s2-link danger" disabled={!!busy} onClick={() => void ask('Stop sharing? The link will stop working and colleagues will lose access.').then((ok) => { if (ok) run('Stopping…', () => stopShare(existing.id)); })}>Stop sharing</button>
          </div>
        )}
        {(busy || err) && <p className={'s2-msg' + (err ? ' err' : '')} role="status">{err || busy}</p>}
      </>}
    />
  );
}
