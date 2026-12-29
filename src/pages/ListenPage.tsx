import { CantOpen } from '../components/CantOpen';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { useManifest } from '../lib/archive';
import type { Span } from '../lib/recordingPart';
import type { Credit } from '../lib/credit';
import { MediaPlayer, type ScriptMode } from '../media/Player';
import { PlayShell } from './PlayShell';

// The page a printed lesson's one QR code opens, on any phone, without signing in: a list of what the paper calls
// Listening 1, Listening 2, Video 1, Game 1. Choosing one opens its player, or the game (MinigamePage.tsx); Back, here or on the phone, returns to the
// list. With only one there is no list. The list is as it was printed; the server checks each item every time
// (functions/media/lesson-code.js).
type Entry = { label: string; video: boolean; /** A minigame, and the code of its link. */ game?: boolean; link?: string; state: 'ready' | 'locked' | 'gone'; title?: string; mediaId?: string; taskId?: string; mode?: string; grant?: string; /** Only this part of the recording. */ part?: Span };
type Lesson = { title: string; accent: string; classId: string; itemId: string; items: Entry[]; credit?: Credit };

const WHY = { locked: 'Your teacher hasn’t opened this yet.', gone: 'We couldn’t find this. Ask your teacher.' };

export function ListenPage() {
  const { code = '' } = useParams();
  const [q, setQ] = useSearchParams();
  const nav = useNavigate(), from = useLocation();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let off = false;
    setState('loading');
    httpsCallable<{ code: string }, Lesson>(getFunctions(app, 'us-central1'), 'lessonCode')({ code }).then(
      ({ data }) => !off && (setLesson(data), setState('ready')),
      (e) => !off && setState(String((e as { code?: string }).code ?? '').includes('not-found') ? 'gone' : 'error'),
    );
    return () => void (off = true);
  }, [code, attempt]);
  useEffect(() => {
    if (lesson?.title) document.title = lesson.title;
  }, [lesson]);
  const items = lesson?.items ?? [];
  const chosen = items.length === 1 ? 0 : Number(q.get('n') ?? 0) - 1;
  const one = items[chosen];
  // A game has a page of its own. With nothing else on the list, the code opens it at once.
  const play = one?.state === 'ready' ? one.link : undefined;
  useEffect(() => { if (play) nav(`/g/${play}`, { replace: true }); }, [play]); // eslint-disable-line react-hooks/exhaustive-deps
  // Coming back, the list has the row you were on in focus.
  const last = useRef(-1);
  useEffect(() => {
    if (one) { last.current = chosen; window.scrollTo(0, 0); }
    else if (last.current >= 0) document.querySelectorAll<HTMLElement>('.pl-list > li')[last.current]?.querySelector<HTMLElement>('button')?.focus();
  }, [chosen, !!one]);
  if (state === 'gone') return <CantOpen title="We couldn’t find this page">Your teacher may have deleted it. Ask them for a new link.</CantOpen>;
  return (
    <PlayShell accent={lesson?.accent ?? ''} credit={state === 'ready' ? lesson?.credit : undefined}>
      {state === 'loading' && <p className="placeholder" role="status">One moment…</p>}
      {state === 'error' && (
        <div className="play-error" role="alert">
          <p>We couldn’t open this page. Check your connection and try again.</p>
          <button type="button" className="btn primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      )}
      {state === 'ready' && lesson && !one && (
        <>
          <h1 className="pl-title">{lesson.title || 'Listen, watch and play'}</h1>
          <p className="pl-sub">Choose one to play.</p>
          <ol className="pl-list">
            {items.map((x, i) => {
              const inside = (
                <>
                  <span className="pl-ic">{x.state !== 'ready' ? <Shut /> : x.game ? <Pad /> : x.video ? <Film /> : <Sound />}</span>
                  <span className="pl-t">
                    <span className="pl-no">{x.label}</span>
                    {x.title && <strong>{x.title}</strong>}
                    {x.state !== 'ready' && <small>{WHY[x.state]}</small>}
                  </span>
                </>
              );
              return (
                <li key={x.label}>
                  {x.state === 'ready'
                    ? <button type="button" className="pl-item" onClick={() => x.link ? nav(`/g/${x.link}`) : setQ({ n: String(i + 1) }, { state: { list: true } })}>{inside}<Chevron className="pl-go" /></button>
                    : <div className="pl-item shut">{inside}</div>}
                </li>
              );
            })}
          </ol>
        </>
      )}
      {state === 'ready' && lesson && one && (
        <div className="pl-one">
          {items.length > 1 && (
            <button type="button" className="pl-back" onClick={() => ((from.state as { list?: boolean } | null)?.list ? nav(-1) : setQ({}, { replace: true }))}>
              <Chevron back /> Back to the list
            </button>
          )}
          <span className="pl-no">{one.label}</span>
          <h1 className="pl-title">{one.title || lesson.title || one.label}</h1>
          {play ? <p className="placeholder" role="status">One moment…</p> : one.state === 'ready' ? <Item key={one.label} lesson={lesson} x={one} /> : <p className="play-note">{WHY[one.state]}</p>}
        </div>
      )}
    </PlayShell>
  );
}

function Item({ lesson, x }: { lesson: Lesson; x: Entry }) {
  const m = useManifest(lesson.classId, x.mediaId);
  const mode = ['karaoke', 'after', 'button', 'none'].includes(x.mode ?? '') ? (x.mode as ScriptMode) : 'none';
  if (m === null) return <p className="play-note">{WHY.gone}</p>;
  return <MediaPlayer bare classId={lesson.classId} mediaId={x.mediaId!} itemId={lesson.itemId} taskId={x.taskId} qrGrant={x.grant} manifest={m} scriptMode={mode} part={x.part} />;
}

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true } as const;
const Sound = () => <svg {...line}><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3" /></svg>;
const Film = () => <svg {...line}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10.2 9.2v5.6l4.6-2.8z" fill="currentColor" /></svg>;
const Pad = () => <svg {...line}><rect x="2.5" y="6.5" width="19" height="11" rx="5.5" /><path d="M8 10v4M6 12h4" /><path d="M14.6 13.2h.01M17.2 10.8h.01" strokeWidth={2.6} /></svg>;
const Shut = () => <svg {...line}><rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>;
const Chevron = ({ back, className }: { back?: boolean; className?: string }) => <svg {...line} width="20" height="20" className={className}><path d={back ? 'M14.5 5.5L8 12l6.5 6.5' : 'M9.5 5.5L16 12l-6.5 6.5'} /></svg>;
