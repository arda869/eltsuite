import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { percent } from '../lib/weekLine';
import { Chevron } from './Chevron';
import { UsedBar } from './WeekBars';
import { noteSpace, useAccount, useSpaceLimit } from '../lib/admin';
import { useArchive } from '../lib/archive';
import { useMyDocs } from '../lib/sharedDocs';
import { formatBytes } from '../lib/archive';
import { spaceParts } from '../lib/spaceParts';

// The space this account uses, out of the plan's space, and what uses it behind one row. My Files' Home shows a
// short summary and links here (“See what uses space”).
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
    ['Recently deleted', of.bin, 'k-bin'],
  ];
  const counted = total - lessonBytes; // what noteSpace keeps: lessons are counted by the server
  const ready = useArchive(uid, true) !== null && mine !== null;
  useEffect(() => void (ready && noteSpace(uid, counted)), [ready, uid, counted]);
  // My Files' “See what uses space” comes here with the list open.
  const { hash } = useLocation(), asked = hash === '#set-what-uses-space';
  const [open, setOpen] = useState(asked);
  useEffect(() => { if (asked) setOpen(true); }, [asked]);
  const pct = space.bytes ? percent(total / space.bytes) : 100;
  return (
    <>
      <div className="set-row"><span className="wk"><UsedBar name="Space" words={ready ? `${formatBytes(total)} of ${space.gb} GB used` : '…'} pct={ready ? pct : 0} /></span></div>
      {ready && acct && total > space.bytes && <div className="set-row"><span className="hint" role="status">You use more than {space.org ? `${space.org} gives you` : 'your plan gives you'}. Your files and lessons are all still here. You can’t add new ones until you delete some.</span></div>}
      <details className="set-row st-uses" id="set-what-uses-space" data-group="plan" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>What uses space<Chevron open={open} /></summary>
        <div className="st-list">
          <span className="ma-legend">
            {parts.map(([l, b, k]) => (
              <span key={l}>
                <i className={k} />
                {l}
                <b>{l === 'Lessons' && notYet ? 'Not counted yet' : b ? formatBytes(b) : '0'}</b>
              </span>
            ))}
          </span>
          {notYet && <span className="hint small">We count the space your lessons use a few times an hour, so new ones may not be in this total yet.</span>}
          <span className="hint small">{space.org ? `${space.org} gives you ${space.gb} GB.` : `Your plan includes ${space.gb} GB.`} Lessons, documents, flashcards, reading notes, pictures and recordings all count. Links don’t.</span>
        </div>
      </details>
    </>
  );
}
