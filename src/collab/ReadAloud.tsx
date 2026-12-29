import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { pieces } from '../../functions/speech/say-text.js';
import { AiMark } from '../components/AiMark';
import { UiIcon } from '../components/UiIcon';
import { prepare, saidWhy, say, sayingOwn, stopSaying } from '../lib/aiVoice';
import '../components/say-button.css';
import './dictation/dictation.css';

// Read aloud (Tools, and the menu while viewing): the words chosen, or the document from the cursor, read by our AI
// voice. It asks for a few sentences at a time, the next ones while these are heard, so it starts soon and only sends
// what is listened to. What is read here is never kept on the server (functions/speech/spoken-words.js, passing).

const FIRST = 160, PART = 300; // letters
const ENDS = /[.!?…:;]["”’)\]]*$/;

/** What will be read, in parts. Empty when there is nothing there. */
export function partsToRead(editor: Editor): string[] {
  const { doc, selection } = editor.state, { $from, empty } = selection;
  // From the start of the word the cursor is in.
  const back = empty && $from.parent.isTextblock ? /[\p{L}\p{N}’'-]*$/u.exec($from.parent.textBetween(0, $from.parentOffset, '', ' '))![0].length : 0;
  const text = doc.textBetween(selection.from - back, empty ? doc.content.size : selection.to, '\n', ' ');
  // A heading or a line of a list has no full stop: the voice still ends it.
  return pieces(text.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => (ENDS.test(x) ? x : x + '.')).join(' '), PART, FIRST);
}

export function ReadBar({ parts, onClose }: { parts: string[]; onClose: () => void }) {
  const [at, setAt] = useState(0), [getting, setGetting] = useState(true), [problem, setProblem] = useState(''), on = useRef(0), close = useRef(onClose);
  close.current = onClose;
  const read = async (from: number) => {
    const mine = ++on.current;
    setProblem('');
    for (let n = from; n < parts.length; n++) {
      setAt(n); setGetting(true);
      const next = parts[n + 1];
      const heard = await say({ text: parts[n], passing: true }, { start: () => { if (mine === on.current) setGetting(false); if (next) prepare([{ text: next, passing: true }]); } });
      if (mine !== on.current) return;
      if (heard === 'failed') { setGetting(false); setProblem(saidWhy()); return; }
      if (heard === 'stopped') break;
    }
    close.current();
  };
  useEffect(() => { sayingOwn(true); void read(0); return () => { on.current++; sayingOwn(false); stopSaying(); }; }, [parts]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="dic-bar" role="region" aria-label="Read aloud" onMouseDown={(e) => e.preventDefault()}>
      <span className="dic-mic" aria-hidden="true">{getting ? <span className="say-wait" style={{ width: 18, height: 18 }} /> : <UiIcon name="readAloud" size={18} />}</span>
      <span className="dic-text"><b>Read aloud</b><span role="status">{problem || (getting ? 'One moment…' : 'Reading to you.')}</span></span>
      <AiMark />
      {problem && <button type="button" className="btn" onClick={() => void read(at)}>Try again</button>}
      <button type="button" className="btn primary" onClick={onClose}>{problem ? 'Close' : 'Stop'}</button>
    </div>
  );
}
