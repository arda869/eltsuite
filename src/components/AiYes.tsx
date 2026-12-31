import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { followAiYes, saveAiAnswer, setAiLearner, setAiWindow, useAiAnswer, type AiAbout } from '../lib/aiYes';
import { tell } from '../lib/ask';
import { UiIcon } from './UiIcon';
import { Window } from './Window';
import './aiYes.css';

const NOT_SAVED = 'We couldn’t save your answer. Check your connection and try again. Nothing was sent.';

/** Who gets what, in plain words. The same list as on the Trust pages (services we use). */
export function AiWho() {
  const rows = [['Your words and files', 'when you make a task, a picture, a plan or a song, or ask Schwa'], ['A learner’s work, sometimes with their name', 'when you ask for help with feedback or a report'], ['What your learners write or say', 'when they use an AI activity in your class'], ['Voices', 'when a recording or a voice note is written down']];
  return <ul className="ay-list">{rows.map(([b, t]) => <li key={b}><b>{b}</b><span>{t}</span></li>)}</ul>;
}

/** The window that asks a teacher once, or tells a learner once, and the one place that follows the answer. It is on every page. */
export function AiYesHost() {
  const { user, profile } = useAuth(), learner = profile?.role === 'learner';
  const [open, setOpen] = useState<AiAbout | null>(null), [busy, setBusy] = useState(false), give = useRef<((yes: boolean) => void) | null>(null);
  useEffect(() => { followAiYes(user?.uid ?? null); }, [user?.uid]);
  useEffect(() => { setAiLearner(learner); }, [learner]);
  useEffect(() => {
    setAiWindow((about) => new Promise<boolean>((done) => { give.current = done; setOpen(about); }));
    return () => setAiWindow(null);
  }, []);
  if (!open || !user) return null;
  const close = (yes: boolean) => { setOpen(null); setBusy(false); give.current?.(yes); give.current = null; };
  const answer = async (yes: boolean) => {
    setBusy(true);
    try { await saveAiAnswer(yes ? (learner ? 'told' : 'yes') : 'later'); close(yes); }
    catch (e) { console.error(e); close(false); if (yes) void tell(NOT_SAVED); }
  };
  const voice = open === 'voice';
  // A learner may be a small child: they are told, never asked. Their teacher has answered for the class.
  if (learner) return (
    <Window size="sm" className="ay ay-told" initial="window" onClose={() => void answer(true)} title="AI can help you here"
      actions={<button type="button" className="btn primary" disabled={busy} onClick={() => void answer(true)}>Go on</button>}>
      <p className="ay-line"><UiIcon name="present" size={22} /> <span>AI is a computer. It is not a person.</span></p>
      <p className="ay-line"><UiIcon name={voice ? 'mic' : 'edit'} size={22} /> <span>{voice ? 'AI writes down what you say.' : 'AI reads or hears what you write or say here.'}</span></p>
      <p className="ay-line"><UiIcon name="settings" size={22} /> <span>You can turn AI off in Settings.</span></p>
    </Window>
  );
  return (
    <Window size="sm" className="ay" initial="window" onClose={() => void answer(false)} outsideCloses={false}
      title={voice ? 'Write down your voice notes?' : 'Before you use AI'}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={() => void answer(false)}>Not now</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void answer(true)}>Agree</button>
      </>}>
      {voice
        ? <p>AI can write down what you say, so people can read your voice note too. To do this, we send the sound to an AI company.</p>
        : <p>Some parts of ELT Suite use AI from other companies. We send them only what the job needs:</p>}
      {!voice && <AiWho />}
      <p>{voice ? 'The companies are OpenAI and ElevenLabs.' : 'They are OpenAI, Google, Anthropic and ElevenLabs, with Microsoft for pronunciation and Runway for video clips.'} We choose services whose terms say they don’t use what we send to train their models.</p>
      <p className="hint">{voice ? 'Your voice note is sent either way.' : 'Your answer is for you and for your classes. Choose Not now and everything else works as before.'} You can change this in Settings. <Link to="/privacy" target="_blank" rel="noreferrer">Read about AI and privacy</Link></p>
    </Window>
  );
}

type Parts = { Row: (p: { title: string; hint?: string; children: React.ReactNode }) => React.ReactNode; Toggle: (p: { on: boolean; onChange: (v: boolean) => void; label: string }) => React.ReactNode };
/** Settings, AI. */
export function AiYesSettings({ learner, Row, Toggle }: { learner: boolean } & Parts) {
  const answer = useAiAnswer(), [error, setError] = useState('');
  const save = (yes: boolean) => { setError(''); void saveAiAnswer(yes ? (learner ? 'told' : 'yes') : 'later').catch(() => setError('We couldn’t save your answer. Check your connection and try again.')); };
  const on = learner ? answer !== 'later' : answer === 'yes';
  const label = learner ? 'AI can help me' : 'Use AI with my work';
  return (
    <>
      <Row title={label} hint={learner ? (on ? 'Your teacher chooses if your class uses AI. You can turn AI off for yourself' : 'Off: what you do here doesn’t go to AI. Your teacher can still use AI to help with feedback') : on ? 'What an AI job needs is sent to a company whose AI we use: OpenAI, Google, Anthropic, ElevenLabs, Microsoft or Runway. This is for your classes too. Turn this off and nothing more is sent' : 'Off: nothing of yours is sent to an AI company, and AI is off in your classes. Voice notes still work, without their words'}>
        <Toggle label={label} on={on} onChange={save} />
      </Row>
      <p className="hint ay-more"><Link to={learner ? '/privacy/learners' : '/privacy'}>Read about AI and privacy</Link></p>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
