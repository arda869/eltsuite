import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { followAiYes, saveAiAnswer, setAiWindow, useAiAnswer, type AiAbout } from '../lib/aiYes';
import { tell } from '../lib/ask';
import { Window } from './Window';
import './aiYes.css';

const NOT_SAVED = 'We couldn’t save your answer just now. Check your connection and try again. Nothing was sent.';

/** Who gets what, in plain words. The same list as on the Trust pages (services we use). */
export function AiWho({ learner }: { learner: boolean }) {
  const rows = learner
    ? [['What you write or say', 'to help you with your English, or to write down a voice note'], ['What you ask for', 'a sound to listen to, for example']]
    : [['Your words and files', 'when you make a task, a picture, a plan or a song, or ask Schwa'], ['A learner’s work, sometimes with their name', 'when you ask for help with feedback or a report'], ['Voices', 'when a recording or a voice note is written down']];
  return <ul className="ay-list">{rows.map(([b, t]) => <li key={b}><b>{b}</b><span>{t}</span></li>)}</ul>;
}

/** The window that asks once, and the one place that follows the answer. It is on every page. */
export function AiYesHost() {
  const { user, profile } = useAuth(), learner = profile?.role === 'learner';
  const [open, setOpen] = useState<AiAbout | null>(null), [busy, setBusy] = useState(false), give = useRef<((yes: boolean) => void) | null>(null);
  useEffect(() => { followAiYes(user?.uid ?? null); }, [user?.uid]);
  useEffect(() => {
    setAiWindow((about) => new Promise<boolean>((done) => { give.current = done; setOpen(about); }));
    return () => setAiWindow(null);
  }, []);
  if (!open || !user) return null;
  const close = (yes: boolean) => { setOpen(null); setBusy(false); give.current?.(yes); give.current = null; };
  const answer = async (yes: boolean) => {
    setBusy(true);
    try { await saveAiAnswer(yes ? 'yes' : 'later'); close(yes); }
    catch (e) { console.error(e); close(false); if (yes) void tell(NOT_SAVED); }
  };
  const voice = open === 'voice';
  return (
    <Window size="sm" className="ay" initial="window" onClose={() => void answer(false)} outsideCloses={false}
      title={voice ? 'Write down your voice notes?' : learner ? 'Can AI help you here?' : 'Before you use AI'}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={() => void answer(false)}>Not now</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void answer(true)}>Agree</button>
      </>}>
      {voice
        ? <p>AI can write down what you say, so people can read your voice note too. To do this, we send the sound to an AI company.</p>
        : <p>{learner ? 'This part of ELT Suite uses AI from other companies. We send them only what this needs:' : 'Some parts of ELT Suite use AI from other companies. We send them only what the job needs:'}</p>}
      {!voice && <AiWho learner={learner} />}
      <p>{voice ? 'The companies are OpenAI and ElevenLabs.' : learner ? 'They are OpenAI, Google, Anthropic and ElevenLabs. Microsoft listens to pronunciation.' : 'They are OpenAI, Google, Anthropic and ElevenLabs, with Microsoft for pronunciation and Runway for video clips.'} We choose services whose terms say they don’t use what we send to train their models.</p>
      <p className="hint">{voice ? 'Your voice note is sent either way.' : learner ? 'If you choose Not now, everything else still works.' : 'Choose Not now and everything else works as before.'} You can change this in Settings. <Link to="/privacy" target="_blank" rel="noreferrer">Read about AI and privacy</Link></p>
    </Window>
  );
}

type Parts = { Row: (p: { title: string; hint?: string; children: React.ReactNode }) => React.ReactNode; Toggle: (p: { on: boolean; onChange: (v: boolean) => void; label: string }) => React.ReactNode };
/** Settings, AI. */
export function AiYesSettings({ learner, Row, Toggle }: { learner: boolean } & Parts) {
  const answer = useAiAnswer(), [error, setError] = useState('');
  const save = (yes: boolean) => { setError(''); void saveAiAnswer(yes ? 'yes' : 'later').catch(() => setError('We couldn’t save that just now. Check your connection and try again.')); };
  const label = learner ? 'AI can help me' : 'Use AI with my work';
  return (
    <>
      <Row title={label} hint={answer === 'yes' ? 'What an AI job needs is sent to a company whose AI we use: OpenAI, Google, Anthropic, ElevenLabs, Microsoft or Runway. Turn this off and nothing more is sent' : 'Off: nothing of yours is sent to an AI company. Voice notes still work, without their words'}>
        <Toggle label={label} on={answer === 'yes'} onChange={save} />
      </Row>
      <p className="hint ay-more"><Link to="/privacy">Read about AI and privacy</Link></p>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
