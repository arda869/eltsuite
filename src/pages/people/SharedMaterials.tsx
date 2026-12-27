import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { JSONContent } from '@tiptap/react';
import { FileIcon, FolderIcon, type FileKind } from '../../components/FileIcon';
import { fileOf, sentAsCopy } from '../../components/MsgCards';
import { MoreButton } from '../../components/MoreButton';
import { PictureViewer } from '../../components/PictureViewer';
import { UiIcon } from '../../components/UiIcon';
import { ask, tell } from '../../lib/ask';
import { useMessageHistory, type Chat, type Msg, type Person } from '../../lib/chat';
import { audioUrl } from '../../lib/media';
import { questionIds } from '../../lib/questions';
import { KIND_LABEL, type DocKind } from '../../lib/sharedDocs';
import { later } from '../../components/later';
import { voiceLine } from '../../../functions/messaging/preview.js';
import { when, type Thing } from './book';
import { Marked, ThingIcon } from './parts';
import type { Between } from './PersonPane';

const SharedWindow = later(() => import('../SharedPage').then((m) => m.SharedWindow));

// Everything shared in a chat, either way, the newest first: files, lessons, minigames, tasks, recordings and pictures.
// It comes from the messages themselves, and with one person also from what each has shared with the other outside the
// chat. A thing sent twice is here once, as it was last sent.

type Item = { key: string; title: string; what: string; by: string; at: number; icon: ReactNode; to?: string; press?: () => void; msg?: string; stop?: () => Promise<unknown> };

/** Its tabs, in the app's one row of tabs: the arrow keys go from tab to tab. */
export type PersonTab = 'chat' | 'shared';
const TABS: [PersonTab, string][] = [['chat', 'Chat'], ['shared', 'Shared materials']];
export function PersonTabs({ tab, label, onTab }: { tab: PersonTab; label: string; onTab: (t: PersonTab) => void }) {
  return (
    <div className="tabs pp-tabs" role="tablist" aria-label={label} onKeyDown={(e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = tab === 'chat' ? 'shared' : 'chat', row = e.currentTarget;
      onTab(next);
      row.querySelector<HTMLElement>(`#pp-tab-${next}`)?.focus();
    }}>
      {TABS.map(([k, name]) => <button key={k} id={'pp-tab-' + k} type="button" role="tab" aria-selected={tab === k} aria-controls={k === 'shared' && tab === k ? 'pp-tabpanel' : undefined} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => onTab(k)}>{name}</button>)}
    </div>
  );
}

const MEDIA: Record<string, [FileKind, string]> = { video: ['video', 'Video'], audio: ['audio', 'Recording'], link: ['link', 'Link'] };
const inside = (n: JSONContent | null | undefined, types: string[], out: JSONContent[] = []) => { if (n) { if (types.includes(n.type ?? '')) out.push(n); n.content?.forEach((x) => inside(x, types, out)); } return out; };

function Thumb({ src, space }: { src: string; space: string }) {
  const url = usePicture(src, space);
  return url ? <img className="pp-shot" src={url} alt="" loading="lazy" /> : <FileIcon kind="image" size={26} />;
}
function usePicture(src: string, space: string) {
  const [url, setUrl] = useState(src.startsWith('media:') ? '' : src);
  useEffect(() => {
    if (!src.startsWith('media:')) return setUrl(src);
    let live = true;
    void audioUrl(space, src.slice(6)).then((u) => live && setUrl(u), () => {});
    return () => void (live = false);
  }, [src, space]);
  return url;
}
function Larger({ src, name, space, onClose }: { src: string; name: string; space: string; onClose: () => void }) {
  const url = usePicture(src, space);
  return <PictureViewer name={name} label={`Picture: ${name}`} onClose={onClose}>{url ? <img src={url} alt={name} style={{ display: 'block', width: '100%' }} /> : <p className="pp-none" role="status">One moment…</p>}</PictureViewer>;
}

