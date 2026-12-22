import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { strongAccent } from '../lib/lessonStyle';
import { app } from '../lib/firebase';
import { useManifest } from '../lib/archive';
import { Wordmark } from '../components/Wordmark';
import { MediaPlayer, type ScriptMode } from '../media/Player';

// The page a printed lesson's one QR code opens, on any phone, without signing in: everything the paper calls
// Listening 1, Listening 2, Video 1, each with its player. The list is as it was printed; the server checks
// each item every time (functions/media/lesson-code.js).
type Entry = { label: string; video: boolean; state: 'ready' | 'locked' | 'gone'; title?: string; mediaId?: string; taskId?: string; mode?: string; grant?: string };
type Lesson = { title: string; accent: string; classId: string; itemId: string; items: Entry[] };

export function ListenPage() {
  const { code = '' } = useParams();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  // One plays at a time: pressing anything in one player pauses the others.
  const [playing, setPlaying] = useState('');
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
  const c = lesson?.accent ?? '';
  return (
    <div className="play-page" style={c.length === 6 ? ({ ['--accent' as string]: '#' + c, ['--accent-text' as string]: `color-mix(in srgb, ${strongAccent(c)} 75%, var(--ink))` } as React.CSSProperties) : undefined}>
      <header className="play-top">
        <Wordmark />
      </header>
      <main className="play-main">
        {state === 'loading' && <p className="placeholder" role="status">One moment…</p>}
        {state === 'gone' && <p className="placeholder">This page isn’t here any more. Ask your teacher.</p>}
        {state === 'error' && (
          <div className="play-error" role="alert">
            <p>We couldn’t open this page just now. Check your connection and try again.</p>
            <button type="button" className="btn primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </div>
        )}
        {state === 'ready' && lesson && (
          <>
            <h1 className="play-title">{lesson.title || 'Listen and watch'}</h1>
            <ol className="play-list">
              {lesson.items.map((x) => (
                <li key={x.label} className="play-item" onClickCapture={() => setPlaying(x.label)}>
                  <h2><span className="play-no">{x.label}</span>{x.title && <span>{x.title}</span>}</h2>
                  {x.state === 'locked' ? <p className="play-note">Your teacher hasn’t opened this yet.</p>
                    : x.state === 'gone' ? <Gone />
                    : <Item lesson={lesson} x={x} active={!playing || playing === x.label} />}
                </li>
              ))}
            </ol>
          </>
        )}
      </main>
    </div>
  );
}

const Gone = () => <p className="play-note">This isn’t here any more. Ask your teacher.</p>;

function Item({ lesson, x, active }: { lesson: Lesson; x: Entry; active: boolean }) {
  const m = useManifest(lesson.classId, x.mediaId);
  const mode = ['karaoke', 'after', 'button', 'none'].includes(x.mode ?? '') ? (x.mode as ScriptMode) : 'none';
  if (m === null) return <Gone />;
  return <MediaPlayer bare classId={lesson.classId} mediaId={x.mediaId!} itemId={lesson.itemId} taskId={x.taskId} qrGrant={x.grant} manifest={m} scriptMode={mode} active={active} />;
}
