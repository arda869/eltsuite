import { tapWords } from '../../lib/tapWords';
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { yUndoPluginKey } from 'y-prosemirror';
import { transcribeRecording } from '../../lib/speech';
import { AiMark } from '../../components/AiMark';
import { UiIcon } from '../../components/UiIcon';
import { Window } from '../../components/Window';
import { listen, type Listening } from './listen';
import { FORGOTTEN, joined, piecesOf } from './words';
import './dictation.css';

// Tools → Dictate: what the teacher says goes in at the cursor. Our own transcription writes it down (the one the
// Recording editor uses, with its daily limit); the browser's speech service would send the voice to another company.
const SEEN = 'll.dictateSeen';
const why = (e: unknown) => { const m = (e as Error)?.message ?? ''; return (e as { name?: string })?.name === 'NotAllowedError' ? 'We can’t use your microphone. Allow it for this site in the address bar, then try again.' : (e as { name?: string })?.name === 'NotFoundError' ? 'We couldn’t find a microphone. Plug one in, then try again.' : m && /[.!?]$/.test(m) && !/firebase|internal/i.test(m) ? m : 'We couldn’t turn your speech into text. Check your connection and try again.'; };

/** Puts words in at the cursor, as typing would: a suggestion while suggesting, and one step to undo. */
function write(editor: Editor, said: string) {
  const undo = yUndoPluginKey.getState(editor.state)?.undoManager as { stopCapturing: () => void } | undefined;
  undo?.stopCapturing();
  for (const p of piecesOf(said)) {
    if (typeof p !== 'string') { if (p.break === 'line') editor.commands.setHardBreak(); else editor.commands.splitBlock(); continue; }
    const { from, to, $from } = editor.state.selection, text = joined($from.parent.isTextblock ? $from.parent.textBetween(0, $from.parentOffset, undefined, '\n') : '', p);
    if (!editor.view.someProp('handleTextInput', (f) => f(editor.view, from, to, text, () => editor.state.tr.insertText(text, from, to)))) editor.view.dispatch(editor.state.tr.insertText(text, from, to).scrollIntoView());
  }
  undo?.stopCapturing();
}

export function DictationBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [told, setTold] = useState(() => { try { return !!localStorage.getItem(SEEN); } catch { return false; } });
  const [state, setState] = useState<'starting' | 'on' | 'ending' | 'off'>('starting'), [busy, setBusy] = useState(0), [problem, setProblem] = useState('');
  const meter = useRef<HTMLSpanElement>(null), mic = useRef<Listening | null>(null), queue = useRef<Promise<void>>(Promise.resolve()), alive = useRef(true), ed = useRef(editor), failed = useRef(false), turn = useRef(0);
  ed.current = editor;
  const stop = async (note = '') => {
    const m = mic.current;
    mic.current = null;
    if (!m) { if (!note) onClose(); return; }
    setState('ending');
    await m.stop(); await queue.current;
    if (!alive.current) return;
    if (note || failed.current) { setState('off'); if (note) setProblem(note); } else onClose();
  };
  const stopNow = useRef(stop);
  stopNow.current = stop;
  const start = async () => {
    const mine = ++turn.current;
    setProblem(''); setState('starting'); failed.current = false;
    try {
      const m = await listen({
        onLevel: (level, quiet) => {
          if (meter.current) meter.current.style.setProperty('--level', String(level));
          if (quiet >= FORGOTTEN) void stopNow.current(quiet === Infinity ? 'Your microphone stopped, so dictation is off.' : 'We didn’t hear anything for a while, so the microphone is off.');
        },
        // One at a time, so the words come out in the order they were said.
        onPiece: (samples, rate) => { setBusy((n) => n + 1); queue.current = queue.current.then(async () => {
          try {
            const text = (await transcribeRecording(samples, rate)).map((s) => s.text).join(' ');
            if (alive.current && ed.current.isEditable && !ed.current.isDestroyed) write(ed.current, text);
          } catch (e) {
            if (!alive.current || /No speech/.test((e as Error)?.message ?? '')) return;
            failed.current = true; setProblem(why(e)); mic.current?.cancel(); mic.current = null; setState('off');
          } finally { if (alive.current) setBusy((n) => n - 1); }
        }); },
      });
      if (!alive.current || mine !== turn.current) { m.cancel(); return; }
      mic.current = m;
      setState('on');
      ed.current.commands.focus();
    } catch (e) { if (alive.current && mine === turn.current) { setProblem(why(e)); setState('off'); } }
  };
  useEffect(() => { alive.current = true; return () => { alive.current = false; turn.current++; mic.current?.cancel(); mic.current = null; }; }, []);
  useEffect(() => { if (told) void start(); }, [told]); // eslint-disable-line react-hooks/exhaustive-deps
  // The microphone is on: the tab says so too.
  useEffect(() => { if (state !== 'on') return; const was = document.title; document.title = '● ' + was; return () => { document.title = document.title.replace(/^● /, ''); }; }, [state]);
  if (!told) return (
    <Window title="Dictate" className="dic-win" onClose={onClose} actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={() => { try { localStorage.setItem(SEEN, '1'); } catch { /* asked again next time */ } setTold(true); }}>Turn on the microphone</button></>}>
      <div className="dic-about">
        <p>Speak, and your words are added at the cursor, with punctuation. They appear a moment after you pause.</p>
        <ul><li>To start a new line or paragraph, pause and say “new line” or “new paragraph”.</li><li>{tapWords('Click somewhere else to continue there.')}</li><li>Dictation counts towards your transcriptions for the day.</li></ul>
        <p className="hint">Your voice goes to our transcription service, which turns it into text. We don’t keep the sound. Dictate on your own, not while learners are talking.</p>
      </div>
    </Window>
  );
  const text = problem || (state === 'on' ? (busy ? 'Listening, and writing what you said…' : 'Listening. Speak now.') : state === 'ending' ? 'Finishing the text…' : 'One moment…');
  return (
    <div className={'dic-bar is-' + state} role="region" aria-label="Dictation" onMouseDown={(e) => e.preventDefault()}>
      <span className="dic-mic" aria-hidden="true" ref={meter}><UiIcon name="mic" size={18} /></span>
      <span className="dic-text"><b>{state === 'on' ? 'Microphone on' : 'Microphone off'}</b><span role="status">{text}</span></span>
      <AiMark />
      {state === 'off' && <button type="button" className="btn" onClick={() => void start()}>Try again</button>}
      {state === 'on' ? <button type="button" className="btn primary" onClick={() => void stop()}>Stop</button> : <button type="button" className="btn" disabled={state === 'ending'} onClick={() => { mic.current?.cancel(); mic.current = null; onClose(); }}>Close</button>}
    </div>
  );
}
