import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { EMAIL, PICTURES } from '../../functions/emails/catalogue.js';
import { OWN_KEY, ownDef, type OwnEmail } from '../../functions/emails/own-def.js';
import { cantPublish, MOST_BLOCKS, safeLink, type Block, type BlockType, type EmailDef, type Run, type Template } from '../../functions/emails/render.js';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { PhoneFoot, usePhone } from '../components/phone';
import { SaveState, type SaveStatus } from '../components/SaveState';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { TopBar } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { PField, PHint, PSection } from '../editor/ElementPanel';
import { useSuper } from '../lib/admin';
import { ask, askText } from '../lib/ask';
import { app, db } from '../lib/firebase';
import { ago, NotYours, Sheet, useNote } from '../pages/admin/ui';
import { BlockSettings, kindName, KINDS, whenWords } from './BlockSettings';
import { Preview } from './Preview';
import { chipName } from './chipName';
import { chipNode, setChip, Words, type WordsAt } from './Words';
import '../pages/admin.css';
import './email-editor.css';

// Super Admin → Emails: one email. Its words and blocks are on the left, how it arrives beside them, and the settings of what is
// chosen in the pane on the right. Changes save by themselves as a draft; people get them when they are published. The server
// checks and writes everything (functions/emails/studio.js).

type Saved = { published?: Template | null; draft?: Template | null; publishedAt?: number; publishedBy?: string; rev?: number };
type View = 'write' | 'preview' | 'both';
type Version = { id: string; at: number; by: string; template?: Template; original?: boolean };
const studio = (data: object) => httpsCallable<object, { rev: number; sentTo?: string }>(getFunctions(app, 'us-central1'), 'emailStudio')(data).then((r) => r.data);
const said = (e: unknown, other: string) => (/^functions\/(aborted|invalid-argument|failed-precondition|resource-exhausted|permission-denied|unavailable)$/.test((e as { code?: string }).code ?? '') && !/^(internal|unavailable)$/i.test((e as Error).message) ? (e as Error).message : other);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const newId = () => 'n' + Math.random().toString(36).slice(2, 10);

export default function EmailEditor() {
  const { key = '' } = useParams(), isSuper = useSuper(), of = OWN_KEY.exec(key), id = of?.[1] ?? '';
  // One of the owner's own emails (OwnEmail.tsx): its page is one step up. null: it isn't there.
  const [mine, setMine] = useState<OwnEmail | null | undefined>(undefined), nth = mine ? mine.plan.steps.findIndex((s) => s.id === of?.[2]) : -1, name = !mine || nth < 0 ? '' : mine.plan.steps.length > 1 ? `Email ${nth + 1}` : 'The email';
  useEffect(() => (id && isSuper ? onSnapshot(doc(db, 'ownEmails', id), (s) => setMine((s.data() as OwnEmail) ?? null), () => setFailed(true)) : undefined), [id, isSuper]);
  const def = useMemo(() => (Object.hasOwn(EMAIL, key) ? EMAIL[key] : name ? ownDef(key, name) : null), [key, name]);
  const path = [{ label: 'Super Admin', to: '/admin' }, { label: 'Emails', to: '/admin?tab=emails' }, ...(mine ? [{ label: mine.name, to: `/admin/own-email/${id}` }] : [])];
  const [saved, setSaved] = useState<Saved | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => (def && isSuper ? onSnapshot(doc(db, 'emailTemplates', def.key), (s) => setSaved((s.data() as Saved) ?? {}), () => setFailed(true)) : undefined), [def, isSuper]);
  const bar = (words: string) => <div className="shell"><TopBar title={def?.name ?? 'Email'} path={path} /><p className="placeholder" role="status">{words}</p></div>;
  if (isSuper === false) return <div className="shell"><TopBar /><NotYours title="Super Admin is only for the super admins of ELT Suite" text="You can run your own organisation from Organisation admin, if you’re one of its admins." /></div>;
  if (id && mine === undefined && !failed) return bar('One moment…');
  if (failed) return bar('We couldn’t open this email. Check your connection and open the page again.');
  if (!def) return bar('We couldn’t find this email. Open Emails in Super Admin to see them all.');
  if (!saved || !isSuper) return bar('One moment…');
  return <Editor key={def.key} def={def} saved={saved} path={path} />;
}

