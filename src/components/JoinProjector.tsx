import { useEffect, useRef, useState } from 'react';
import { useBackCloses } from '../lib/touch';
import QRCode from 'qrcode';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { HOW_LEARNERS_JOIN } from '../lib/joining';
import { copyText } from '../lib/copyText';
import { classJoinLink, learnOrigin, lessonJoinLink, sessionJoinLink } from '../lib/site';
import { ShareOut } from './ShareOut';
import { WinCloseIcon } from './Window';
import './joinProjector.css';

type Props = { className: string; classCode: string; classId: string; lesson?: { id: string; title: string }; /** A lesson file taught live: its six-digit code, and learners type any name. */ lessonCode?: string; onClose: () => void };

export function JoinProjector({ className, classCode, classId, lesson, lessonCode, onClose }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [qr, setQr] = useState('');
  const [error, setError] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareSaid, setShareSaid] = useState(''); // here, because a notice would be behind the whole screen
  const saidAt = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (shareSaid) saidAt.current?.scrollIntoView({ block: 'nearest' }); }, [shareSaid]);
  // Nobody can sign in to a class with no names yet, so say that before the code.
  const [noNames, setNoNames] = useState(false);
  useEffect(() => {
    let active = true;
    if (lessonCode) return;
    getDoc(doc(db, 'classCodes', classCode)).then((s) => active && setNoNames(!(s.data()?.roster ?? []).length), () => {});
    return () => { active = false; };
  }, [classCode, lessonCode]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useBackCloses(true, onClose);
  const url = lessonCode ? sessionJoinLink(lessonCode) : lesson ? lessonJoinLink(classCode, classId, lesson.id) : classJoinLink(classCode);

  const address = (lessonCode ? sessionJoinLink('') : `${learnOrigin()}/join`).replace(/^https?:\/\//, '');

  useEffect(() => {
    let active = true;
    setQr('');
    setError(false);
    void QRCode.toDataURL(url, { width: 680, margin: 2, color: { dark: '#243d37', light: '#ffffff' } })
      .then((image) => active && setQr(image), () => active && setError(true));
    return () => { active = false; };
  }, [url]);

  useEffect(() => {
    const element = root.current;
    let entered = document.fullscreenElement === element;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCloseRef.current(); } };
    const fullscreen = () => { if (document.fullscreenElement === element) entered = true; else if (entered) onCloseRef.current(); };
    document.addEventListener('keydown', key, true);
    document.addEventListener('fullscreenchange', fullscreen);
    if (element?.requestFullscreen) void element.requestFullscreen().catch(() => {});
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('fullscreenchange', fullscreen);
      if (document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  return <div ref={root} className="join-projector" role="dialog" aria-modal="true" aria-label={`Invite learners to ${lesson?.title ?? className}`}>
    <header className="join-projector-head">
      <div><span className="eyebrow">{lessonCode ? 'Join the lesson' : 'Join the class'}</span><h1>{lesson?.title ?? className}</h1><p>{lessonCode ? 'Scan the code or open the link, then type your name' : lesson ? 'Scan the code with your phone to open this lesson' : 'Scan the code with your phone'}</p></div>
      <button type="button" className="btn" onClick={onClose} aria-label="Close learner invitation" autoFocus><WinCloseIcon /> Close</button>
    </header>
    <div className="join-projector-main">
      <div className="join-projector-qr" aria-label="QR code for learners to join">
        {qr ? <img src={qr} alt={`Scan to join ${lesson?.title ?? className}`} /> : <span role="status">{error ? 'We couldn’t show the QR code. Learners can use the code below.' : 'Preparing QR code…'}</span>}
      </div>
      <div className="join-projector-instructions">
        {/* For anyone who can’t scan it: the address in full, then the code. */}
        <p className="join-projector-go">Or go to <b>{address}</b> and type this code</p>
        <strong>{lessonCode ? `${lessonCode.slice(0, 3)} ${lessonCode.slice(3)}` : classCode}</strong>
        <p>{lessonCode ? 'Then type your name.' : noNames ? <span role="note">No learners in this class yet. {HOW_LEARNERS_JOIN}</span> : 'Then type your name and your PIN.'}</p>
        <button type="button" className="btn" onClick={() => void copyText(url).then(() => setCopied(true)).catch(() => setCopyError(true))}>{copied ? 'Link copied' : 'Copy join link'}</button><ShareOut link={url} title={lesson?.title ?? className} onSaid={setShareSaid} />{shareSaid && <span ref={saidAt} role="alert">{shareSaid}</span>}{copyError && <span role="alert">We couldn’t copy the link. Learners can type the class code instead.</span>}</div>
    </div>
    <footer>Press Esc to return to the {lesson ? 'lesson' : 'class'}.</footer>
  </div>;
}
