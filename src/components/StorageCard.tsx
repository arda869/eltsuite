import { useEffect } from 'react';
import { noteSpace, useAccount, useSpaceLimit } from '../lib/admin';
import { useArchive } from '../lib/archive';
import { useMyDocs } from '../lib/sharedDocs';
import { formatBytes } from '../lib/archive';
import { spaceParts } from '../lib/spaceParts';

// The space this account uses, out of the plan's space: the full breakdown. My Files' Home shows a short
// summary and links here (“See what uses space”).
export function StorageCard({ uid }: { uid: string }) {
  const space = useSpaceLimit();
  const items = useArchive(uid, true) ?? [];
  const { mine } = useMyDocs(uid, true);
  // Lessons are measured a few times an hour (scripts/space.mjs) and count too.
  const acct = useAccount(uid);
  const lessonBytes = acct?.lessonBytes ?? 0, notYet = !!acct && acct.lessonBytes === undefined;
  const { total, ...of } = spaceParts(items, mine ?? [], lessonBytes);
  const parts: [string, number, string][] = [
    ['Pictures', of.pictures, 'k-image'],
    ['Recordings', of.recordings, 'k-audio'],
    ['Videos', of.videos, 'k-video'],
    ['Lessons', of.lessons, 'k-lesson'],
    ['Collab documents', of.documents, 'k-docs'],
    ['PDFs', of.pdfs, 'k-pdf'],
    ['Other files', of.others, 'k-file'],
    ['Recycle bin', of.bin, 'k-bin'],
  ];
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
            <b>{l === 'Lessons' && notYet ? 'Not counted yet' : b ? formatBytes(b) : '0'}</b>
          </span>
        ))}
      </span>
      {notYet && <span className="hint small">We count the space your lessons take a few times an hour. Until then they aren’t in the total.</span>}
      <span className="hint small">{space.org ? `${space.org} gives you ${space.gb} GB.` : `Your plan has ${space.gb} GB for the whole app.`} Lessons, documents, flashcards, reading notes, pictures and recordings all count. Links take no space.</span>
    </div>
  );
}
