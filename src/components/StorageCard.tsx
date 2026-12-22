import { useEffect } from 'react';
import { noteSpace, useAccount, useSpaceLimit } from '../lib/admin';
import { useArchive } from '../lib/archive';
import { useMyDocs } from '../lib/sharedDocs';
import { formatBytes } from '../lib/archive';

// The space this account uses, out of the plan's space: the full breakdown. My Files' Home shows a short
// summary and links here (“See what uses space”).
export function StorageCard({ uid }: { uid: string }) {
  const space = useSpaceLimit();
  const items = useArchive(uid, true) ?? [];
  const { mine } = useMyDocs(uid, true);
  // Lessons are measured a few times an hour (scripts/space.mjs) and count too.
  const acct = useAccount(uid);
  const lessonBytes = acct?.lessonBytes ?? 0;
  const media = (k: string) => items.filter((i) => i.kind === k && !i.deletedAt).reduce((s, i) => s + (i.size || 0) * (1 + Object.keys(i.copies ?? {}).filter((c) => c !== i.home?.classId).length) + (i.thumb?.length ?? 0), 0);
  const parts: [string, number, string][] = [
    ['Pictures', media('image'), 'k-image'],
    ['Recordings', media('audio'), 'k-audio'],
    ['Videos', media('video'), 'k-video'],
    ['Lessons', lessonBytes, 'k-lesson'],
    ['Collaborative files', (mine ?? []).filter((d) => !d.deletedAt).reduce((s, d) => s + (d.size ?? 0), 0), 'k-docs'],
    ['Recycle bin', items.filter((i) => i.deletedAt).reduce((n, i) => n + (i.size || 0) * (1 + Object.keys(i.copies || {}).filter((c) => c !== i.home?.classId).length) + (i.thumb?.length || 0), 0) + (mine || []).filter((d) => d.deletedAt).reduce((n, d) => n + (d.size || 0), 0), 'k-bin'],
  ];
  const total = parts.reduce((s, p) => s + p[1], 0);
  const counted = total - lessonBytes; // what noteSpace keeps: lessons are counted by the server
  const ready = useArchive(uid, true) !== null && mine !== null;
  useEffect(() => void (ready && noteSpace(uid, counted)), [ready, uid, counted]);
  return (
    <div className="ma-space st-card">
      <span className="ma-space-row">
        <b>{formatBytes(total)}</b>
        <span className="hint">used of {space.gb} GB</span>
      </span>
      <span className="ma-bar" aria-hidden="true">
        {parts.map(([l, b, k]) => (
          <span key={l} className={k} style={{ width: `${Math.max(b ? 0.8 : 0, (b / space.bytes) * 100)}%` }} />
        ))}
      </span>
      <span className="ma-legend">
        {parts.map(([l, b, k]) => (
          <span key={l}>
            <i className={k} />
            {l}
            <b>{l === 'Lessons' && acct?.lessonBytes === undefined ? 'Measuring' : b ? formatBytes(b) : '0'}</b>
          </span>
        ))}
      </span>
      <span className="hint small">{space.org ? `${space.org} gives you ${space.gb} GB.` : `Your plan has ${space.gb} GB for the whole app.`} Lessons, documents, flashcards, reading notes, pictures and recordings all count. Links take no space.</span>
    </div>
  );
}
