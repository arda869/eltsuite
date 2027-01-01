// Two people in one shared text, in the page itself (test/caret-kept.mjs): what the other one does arrives before the
// browser has said that this one’s cursor moved.
import { Editor } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';
import { CaretKept } from '../src/collab/caretKept';

const later = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function run(kept: boolean, what: 'words' | 'cursor' | 'typing') {
  const a = new Y.Doc(), b = new Y.Doc(), aware = new Awareness(a), host = document.body.appendChild(document.createElement('div'));
  const make = (doc: Y.Doc, element: HTMLElement, more: unknown[] = []) => new Editor({ element, extensions: [Document, Paragraph, Text, Collaboration.configure({ document: doc }), ...(more as never[])] });
  const mine = make(a, host, [...(kept ? [CaretKept.configure({ awareness: aware })] : []), CollaborationCursor.configure({ provider: { awareness: aware }, user: { name: 'Ada', color: '#a33' } })]);
  mine.commands.setContent('<p>Used to is for things that were true before</p>');
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  const theirs = make(b, document.createElement('div'));
  mine.commands.focus(25); await later(300);
  const word = mine.view.dom.querySelector('p')!.firstChild!;
  // In one go, so the browser has no time to say it: my cursor goes to the start, and theirs comes in.
  // A letter just typed is read by the editor at once, before anything else can come in.
  if (what === 'typing') { document.execCommand('insertText', false, 'X'); await Promise.resolve(); } else getSelection()!.collapse(word, 0);
  if (what !== 'cursor') { theirs.commands.insertContentAt(44, ' and are not now.'); Y.applyUpdate(a, Y.encodeStateAsUpdate(b), 'other'); }
  const them = { user: { name: 'Mia', color: '#36a' }, cursor: { anchor: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex((a.getXmlFragment('default').get(0) as Y.XmlElement).get(0) as Y.XmlText, 9)), head: null as unknown } };
  them.cursor.head = them.cursor.anchor;
  aware.states.set(77, them); aware.emit('change', [{ added: [77], updated: [], removed: [] }, 'other']);
  await later(200);
  document.execCommand('insertText', false, 'Grammar: '); await later(200);
  const said = mine.getText(), shared = (a.getXmlFragment('default').get(0) as Y.XmlElement).get(0).toString();
  mine.destroy(); theirs.destroy(); host.remove();
  return { said, shared };
}

/** Two people with their cursors at the same spot write a sentence each at the same time, a letter in turn. */
export async function together(kept: boolean, start: string) {
  const a = new Y.Doc(), b = new Y.Doc(), dom = () => document.body.appendChild(document.createElement('div')), els = [dom(), dom()];
  const make = (doc: Y.Doc, element: HTMLElement) => new Editor({ element, extensions: [Document, Paragraph, Text, Collaboration.configure({ document: doc }), ...(kept ? [CaretKept.configure({ awareness: new Awareness(doc) })] : [])] });
  const mine = make(a, els[0]);
  mine.commands.setContent(`<p>${start}</p><p>After</p>`);
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  const theirs = make(b, els[1]), one = 'Ada brings the cards.', two = 'Mia books the big room.', end = 1 + start.length;
  for (const e of [mine, theirs]) e.commands.setTextSelection(end);
  const swap = () => { Y.applyUpdate(a, Y.encodeStateAsUpdate(b), 'other'); Y.applyUpdate(b, Y.encodeStateAsUpdate(a), 'other'); };
  const type = (e: Editor, t: string) => { if (t) e.view.dispatch(e.state.tr.insertText(t)); };
  for (let i = 0; i < two.length; i++) { type(mine, one[i] ?? ''); if (i % 3 || !start) swap(); type(theirs, two[i]); swap(); await later(0); }
  const said = [mine, theirs].map((e) => e.state.doc.firstChild!.textContent);
  mine.destroy(); theirs.destroy(); els.forEach((x) => x.remove());
  return { said, one, two };
}
