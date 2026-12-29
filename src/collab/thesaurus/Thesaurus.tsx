import { tapWords } from '../../lib/tapWords';
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import { yUndoPluginKey } from 'y-prosemirror';
import { WinCloseIcon } from '../../components/Window';
import { articleFor, caseLike } from './forms';
import type { Meaning } from './lookup';
import './thesaurus.css';

// Synonyms: right-click a word, or Tools → Synonyms. The words are at the right, grouped by meaning. Choosing one
// puts it in, in the same form (walked → strolled). The files are ours and open one small piece at a time.
type At = { from: number; to: number; word: string };
const LETTER = /[\p{L}’'-]/u, KIND = { n: 'Noun', v: 'Verb', a: 'Adjective', r: 'Adverb' };
/** The word at the cursor, or up to three words chosen. */
export function wordAt(editor: Editor): At | null {
  const { from, to, empty, $from } = editor.state.selection;
  if (!$from.parent.isTextblock) return null;
  if (!empty) {
    const word = editor.state.doc.textBetween(from, to, ' ', ' '), t = word.trim(), a = from + word.indexOf(t);
    return t && !/[^\p{L}’' -]/u.test(t) && t.split(/\s+/).length <= 3 && $from.sameParent(editor.state.selection.$to) ? { from: a, to: a + t.length, word: t } : null;
  }
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, '\uFFFC');
  if (text.length !== $from.parent.content.size) return null;
  let a = $from.parentOffset, b = a;
  while (a > 0 && LETTER.test(text[a - 1])) a--;
  while (b < text.length && LETTER.test(text[b])) b++;
  while (a < b && /[’'-]/.test(text[a])) a++;
  while (b > a && /[’'-]/.test(text[b - 1])) b--;
  return b > a ? { from: $from.start() + a, to: $from.start() + b, word: text.slice(a, b) } : null;
}
/** Puts the word in, with the look, the capital and the a or an it needs. While suggesting, it is a suggestion. */
function swap(editor: Editor, at: At, now: string): boolean {
  const { doc } = editor.state;
  if (at.to > doc.content.size || doc.textBetween(at.from, at.to, ' ', ' ') !== at.word) return false;
  let text = caseLike(at.word, now), from = at.from;
  const $f = doc.resolve(at.from), before = $f.parent.textBetween(0, $f.parentOffset, undefined, '\uFFFC'), art = /(?:^|\s)(an?) $/i.exec(before);
  if (art && articleFor(now) !== art[1].toLowerCase()) { from = at.from - art[1].length - 1; text = caseLike(art[1], articleFor(now)) + ' ' + text; }
  const undo = yUndoPluginKey.getState(editor.state)?.undoManager as { stopCapturing: () => void } | undefined;
  undo?.stopCapturing();
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, from, at.to)));
  if (!editor.view.someProp('handleTextInput', (f) => f(editor.view, from, at.to, text, () => editor.state.tr.insertText(text, from, at.to)))) editor.view.dispatch(editor.state.tr.replaceWith(from, at.to, editor.schema.text(text, doc.nodeAt(at.from)?.marks ?? [])));
  undo?.stopCapturing();
  editor.view.focus();
  return true;
}

export function useThesaurus(editor: Editor | null, canWrite: () => boolean) {
  const [at, setAt] = useState<At | 'none' | null>(null);
  const close = () => setAt(null);
  return {
    open: () => { if (editor) setAt(wordAt(editor) ?? 'none'); },
    close,
    panel: at && editor && <ThesaurusPane key={at === 'none' ? '' : at.from + at.word} editor={editor} first={at === 'none' ? null : at} canWrite={canWrite} onClose={() => { close(); editor.commands.focus(); }} />,
  };
}

function ThesaurusPane({ editor, first, canWrite, onClose }: { editor: Editor; first: At | null; canWrite: () => boolean; onClose: () => void }) {
  const [at, setAt] = useState(first), [word, setWord] = useState(first?.word ?? ''), [typed, setTyped] = useState(first?.word ?? '');
  const [found, setFound] = useState<Meaning[] | null | 'failed'>(null), [again, setAgain] = useState(0), box = useRef<HTMLElement>(null), list = useRef<HTMLDivElement>(null);
  // The word to change stays the right one while others write.
  useEffect(() => {
    const moved = ({ transaction: tr }: { transaction: import('@tiptap/pm/state').Transaction }) => { if (tr.docChanged) setAt((a) => a && { ...a, from: tr.mapping.map(a.from, 1), to: tr.mapping.map(a.to, -1) }); };
    editor.on('transaction', moved);
    return () => { editor.off('transaction', moved); };
  }, [editor]);
  useEffect(() => {
    if (!word.trim()) { setFound([]); return; }
    let on = true;
    setFound(null);
    import('./lookup').then((m) => m.meaningsOf(word)).then((m) => { if (on) setFound(m); }).catch(() => { if (on) setFound('failed'); });
    list.current?.scrollTo(0, 0);
    return () => { on = false; };
  }, [word, again]);
  useEffect(() => { box.current?.querySelector<HTMLElement>('input')?.focus(); }, []);
  // Its button goes with the old list: the keys carry on in the box.
  const look = (w: string) => { setTyped(w); setWord(w); box.current?.querySelector<HTMLElement>('input')?.focus(); };
  const put = (w: string) => { if (!canWrite()) return; const a = at ?? wordAt(editor); if (a && swap(editor, a, w)) onClose(); else { setAt(null); } };
  const chips = (label: string, words: string[]) => words.length > 0 && <div className="th-row"><span className="th-label">{label}</span><div className="th-words">{words.map((w) => (
    <span className="th-word" key={w}><button type="button" className="th-put" disabled={!canWrite() || !at} aria-label={at ? `Use ${w}` : w} onClick={() => put(w)}>{w}</button><button type="button" className="th-look" aria-label={`Synonyms for ${w}`} data-tip={`Synonyms for ${w}`} onClick={() => look(w)}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button></span>
  ))}</div></div>;
  return (
    <section ref={box} className="document-find th-pane" role="dialog" aria-label="Synonyms" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
      <div className="document-find-heading"><strong>Synonyms</strong><button type="button" className="win-x" aria-label="Close synonyms" data-tip="Close" onClick={onClose}><WinCloseIcon /></button></div>
      <form className="th-find" onSubmit={(e) => { e.preventDefault(); look(typed.trim()); }}><input aria-label="Word" value={typed} maxLength={60} placeholder="Type a word" onChange={(e) => setTyped(e.target.value)} /><button type="submit" className="btn">Find</button></form>
      <p className="th-note" role="status">{found === null ? 'One moment…' : found === 'failed' ? 'We couldn’t get the synonyms. Check your connection and try again.' : !word.trim() ? tapWords('Type a word, or click one in the document and open this again.') : !found.length ? `We have no synonyms for “${word}”.` : at ? `Choose a word to replace “${at.word}”.` : ''}</p>
      {found === 'failed' && <button type="button" className="btn" onClick={() => setAgain((n) => n + 1)}>Try again</button>}
      <div className="th-list" ref={list}>
        {Array.isArray(found) && found.map((m, i) => (
          <section className="th-meaning" key={i} aria-label={m.gloss}>
            <h3><span>{KIND[m.pos]}</span>{m.gloss}</h3>
            {chips('The same', m.same)}
            {chips(m.pos === 'a' || m.pos === 'r' ? 'Similar words' : 'More exact', m.near)}
            {chips('Opposite', m.opposite)}
          </section>
        ))}
        <p className="th-credit">Words from <a href="https://wordnet.princeton.edu/" target="_blank" rel="noreferrer">WordNet 3.1</a>, © 2011 Princeton University (<a href="/thesaurus/wordnet-license" target="_blank" rel="noreferrer">licence</a>). Check the meaning of a word before you teach it.</p>
      </div>
    </section>
  );
}
