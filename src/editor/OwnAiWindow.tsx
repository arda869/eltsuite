import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { OWN_AI_CHATS, ownAiCopy, ownAiCopyLabel, ownAiFit, ownAiFixRequest, ownAiFoundText, readOwnAiAnswer, type OwnAiAnswer, type OwnAiSend } from '../lib/suiteScriptOwnAi';
import type { SuiteScriptTypes } from '../lib/suiteScript';
import './own-ai.css';

export type OwnAiOption = { send: OwnAiSend; label: string; detail: string; disabled?: boolean };
export type OwnAiFound = Extract<OwnAiAnswer, { status: 'found' }>;

const STEPS = ['Say what you want', 'Paste it into your AI', 'Bring the answer back'];

function Check() { return <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function Out() { return <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9 3h4v4M13 3L7 9M11 9.5V13H3V5h3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>; }

/**
 * “Use your own AI”: say what you want, copy it with the guide and the task, paste it into the AI chat
 * you already use, then paste its answer back. Nothing is sent anywhere by ELT Suite: the chats are plain
 * links and the copy goes to the teacher’s clipboard. The answer opens in the SuiteScript editor for
 * review, so nothing changes until the teacher uses it.
 */
export function OwnAiWindow({ options, guide, load, title = '', labels, useLabel = 'Review in SuiteScript', onUse, onClose }: {
  options: OwnAiOption[];
  guide: () => string;
  /** The SuiteScript that goes with the request. Not called for “Nothing”. */
  load: (send: OwnAiSend) => Promise<string>;
  title?: string;
  labels?: SuiteScriptTypes;
  useLabel?: string;
  onUse: (answer: OwnAiFound, send: OwnAiSend) => void | Promise<void>;
  onClose: () => void;
}) {
  const id = useId();
  const [request, setRequest] = useState('');
  const [send, setSend] = useState<OwnAiSend>(() => options.find(option => !option.disabled)?.send ?? 'nothing');
  const [material, setMaterial] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState('');
  const [copied, setCopied] = useState<'' | 'whole' | 'first' | 'second'>('');
  const [copyError, setCopyError] = useState('');
  const [otherAi, setOtherAi] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [fixCopied, setFixCopied] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [useError, setUseError] = useState('');
  const dialog = useRef<HTMLElement>(null);
  const guideText = useMemo(guide, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Load what goes with the request as soon as it is chosen, so Copy works in the same click.
  useEffect(() => {
    if (send === 'nothing' || material[send] !== undefined) return;
    let live = true;
    setLoadError('');
    load(send).then(value => { if (live) setMaterial(current => ({ ...current, [send]: value })); }, cause => { if (live) setLoadError(cause instanceof Error ? cause.message : 'We couldn’t get this ready to copy. Try again.'); });
    return () => { live = false; };
  }, [send]); // eslint-disable-line react-hooks/exhaustive-deps
  // Focus starts in the request and goes back to what opened the window when it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.querySelector<HTMLElement>('textarea')?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);
  // Tab stays inside the window while it is open.
  const keepFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab' || !dialog.current) return;
    const stops = [...dialog.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), textarea, input:not(:disabled)')].filter(node => node.offsetParent !== null && !(node instanceof HTMLInputElement && node.type === 'radio' && !node.checked));
    if (!stops.length) return;
    const first = stops[0], last = stops[stops.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const ready = send === 'nothing' || material[send] !== undefined;
  const copy = ownAiCopy({ request, guide: guideText, send, material: material[send] ?? '', title: send === 'task' || send === 'text' ? title : '' });
  const write = async (part: 'whole' | 'first' | 'second') => {
    setCopyError('');
    try { await navigator.clipboard.writeText(copy[part]); setCopied(part); }
    catch { setCopyError('Your browser didn’t let us copy. Allow clipboard access for this site and try again.'); }
  };
  const answer = readOwnAiAnswer(answerText, labels);
  const misfit = answer.status === 'found' ? ownAiFit(answer, send) : '';
  const fix = ownAiFixRequest(send);
  const step = answerText.trim() ? 3 : copied && copied !== 'first' ? 2 : 1;
  const use = async () => {
    if (answer.status !== 'found' || misfit) return;
    setBusy(true); setUseError('');
    try { await onUse(answer, send); onClose(); }
    catch (cause) { setUseError(cause instanceof Error ? cause.message : 'We couldn’t open the answer just now. Your answer is still here.'); }
    finally { setBusy(false); }
  };
  const sent = options.find(option => option.send === send);
  return createPortal(<div className="own-ai-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialog} className="own-ai" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } else keepFocus(event); }}>
      <header className="own-ai__head">
        <div><small>SuiteScript</small><h2 id={`${id}-title`}>Use your own AI</h2><p>Change {send === 'lesson' ? 'this lesson' : send === 'text' ? 'this text' : send === 'nothing' ? 'a new task' : 'this task'} in ChatGPT, Claude, Gemini, Copilot or any AI chat. Copy what it needs, then paste its answer back here.</p></div>
        <button type="button" className="own-ai__x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>
      </header>
      <div className="own-ai__body">
        <section className={`own-ai__step${step === 1 ? ' is-on' : ' is-done'}`} aria-labelledby={`${id}-s1`}>
          <span className="own-ai__n" aria-hidden="true">{step > 1 ? <Check /> : 1}</span>
          <div>
            <h3 id={`${id}-s1`}>{STEPS[0]}</h3>
            <p className="own-ai__sub">Optional. It goes at the top of what you copy, so your AI reads it first. Level, learners, aim and time help most.</p>
            <textarea aria-label="Say what you want" value={request} rows={3} placeholder="For example: add six more prompts about holidays. B1 adults, 20 minutes. Keep the same style." onChange={event => { setRequest(event.target.value); setCopied(''); }} />
            <fieldset className="own-ai__opts"><legend>Send with it</legend>
              {options.map(option => <label key={option.send} className={`own-ai__opt${send === option.send ? ' is-on' : ''}${option.disabled ? ' is-off' : ''}`}>
                <input type="radio" name={`${id}-send`} value={option.send} checked={send === option.send} disabled={option.disabled} onChange={() => { setSend(option.send); setCopied(''); }} />
                <b>{option.label}</b><span>{option.detail}</span>
              </label>)}
            </fieldset>
            <div className="own-ai__row">
              {copied === 'first'
                ? <button type="button" className="own-ai__b is-primary" onClick={() => void write('second')}>Copy part 2</button>
                : <button type="button" className={`own-ai__b ${copied === 'whole' || copied === 'second' ? 'is-ok' : 'is-primary'}`} disabled={!ready} onClick={() => void write('whole')}>{copied === 'whole' || copied === 'second' ? <><Check />Copied</> : 'Copy for your AI'}</button>}
              <button type="button" className="own-ai__b" disabled={!ready} onClick={() => void write('first')}>Copy in two parts</button>
              <span className="own-ai__hint" role="status">{!ready ? (loadError || 'One moment…') : copied === 'first' ? 'Part 1 copied: the guide. Send it, wait for the reply, then copy part 2.' : copied === 'second' ? 'Part 2 copied: your request and what you chose.' : copied === 'whole' ? `Copied. ${ownAiCopyLabel(send)}.` : ownAiCopyLabel(send)}</span>
            </div>
            {copyError && <p className="own-ai__err" role="alert">{copyError}</p>}
          </div>
        </section>
        <section className={`own-ai__step${step === 2 ? ' is-on' : step > 2 ? ' is-done' : ' is-dim'}`} aria-labelledby={`${id}-s2`}>
          <span className="own-ai__n" aria-hidden="true">{step > 2 ? <Check /> : 2}</span>
          <div>
            <h3 id={`${id}-s2`}>{STEPS[1]}</h3>
            <p className="own-ai__sub">Each opens a new chat in a new tab. They’re plain links, with no sign-in or connection to ELT Suite.</p>
            <div className="own-ai__ais">
              {OWN_AI_CHATS.map(chat => <a key={chat.name} className="own-ai__ai" href={chat.href} target="_blank" rel="noopener noreferrer">{chat.name}<Out /></a>)}
              <button type="button" className="own-ai__ai" aria-expanded={otherAi} onClick={() => setOtherAi(open => !open)}>Another AI</button>
            </div>
            {otherAi && <p className="own-ai__note">Open the AI chat you or your school use, then paste.</p>}
            <ul className="own-ai__tips">
              <li>Start a new chat. Paste, then send.</li>
              <li>If the AI asks questions, answer them.</li>
              <li>Ask for changes in plain words: “Make it easier”, “Add four more”.</li>
            </ul>
          </div>
        </section>
        <section className={`own-ai__step${step === 3 ? ' is-on' : ' is-dim'}`} aria-labelledby={`${id}-s3`}>
          <span className="own-ai__n" aria-hidden="true">3</span>
          <div>
            <h3 id={`${id}-s3`}>{STEPS[2]}</h3>
            <p className="own-ai__sub">Copy the AI’s whole answer and paste it here. We find the SuiteScript, even inside a code block.</p>
            <textarea className="own-ai__answer" aria-label="Paste the AI’s whole answer here" value={answerText} rows={4} placeholder="Paste the AI’s whole answer here." onChange={event => { setAnswerText(event.target.value); setFixCopied(false); setUseError(''); }} />
            {answer.status === 'found' && !misfit && <div className="own-ai__found" role="status">
              <div><b><Check />{ownAiFoundText(answer)}</b><span>{answer.problems ? `${answer.problems === 1 ? 'One line needs' : `${answer.problems} lines need`} a correction. The editor marks ${answer.problems === 1 ? 'it' : 'them'}, and Fix with AI can help.` : 'Check it in the SuiteScript editor. Nothing changes until you use it.'}</span></div>
              <button type="button" className="own-ai__b is-primary" disabled={busy} onClick={() => void use()}>{busy ? 'One moment…' : useLabel}</button>
              <code>{answer.source.split('\n').slice(0, 4).join('\n')}{answer.source.split('\n').length > 4 ? '\n…' : ''}</code>
            </div>}
            {(answer.status === 'none' || misfit) && <div className="own-ai__err-box" role="status">
              <b>{answer.status === 'none' && answer.asked ? 'Your AI asked some questions' : 'No SuiteScript we can use yet'}</b>
              <p>{misfit || (answer.status === 'none' ? answer.reason : '')}</p>
              {!(answer.status === 'none' && answer.asked) && <div className="own-ai__fix"><span>Ask your AI: “{fix}”</span><button type="button" className="own-ai__b is-small" onClick={() => void navigator.clipboard.writeText(fix).then(() => setFixCopied(true), () => setCopyError('Your browser didn’t let us copy. Allow clipboard access for this site and try again.'))}>{fixCopied ? <><Check />Copied</> : 'Copy this request'}</button></div>}
            </div>}
            {useError && <p className="own-ai__err" role="alert">{useError}</p>}
          </div>
        </section>
        {howOpen && <section className="own-ai__how" aria-label="How it works">
          <h3>How to use your own AI with ELT Suite</h3>
          <ol>
            <li><b>Copy from ELT Suite.</b> Open the task you want to change, or a new empty task. Write what you want: level, learners, aim and time help most. Choose “Copy for your AI”.</li>
            <li><b>Ask your AI.</b> Start a new chat in ChatGPT, Claude, Gemini, Copilot or the AI your school uses. Paste everything in one message and send it. If the AI asks questions, answer them. Ask for changes in plain words.</li>
            <li><b>Bring it back.</b> Copy the AI’s whole answer. Paste it in step 3, or straight into a task. Check it in the SuiteScript editor, then use it. Read it before you teach with it. You know your learners best.</li>
          </ol>
          <p><b>Keep learners’ details safe.</b> Your AI chat isn’t part of ELT Suite. Don’t paste learners’ names, answers or other personal details into it. What this window copies is your {sent?.send === 'lesson' ? 'lesson' : 'task'} and the guide, not your class list. Your organisation may have rules about which AI you can use: follow them.</p>
        </section>}
      </div>
      <footer className="own-ai__foot">
        <button type="button" className="own-ai__b is-ghost is-small" aria-expanded={howOpen} onClick={() => setHowOpen(open => !open)}>How it works</button>
        <span>Don’t paste learners’ names or answers into an AI chat.</span>
      </footer>
    </section>
  </div>, document.body);
}
