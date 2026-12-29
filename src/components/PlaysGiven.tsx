import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { onSnapshot } from 'firebase/firestore';
import { givePlay, playsRef, type PlaysKept } from '../media/plays';
import { partOf, placeKey } from '../lib/recordingPart';
import { tell } from '../lib/ask';

type Limited = { media: string; title: string; plays: number };
function limitedIn(node: JSONContent | null | undefined, out = new Map<string, Limited>()) {
  const a = node?.attrs;
  const key = a?.media ? placeKey(String(a.media), partOf(a)) : '';
  if (a && key && Number(a.plays) > 0 && !out.has(key)) out.set(key, { media: key, title: String(a.title || 'The recording'), plays: Number(a.plays) });
  node?.content?.forEach((x) => limitedIn(x, out));
  return [...out.values()];
}

/** How often a learner has played each recording that has a number of plays, where the teacher sees their answers. */
export function PlaysGiven({ classId, taskId, uid, content }: { classId: string; taskId: string; uid: string; content: JSONContent | null }) {
  const list = useMemo(() => limitedIn(content), [content]);
  if (!uid || !list.length) return null;
  return <div className="plays-given">{list.map((x) => <One key={x.media} classId={classId} taskId={taskId} uid={uid} of={x} />)}</div>;
}
function One({ classId, taskId, uid, of }: { classId: string; taskId: string; uid: string; of: Limited }) {
  const [kept, setKept] = useState<PlaysKept | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => onSnapshot(playsRef(classId, taskId, of.media, uid), (s) => setKept((s.data() as PlaysKept | undefined) ?? null), () => {}), [classId, taskId, uid, of.media]);
  const all = of.plays + (kept?.more ?? 0), n = Math.min(kept?.n ?? 0, all);
  const give = () => { setBusy(true); void givePlay(classId, taskId, of.media, uid).catch(() => tell('We couldn’t give one more play just now. Check your connection and try again.')).finally(() => setBusy(false)); };
  return (
    <p className="plays-row">
      <span><b>{of.title}</b><span className="hint" role="status">{n} of {all} {all === 1 ? 'play' : 'plays'} used</span></span>
      {n > 0 && <button type="button" className="btn small-btn" disabled={busy} onClick={give} aria-label={`Give one more play of ${of.title}`}>Give one more play</button>}
    </p>
  );
}
