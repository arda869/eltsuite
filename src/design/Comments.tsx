import { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/activity';
import { ask } from '../lib/ask';
import type { Ctx } from './Editor';
import { nameOf } from './Drawers';
import { pinOf, threads, type DComment } from './versions';

// Comments on a design (D08). They are the file's comments (sharedDocs/{id}/comments), the same ones
// other kinds of file use, with an `anchor` on a thing or a spot on a page. Anyone the design is
// shared with to comment can add one, without being able to move anything. Pins are drawn over the
// page, never on it, so a comment never reaches a download, a print or a picture.

export function useDesignComments(id: string) {
  const [list, setList] = useState<DComment[]>([]);
  useEffect(() => onSnapshot(query(collection(db, 'sharedDocs', id, 'comments'), orderBy('at', 'asc')), (s) => setList(s.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<DComment, 'id'>) }))), () => setList([])), [id]);
  return list;
}

const words = (t: string, n = 60) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

// The pins on the page: numbered as in the Comments drawer, at the spot on their thing.
export function CommentPins({ cx, comments, z }: { cx: Ctx; comments: DComment[]; z: number }) {
  const list = useMemo(() => threads(comments).filter((t) => !t.top.done), [comments]);
  const draft = cx.draft ? pinOf(cx.draft, cx.els, cx.pages) : null;
  return (
    <>
      {list.map((t, i) => {
        if (!t.top.anchor) return null;
        const pin = pinOf(t.top.anchor, cx.els, cx.pages);
        if (pin.page !== cx.page.id) return null;
        return (
          <button
            key={t.top.id}
            type="button"
            className={'dz-pin' + (cx.openThread === t.top.id ? ' on' : '') + (pin.gone ? ' gone' : '')}
            style={{ left: pin.x * z, top: pin.y * z }}
            data-pin={t.top.id}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => (cx.setOpenThread(t.top.id), cx.openDrawer('comments'))}
            aria-label={`Comment ${i + 1} from ${t.top.name}: ${words(t.top.text)}`}
            data-tip={`${t.top.name}: ${words(t.top.text, 40)}`}
          >
            {i + 1}
          </button>
        );
      })}
      {draft && draft.page === cx.page.id && <span className="dz-pin draft" style={{ left: draft.x * z, top: draft.y * z }} aria-hidden="true">+</span>}
    </>
  );
}

