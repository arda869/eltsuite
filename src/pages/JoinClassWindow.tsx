import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/avatars';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { LEARNER_NAME_MAX } from '../lib/joining';
import { learningPath } from '../lib/learningTab';
import { strongAccent } from '../lib/lessonStyle';
import { theme } from '../lib/themes';
import { CodeBoxes, PinBoxes, codeWords } from './JoinParts';
import { useJoinClass } from './useJoinClass';
import './join.css';
import './join-class.css';
import { PasswordBox } from '../components/PasswordBox';

const HEADS = { code: 'Join a class', who: 'Who’s joining?', in: 'You’re in' };
// Drawn faces, never the real learners of the class.
const FACES = ['fox', 'owl', 'koala', 'penguin'];

/** A teacher joins a class as a learner: the code, then their name and PIN, then the class in its own colour. Nothing
 *  about the window's size or the place of its parts changes between them (join-class.css). */
export function JoinClassWindow({ classes, given, onClose }: { classes: ClassDoc[]; given?: string; onClose: () => void }) {
  const { user, profile } = useAuth();
  const j = useJoinClass({ classes, myName: (profile?.displayName || user?.displayName || '').slice(0, LEARNER_NAME_MAX), given });
  const navigate = useNavigate();
  const box = useRef<HTMLElement | null>(null), go = useRef<HTMLButtonElement>(null), first = useRef(true);
  const { step, joined } = j;
  useEffect(() => {
    if (first.current) { first.current = false; if (step !== 'who') return; }
    if (step === 'who') (j.name.trim() ? j.boxes.current[0] : j.nameBox.current)?.focus();
    if (step === 'in') go.current?.focus();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  // The phone's keyboard takes half the screen: the boxes and the button stay in the half that is left.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const low = () => { if (document.documentElement.hasAttribute('data-keyboard')) box.current?.scrollTo({ top: box.current.scrollHeight }); };
    const soon = () => window.setTimeout(low, 60);
    vv.addEventListener('resize', soon);
    return () => vv.removeEventListener('resize', soon);
  }, []);
  const t = joined ? theme(joined.themeColor) : null;
  const wrong = (at: 'name' | 'secret') => (j.at === at ? { 'aria-invalid': true, 'aria-describedby': 'jw-error' } : {});
  const open = () => { if (joined) { onClose(); navigate(learningPath(joined.classId)); } };
  return (
    <Window title={HEADS[step]} onClose={onClose} closeDisabled={j.busy} size="md" steady outsideCloses={step === 'in'} className={`jw is-${step}`}
      onSubmit={() => (step === 'code' ? j.next() : step === 'who' ? void j.join() : open())}
      box={{ ref: (el) => { box.current = el; }, style: t ? { ['--win-c' as string]: t.accent, ['--win-deep' as string]: strongAccent(t.accent), ['--jw-c' as string]: t.accent } : undefined }}>
      <div className="jw-art" aria-hidden="true">
        <svg viewBox="0 0 640 212" preserveAspectRatio="xMidYMax slice">
          <circle cx="532" cy="58" r="26" />
          <path className="jw-far" d="M0 128C107 98 213 158 320 128S533 98 640 128V212H0z" />
          <path className="jw-mid" d="M0 162C128 137 235 187 352 160S555 137 640 162V212H0z" />
          <path className="jw-near" d="M0 190C117 175 256 206 384 186S565 175 640 192V212H0z" />
        </svg>
        {FACES.map((k) => <span key={k} className={`jw-face jw-${k}`}><Avatar k={k} size={64} /></span>)}
        <span className="jw-you">You</span>
        {joined && <span className="jw-me"><Avatar k={joined.avatar ?? profile?.avatar} name={joined.learnerName || j.name} size={92} /></span>}
      </div>
      <div className="jw-chip">
        {step === 'who' && <p className="jn-chip"><b>{codeWords(j.code)}</b><button type="button" disabled={j.busy} onClick={j.changeCode}>Change</button></p>}
      </div>
      <div className="jw-head" aria-hidden="true" />
      <div className="jw-step">
        {step === 'code' && <>
          <p id="jw-help">There’s a place for you as a learner. Type the class code from your teacher.</p>
          <CodeBoxes label="Class code" value={j.code} onChange={j.setCode} onNext={j.next} wrong={!!j.error} about={j.error ? 'jw-error' : 'jw-help'} />
        </>}
        {step === 'who' && <div className="jw-who">
          <div className="jw-field">
            <label htmlFor="jw-name">Your name in this class</label>
            <input id="jw-name" ref={j.nameBox} value={j.name} maxLength={LEARNER_NAME_MAX} autoComplete="off" onChange={(e) => j.setName(e.target.value)} {...wrong('name')} />
          </div>
          <div className="jw-field jw-secret" role="group" aria-labelledby="jw-secret">
            <span id="jw-secret">{j.usePassword ? 'Your password' : 'Your PIN'}</span>
            <button type="button" className="jw-other" onClick={j.otherSecret}>{j.usePassword ? 'Use my PIN' : 'I use a password'}</button>
            {j.usePassword ? <PasswordBox ref={j.passwordBox} label="Your password" wrong={j.error} value={j.password} autoComplete="off" onChange={(e) => j.setPassword(e.target.value)} {...wrong('secret')} />
              : <PinBoxes value={j.pin} onChange={j.setPin} boxes={j.boxes} wrong={wrong('secret')} />}
          </div>
        </div>}
        {step === 'in' && joined && <div role="status">
          <p className="jw-class" title={joined.name}>{joined.name}</p>
          {joined.teacherName && <p className="jw-teacher">{joined.teacherName} teaches this class.</p>}
          <p>Next time, open the class from Classes, under Learning.</p>
        </div>}
      </div>
      <p className="jw-error" id="jw-error" role="alert">{j.error}</p>
      <button ref={go} type="submit" className="btn primary jw-go" aria-disabled={j.busy || undefined}>{step === 'code' ? 'Next' : step === 'who' ? (j.busy ? 'Joining…' : 'Join') : 'Open the class'}</button>
    </Window>
  );
}