/** What one message carries. */
function thingsIn(m: Msg, space: string, open: { share: (id: string) => void; picture: (p: { src: string; name: string }) => void; message: (id: string) => void }): Item[] {
  const one = (key: string, x: Omit<Item, 'key' | 'by' | 'at' | 'msg'>): Item => ({ key, by: m.by, at: m.at, msg: m.id, ...x });
  const out: Item[] = [];
  const file = fileOf(m);
  if (file) out.push(one('d' + file, { title: m.file?.title || 'A file', what: KIND_LABEL[m.file?.kind as DocKind] ?? 'File', icon: <FileIcon kind={(m.file?.kind as FileKind) ?? 'doc'} size={26} />, to: `/doc/${file}${sentAsCopy(m) ? '?copy' : ''}` }));
  if (m.place && /^\/(archive\?|class\/)/.test(m.place.to)) out.push(one('p' + m.place.to, { title: m.place.title, what: m.place.kind === 'folder' ? 'Folder' : 'Class lesson', icon: m.place.kind === 'folder' ? <FolderIcon size={24} /> : <FileIcon kind="lesson" size={26} />, to: m.place.to }));
  if (m.share) out.push(one('s' + m.share.id, { title: m.share.title, what: m.share.kind === 'lesson' ? 'Lesson' : m.share.kind === 'task' ? 'Task' : m.share.kind === 'doc' ? 'Document' : 'Media', icon: <FileIcon kind={(m.share.kind as FileKind) || 'lesson'} size={26} />, press: () => open.share(m.share!.id) }));
  if (m.voice) out.push(one(m.id + 'v', { title: voiceLine(m.voice.secs), what: 'Recording', icon: <FileIcon kind="audio" size={26} />, press: () => open.message(m.id) }));
  const words = (m.text ?? '').replace(/\s+/g, ' ').trim(), show = () => open.message(m.id);
  const games = file ? [] : inside(m.content, ['miniGame']);
  games.forEach((g, i) => { const t = (g.attrs?.mini as { title?: string } | undefined)?.title?.trim(); out.push(one(`${m.id}g${i}`, { title: t || 'A minigame', what: 'Minigame', icon: <FileIcon kind="minigame" size={26} />, press: show })); });
  if (m.content && questionIds(m.content).some((q) => q.type !== 'miniGame')) out.push(one(m.id + 't', { title: words.slice(0, 120) || 'A task', what: 'Task', icon: <FileIcon kind="task" size={26} />, press: show }));
  inside(m.content, ['media']).filter((n) => n.attrs?.media).forEach((n, i) => { const [kind, what] = MEDIA[String(n.attrs?.kind)] ?? MEDIA.audio; out.push(one(`${m.id}m${i}`, { title: String(n.attrs?.title || what), what, icon: <FileIcon kind={kind} size={26} />, press: show })); });
  // A GIF is part of the talk, not something shared to keep.
  if (m.text !== 'GIF') inside(m.content, ['picture', 'image']).filter((n) => n.attrs?.src).forEach((n, i) => { const src = String(n.attrs!.src), name = String(n.attrs?.alt || '').trim() || words.slice(0, 120) || 'A picture'; out.push(one(`${m.id}i${i}`, { title: name, what: 'Picture', icon: <Thumb src={src} space={space} />, press: () => open.picture({ src, name }) })); });
  return out;
}
const fromThing = (t: Thing, by: string): Item => ({ key: t.key, title: t.title, what: t.meta.split(' · ')[0], by, at: t.at, icon: <ThingIcon t={t} />, to: t.to, stop: t.stop });

