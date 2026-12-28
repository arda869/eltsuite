import { useEffect, useMemo, useState } from 'react';
import type * as Y from 'yjs';
import { ask, tell } from '../lib/ask';
import { unb64 } from './provider';
import { changesText, draftsOf, forgetDrafts, forgetRefused, isIn, refusedWords, watchKept, wordsLeft } from './refused';

// The one box for words that didn't reach a document (refused.ts). It stays until the person says they are done with it.

export type Kept = { words: string; any: boolean; forget: () => void };

/**
 * What this person wrote in a document that isn't in it. `left`: they can't write there now, so changes that still wait on
 * the device count too. `shared` is the document's text, when they can still read it: what is in it was saved after all.
 */
export function useKept(docKey: string, uid: string, left: boolean, shared: Y.Doc | null): Kept {
  const [n, look] = useState(0);
  useEffect(() => watchKept(() => look((x) => x + 1)), []);
  // The page that has just closed may still be saving its last words.
  const [settled, setSettled] = useState('');
  const now = left ? `${docKey} ${uid}` : '';
  useEffect(() => { if (!now) return setSettled(''); const t = window.setTimeout(() => setSettled(now), 700); return () => window.clearTimeout(t); }, [now]);
  // In the document after all: a page that closed as it was being saved never heard.
  useEffect(() => {
    if (!now || !shared) return;
    const saved = draftsOf(docKey, uid).filter((d) => { try { return isIn(shared, unb64(d.text)); } catch { return false; } });
    if (saved.length) forgetDrafts(saved);
  }, [docKey, uid, now, shared, n]);
  return useMemo(() => {
    const refused = refusedWords(docKey, uid), drafts = now && settled === now ? draftsOf(docKey, uid).flatMap((d) => {
      try { const u = unb64(d.text); return changesText(u) ? [{ ...d, words: wordsLeft(u) }] : []; } catch { return []; }
    }) : [];
    return { words: [refused, ...drafts.map((d) => d.words)].filter(Boolean).join('\n\n'), any: !!refused || drafts.length > 0, forget: () => { forgetRefused(docKey, uid); forgetDrafts(drafts); } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, uid, now, settled, shared, n]);
}

export function NotSaved({ words, closed, stopped, onDone }: { words: string; closed?: boolean; stopped?: boolean; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [words]);
  return (
    <div className="cd-not-saved" role="alert">
      <p><b>{words ? 'We couldn’t save these words.' : 'We couldn’t save your last changes.'}</b> The document may have changed, or you may no longer have permission to edit it. {words ? 'Copy the words if you want to keep them.' : closed ? '' : 'You can now see the saved version, so check it.'}{stopped && ' For now you can only read the document here. Reload the page to try again.'}</p>
      {words && <div className="cd-not-saved-words" role="textbox" aria-readonly="true" aria-multiline="true" tabIndex={0} aria-label="Your words that weren’t saved" onFocus={(e) => getSelection()?.selectAllChildren(e.currentTarget)}>{words}</div>}
      <div>
        {words && <button type="button" className="btn small-btn primary" onClick={() => void navigator.clipboard.writeText(words).then(() => setCopied(true), () => void tell('We couldn’t copy the words. Select and copy them yourself.'))}>{copied ? 'Copied' : 'Copy your words'}</button>}
        <button type="button" className="btn small-btn" onClick={async () => { if (!words || copied || (await ask('Remove these words from this device? They aren’t saved in the document. You can’t undo this.', { ok: 'Remove words', danger: true }))) onDone(); }}>{words ? 'Remove from here' : 'Got it'}</button>
      </div>
    </div>
  );
}

/** For a page that can't show the document at all any more. */
export function KeptWords({ docKey, uid }: { docKey: string; uid: string }) {
  const kept = useKept(docKey, uid, true, null);
  return kept.any ? <NotSaved words={kept.words} closed onDone={kept.forget} /> : null;
}