function Editor({ def, saved, path }: { def: EmailDef; saved: Saved; path: { label: string; to: string }[] }) {
  const first = saved.draft ?? saved.published ?? def.original;
  const [t, setT] = useState<Template>(first), [sel, setSel] = useState(''), [at, setAt] = useState<WordsAt | null>(null), [example, setExample] = useState(0);
  const [status, setStatus] = useState<SaveStatus>('saved'), [trouble, setTrouble] = useState(''), [stale, setStale] = useState(false), [busy, setBusy] = useState(''), [versions, setVersions] = useState(false);
  const both = useRef<HTMLDivElement>(null), [room, setRoom] = useState(0), [view, setView] = useState<View>('both');
  const [toast, tell] = useNote(), phone = usePhone(), panels = usePanels('ll.emailPane', 1100);
  const undo = useRef<{ past: Template[]; next: Template[]; at: number; of: string }>({ past: [], next: [], at: 0, of: '' });

  // ---- saving: one write at a time, always on top of the version this page has
  const rev = useRef(saved.rev ?? 0), latest = useRef(t), kept = useRef(JSON.stringify(first)), line = useRef<Promise<unknown>>(Promise.resolve()), sending = useRef(0);
  latest.current = t;
  // Both sides only where there is room for two; elsewhere one of them.
  useEffect(() => { const el = both.current; if (!el) return; const r = new ResizeObserver(() => setRoom(el.clientWidth)); r.observe(el); return () => r.disconnect(); }, []);
  const wide = room >= 1160, now: View = view === 'both' && !wide ? 'write' : view;
  const send = useCallback((what: object) => { sending.current++; const go = line.current.then(() => studio({ key: def.key, rev: rev.current, ...what })).then((r) => { rev.current = r.rev; return r; }).finally(() => { sending.current--; }); line.current = go.catch(() => {}); return go; }, [def]);
  const keep = useCallback(async () => {
    const mine = JSON.stringify(latest.current);
    if (mine === kept.current) return true;
    try { await send({ do: 'draft', template: latest.current }); kept.current = mine; setTrouble(''); setStatus(JSON.stringify(latest.current) === mine ? 'saved' : 'pending'); return true; }
    catch (e) { setStale((e as { code?: string }).code === 'functions/aborted'); setTrouble(said(e, 'We couldn’t save your changes. Check your connection. Your work is still here.')); setStatus('problem'); return false; }
  }, [send]);
  useEffect(() => { if (JSON.stringify(t) === kept.current) return; setStatus('pending'); const w = window.setTimeout(() => void keep(), 900); return () => clearTimeout(w); }, [t, keep]);
  const newest = () => { const x = saved.draft ?? saved.published ?? def.original; rev.current = saved.rev ?? 0; kept.current = JSON.stringify(x); setT(x); setSel(''); setAt(null); setStale(false); setTrouble(''); setStatus('saved'); };
  // Somebody else changed it while nothing here was waiting to be saved: this page follows.
  useEffect(() => { if (!sending.current && (saved.rev ?? 0) > rev.current && JSON.stringify(latest.current) === kept.current) newest(); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- changing
  const change = (next: Template, of = '') => {
    const u = undo.current, now = Date.now();
    // Typing in one block is one step back.
    if (!of || u.of !== of || now - u.at > 1500) u.past = [...u.past.slice(-99), latest.current];
    u.next = []; u.at = now; u.of = of; latest.current = next; setT(next);
  };
  const step = (back: boolean) => { const u = undo.current, [from, to] = back ? [u.past, u.next] : [u.next, u.past], x = from.pop(); if (!x) return; to.push(latest.current); u.of = ''; latest.current = x; setT(x); setAt(null); };
  const blocks = t.blocks, i = blocks.findIndex((b) => b.id === sel), b = blocks[i];
  // With nothing chosen, a new block goes after the last one that isn't the small print at the end.
  const foot = blocks.findIndex((y) => y.type === 'footer'), last = (foot < 0 ? blocks.length : foot) - 1;
  const put = (x: Block, of = '') => change({ ...latest.current, blocks: latest.current.blocks.map((y) => (y.id === x.id ? x : y)) }, of);
  const focusOn = (id: string) => window.setTimeout(() => (document.querySelector(`#em-${id} [contenteditable], #em-${id} .em-press`) as HTMLElement | null)?.focus(), 60);
  const add = (type: BlockType, after: number, k?: string) => {
    if (blocks.length >= MOST_BLOCKS) return tell(`An email can have up to ${MOST_BLOCKS} blocks.`);
    const x: Block = { id: newId(), type, ...(type === 'line' ? {} : type === 'part' ? { k } : type === 'picture' ? { src: PICTURES[0].src, alt: PICTURES[0].alt } : type === 'list' ? { items: [{ runs: [] }] } : type === 'button' ? { runs: [], ...(def.links?.length ? { l: def.links[0].k } : { u: '' }) } : { runs: [] }) };
    change({ ...latest.current, blocks: [...blocks.slice(0, after + 1), x, ...blocks.slice(after + 1)] }); setSel(x.id); setAt(null); focusOn(x.id);
  };
  const move = (from: number, to: number) => { if (to < 0 || to >= blocks.length || from === to) return; const l = [...blocks], [x] = l.splice(from, 1); l.splice(to, 0, x); change({ ...latest.current, blocks: l }); setSel(x.id); };
  const take = (n: number) => {
    const next = { ...latest.current, blocks: blocks.filter((_, k) => k !== n) }, why = cantPublish(def, next);
    // What the email can't work without stays.
    if (/can’t work without/.test(why) && why !== cantPublish(def, latest.current)) return tell(why.split(/, and it isn’t|\. Put it/)[0] + '.');
    change(next); setSel(''); setAt(null);
  };
  const addItems = (after: number): MenuItem[] => [...KINDS.map((k) => ({ label: k.name, onClick: () => add(k.k, after) })), ...(def.parts ?? []).filter((p) => !blocks.some((x) => x.k === p.k)).map((p) => ({ label: p.label, onClick: () => add('part', after, p.k) }))];
  const blockMenu = (n: number): MenuItem[] => [
    { label: 'Add a block below…', icon: 'plus', onClick: () => window.setTimeout(() => { const el = document.querySelector<HTMLElement>(`#em-${blocks[n].id} .em-grip`); if (el) openMenuAt(el, addItems(n)); }) },
    ...(n ? [{ label: 'Move up', icon: 'moveUp', onClick: () => move(n, n - 1) }] : []), ...(n < blocks.length - 1 ? [{ label: 'Move down', icon: 'moveDown', onClick: () => move(n, n + 1) }] : []),
    ...(blocks[n].type === 'part' ? [] : [{ label: 'Duplicate', icon: 'duplicate', onClick: () => { const x = { ...structuredClone(blocks[n]), id: newId() }; change({ ...latest.current, blocks: [...blocks.slice(0, n + 1), x, ...blocks.slice(n + 1)] }); setSel(x.id); } }]),
    { label: 'Settings', icon: 'settings', onClick: () => { setSel(blocks[n].id); setAt(null); if (!panels.right) panels.toggleRight(); } },
    { label: 'Delete', icon: 'trash', danger: true, onClick: () => take(n) },
  ];
  const chosen = (id: string) => (x: WordsAt) => { setSel(id); setAt(x); };

  // ---- the row over the words
  const ed = at?.editor, insert = (x: JSONContent) => ed?.chain().focus().insertContent(x).run();
  const chips = (el: HTMLElement) => openMenuAt(el, [...def.chips.map((c) => ({ label: c.label, onClick: () => insert(chipNode(def, 'c:' + c.k)) })), ...(at?.look ? (def.links ?? []).map((l) => ({ label: `${l.label}, written out`, onClick: () => insert(chipNode(def, 'a:' + l.k)) })) : [])]);
  const goes = (el: HTMLElement) => {
    if (!ed) return;
    const on = (x: object) => ed.chain().focus().extendMarkRange('goes').setMark('goes', x).run();
    if (ed.state.selection.empty && !ed.isActive('goes')) return tell('Select the words for the link first.');
    openMenuAt(el, [
      ...(def.links ?? []).map((l) => ({ label: l.label, checked: ed.getAttributes('goes').l === l.k, onClick: () => on({ l: l.k, u: null }) })),
      { label: 'A web address…', onClick: () => void askText('Where does the link go?', ed.getAttributes('goes').u ?? 'https://', { ok: 'Add the link', check: (v) => (safeLink(v.trim()) ? '' : 'Write the whole address, starting with https://.') }).then((v) => v && on({ l: null, u: v.trim() })) },
      ...(ed.isActive('goes') ? [{ label: 'Take the link out', onClick: () => ed.chain().focus().extendMarkRange('goes').unsetMark('goes').run() }] : []),
    ]);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as Element;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && ['z', 'y'].includes(e.key.toLowerCase()) && !el.closest?.('input, textarea, [role=dialog]')) { e.preventDefault(); step(e.key.toLowerCase() === 'z' && !e.shiftKey); }
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && el.closest?.('.em-block') && i >= 0) { e.preventDefault(); move(i, i + (e.key === 'ArrowUp' ? -1 : 1)); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // ---- sending
  const why = cantPublish(def, t), changed = !same(t, saved.published ?? (def.own ? null : def.original));
  const publish = async () => {
    if (!(await ask(def.own ? 'Publish these words? This email goes out with them from now on. Publishing doesn’t send it: you start it on its own page.' : `Publish “${def.name}”? From now on this email goes out with these words. You can bring back an earlier version at any time.`, { ok: 'Publish' }))) return;
    setBusy('publish');
    try { const mine = latest.current; await send({ do: 'publish', template: mine }); kept.current = JSON.stringify(mine); setStatus('saved'); setTrouble(''); tell(def.own ? 'Published. Start the email on its own page.' : 'Published. This is the email people get from now on.'); }
    catch (e) { setStale((e as { code?: string }).code === 'functions/aborted'); tell(said(e, 'We couldn’t publish the email. Check your connection and try again. Your changes are still here.')); } finally { setBusy(''); }
  };
  const test = async () => {
    if (why) return tell(why);
    setBusy('test');
    try { const r = await studio({ do: 'test', key: def.key, template: latest.current, example }); tell(`Sent to ${r.sentTo}, with the details of the example.`); } catch (e) { tell(said(e, 'We couldn’t send the test. Check your connection and try again.')); } finally { setBusy(''); }
  };
  const original = async () => {
    if (!(await ask(`Go back to the original words of “${def.name}”? Your version stops being sent, and changes you haven’t published go. Versions you published stay in Earlier versions.`, { ok: 'Go back to the original' }))) return;
    try { await send({ do: 'original' }); undo.current = { past: [], next: [], at: 0, of: '' }; kept.current = JSON.stringify(def.original); latest.current = def.original; setT(def.original); setSel(''); setAt(null); setStatus('saved'); setTrouble(''); tell('The original words are sent again.'); }
    catch (e) { tell(said(e, 'We couldn’t change that. Check your connection and try again.')); }
  };
  const more = (el: HTMLElement) => openMenuAt(el, [
    ...(phone ? [{ label: 'Send me a test', icon: 'mail', onClick: () => void test() }] : []),
    { label: 'Earlier versions…', icon: 'history', onClick: () => setVersions(true) },
    ...(!def.own && (saved.published || changed) ? [{ label: 'Go back to the original words…', icon: 'sync', onClick: () => void original() }] : []),
  ]);

  // ---- the page
  const [over, setOver] = useState(-1), dragging = useRef(-1);
  const line1 = (k: 'subject' | 'preview', label: string, placeholder: string) => (
    <div className={'em-line' + (sel === k ? ' on' : '')}><span aria-hidden="true">{label}</span><Words def={def} runs={t[k]} label={label} placeholder={placeholder} onRuns={(r) => change({ ...latest.current, [k]: r }, k)} onAt={chosen(k)} onEnter={() => {}} /></div>
  );
  const inside = (x: Block, n: number) => {
    const name = kindName(def, x);
    if (x.type === 'line') return <button type="button" className="em-press em-hr" aria-label="Line" onFocus={() => { setSel(x.id); setAt(null); }} />;
    if (x.type === 'part') return <button type="button" className="em-press em-part" onFocus={() => { setSel(x.id); setAt(null); }}><b>{name}</b><span>{def.parts?.find((p) => p.k === x.k)?.about}</span></button>;
    if (x.type === 'picture') return <button type="button" className="em-press em-pic" onFocus={() => { setSel(x.id); setAt(null); }} aria-label={`Picture: ${x.alt || 'no description'}`}>{safeLink(x.src) ? <img src={x.src!.replace('https://eltsuite.com/email/', '/email/')} alt="" /> : <span>Choose a picture in the settings.</span>}</button>;
    if (x.type === 'list') return <ol className="em-ul">{(x.items ?? []).map((it, k) => {
      const items = x.items!, set = (l: { runs: Run[] }[], of = '') => put({ ...x, items: l }, of);
      return <li key={`${items.length}-${k}`}><Words def={def} runs={it.runs} look label={`Point ${k + 1}`} placeholder="Write a point" id={`em-${x.id}-${k}`} onRuns={(r) => set(items.map((y, m) => (m === k ? { runs: r } : y)), `${x.id}-${k}`)} onAt={chosen(x.id)}
        onEnter={() => { set([...items.slice(0, k + 1), { runs: [] }, ...items.slice(k + 1)]); focusOn(`${x.id}-${k + 1}`); }} onEmptied={() => { if (items.length > 1) { set(items.filter((_, m) => m !== k)); focusOn(`${x.id}-${Math.max(0, k - 1)}`); } else take(n); }} /></li>;
    })}</ol>;
    const look = ['text', 'small', 'panel', 'footer'].includes(x.type);
    return <Words def={def} runs={x.runs ?? []} look={look} label={name} placeholder={x.type === 'button' ? 'Words on the button' : `${name}. Type @ for a name or a link`} onRuns={(r) => put({ ...latest.current.blocks.find((y) => y.id === x.id)!, runs: r }, x.id)} onAt={chosen(x.id)} onEnter={() => add('text', n)} onEmptied={() => take(n)} />;
  };
  const drop = (n: number) => ({ onDragOver: (e: DragEvent) => { if (dragging.current < 0) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOver(e.clientY > r.top + r.height / 2 ? n + 1 : n); }, onDrop: (e: DragEvent) => { e.preventDefault(); const from = dragging.current; if (from >= 0 && over >= 0) move(from, over > from ? over - 1 : over); dragging.current = -1; setOver(-1); } });
  const writing = (
    <div className="em-write">
      <div className="em-tools" role="toolbar" aria-label="Write" onMouseDown={(e) => { if (!(e.target as Element).closest('[data-focus]')) e.preventDefault(); }}>
        <button type="button" className="btn small-btn" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, addItems(i < 0 ? last : i))}><UiIcon name="plus" size={16} /> Add a block</button>
        <button type="button" className="btn small-btn" aria-haspopup="menu" disabled={!ed} onClick={(e) => chips(e.currentTarget)}>@ Add a name or a link</button>
        <span className="em-gap" />
        {([['bold', 'Bold', 'toggleBold'], ['italic', 'Italic', 'toggleItalic']] as const).map(([k, name, run]) => <button key={k} type="button" className={'icon-btn' + (at?.look && ed?.isActive(k) ? ' on' : '')} aria-label={name} data-tip={name} aria-pressed={!!(at?.look && ed?.isActive(k))} disabled={!at?.look} onClick={() => ed!.chain().focus()[run]().run()}><UiIcon name={k} size={16} /></button>)}
        <button type="button" className="icon-btn" aria-label="Link" data-tip="Link" aria-haspopup="menu" disabled={!at?.look} onClick={(e) => goes(e.currentTarget)}><UiIcon name="link" size={16} /></button>
        <span className="em-gap" />
        <button type="button" className="icon-btn" aria-label="Undo" data-tip="Undo" disabled={!undo.current.past.length} onClick={() => step(true)}><UiIcon name="videoUndo" size={16} /></button>
        <button type="button" className="icon-btn" aria-label="Redo" data-tip="Redo" disabled={!undo.current.next.length} onClick={() => step(false)}><UiIcon name="videoRedo" size={16} /></button>
      </div>
      <div className="em-paper">
        <div className="em-head">{line1('subject', 'Subject', 'The subject')}{line1('preview', 'After the subject', 'A short line people see in their inbox')}</div>
        <div className="em-blocks">{blocks.map((x, n) => (
          <div key={x.id} id={'em-' + x.id} className={`em-block em-k-${x.type}` + (sel === x.id ? ' on' : '') + (over === n ? ' drop-above' : over === n + 1 && n === blocks.length - 1 ? ' drop-below' : '')} data-menu-row="" {...drop(n)}>
            <button type="button" className="em-grip" draggable aria-label={`${kindName(def, x)}: move, copy or delete`} aria-haspopup="menu" onClick={(e) => { setSel(x.id); openMenuAt(e.currentTarget, blockMenu(n)); }} onDragStart={(e) => { dragging.current = n; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); }} onDragEnd={() => { dragging.current = -1; setOver(-1); }}><svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true" fill="currentColor">{[3, 8, 13].flatMap((y) => [2, 8].map((w) => <circle key={`${w}${y}`} cx={w} cy={y} r="1.4" />))}</svg></button>
            <div className="em-in">
              {x.when && <button type="button" className="em-if" onClick={() => { setSel(x.id); setAt(null); if (!panels.right) panels.toggleRight(); }}>Only if {whenWords(def, x.when)}</button>}
              {inside(x, n)}
            </div>
          </div>
        ))}</div>
      </div>
    </div>
  );
  const preview = <Preview def={def} t={t} example={example} onExample={setExample} chosen={sel} onBlock={(id) => { setSel(id); setAt(null); if (now === 'preview') setView('write'); window.setTimeout(() => document.getElementById('em-' + id)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); }} />;
  const chip = at?.chip, need = def.must.map((m) => chipName(def, m.l ? { a: m.l } : m.k ? {} : { c: m.c ?? m.s })).map((x, n) => (def.must[n].k ? def.parts?.find((p) => p.k === def.must[n].k)?.label ?? x : x));
  const publishButton = <button type="button" className="btn primary" disabled={!!busy || !changed || !!why} onClick={() => void publish()}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</button>;
  const pane = (
    <div className="el-panel">
      {chip && <PSection title={chipName(def, chip.a ? { a: chip.a } : { c: chip.c })}>
        {chip.a ? <PHint>The whole address of the link, for people whose button doesn’t work.</PHint> : <><PField key={'e' + chip.pos} label="Words when this is empty" value={chip.e} placeholder="Nothing" set={(e) => { setChip(chip, { e }); setAt({ ...at!, chip: { ...chip, e } }); }} /><PField key={'p' + chip.pos} label="Words just before it" value={chip.p} placeholder="Nothing" set={(p) => { setChip(chip, { p }); setAt({ ...at!, chip: { ...chip, p } }); }} /><PHint>These words show only when the chip isn’t empty: “at” before an organisation, for example.</PHint><PHint>{`In the example, this chip is “${def.examples[example]?.values[chip.c] || 'empty'}”.`}</PHint></>}
      </PSection>}
      {b ? <BlockSettings key={b.id} def={def} b={b} put={(x) => put(x, 'set-' + x.id)} /> : !chip && <>
        <PSection title="This email"><PHint>{def.about}</PHint>{def.ends && <PHint>{def.ends}</PHint>}</PSection>
        <PSection title="Always in the email"><PHint>{`This email can’t work without: ${need.join(', ')}.`}</PHint></PSection>
        <PSection title="What is sent now"><PHint>{saved.published ? `Your version, published ${ago(saved.publishedAt)}${saved.publishedBy ? ` by ${saved.publishedBy}` : ''}.` : def.own ? 'Nothing: these words aren’t published yet.' : 'The original words.'}</PHint></PSection>
      </>}
    </div>
  );
  return (
    <div className="em-page side-pane-shell">
      <TopBar file heading short={phone} title={def.name} path={path}
        end={<span className="em-acts">
          {!phone && <span className="em-state">{changed ? (def.own && !saved.published ? 'Not published' : 'Changes not published') : saved.published ? 'Published' : 'Original words'}</span>}
          <button type="button" className="btn em-more" aria-label="More" aria-haspopup="menu" onClick={(e) => more(e.currentTarget)}><UiIcon name="more" size={18} /></button>
          {!phone && <button type="button" className="btn" disabled={!!busy} onClick={() => void test()}>{busy === 'test' ? 'Sending…' : 'Send me a test'}</button>}
          {!phone && publishButton}
        </span>}>
        {!phone && <span className="seg em-view" role="group" aria-label="Show">{([['write', 'Write'], ['preview', 'Preview'], ...(wide ? [['both', 'Both']] : [])] as [View, string][]).map(([v, n]) => <button key={v} type="button" aria-pressed={now === v} className={now === v ? 'on' : ''} onClick={() => setView(v)}>{n}</button>)}</span>}
      </TopBar>
      <SidePaneLayout panels={panels} label="Email settings" sheet="58dvh" pane={pane}>
        <SaveState status={status} className="em-trouble">{trouble}{stale ? <button type="button" className="btn small-btn" onClick={newest}>See the newest version</button> : <button type="button" className="btn small-btn" onClick={() => void keep()}>Try again</button>}</SaveState>
        {why && changed && <p className="em-why" role="status">{why}</p>}
        <div ref={both} className={'em-both' + (now === 'both' ? ' is-wide' : '')}>{now !== 'preview' && writing}{now !== 'write' && preview}</div>
      </SidePaneLayout>
      {phone && <PhoneFoot label="Email">
        <button type="button" className="btn" onClick={panels.toggleRight}><UiIcon name="settings" size={20} /> Settings</button>
        <button type="button" className="btn" onClick={() => setView(now === 'preview' ? 'write' : 'preview')}><UiIcon name={now === 'preview' ? 'pen' : 'eye'} size={20} /> {now === 'preview' ? 'Write' : 'Preview'}</button>
        {publishButton}
      </PhoneFoot>}
      {versions && <Versions def={def} onClose={() => setVersions(false)} onUse={(x) => { change(x); setSel(''); setAt(null); setVersions(false); tell('This version is back in the editor. Publish it to send it.'); }} />}
      {toast}
    </div>
  );
}

