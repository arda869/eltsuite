import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { mainOrigin } from '../lib/site';
import { drawCode } from '../lib/drawCode';
import { UiIcon } from '../components/UiIcon';
import { phoneCall, whyNot } from '../camera/phoneSession';
import './import-window.css';

// “Take a picture with your phone”, on the computer: the phone gets a notification, or scans the code, and each picture
// it takes comes here at once (functions/media/phone-pictures.js; the phone's side is pages/CameraPage). The session is
// this import's only. It ends with the phone's Done, Stop using the phone, the next step or the window closing.
type Session = { id: string; code: string; qr: string; until: number; sent: boolean };
type Phase = 'starting' | 'waiting' | 'open' | 'expired' | 'failed';

export function usePhonePictures({ lesson, room, onPicture }: { lesson: string; room: number; onPicture: (picture: string) => void }) {
  const uid = useAuth().user?.uid;
  const [phase, setPhase] = useState<Phase | null>(null), [session, setSession] = useState<Session | null>(null), [error, setError] = useState('');
  const [telling, setTelling] = useState<'' | 'sending' | 'sent'>('');
  const now = useRef<Session | null>(null), run = useRef(0), had = useRef(new Set<string>()), add = useRef(onPicture);
  add.current = onPicture;

  const end = () => {
    run.current++;
    const s = now.current;
    now.current = null;
    if (s) void phoneCall('end', { id: s.id }).catch(() => {}); // what is left goes by itself soon after
  };
  const stop = () => { end(); setSession(null); setPhase(null); setTelling(''); };
  useEffect(() => end, []);

  const start = async () => {
    end();
    const mine = ++run.current;
    had.current = new Set();
    setSession(null); setError(''); setTelling(''); setPhase('starting');
    try {
      const got = await phoneCall('start', { title: lesson, room });
      const made: Session = { id: got.id, code: got.code, until: Date.now() + got.lasts, sent: got.sent, qr: (await drawCode(`${mainOrigin()}/camera#${got.code}`)).svg };
      if (mine !== run.current) return void phoneCall('end', { id: got.id }).catch(() => {});
      now.current = made;
      setSession(made); setPhase('waiting');
    } catch (e) {
      if (mine !== run.current) return;
      setPhase('failed');
      setError(whyNot(e) || (e as { code?: string }).code === 'functions/permission-denied' ? (e as Error).message : 'We couldn’t connect to your phone. Check your connection, then try again.');
    }
  };
  const again = async () => {
    if (!session || telling === 'sending') return;
    setTelling('sending');
    try {
      const { sent } = await phoneCall('again', { code: session.code });
      if (now.current !== session) return;
      setTelling(sent ? 'sent' : '');
      setSession((s) => { const next = s && { ...s, sent }; now.current = next; return next; });
    } catch (e) {
      if (now.current !== session) return;
      setTelling('');
      setError(whyNot(e) === 'sends' ? 'We’ve sent a few notifications already. Scan the code with your phone.' : 'We couldn’t send the notification. Scan the code with your phone.');
    }
  };

  const id = session?.id;
  useEffect(() => {
    if (!id || !uid) return;
    let keys: string[] | null = null, done = false;
    // Finished on the phone, once every picture it sent is here.
    const finished = () => { if (done && keys?.every((k) => had.current.has(k))) stop(); };
    const offSession = onSnapshot(doc(db, 'phonePictures', id), (s) => {
      const d = s.data();
      if (!d) { if (!s.metadata?.fromCache) stop(); return; }
      keys = d.keys ?? []; done = !!d.doneAt;
      if (d.openedAt) setPhase((p) => (p === 'waiting' ? 'open' : p));
      finished();
    }, () => { setPhase('failed'); setError('We lost the connection to your phone. The pictures you have are still here. Try again.'); });
    const offPictures = onSnapshot(query(collection(db, 'phonePictures', id, 'pictures'), where('uid', '==', uid)), (s) => {
      const fresh = s.docs.filter((d) => !had.current.has(d.id)).sort((a, b) => a.data().n - b.data().n);
      if (!fresh.length) return;
      for (const d of fresh) { had.current.add(d.id); add.current('data:image/jpeg;base64,' + d.data().data); }
      setPhase((p) => (p === 'waiting' ? 'open' : p));
      // Here now, so our server's copy goes.
      void phoneCall('got', { id, keys: fresh.map((d) => d.id) }).catch(() => {});
      finished();
    }, () => {});
    const t = window.setTimeout(() => setPhase('expired'), Math.max(0, (session?.until ?? 0) - Date.now()));
    return () => { offSession(); offPictures(); window.clearTimeout(t); };
  }, [id, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  return { phase, session, error, telling, start: () => void start(), stop, again: () => void again() };
}
type Phone = ReturnType<typeof usePhonePictures>;

/** In place of the drop box while the phone is used. */
export function PhonePanel({ phone, pictures, full }: { phone: Phone; pictures: number; full: boolean }) {
  const { phase, session, error, telling } = phone;
  if (phase === 'open') return <>
    <div className="mi-phone-line" role="status">
      <i aria-hidden="true" />
      <strong>{full ? 'You have six pictures, which is the most.' : 'Your phone’s camera is open. Pictures appear here.'}</strong>
      <button type="button" className="btn small-btn" onClick={phone.stop}>Stop using the phone</button>
    </div>
    {!pictures && <div className="mi-shots is-phone"><span className="mi-shot is-coming" aria-hidden="true"><UiIcon name="picture" size={24} /></span></div>}
  </>;
  const sent = !!session?.sent;
  const [title, words] = phase === 'starting' ? ['Connecting to your phone…', 'One moment. Have your phone ready.']
    : phase === 'expired' ? ['The code has expired', 'A code works for 10 minutes. Get a new code to go on.']
    : phase === 'failed' ? ['We couldn’t use your phone', error]
    : sent ? ['Look at your phone', 'We’ve sent a notification. Press the notification to open the camera. Your pictures appear here as you take them.']
    : ['Scan the code with your phone', 'Open your phone’s camera and point at the code. Then press the link on your phone. Your pictures appear here as you take them.'];
  return (
    <div className="mi-phone" role="group" aria-label="Take a picture with your phone">
      <div className="mi-phone-t">
        <span className="mi-drop-icon" aria-hidden="true"><UiIcon name={phase === 'expired' ? 'timer' : 'mobile'} size={22} /></span>
        <div role="status"><h3>{title}</h3><p>{words}</p></div>
        <div className="mi-phone-acts">
          {(phase === 'expired' || phase === 'failed') && <button type="button" className="btn primary" onClick={phone.start}>{phase === 'expired' ? 'Get a new code' : 'Try again'}</button>}
          {phase === 'waiting' && sent && <button type="button" className="btn" disabled={telling === 'sending'} onClick={phone.again}>Send again</button>}
          <button type="button" className="btn" onClick={phone.stop}>Cancel</button>
          {phase === 'waiting' && <span className="hint" role="status">{telling === 'sending' ? 'Sending…' : error || (telling === 'sent' ? 'Sent again.' : '')}</span>}
        </div>
      </div>
      <div className="mi-phone-code">
        {session && phase === 'waiting'
          ? <span className="mi-phone-qr" role="img" aria-label="A code to scan with your phone" dangerouslySetInnerHTML={{ __html: session.qr }} />
          : <span className="mi-phone-qr is-empty" aria-hidden="true"><UiIcon name="qr" size={40} /></span>}
        <span>{phase === 'waiting' ? sent ? 'No notification? Scan this code with your phone.' : 'The code works for 10 minutes.' : phase === 'expired' ? 'This code no longer works.' : ' '}</span>
      </div>
    </div>
  );
}