export function SharedMaterials({ c, me, first, them, between, onMessage, onShare, learner }: {
  c?: Chat; me: Person; /** Their first name, or nothing in a group. */ first?: string; them?: string;
  between?: Between; onMessage: (id: string) => void; /** Left out where there is nobody to send to. */ onShare?: () => void;
  /** Read by a learner: the chat is with their teacher, or with others. */ learner?: false | 'teacher' | 'others';
}) {
  const { msgs, hasOlder, loadOlder } = useMessageHistory(c?.id);
  const [q, setQ] = useState(''), [share, setShare] = useState(''), [picture, setPicture] = useState<{ src: string; name: string } | null>(null), [gone, setGone] = useState<string[]>([]);
  const space = 'chat:' + (c?.id ?? '');
  const items = useMemo(() => {
    const since = c?.hidden?.[me.key] ?? 0, all = new Map<string, Item>();
    for (const m of [...(msgs ?? [])].reverse()) if (!m.deleted && m.at > since) for (const x of thingsIn(m, space, { share: setShare, picture: setPicture, message: onMessage })) if (!all.has(x.key)) all.set(x.key, x);
    for (const x of [...(between?.theirs ?? []).map((t) => fromThing(t, them ?? '')), ...(between?.mineTo ?? []).map((t) => fromThing(t, me.key))]) {
      const has = all.get(x.key);
      all.set(x.key, has ? { ...has, title: x.title, icon: x.icon, stop: x.stop } : x);
    }
    return [...all.values()].filter((x) => !gone.includes(x.key)).sort((a, b) => b.at - a.at);
  }, [msgs, between, c?.hidden, me.key, them, space, gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = (x: Item) => (x.by === me.key ? 'You' : (c?.names[x.by] ?? first ?? 'Someone').split(' ')[0]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((x) => words.every((w) => `${x.title} ${x.what} ${who(x)}`.toLowerCase().includes(w)));
  const loading = (!!c && msgs === null) || !!between?.loading;
  const stop = async (x: Item) => {
    if (!(await ask(`Stop sharing “${x.title}”? They won’t see it any more.`, { ok: 'Stop sharing' }))) return;
    setGone((l) => [...l, x.key]);
    try { await x.stop!(); } catch { setGone((l) => l.filter((k) => k !== x.key)); void tell('We couldn’t stop sharing. Try again.'); }
  };
  const button = onShare && <button type="button" className="btn primary" onClick={onShare}>Share</button>;
  const older = hasOlder && <button type="button" className="btn small-btn pp-sm-older" onClick={loadOlder}>Look further back</button>;
  return (
    <div className="pp-sm" id="pp-tabpanel" role="tabpanel" aria-labelledby="pp-tab-shared">
      {loading ? <p className="pp-none" role="status">One moment…</p> : !items.length ? (
        <div className="msg-empty">
          <strong>Nothing shared yet</strong>
          <span className="hint">{learner ? (learner === 'teacher' ? 'Things your teacher sends you will be here.' : 'Things you send each other will be here.') : first ? `Files, lessons, tasks and pictures you and ${first} send each other appear here.` : 'Files, lessons, tasks and pictures sent in this group appear here.'}{onShare ? ' Share something from My Files to start.' : ''}</span>
          {button}{older}
        </div>
      ) : (
        <>
          <div className="pp-sm-bar">
            <label className="pp-search"><UiIcon name="search" size={16} /><input type="search" value={q} aria-label="Find in shared materials" placeholder="Find by name" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} /></label>
            {button}
          </div>
          <ul className="pp-things" aria-label="Shared materials">
            {shown.map((x) => {
              const row = <><span className="pp-thing-ic">{x.icon}</span><span className="pp-thing-t"><b><Marked text={x.title} q={q.trim()} /></b><span className="pp-thing-meta">{[x.what, x.at ? `${who(x)}, ${when(x.at).replace(/^(Today|Yesterday)/, (d) => d.toLowerCase())}` : who(x)].join(' · ')}</span></span></>;
              const more = [...(x.msg ? [{ label: 'Show in the chat', icon: 'message', onClick: () => onMessage(x.msg!) }] : []), ...(x.stop ? [{ label: 'Stop sharing…', icon: 'close', onClick: () => void stop(x) }] : [])];
              return <li key={x.key} className="pp-thing" data-menu-row>{x.to ? <Link to={x.to} className="pp-thing-main">{row}</Link> : <button type="button" className="pp-thing-main" onClick={x.press}>{row}</button>}{more.length > 0 && <MoreButton label={`More for ${x.title}`} items={() => more} />}</li>;
            })}
          </ul>
          {!shown.length && <p className="pp-none" role="status">Nothing here matches “{q.trim()}”.{hasOlder ? ' Look further back, or try another word.' : ' Try another word.'}</p>}
          {older}
        </>
      )}
      {share && <SharedWindow id={share} onClose={() => setShare('')} />}
      {picture && <Larger {...picture} space={space} onClose={() => setPicture(null)} />}
    </div>
  );
}
