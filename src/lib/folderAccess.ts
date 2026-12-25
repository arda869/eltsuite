import type { DocKind, DocRole, SharedDoc } from './sharedDocs';

// Who a shared folder lets into its files. The rules open a file only to the people on the file itself, so the
// folder's people are written there, each with a note of the folder it came from (`viaFolder`) and what the
// person had by name before it (`byName`). Taking the folder away then takes only what the folder gave.
// Files put in a folder before this have no notes: nothing is guessed about them, and they stay as they are.
export type Members = SharedDoc['members'];
type Member = Members[string];
type Held = Pick<SharedDoc, 'kind' | 'owner' | 'folder' | 'folderNoted'> & { members?: Members };

const RANK: Record<DocRole, number> = { view: 0, comment: 1, suggest: 2, edit: 3 };
const stronger = (a: DocRole, b: DocRole) => (RANK[a] >= RANK[b] ? a : b);
/** Learners in a shared folder get its Collab documents. Everything else in the folder is for teachers. */
export const learnersGet = (kind?: DocKind) => kind === 'doc';
const gets = (m: Member, kind: DocKind) => m.kind === 'teacher' || learnersGet(kind);
const folderMember = (m: Member): Member => ({ role: m.role, name: m.name, kind: m.kind });

/** The people a folder gives its files to, added to a file's own. */
export function giveByFolder(d: Held, people: Members, folderId: string): Members {
  const out = { ...(d.members ?? {}) };
  for (const [uid, m] of Object.entries(people)) {
    if (uid === d.owner || !gets(m, d.kind)) continue;
    const was = out[uid], byName = !was || was.linkOnly ? undefined : was.viaFolder ? was.byName : was.role;
    out[uid] = { ...folderMember(m), role: byName ? stronger(byName, m.role) : m.role, viaFolder: folderId, ...(byName ? { byName } : {}) };
  }
  return out;
}
/** What a folder gave (to one person, or everyone) taken back: what they had by name stays. */
export function takeFromFolder(members: Members | undefined, folderId: string, only?: string): Members {
  const out: Members = {};
  for (const [uid, m] of Object.entries(members ?? {})) {
    if (m.viaFolder !== folderId || (only && uid !== only)) out[uid] = m;
    else if (m.byName) out[uid] = { ...folderMember(m), role: m.byName };
  }
  return out;
}
export const lostNames = (members: Members | undefined, was: Members | undefined) => Object.keys(was ?? {}).filter((id) => !members?.[id]).map((id) => was![id].name);

/** The file moved into a folder, or out of the one it is in. */
export function movedMembers(d: Held, to: { id: string; members?: Members } | null): Members {
  const left = d.folder ? takeFromFolder(d.members, d.folder) : { ...(d.members ?? {}) };
  return to ? giveByFolder({ ...d, members: left }, to.members ?? {}, to.id) : left;
}
/** A person's new role in the folder, on one of its files. null: the file is from before folders were noted, so it is left alone. */
export function folderRole(d: Held, folderId: string, uid: string, role: DocRole): Members | null {
  const m = d.members?.[uid];
  if (!m) return d.members ?? {};
  if (m.viaFolder !== folderId) return d.folderNoted === folderId ? d.members! : null;
  return { ...d.members, [uid]: { ...m, role: m.byName ? stronger(m.byName, role) : role } };
}
/** A person taken out of the folder, on one of its files. A file from before folders were noted: they lose it, as before. */
export function leftFolder(d: Held, folderId: string, uid: string): Members {
  const m = d.members?.[uid];
  if (!m || (m.viaFolder !== folderId && d.folderNoted === folderId)) return d.members ?? {};
  if (m.viaFolder === folderId) return takeFromFolder(d.members, folderId, uid);
  const { [uid]: _gone, ...rest } = d.members!;
  void _gone;
  return rest;
}
/** Shared by name: a person the folder already lets in keeps both. */
export function giveByName(was: Member | undefined, m: Member): Member {
  return was?.viaFolder ? { ...m, viaFolder: was.viaFolder, byName: m.role } : m;
}

const list = (names: string[]) => names.length < 3 ? names.join(' and ') : names.length === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names[0]}, ${names[1]} and ${names.length - 2} others`;
/** What moving a file did, for the teacher who moved it. */
export function movedWords(d: Held & { title: string }, from: { name: string } | null, to: { id: string; name: string; members?: Members } | null): string {
  const now = movedMembers(d, to), lost = lostNames(now, d.members), kept = Object.keys(now).length;
  const out = lost.length ? ` ${list(lost)} can’t open it any more.` : '';
  if (!to) return `Moved “${d.title}” out of ${from ? `“${from.name}”` : 'the folder'}.${out}${kept ? ` ${kept === 1 ? 'One person' : `${kept} people`} can still open it. To change that, open it and choose Share.` : ''}`;
  const learners = Object.values(to.members ?? {}).some((m) => m.kind === 'learner');
  return `Moved “${d.title}” to “${to.name}”.${learners && !learnersGet(d.kind) ? ' Only the teachers in the folder can open it. Learners in a shared folder get its Collab documents only.' : Object.keys(to.members ?? {}).length ? ' Everyone in the folder can open it now.' : ''}${out}`;
}
