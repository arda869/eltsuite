import type { JSONContent } from '@tiptap/react';
import type { ReactNode } from 'react';
import { safeUrl } from '../editor/linkUrl';
import './beside.css';

// The words of a note between the lessons of a class: paragraphs with bold, italic and links, and nothing else.

const words = (n?: JSONContent | null): string => (n?.type === 'text' ? n.text ?? '' : n?.type === 'hardBreak' ? '\n' : (n?.content ?? []).map(words).join(n?.type === 'doc' ? '\n' : ''));
export const noteWords = (n?: JSONContent | null) => words(n).trim();
export const NOTE_MOST = 600;
/** What a note is called where only a name fits: its first words. */
export const noteTitle = (n?: JSONContent | null) => { const w = noteWords(n).split('\n')[0]; return !w ? 'Note' : w.length > 60 ? w.slice(0, 57).replace(/\s+\S*$/, '') + '…' : w; };

/** Only what a note can have, whatever was pasted or kept. */
export function cleanNote(n?: JSONContent | null): JSONContent {
  const line = (p: JSONContent): JSONContent[] => (p.content ?? []).flatMap((t) => {
    if (t.type === 'hardBreak') return [{ type: 'hardBreak' }];
    if (t.type !== 'text' || !t.text) return [];
    const marks = (t.marks ?? []).flatMap((m) => (m.type === 'bold' || m.type === 'italic' ? [{ type: m.type }] : m.type === 'link' && safeUrl(String(m.attrs?.href ?? '')) ? [{ type: 'link', attrs: { href: safeUrl(String(m.attrs!.href)) } }] : []));
    return [{ type: 'text', text: t.text, ...(marks.length ? { marks } : {}) }];
  });
  const ps = (n?.content ?? []).filter((p) => p.type === 'paragraph').map((p) => { const content = line(p); return { type: 'paragraph', ...(content.length ? { content } : {}) }; });
  while (ps.length && !ps.at(-1)!.content) ps.pop();
  return { type: 'doc', content: ps.length ? ps : [{ type: 'paragraph' }] };
}

export function NoteText({ note }: { note?: JSONContent | null }) {
  const line = (t: JSONContent, k: number): ReactNode => {
    if (t.type === 'hardBreak') return <br key={k} />;
    let out: ReactNode = t.text ?? '';
    for (const m of t.marks ?? []) {
      if (m.type === 'bold') out = <strong>{out}</strong>;
      else if (m.type === 'italic') out = <em>{out}</em>;
      else if (m.type === 'link') out = <a href={String(m.attrs?.href)} target="_blank" rel="noopener noreferrer">{out}<span className="sr-only"> (opens another website)</span></a>;
    }
    return <span key={k}>{out}</span>;
  };
  return <div className="bs-note">{(cleanNote(note).content ?? []).map((p, i) => <p key={i}>{(p.content ?? []).map(line)}</p>)}</div>;
}
