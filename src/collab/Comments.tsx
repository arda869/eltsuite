import './word/files.css';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { moreRef, openMore, type MenuItem } from '../components/ContextMenu';

// Comments in a Collab document, in the way people know from other editors: each thread is a card
// beside the text with the person's picture and when they wrote it. Click the highlighted words (or
// the card) to open the thread; replies, editing and deleting your own words, and Mark as done are
// all on the card. Threads marked as done stay in the Done list and can be opened again.

export type Msg = { by: string; name: string; color: string; text: string; at: number; edited?: number; from?: 'word'; /** One reaction a person, by their id. */ re?: Record<string, string> };
export type Thread = Msg & { quote?: string; resolved?: boolean; resolvedBy?: string; resolvedAt?: number; /** Where its words are, when they aren’t marked in the text (commentPlaces.ts). */ spot?: { tab: string; a: string; b: string }; r?: Record<string, Msg>; /** On a whole picture or table, not on words. */ about?: 'picture' | 'table' };

// “Just now”, “5 min ago”, “14:05”, “Yesterday 14:05”, “24 Nov”.
export function when(at: number, now = Date.now()) {
  const d = new Date(at);
  const mins = Math.round((now - at) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(new Date(now)) - day(d)) / 86400000);
  if (days === 0) return time;
  if (days === 1) return `Yesterday ${time}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
}

function Message({ m, mine, onEdit, onDelete }: { m: Msg; mine: boolean; onEdit?: (text: string) => Promise<boolean>; onDelete?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(m.text);
  const [menu, setMenu] = useState(false);
  const items = (): MenuItem[] => [
    ...(onEdit ? [{ label: 'Edit', icon: 'edit', onClick: () => { setText(m.text); setEditing(true); } }] : []),
    ...(onDelete ? [{ label: 'Delete', icon: 'trash', danger: true, onClick: onDelete }] : []),
  ];
  const save = () => { const t = text.trim(); setEditing(false); if (t && t !== m.text) void onEdit?.(t).then((ok) => { if (!ok) { setText(t); setEditing(true); } }); };
  return (
    <div className="cm-msg" data-menu-row>
      <span className="cm-face"><PersonFace id={m.from ? undefined : m.by} name={m.name} size={28} /></span>
      <div className="cm-body">
        <span className="cm-who">
          <b>{m.name}</b>
          <span className="cm-when" title={new Date(m.at).toLocaleString('en-GB')}>{when(m.at)}{m.edited ? ' · edited' : ''}</span>
          {mine && (onEdit || onDelete) && !editing && (
            <span className="cm-more" onClick={(e) => e.stopPropagation()}>
              <button type="button" ref={moreRef(items)} className="cm-ic" aria-label="More options" aria-haspopup="menu" aria-expanded={menu} data-tip="More" onClick={(e) => {
                setMenu(true);
                openMore(e.currentTarget, items(), () => setMenu(false));
              }}>
                <UiIcon name="more" size={16} />
              </button>
            </span>
          )}
        </span>
        {editing ? (
          <span className="cm-edit" onClick={(e) => e.stopPropagation()}>
            <textarea autoFocus value={text} aria-label="Change your comment" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
              if (e.key === 'Escape') setEditing(false);
            }} />
            <span className="cm-btns">
              <button type="button" className="cm-btn" onClick={() => setEditing(false)}>Cancel</button>
              <button type="button" className="cm-btn primary" disabled={!text.trim()} onClick={save}>Save</button>
            </span>
          </span>
        ) : (
          <span className="cm-text">{m.text}{m.from === 'word' && <small className="cm-from">From the Word file</small>}</span>
        )}
      </div>
    </div>
  );
}

export function CommentThread({ id, t, me, active, onOpen, onReply, onResolve, onReopen, onEdit, onDelete, onHover }: {
  id: string; t: Thread; me: string; active: boolean;
  onOpen: () => void; /** False when it couldn’t be saved: the words stay in the box. */ onReply: (text: string) => Promise<boolean>; onResolve?: () => void; onReopen?: () => void;
  onEdit: (reply: string | null, text: string) => Promise<boolean>; onDelete: (reply: string | null) => void; onHover?: (on: boolean) => void;
}) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const replies = Object.entries(t.r ?? {}).sort((a, b) => a[1].at - b[1].at);
  useEffect(() => { if (active) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [active]);
  const send = () => { const x = text.trim(); if (!x) return; setText(''); void onReply(x).then((ok) => { if (!ok) setText((now) => now || x); }); };
  return (
    <div
      ref={box}
      className={'cm-card' + (active ? ' on' : '') + (t.resolved ? ' done' : '')}
      data-thread={id}
      onClick={onOpen}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
    >
      <span className="cm-head">
        {t.quote && <span className="cm-quote">{t.quote}</span>}
        {onResolve && !t.resolved && (
          <button type="button" className="cm-ic done" aria-label="Mark as done" data-tip="Mark as done" onClick={(e) => { e.stopPropagation(); onResolve(); }}>
            <UiIcon name="check" size={17} />
          </button>
        )}
        {t.resolved && onReopen && (
          <button type="button" className="cm-btn" onClick={(e) => { e.stopPropagation(); onReopen(); }}>Open again</button>
        )}
      </span>
      <Message m={t} mine={t.by === me} onEdit={t.from ? undefined : (x) => onEdit(null, x)} onDelete={() => onDelete(null)} />
      {replies.length > 0 && !active && (
        <span className="cm-count">{replies.length === 1 ? '1 reply' : `${replies.length} replies`}</span>
      )}
      {active && replies.map(([rid, r]) => (
        <Message key={rid} m={r} mine={r.by === me} onEdit={r.from ? undefined : (x) => onEdit(rid, x)} onDelete={() => onDelete(rid)} />
      ))}
      {active && !t.resolved && (
        <span className="cm-reply" onClick={(e) => e.stopPropagation()}>
          <textarea value={text} rows={1} placeholder="Reply" aria-label="Reply" enterKeyHint="send" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
          }} />
          {text.trim() && (
            <span className="cm-btns">
              <button type="button" className="cm-btn" onClick={() => setText('')}>Cancel</button>
              <button type="button" className="cm-btn primary" onClick={send}>Reply</button>
            </span>
          )}
        </span>
      )}
      {t.resolved && (
        <span className="cm-count">Marked as done{t.resolvedAt ? ` · ${when(t.resolvedAt)}` : ''}</span>
      )}
    </div>
  );
}

// A comment button in the margin beside the words you selected, as in other editors.
export function MarginComment({ editor, onComment }: { editor: Editor; onComment: () => void }) {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    let frame = 0;
    let blurTimer = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { selection } = editor.state;
        if (selection.empty || !editor.view.hasFocus() || !editor.isEditable) return setAt(null);
        const text = editor.state.doc.textBetween(selection.from, selection.to, ' ').trim();
        if (!text) return setAt(null);
        const page = (editor.view.dom.closest('.pg-paper, .cd-page') as HTMLElement | null) ?? editor.view.dom;
        const r = page.getBoundingClientRect();
        const c = editor.view.coordsAtPos(selection.from);
        const sheet = document.querySelector('.el-win.el-sheet, .cd-panes:not(.no-right) > .task-side')?.getBoundingClientRect(); // the pane, or an element's settings, at the right
        const left = Math.min((sheet && sheet.left > 200 ? sheet.left : window.innerWidth - 8) - 44, r.right + 10);
        const bar = document.querySelector('.cd-pagebar')?.getBoundingClientRect().bottom ?? 0;
        if (c.top < bar + 4 || c.top > window.innerHeight - 40) return setAt(null);
        setAt({ top: Math.max(8, c.top - 4), left });
      });
    };
    const onBlur = () => { window.clearTimeout(blurTimer); blurTimer = window.setTimeout(place, 120); };
    editor.on('selectionUpdate', place);
    editor.on('focus', place);
    editor.on('blur', onBlur);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(blurTimer);
      editor.off('selectionUpdate', place);
      editor.off('focus', place);
      editor.off('blur', onBlur);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [editor]);
  if (!at) return null;
  return createPortal(
    <button type="button" className="cm-margin" style={{ top: at.top, left: at.left }} aria-label="Add a comment (Ctrl+Alt+M)" data-tip="Add a comment · Ctrl+Alt+M" onMouseDown={(e) => e.preventDefault()} onClick={onComment}>
      <UiIcon name="discuss" size={18} />
    </button>,
    document.body,
  );
}