function Versions({ def, onUse, onClose }: { def: EmailDef; onUse: (t: Template) => void; onClose: () => void }) {
  const [list, setList] = useState<Version[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => onSnapshot(query(collection(db, 'emailTemplates', def.key, 'versions'), orderBy('at', 'desc')), (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Version)), () => setFailed(true)), [def]);
  const day = (n: number) => new Date(n).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Sheet title="Earlier versions" onClose={onClose}>
      {failed ? <p className="error" role="alert">We couldn’t open the earlier versions. Check your connection and try again.</p> : !list ? <p role="status">One moment…</p> : (
        <ul className="em-versions">
          {list.map((v) => <li key={v.id}><span><b>{day(v.at)}</b><span>{v.original ? 'Back to the original words' : 'Published'}{v.by ? ` by ${v.by}` : ''}</span></span>{v.template && <button type="button" className="btn small-btn" onClick={() => onUse(v.template!)}>Bring back</button>}</li>)}
          {!def.own && <li><span><b>The original words</b><span>Every email starts with these.</span></span><button type="button" className="btn small-btn" onClick={() => onUse(def.original)}>Bring back</button></li>}
          {def.own && !list.length && <li>No earlier versions yet. Each time you publish, that version is kept here.</li>}
        </ul>
      )}
    </Sheet>
  );
}