export function CommentsDrawer({ cx }: { cx: Ctx }) {
  const { user, profile } = useAuth();
  const me = { uid: user?.uid ?? '', name: profile?.displayName || user?.displayName || 'Someone' };
  const comments = useDesignComments(cx.d.id);
  const [showDone, setShowDone] = useState(false);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const all = threads(comments);
  const shown = all.filter((t) => showDone || !t.top.done);
  const done = all.length - all.filter((t) => !t.top.done).length;
  const canResolve = cx.canEdit || cx.owner;
  useEffect(() => {
    if (cx.draft) window.setTimeout(() => box.current?.focus(), 30);
  }, [cx.draft]);
  useEffect(() => {
    if (cx.openThread) window.setTimeout(() => document.querySelector(`[data-thread="${cx.openThread}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 40);
  }, [cx.openThread]);
  const send = async (t: string, extra: Partial<DComment>) => {
    setError('');
    const clean = t.trim().slice(0, 2000);
    if (!clean || !me.uid) return false;
    try {
      const ref = await addDoc(collection(db, 'sharedDocs', cx.d.id, 'comments'), JSON.parse(JSON.stringify({ by: me.uid, name: me.name, text: clean, at: Date.now(), ...extra })));
      if (extra.anchor) cx.setOpenThread(ref.id);
      return true;
    } catch {
      setError('We couldn’t save that comment just now. Check your connection and try again. Your words are still here.');
      return false;
    }
  };
  const where = (c: DComment) => {
    if (!c.anchor) return 'On the design';
    const pin = pinOf(c.anchor, cx.els, cx.pages);
    if (pin.gone === 'page') return `Its page has been deleted. It was on page ${pin.pageNo}.`;
    if (pin.gone === 'thing') return `The thing it was on has been deleted. The comment stays on page ${pin.pageNo}.`;
    const el = c.anchor.el ? cx.els.find((e) => e.id === c.anchor!.el) : undefined;
    return el ? `On “${words(nameOf(el), 40)}”, page ${pin.pageNo}` : `On page ${pin.pageNo}`;
  };
  const go = (c: DComment) => {
    cx.setOpenThread(c.id);
    if (!c.anchor) return;
    const pin = pinOf(c.anchor, cx.els, cx.pages);
    if (!pin.page) return cx.say(`Page ${pin.pageNo} has been deleted.`);
    if (c.anchor.el && !pin.gone) return cx.reveal(c.anchor.el);
    cx.goPage(pin.page);
    cx.select([]);
    cx.say(`Page ${pin.pageNo}.`);
  };
  const place = () => {
    cx.setDraft(null);
    cx.setPlacing(true);
    // On a phone the drawer is a sheet over the page: it gets out of the way.
    if (window.matchMedia('(max-width: 860px)').matches) cx.openDrawer(null);
  };
  const draftWhere = cx.draft ? where({ id: '', by: '', name: '', text: '', at: 0, anchor: cx.draft }) : '';
  return (
    <div className="dz-cm">
      <p className="dz-dr-note">Comments stay with the design for the people it’s shared with. They are never in a download, a print or a picture.</p>
      {cx.canComment ? (
        <button type="button" className="btn primary dz-dr-btn" onClick={place} aria-pressed={cx.placing}>
          {cx.placing ? 'Click the page to place it…' : 'Add a comment'}
        </button>
      ) : (
        <p className="dz-dr-note small">You can read the comments. Ask the owner if you’d like to add your own.</p>
      )}
      {cx.draft && (
        <form className="dz-cm-new" onSubmit={(e) => (e.preventDefault(), void send(text, { anchor: cx.draft! }).then((ok) => ok && (setText(''), cx.setDraft(null))))}>
          <strong>New comment</strong>
          <span className="dz-cm-where">{draftWhere}</span>
          <label className="sr-only" htmlFor="dz-cm-text">Your comment</label>
          <textarea id="dz-cm-text" ref={box} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="What would you change?" onKeyDown={(e) => e.key === 'Escape' && cx.setDraft(null)} />
          <div className="dz-cm-acts">
            <button type="button" className="btn" onClick={() => cx.setDraft(null)}>Cancel</button>
            <button type="submit" className="btn primary" disabled={!text.trim()}>Comment</button>
          </div>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {done > 0 && (
        <label className="dz-checkrow dz-cm-done">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show done ({done})
        </label>
      )}
      {!shown.length && !cx.draft && <p className="dz-dr-note">{all.length ? 'Every comment is done.' : 'No comments yet. Comments people add to this design appear here, with a number on the page.'}</p>}
      <ol className="dz-cm-list">
        {shown.map((t) => {
          const n = all.filter((x) => !x.top.done).indexOf(t) + 1;
          const c = t.top;
          return (
            <li key={c.id} data-thread={c.id} className={'dz-cm-t' + (cx.openThread === c.id ? ' on' : '') + (c.done ? ' done' : '')}>
              <div className="dz-cm-head">
                {!c.done && <span className="dz-pin static" aria-hidden="true">{n}</span>}
                <b>{c.name}</b>
                <span className="dz-cm-ago">{ago(c.at)}</span>
              </div>
              <p className="dz-cm-text">{c.text}</p>
              <button type="button" className="dz-cm-where link" onClick={() => go(c)}>{where(c)}</button>
              {t.replies.map((r) => (
                <div key={r.id} className="dz-cm-reply">
                  <div className="dz-cm-head"><b>{r.name}</b><span className="dz-cm-ago">{ago(r.at)}</span>{(r.by === me.uid || cx.owner) && <button type="button" className="btn link small" onClick={() => void deleteDoc(doc(db, 'sharedDocs', cx.d.id, 'comments', r.id)).catch(() => setError('We couldn’t delete that reply just now. Try again.'))}>Delete</button>}</div>
                  <p className="dz-cm-text">{r.text}</p>
                </div>
              ))}
              {cx.canComment && !c.done && (
                <form className="dz-cm-replyf" onSubmit={(e) => (e.preventDefault(), void send(reply[c.id] ?? '', { parent: c.id }).then((ok) => ok && setReply((m) => ({ ...m, [c.id]: '' }))))}>
                  <input value={reply[c.id] ?? ''} onChange={(e) => setReply((m) => ({ ...m, [c.id]: e.target.value }))} placeholder="Reply" aria-label={`Reply to ${c.name}`} />
                  <button type="submit" className="btn small-btn" disabled={!(reply[c.id] ?? '').trim()}>Reply</button>
                </form>
              )}
              <div className="dz-cm-acts">
                {canResolve && <button type="button" className="btn small-btn" onClick={() => void updateDoc(doc(db, 'sharedDocs', cx.d.id, 'comments', c.id), { done: !c.done }).catch(() => setError('We couldn’t change that just now. Try again.'))}>{c.done ? 'Open again' : 'Mark as done'}</button>}
                {(c.by === me.uid || cx.owner) && (
                  <button type="button" className="btn link small" onClick={async () => {
                    if (!(await ask('Delete this comment? Its replies go too. You can’t undo this.', { ok: 'Delete the comment' }))) return;
                    await Promise.all([c, ...t.replies].map((x) => deleteDoc(doc(db, 'sharedDocs', cx.d.id, 'comments', x.id)))).catch(() => setError('We couldn’t delete that comment just now. Try again.'));
                  }}>Delete</button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
