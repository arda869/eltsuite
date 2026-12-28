import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CameraWords, PictureCamera, mayOpenCamera, type CameraNote } from '../camera/PictureCamera';
import { phoneCall, whyNot } from '../camera/phoneSession';
import { useAuth } from '../lib/auth';
import '../camera/camera.css';

// What a notification or the code in Import a task opens on a phone (/camera#code), without signing in: the camera, whose
// pictures go to that one import on the computer. The code comes after the #, so it is never part of a page's address
// in any record. It works for ten minutes (functions/media/phone-pictures.js).
type Shot = { key: string; picture: string };
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('');

export function CameraPage() {
  const code = useLocation().hash.slice(1);
  return <Session key={code} code={code} />;
}

function Session({ code }: { code: string }) {
  const { user } = useAuth();
  const [state, setState] = useState<'loading' | 'ready' | 'closed' | 'finished' | 'ended' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [lesson, setLesson] = useState(''), [room, setRoom] = useState(0), [auto, setAuto] = useState(false);
  const [shots, setShots] = useState<string[]>([]), [note, setNote] = useState<CameraNote | null>(null), [waiting, setWaiting] = useState(0);
  const queue = useRef<Shot[]>([]), sending = useRef(false), until = useRef(0), here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => { document.title = 'Take a picture · ELT Suite'; }, []);
  useEffect(() => {
    let off = false;
    setState('loading');
    void Promise.all([phoneCall('open', { code }), mayOpenCamera()]).then(([s, granted]) => {
      if (off) return;
      until.current = Date.now() + s.lasts;
      setLesson(s.title); setRoom(s.left); setAuto(granted); setState('ready');
    }, (e) => !off && setState(whyNot(e) === 'ended' ? 'ended' : 'error'));
    return () => { off = true; };
  }, [code, attempt]);
  // The time is up: said here at once, not at the next picture. One that is on its way finishes first.
  const live = state === 'ready' || state === 'closed';
  useEffect(() => {
    if (!live || waiting) return;
    const t = window.setTimeout(() => setState('ended'), Math.max(0, until.current - Date.now()));
    return () => window.clearTimeout(t);
  }, [live, waiting]);

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    while (queue.current.length) {
      const one = queue.current[0];
      setNote({ kind: 'busy', text: 'Sending the picture…' });
      try {
        const { left } = await phoneCall('add', { code, key: one.key, picture: one.picture.split(',')[1] });
        if (!here.current) return;
        if (queue.current[0] !== one) { setRoom(left); break; } // closed meanwhile
        queue.current.shift();
        setRoom(left); setWaiting(queue.current.length);
        if (!queue.current.length) setNote({ kind: 'good', text: 'The picture is on your computer' });
      } catch (e) {
        if (!here.current) return;
        const why = whyNot(e);
        if (why === 'ended') { queue.current = []; setWaiting(0); setState('ended'); break; }
        if (why) {
          // This picture can't be used: it goes, and the reason is shown.
          queue.current.shift(); setWaiting(queue.current.length);
          setShots((all) => all.filter((x) => x !== one.picture));
          if (why === 'full') setRoom(0);
          setNote({ kind: 'bad', text: why === 'full' ? 'You can’t add more pictures to this import. Choose Done.' : 'We couldn’t use that picture. Take another one.' });
          break;
        }
        setNote({ kind: 'bad', text: 'We couldn’t send the picture. Check your connection, then try again.', act: { label: 'Send again', run: () => void send() } });
        break;
      }
    }
    sending.current = false;
  }, [code]);
  useEffect(() => {
    if (note?.kind !== 'good') return;
    const t = window.setTimeout(() => setNote(null), 2500);
    return () => window.clearTimeout(t);
  }, [note]);
  const add = (picture: string) => {
    queue.current.push({ key: newKey(), picture });
    setShots((all) => [...all, picture]);
    setWaiting(queue.current.length);
    void send();
  };
  const finish = () => { setState('finished'); void phoneCall('done', { code }).catch(() => {}); };

  // Closing with a picture that couldn't be sent leaves that picture out.
  const close = () => {
    const sent = shots.length - waiting;
    queue.current = []; setWaiting(0); setNote(null);
    setShots((all) => all.slice(0, sent));
    if (sent > 0) finish(); else setState('closed');
  };

  const start = user ? <Link className="cam-btn" to="/">Go to ELT Suite</Link> : undefined;
  if (state === 'loading') return <CameraWords busy />;
  if (state === 'error') return <CameraWords icon="camera" title="We couldn’t open the camera page" acts={<button type="button" className="cam-btn is-main" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}>Check your phone’s connection, then try again.</CameraWords>;
  if (state === 'ended') return <CameraWords lesson={lesson} icon="timer" title="This code has expired" acts={start}>A code works for 10 minutes, or until you stop using the phone on your computer. {shots.length > 0 && 'The pictures you sent are on your computer. '}To get a new code, go to Import a task on your computer and choose “Take a picture with your phone”.</CameraWords>;
  if (state === 'finished') return <CameraWords lesson={lesson} icon="check" title={shots.length === 1 ? 'The picture is on your computer' : 'The pictures are on your computer'} acts={start}>Carry on with your task there. You can close this page.</CameraWords>;
  if (state === 'closed') return <CameraWords lesson={lesson} icon="camera" title="The camera is closed" acts={<button type="button" className="cam-btn is-main" onClick={() => { setAuto(true); setState('ready'); }}>Open the camera</button>}>You haven’t sent any pictures. Open the camera again, or close this page.</CameraWords>;
  // left: what the server has room for, less what is still on its way.
  const free = Math.max(0, room - waiting);
  return <PictureCamera lesson={lesson} auto={auto} left={free} shots={shots} note={note} doneOff={waiting > 0} onPicture={add} onDone={finish} onClose={close} />;
}
