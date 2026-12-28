import { PField, PRich } from './ElementPanel';
import { withRest } from './AtRest';
import { AttrWords } from '../communicative/richText';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { registerElement } from './elementKinds';

// A web link shown as a card: YouTube videos with their picture, audio files with a player,
// anything else as a page card. Opens in a new tab.

export const youtubeId = (u: string) => /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u)?.[1];
const isAudio = (u: string) => /\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(u) || /soundcloud\.com/.test(u);
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
export const safeUrl = (u: string) => (/^https:\/\//i.test(u.trim()) ? u.trim() : '');

export function LinkCardView({ url, title, note, attrs }: { url: string; title: string; note?: string; attrs?: Record<string, unknown> }) {
  const u = safeUrl(url);
  if (!u) return null; // no link yet: the editor says so, learners see nothing
  const yt = youtubeId(u);
  if (isAudio(u) && !/soundcloud/.test(u))
    return (
      <div className="lc lc-audio">
        <span className="lc-kind">Audio</span>
        <span className="lc-title">{title || host(u)}</span>
        <audio controls preload="none" src={u} />
        {note && <span className="lc-note"><AttrWords attrs={attrs} field="note" text={note} /></span>}
      </div>
    );
  return (
    <a className={'lc' + (yt ? ' lc-video' : '')} href={u} target="_blank" rel="noopener noreferrer">
      {yt && (
        <span className="lc-thumb">
          <img src={`https://img.youtube.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" />
          <span className="lc-play" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
            </svg>
          </span>
        </span>
      )}
      <span className="lc-text">
        <span className="lc-kind">{yt ? 'Video' : 'Web page'}</span>
        <span className="lc-title">{title || host(u)}</span>
        {note && <span className="lc-note"><AttrWords attrs={attrs} field="note" text={note} /></span>}
        <span className="lc-host">{host(u)} ↗</span>
      </span>
    </a>
  );
}

function LinkSettings({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const url = String(attrs.url ?? '');
  return (
    <section className="el-sec"><div className="el-sec-body">
      <PField label="Web address" value={url} set={(v) => update({ url: v })} placeholder="https://…" />
      {url.trim() && !safeUrl(url) && <span className="error">Start the link with https://</span>}
      <PField label="Title" value={String(attrs.title ?? '')} set={(v) => update({ title: v })} placeholder={host(url) || 'The name of the page'} />
      <PRich label="A note for learners" field="note" attrs={attrs} update={update} placeholder="Watch from 1:20 to 2:40." />
    </div></section>
  );
}
function EditView({ node, updateAttributes, selected }: NodeViewProps) {
  return <NodeViewWrapper className={'block-node lc-node' + (selected ? ' is-selected' : '')} contentEditable={false}><div className="el-panel"><LinkSettings attrs={node.attrs} update={updateAttributes} /></div></NodeViewWrapper>;
}

export const LinkCard = Node.create({
  name: 'linkCard',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ url: { default: '' }, title: { default: '' }, note: { default: '' } }),
  parseHTML: () => [{ tag: 'div[data-link-card]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-link-card': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(EditView, 'Web link', { ownPanel: true, empty: (n) => (safeUrl(String(n.attrs.url ?? '')) ? '' : 'Paste a web address in the settings. Learners open it from here.') })),
});

registerElement('linkCard', { name: 'Web link', Panel: ({ node, update }) => <LinkSettings attrs={node.attrs} update={update} /> });
