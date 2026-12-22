import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import type * as Y from 'yjs';
import { yUndoPluginKey } from 'y-prosemirror';
import type { CollabSession } from '../../collab/session';
import { FROM_EDITS, liveEdits } from '../edit/records';
import { listWords, type PdfRef } from '../edit/client';
import type { PageWords, PdfEdit } from '../edit/types';
import type { Header } from './header';
import type { Ab } from './abPlan';
import type { Words } from './explain';

// What the teacher tools remember with the PDF, shared live and part of Undo.
export type Setup = { header?: Header; sameLength?: boolean; ab?: Ab; words?: Words;
  // Made smaller: `was` is the version with the pictures as they were, `rev` the one made from it.
  smaller?: { was: number; rev: number; from: number; to: number } };
export const setupMap = (d: Y.Doc) => d.getMap<Setup[keyof Setup]>('pdfSetup');
export function useSetup(session: CollabSession, editor: Editor | null, canEdit: boolean) {
  const [setup, setSetup] = useState<Setup>({});
  useEffect(() => {
    const m = setupMap(session.doc), f = () => setSetup(Object.fromEntries(m.entries()) as Setup);
    f();
    m.observe(f);
    const um = editor ? yUndoPluginKey.getState(editor.state)?.undoManager : null;
    if (um) um.addToScope(m);
    return () => m.unobserve(f);
  }, [session, editor]);
  const put = (part: Setup) => { if (canEdit) session.doc.transact(() => Object.entries(part).forEach(([k, v]) => (v === undefined ? setupMap(session.doc).delete(k) : setupMap(session.doc).set(k, v)) as void), FROM_EDITS); };
  return { setup, put };
}

// The words of the pages asked for, as they are now. A page is read again only when it changes.
export function usePageWords(file: PdfRef, edits: PdfEdit[], want: number[]) {
  const [words, setWords] = useState<Record<number, PageWords & { sig: string }>>({});
  const now = useRef(words);
  now.current = words;
  const key = want.map((n) => n + ':' + JSON.stringify(edits.filter((e) => e.page === n).map((e) => [e.id, e.at]))).join('|');
  const at = `${file.src}#${file.rev}`;
  useEffect(() => { setWords({}); now.current = {}; }, [at]);
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const n of want) {
        const list = liveEdits(file.src).filter((e) => e.page === n), sig = JSON.stringify(list.map((e) => [e.id, e.at]));
        if (!live || now.current[n]?.sig === sig) continue;
        const w = await listWords(file, n, list).catch((e) => (console.error('pdf words', e), null));
        if (live) setWords((all) => ({ ...all, [n]: { ...(w ?? { page: n, kind: 'empty', blocks: [] }), sig } }));
      }
    })();
    return () => { live = false; };
  }, [at, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return words;
}
