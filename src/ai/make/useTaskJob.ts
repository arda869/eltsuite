import { useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { AnswerKey } from '../../lib/questions';
import type { Way } from '../../lib/listeningWays';
import type { TaskAim } from '../../../functions/ai/task-kinds.js';
import type { Listening } from '../ListeningCheck';
import { useLiveAi, wasStopped } from '../live/run';

// Making tasks with AI: one job from the request to the lesson, the same for a class's lesson and one in My Files. The
// window can be closed or lost while it runs; the draft is looked up again by its number, which this browser keeps.

export type TaskRequest = { direction: string; aim: TaskAim | ''; level: string; /** 0: let it decide. */ howMany: number; minutes: number; grouping: string; includeImage: boolean; way: Way };
export type MadeTask = { title: string; instructions: string; content: JSONContent; key: AnswerKey; notes: string };
export type MadeMedia = { id: string; title: string; status: string; error?: string } & Omit<Listening, 'id' | 'title' | 'status'>;
export type Draft = { tasks: MadeTask[]; media: MadeMedia[]; leftOut: number };
/** What a reply says, whichever of the two sent it. */
export type JobReply = { status?: string; error?: string; draft?: Draft };
type Kept = { id: string; request?: Partial<TaskRequest>; /** Its end was seen and the window closed. */ seen?: boolean };

const read = (key: string): Kept | null => { try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return v && typeof v.id === 'string' ? { id: v.id, seen: !!v.seen, request: v.request ?? (typeof v.direction === 'string' ? { direction: v.direction } : undefined) } : null; } catch { return null; } };
const LOST = 'We couldn’t check whether your draft is ready. We’ll look again in a moment. Your lesson is as it was.', FAILED = 'We couldn’t finish this draft. Your lesson is as it was. Try again.';
export function useTaskJob({ storageKey, first, make, status }: {
  storageKey: string; first: TaskRequest;
  /** Starts it. `basedOn`: the draft to change. */
  make: (live: ReturnType<typeof useLiveAi>, id: string, request: TaskRequest, basedOn?: string) => Promise<JobReply>;
  status: (id: string) => Promise<JobReply>;
}) {
  const live = useLiveAi();
  const [kept, setKept] = useState<Kept | null>(() => read(storageKey)), [request, setRequest] = useState<TaskRequest>(() => ({ ...first, ...read(storageKey)?.request }));
  const [draft, setDraft] = useState<Draft | null>(null), [asking, setAsking] = useState(false), [error, setError] = useState(''), [failed, setFailed] = useState(false);
  const keep = (k: Kept | null) => { setKept(k); try { if (k) localStorage.setItem(storageKey, JSON.stringify(k)); else localStorage.removeItem(storageKey); } catch { /* A private window: it lasts as long as the page. */ } };
  const fns = useRef({ make, status }); fns.current = { make, status };
  // What was made stays until the changed one is here.
  const before = useRef<{ kept: Kept; draft: Draft } | null>(null), misses = useRef(0);
  const back = (why: string) => { const was = before.current; before.current = null; if (was) { keep(was.kept); setDraft(was.draft); } setError(why); setFailed(!was && !!why); if (!was && !why) keep(null); };
  const accept = (r: JobReply) => {
    if (r.status === 'failed') { back(r.error || FAILED); return false; }
    if (r.draft) { before.current = null; setDraft(r.draft); setError(''); }
    return !!r.draft;
  };
  const start = async (change?: string) => {
    if (asking || live.showing) return false;
    const was = change && kept && draft ? { kept, draft } : null, id = crypto.randomUUID(), asked = was ? { ...request, direction: change! } : request;
    before.current = was; misses.current = 0;
    setAsking(true); setError(''); setFailed(false); setDraft(null);
    keep({ id, request });
    try {
      return accept(await fns.current.make(live, id, asked, was?.kept.id));
    } catch (e) {
      if (wasStopped(e)) back('');
      else {
        // The connection may be all that was lost: the server says whether there is a job, and it is looked up until it ends.
        const now = await fns.current.status(id).catch(() => null);
        if (now) return accept(now);
        if (!/unavailable|internal|deadline|cancelled/.test(String((e as { code?: string }).code ?? ''))) back((e as Error).message || FAILED);
      }
    } finally { setAsking(false); }
    return false;
  };
  const preparing = !!draft?.media.some((a) => a.status === 'queued' || a.status === 'running'), waiting = !!kept && !draft && !asking && !failed;
  const look = async () => { if (kept) accept(await fns.current.status(kept.id)); };
  useEffect(() => {
    if (!kept || !waiting && !preparing) return;
    let on = true;
    const ask = () => fns.current.status(kept.id).then((r) => { misses.current = 0; if (on) accept(r); }, (e: Error) => {
      if (!on) return;
      // Not there after three looks: it never started, or it was kept too long ago.
      if (waiting && /find this draft|not found/i.test(e?.message ?? '') && ++misses.current >= 3) back(FAILED); else setError(LOST);
    });
    if (waiting) void ask();
    const timer = window.setInterval(ask, 4000);
    return () => { on = false; window.clearInterval(timer); };
  }, [kept?.id, waiting, preparing]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    live, request, patch: (p: Partial<TaskRequest>) => setRequest((r) => ({ ...r, ...p })), id: kept?.id ?? '', error, setError, failed,
    /** What the teacher may look at now: it waits until its last change has been shown, or they ask for it. */
    draft: live.showing ? null : draft, busy: asking || live.showing || waiting, start, look, preparing, seen: !!kept?.seen,
    /** Whoever closes the window has seen how it ended. */
    seeEnd: () => { if (kept && (draft || failed)) keep({ ...kept, seen: true }); },
    /** Back to the request, with its words and choices. */
    again: () => { keep(null); setDraft(null); setError(''); setFailed(false); },
    /** It is in the lesson, or a new one is wanted. */
    clear: () => { keep(null); setDraft(null); setError(''); setFailed(false); setRequest((r) => ({ ...first, level: r.level })); },
  };
}
export type TaskJob = ReturnType<typeof useTaskJob>;
