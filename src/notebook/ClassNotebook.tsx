import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { createPortal } from 'react-dom';
import { SettingsPane } from '../components/SettingsPane';
import { Bin } from './Bin';
import type { MediaTab } from '../media/MediaDialog';
import { useMaker } from '../media/make/maker';
import { Find } from './Find';
import type { PrintScope } from './PrintNotebook';
import { PageSettings } from './PageSettings';
import { DefinitionPop } from '../editor/Definition';
import { LinkPop } from '../editor/LessonLink';
import { PictureDialog } from '../editor/Picture';
import { EditorClassContext } from '../editor/context';
import { useCollabSaveStatus } from '../collab/session';
import { Loader } from '../components/Loader';
import { useCloseGuard } from '../components/SaveState';
import { openMenu, openMenuAt, usePagePrint, type MenuItem } from '../components/ContextMenu';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { ask, askText, tell } from '../lib/ask';
import { keyLabel } from '../lib/keys';
import { pressed, useShortcutPlace } from '../lib/shortcuts';
import { theme } from '../lib/themes';
import type { RtdbProvider } from '../collab/provider';
import { COLOURS, DEEPEST, addPage, addSection, colourOf, deletePage, deleteSection, firstPage, lessonSection, ownPage, matchLessons, movePage, renamePage, restorePage, setPage, setPageLevel, setSection, tabsOf, useNotebookAccess, useTree, withSubpages, type Lesson, type Me, type Page, type Tab } from './data';
import { usePageDoc, usePeople, type Person } from './pageDoc';
import { PageCanvas, type CanvasHandle } from './PageCanvas';
import { NotebookBar, type BarTab } from './Toolbar';
import { PhoneNotebook } from './PhoneNotebook';
import { usePhone } from '../components/phone';
import { onPhone } from '../lib/useMedia';
import { mayCarry, useBackCloses } from '../lib/touch';
import { carryRow } from '../components/phone/carryRow';
import { flushSync } from 'react-dom';
import type { Tool } from './tools';
import './notebook.css';

const MediaDialog = lazy(() => import('../media/MediaDialog').then((m) => ({ default: m.MediaDialog })));
const History = lazy(() => import('./History').then((m) => ({ default: m.History })));
const PrintNotebook = lazy(() => import('./PrintNotebook').then((m) => ({ default: m.PrintNotebook })));

export type Place = { sid: string; pid: string | null };
const fail = (e: unknown) => { console.error('notebook', e); void tell('Something went wrong. Check your connection and try again.'); };

/** A class's notebook: sections down the left, the pages of the one that is open, and the page itself. */
export function ClassNotebook({ classId, me, lessons, away, lessonsReady = true, archived, start, only, sees, follow, onPlace, onBack, pane, onPane, onReading }: {
  classId: string; me: Me; lessons: Lesson[]; /** For a learner: lessons they can't see now, whose sections they don't see either. */ away?: string[]; lessonsReady?: boolean; archived?: boolean; start?: { sid?: string | null; pid?: string | null; /** Changes when an address opens this page again. */ at?: string }; onPlace?: (p: Place) => void;
  /** In a lesson: that lesson's section alone. */ only?: boolean; /** Who can see a page that is shown, for the teacher. */ sees?: string; /** The page the teacher is on, while the class follows them. */ follow?: string | null; /** Back to the task. */ onBack?: () => void;
  /** For a learner's own page: on a phone an open page has the whole screen. Says when it does. */ onReading?: (on: boolean) => void;
  /** The lesson's own pane holds the page's settings: where (null while it is closed), and how it opens. */ pane?: HTMLElement | null; onPane?: () => void;
}) {
  const access = useNotebookAccess(classId, me.uid);
  const teacher = me.teacher && access.role !== 'learner';
  const writes = !!access.role && access.role !== 'viewer' && !archived && !access.archived;
  const all = useTree(classId, teacher, !!access.role);
  // A page already open, or the last one they had here, goes with its lesson's section.
  const tree = useMemo(() => (away?.length ? { ...all, pages: all.pages.filter((p) => !away.some((i) => lessonSection(i) === p.sid)) } : all), [all, away]);
  const ready = tree.loaded && lessonsReady;
  const tabs = useMemo(() => tabsOf(tree, lessons, teacher).filter((t) => (!only || t.id === start?.sid) && !away?.includes(t.itemId ?? t.doc?.itemId ?? '')), [tree, lessons, away, teacher, only, start?.sid]);
  const [place, setPlace] = useState<Place>({ sid: start?.sid ?? '', pid: start?.pid ?? null });
  const [panel, setPanel] = useState<'' | 'sections' | 'pages'>(() => (onPhone() && !onReading && !only && !start?.pid ? 'pages' : '')); // the sliding lists, where there is no room for both beside the page
  const root = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const o = new ResizeObserver(() => setWide(el.clientWidth >= (only ? 680 : 900)));
    o.observe(el);
    return () => o.disconnect();
  }, [only]);

  // A page opened from Search while the notebook is here already.
  const asked = useRef(start?.at);
  useEffect(() => {
    if (only || start?.at === asked.current) return;
    asked.current = start?.at;
    if (start?.sid) { setBin(false); setPlace({ sid: start.sid, pid: start.pid ?? null }); }
  }, [only, start?.at, start?.sid, start?.pid]);

  // Where this opens: the page asked for, else the last page here, else the first section with a page.
  const lastKey = `ll.nbLast:${classId}`;
  useEffect(() => {
    if (!ready || !tabs.length) return;
    if (follow) {
      const p = tree.pages.find((x) => x.id === follow);
      if (p && p.id !== place.pid) setPlace({ sid: p.sid, pid: p.id });
      return;
    }
    const page = place.pid ? tree.pages.find((p) => p.id === place.pid) : undefined;
    if (page && page.sid === place.sid) return;
    if (page) return setPlace({ sid: page.sid, pid: page.id });
    let sid = tabs.some((t) => t.id === place.sid) ? place.sid : '';
    if (!sid) {
      let was: Partial<Place> = {};
      try { was = JSON.parse(localStorage.getItem(lastKey) ?? '{}') as Partial<Place>; } catch { /* no last place */ }
      const p = tree.pages.find((x) => x.id === was.pid);
      if (p) return setPlace({ sid: p.sid, pid: p.id });
      sid = (tabs.find((t) => t.id === was.sid) ?? tabs.find((t) => tree.pages.some((x) => x.sid === t.id)) ?? tabs[0]).id;
    }
    // In a lesson: the page they had open there last.
    let last: Partial<Place> = {};
    if (only) try { last = JSON.parse(localStorage.getItem(lastKey) ?? '{}') as Partial<Place>; } catch { /* no last place */ }
    const first = tree.pages.find((p) => p.sid === sid && p.id === last.pid) ?? tree.pages.find((p) => p.sid === sid);
    if ((first?.id ?? null) !== place.pid || sid !== place.sid) setPlace({ sid, pid: first?.id ?? null });
  }, [ready, tabs, tree.pages, place, lastKey, follow, only]);
  useEffect(() => { if (place.sid && ready) { onPlace?.(place); try { localStorage.setItem(lastKey, JSON.stringify(place)); } catch { /* fine */ } } }, [place, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const tab = tabs.find((t) => t.id === place.sid);
  const list = useMemo(() => tree.pages.filter((p) => p.sid === place.sid), [tree.pages, place.sid]);
  const meta = list.find((p) => p.id === place.pid);

  // A lesson's section has its first page as soon as someone who can write opens it.
  const making = useRef('');
  const openTab = useCallback((t: Tab) => {
    setBin(false);
    const first = tree.pages.find((p) => p.sid === t.id);
    setPlace({ sid: t.id, pid: first?.id ?? null });
    setPanel((p) => (p ? 'pages' : ''));
  }, [tree.pages]);
  useEffect(() => {
    if (!ready || !writes || !tab || tab.doc || list.length || making.current === tab.id) return;
    making.current = tab.id;
    addPage(classId, me, tab, tree.pages, { id: firstPage(tab.id), title: 'Class notes' }).then((pid) => setPlace((p) => (p.sid === tab.id ? { sid: tab.id, pid } : p)), (e) => { console.error('notebook', e); });
  }, [ready, writes, tab, list.length, classId, me, tree.pages]);
  // A lesson renamed, hidden or shown since: its section follows.
  const matching = useRef(false);
  useEffect(() => {
    if (!ready || only || !teacher || !writes || matching.current) return;
    matching.current = true;
    void matchLessons(classId, me, tabs, tree).catch((e) => console.error('notebook', e)).finally(() => { matching.current = false; });
  }, [ready, only, teacher, writes, tabs, tree, classId, me]);

  const mayWrite = writes && !!meta && (teacher || !meta.locked);
  // On a phone: the lists, or the page, which is read until they press Write.
  // Except on a learner's own page, which has nothing else, an open page covers what it is in (`full`). While the
  // teacher moves the class it stays in the lesson, under its bar.
  const phone = usePhone(), full = !onReading && !(only && !onBack), [writing, setWriting] = useState(false), [came, setCame] = useState(false);
  const reading = phone && !panel, says = useRef(onReading);
  says.current = onReading;
  useLayoutEffect(() => { says.current?.(reading); }, [reading]);
  useEffect(() => () => says.current?.(false), []);
  const stopWriting = () => { (document.activeElement as HTMLElement | null)?.blur(); setTool({ k: 'type' }); setWriting(false); };
  // In a class, its pages come first; in a lesson, Back goes to the task.
  useBackCloses(phone && !!onBack, () => onBack?.());
  useBackCloses(reading && (came || (full && !only)), () => { setPanel('pages'); setCame(false); });
  useBackCloses(reading && writing, stopWriting);
  const page = usePageDoc(classId, meta ? meta.id : null, useSteady(me, teacher), mayWrite);
  const people = usePeople(page);

  // ------------------------------------------------------------------ the bar's tools
  const [tool, setTool] = useState<Tool>({ k: 'type' });
  const [bar, setBar] = useState<BarTab>('home');
  const [zoom, setZoom] = useState(1);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [settings, setSettings] = useState(false);
  const [bin, setBin] = useState(false);
  const [find, setFind] = useState(false);
  const [print, setPrint] = useState<PrintScope | null>(null);
  usePagePrint(() => setPrint('page'));
  const [history, setHistory] = useState(false);
  const [picture, setPicture] = useState(false);
  const [sound, setSound] = useState<{ from: MediaTab; file?: File } | null>(null), fileInput = useRef<HTMLInputElement>(null);
  const make = useMaker({ classId, into: 'page', onPick: (p) => canvas.current?.addSound(p) });
  const [link, setLink] = useState(false);
  const [define, setDefine] = useState(false);
  const [uploading, setUploading] = useState(0);
  const canvas = useRef<CanvasHandle>(null);
  useEffect(() => { setTool({ k: 'type' }); setEditor(null); setWriting(false); }, [place.pid]);
  const onUploading = useCallback((d: 1 | -1) => setUploading((n) => n + d), []);
  useCloseGuard(uploading > 0);
  const onLink = useCallback(() => setLink(true), []);

  // ------------------------------------------------------------------ sections and pages
  const newPage = async (o: { after?: string; level?: number } = {}) => {
    if (!tab) return;
    try { const pid = await addPage(classId, me, tab, tree.pages, o); setPlace({ sid: tab.id, pid }); if (panel) setCame(true); setPanel(''); } catch (e) { fail(e); }
  };
  const newSection = async () => {
    const title = (await askText('Name the section', '', { ok: 'Make section' }))?.trim();
    if (!title) return;
    try { const sid = await addSection(classId, me, title, tree.sections, tabs.length); setPlace({ sid, pid: null }); if (panel) setPanel('pages'); } catch (e) { fail(e); }
  };
  const sectionMenu = (t: Tab): MenuItem[] => [
    ...(t.itemId && t.doc?.itemId !== undefined && lessons.some((l) => l.id === t.itemId) ? [] : [{ label: 'Rename', icon: 'rename', onClick: async () => { const title = (await askText('Name the section', t.title, { ok: 'Save' }))?.trim(); if (title) await setSection(classId, me, t, { title }, tree.pages).catch(fail); } }] as MenuItem[]),
    { label: 'Colour', icon: 'design', onClick: () => window.setTimeout(() => openMenuAt(root.current!.querySelector(`[data-section="${t.id}"]`)!, COLOURS.map((c, i) => ({ label: c.name, drawn: <i className="cnb-swatch" style={{ background: c.c }} />, checked: colourOf(t.colour) === c.c, onClick: () => void setSection(classId, me, t, { colour: i }, tree.pages).catch(fail) }))), 0) },
    t.lessonHidden ? { label: 'Hidden with its lesson', icon: 'hide', disabled: true, onClick: () => {} }
      : { label: t.hidden ? 'Show to learners' : 'Hide from learners', icon: t.hidden ? 'eye' : 'hide', onClick: () => void setSection(classId, me, t, { hidden: !t.hidden }, tree.pages).catch(fail) },
    { label: 'Print or make a PDF…', icon: 'print', onClick: () => { openTab(t); setPrint('section'); } },
    ...(t.doc && !lessons.some((l) => l.id === t.itemId) ? ['sep' as const, { label: 'Delete section', icon: 'trash', danger: true, onClick: async () => {
      const n = tree.pages.filter((p) => p.sid === t.id).length;
      if (await ask(`Delete “${t.title}”? ${n ? `Its ${n === 1 ? 'page goes' : `${n} pages go`} to the notebook’s bin for 30 days.` : 'It has no pages.'}`, { ok: 'Delete section', danger: true })) await deleteSection(classId, me, t, tree.pages).catch(fail);
    } }] : []),
  ];
  const [gone, setGone] = useState<Page[] | null>(null);
  const removePage = async (p: Page) => {
    const all = withSubpages(list, p.id).filter((x) => ownPage(x, { ...me, teacher }));
    try { for (const x of all) await deletePage(classId, { ...me, teacher }, x); setGone(all); } catch (e) { fail(e); }
  };
  useEffect(() => { if (!gone) return; const t = window.setTimeout(() => setGone(null), 8000); return () => window.clearTimeout(t); }, [gone]);
  const pageMenu = (p: Page): MenuItem[] => {
    const i = list.indexOf(p), above = list[i - 1], own = ownPage(p, { ...me, teacher }), next = list.slice(i + 1).find((x) => x.level <= p.level), prev = [...list.slice(0, i)].reverse().find((x) => x.level <= p.level);
    const after = next && list.slice(list.indexOf(next) + 1).find((x) => x.level <= next.level);
    return [
      ...(own ? [{ label: 'Rename', icon: 'rename', onClick: async () => { const t = await askText('Name the page', p.title, { ok: 'Save' }); if (t != null) await renamePage(classId, p.id, t.trim()).catch(fail); } }] as MenuItem[] : []),
      { label: 'New page below', icon: 'plus', onClick: () => void newPage({ after: withSubpages(list, p.id).at(-1)!.id, level: Math.min(DEEPEST, p.level + 1) }) },
      ...(teacher ? [
        'sep' as const,
        { label: 'Make it a sub-page', icon: 'next', disabled: !above || p.level > above.level || p.level >= DEEPEST, onClick: () => void setPageLevel(classId, p.id, p.level + 1).catch(fail) },
        { label: 'Move up a level', icon: 'prev', disabled: !p.level, onClick: () => void setPageLevel(classId, p.id, p.level - 1).catch(fail) },
        { label: 'Move up', icon: 'moveUp', disabled: !prev, onClick: () => prev && void movePage(classId, list, p.id, prev.id).catch(fail) },
        { label: 'Move down', icon: 'moveDown', disabled: !next, onClick: () => next && void movePage(classId, list, p.id, after?.id ?? null).catch(fail) },
        'sep' as const,
        { label: p.locked ? 'Let learners write' : 'Learners can only read', icon: p.locked ? 'unlock' : 'lock', onClick: () => void setPage(classId, p, { locked: !p.locked }, !tab?.hidden).catch(fail) },
        { label: p.hidden ? 'Show to learners' : 'Hide from learners', icon: p.hidden ? 'eye' : 'hide', onClick: () => void setPage(classId, p, { hidden: !p.hidden }, !tab?.hidden).catch(fail) },
      ] : []),
      'sep',
      { label: 'Print or make a PDF…', icon: 'print', onClick: () => { setPlace({ sid: p.sid, pid: p.id }); setPrint('page'); } },
      ...(teacher ? [{ label: 'Version history…', icon: 'history', onClick: () => { setPlace({ sid: p.sid, pid: p.id }); setHistory(true); } }] as MenuItem[] : []),
      ...(own ? ['sep' as const, { label: 'Delete page', icon: 'trash', danger: true, onClick: () => void removePage(p) }] : []),
    ];
  };

  useShortcutPlace(['notebook', 'writing'], true);
  const finds = useRef(false);
  finds.current = !!find;
  // Ctrl+P prints the notebook, not the screen it is on, and Ctrl+F finds in all of it.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const print = pressed(e, 'print');
      if (!(print || pressed(e, 'find')) || document.querySelector('[role=dialog]')) return;
      // Find again while our box is open: the browser's own.
      if (!print && finds.current) return;
      e.preventDefault(); e.stopPropagation();
      if (print) setPrint('page');
      else { setBin(false); setFind(true); root.current?.querySelector<HTMLInputElement>('.cnb-find input')?.select(); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  // Ctrl+Z is the page's own, wherever the cursor is in it.
  const keys = (e: React.KeyboardEvent) => {
    const back = pressed(e.nativeEvent, 'undo');
    if (!page || !(back || pressed(e.nativeEvent, 'redo')) || (e.target as Element).closest('input, textarea, [role=dialog]')) return;
    e.preventDefault(); e.stopPropagation();
    if (mayWrite) { if (back) page.undo.undo(); else page.undo.redo(); }
  };

  // The sliding lists take the focus while they are open, and give it back.
  const slide = useRef<HTMLDivElement>(null), wasPanel = useRef(panel);
  useEffect(() => {
    if (panel) (slide.current?.querySelector<HTMLElement>('[aria-current]') ?? slide.current?.querySelector('button'))?.focus({ preventScroll: true });
    else if (wasPanel.current && !document.activeElement?.closest('.cnb-main')) root.current?.querySelector<HTMLElement>('.cnb-where')?.focus({ preventScroll: true });
    wasPanel.current = panel;
  }, [panel]);
  // Over the page on a small screen, the settings do the same.
  const paneBox = useRef<HTMLDivElement>(null), over = settings && !wide && !onPane, wasOver = useRef(false);
  useEffect(() => {
    if (over) paneBox.current?.querySelector<HTMLElement>('button, [tabindex="0"]')?.focus({ preventScroll: true });
    else if (wasOver.current && (!document.activeElement || document.activeElement === document.body)) root.current?.querySelector<HTMLElement>('.cnb-settings-btn')?.focus({ preventScroll: true });
    wasOver.current = over;
  }, [over]);
  const pageSettings = page && meta && mayWrite && !bin ? <PageSettings page={page} meta={meta} teacher={teacher} sectionHidden={!!tab?.hidden} onSet={(patch) => void setPage(classId, meta, patch, !tab?.hidden).catch(fail)} onHistory={() => setHistory(true)} /> : null;

  const accent = tab ? colourOf(tab.colour) : theme().accent;
  if (access.failed) return <div className="cnb cnb-empty" role="alert"><p>We couldn’t open the notebook. Check your connection, and we’ll try again in a moment.</p></div>;
  const toBin = teacher && <button type="button" className={'cnb-add cnb-to-bin' + (bin ? ' on' : '')} aria-current={bin ? 'page' : undefined} onClick={() => { setBin(true); setPanel(''); setGone(null); }}><UiIcon name="trash" size={16} /> Bin</button>;
  // In a lesson, the bin has what was deleted from its own section.
  const binTree = only ? { ...tree, bin: { sections: [], pages: tree.bin.pages.filter((p) => p.sid === start?.sid) } } : tree;
  const sectionList = (
    <nav className="cnb-sections" aria-label="Sections">
      <ul>
        {tabs.map((t) => (
          <li key={t.id} style={{ ['--c' as string]: colourOf(t.colour) }}>
            <button type="button" data-section={t.id} className={'cnb-section' + (t.id === place.sid && !bin ? ' on' : '')} aria-current={t.id === place.sid && !bin ? 'true' : undefined} onClick={() => openTab(t)} onContextMenu={(e) => writes && teacher && openMenu(e, sectionMenu(t))}>
              <span className="cnb-section-name">{t.title}</span>
              {teacher && t.hidden && <span className="cnb-flag" data-tip={t.lessonHidden ? 'Learners can’t see this lesson yet' : 'Hidden from learners'}><UiIcon name="hide" size={14} /><span className="sr-only">Hidden from learners</span></span>}
            </button>
            {teacher && writes && <button type="button" className="cnb-more" aria-label={`${t.title}: more`} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, sectionMenu(t))}><UiIcon name="more" size={16} /></button>}
          </li>
        ))}
      </ul>
      {teacher && writes && <button type="button" className="cnb-add" onClick={() => void newSection()}><UiIcon name="plus" size={16} /> Add a section</button>}
      {toBin}
    </nav>
  );
  const pageList = (
    <PageList foot={only && !follow ? toBin : null} list={list} place={place} teacher={teacher && writes} title={tab?.title ?? ''} onBack={phone && only ? onBack : wide || only ? undefined : () => setPanel('sections')} backTo={phone && only ? 'Back to the task' : undefined}
      onOpen={(p) => { setBin(false); setPlace({ sid: p.sid, pid: p.id }); setPanel(''); setCame(true); }} locked={!!follow} onAdd={writes && tab && !follow ? () => void newPage() : undefined}
      menu={writes ? pageMenu : undefined} onMove={(id, before) => void movePage(classId, list, id, before).catch(fail)} />
  );
  return (
    <EditorClassContext.Provider value={{ classId, classmates: [] }}>
      <div ref={root} data-own-keys="" className={'cnb' + (wide ? ' is-wide' : ' is-narrow') + (panel ? ' has-panel' : '') + (phone ? ' is-phone' : '') + (phone && !onReading ? ' is-host' : '') + (reading && full ? ' is-full' : '')} style={{ ['--c' as string]: accent } as CSSProperties} onKeyDownCapture={keys}>
        {reading && <PhoneNotebook page={page} editor={editor} tool={tool} setTool={setTool} title={meta?.title || (meta ? 'Untitled page' : tab?.title ?? 'Notebook')} onBack={!only || came ? () => { setPanel('pages'); setCame(false); } : onBack} backTo={!only || came ? 'the list of pages' : 'the task'} small={only ? 'Notebook' : tab?.title} find={find} onFind={() => setFind(!find)}
          may={mayWrite} writing={writing} onWrite={() => { flushSync(() => { setFind(false); setTool({ k: 'type' }); setWriting(true); }); canvas.current?.write(); }} onDone={stopWriting} items={meta && writes ? pageMenu(meta) : []} settings={pageSettings} color={accent}
          onPages={only && !came && !follow ? () => setPanel('pages') : undefined} onSound={teacher ? (from) => setSound({ from }) : undefined} onFile={teacher ? () => fileInput.current?.click() : undefined} points={teacher} here={[...new Map(people.map((p) => [p.uid, p.name])).values()]}
          onNew={writes && tab && !follow ? () => void newPage() : undefined} onPrint={meta && !writes ? () => setPrint('page') : undefined} onFit={meta ? () => canvas.current?.fit() : undefined} onNote={() => canvas.current?.newNote()} onPicture={() => setPicture(true)} onDefinition={() => setDefine(true)} onLink={onLink} />}
        {phone && <Status provider={page?.provider} />}
        {!bin && !phone && <NotebookBar page={page} empty={ready && !meta && !list.length} editor={editor} writes={mayWrite} tool={tool} setTool={setTool} tab={bar} setTab={setBar} zoom={zoom} setZoom={setZoom} onFit={() => canvas.current?.fit()}
          onNote={() => canvas.current?.newNote()} onPicture={() => setPicture(true)} onSound={teacher ? (from) => setSound({ from }) : undefined} onFile={teacher ? () => fileInput.current?.click() : undefined} onDefinition={() => setDefine(true)} onLink={onLink} onPrint={() => setPrint('page')}
          points={teacher} settings={mayWrite ? { open: onPane ? !!pane : settings, toggle: onPane ?? (() => { setSettings(!settings); setPanel(''); }) } : undefined}
          start={<>{onBack && <button type="button" className="cnb-to-task" onClick={onBack}><UiIcon name="back" size={16} /><span>Back to the task</span></button>}{wide ? null : <button type="button" className="cnb-where" aria-expanded={!!panel} onClick={() => { setPanel(panel ? '' : 'pages'); setSettings(false); }}><UiIcon name="notebook" size={18} /><span>{meta?.title || (meta ? 'Untitled page' : tab?.title ?? 'Sections')}</span></button>}</>}
          end={<><Status provider={page?.provider} /><People people={people} /><button type="button" className={'tool' + (find ? ' on' : '')} aria-label="Find in the notebook" data-tip={`Find in the notebook (${keyLabel('Mod+F')})`} aria-pressed={find} onClick={() => setFind(!find)}><UiIcon name="search" size={18} /></button></>} />}
        <p className="sr-only" role="status">{follow && meta?.id === follow ? `Your teacher moved the class to the page “${meta.title || 'Untitled page'}”.` : ''}</p>
        <div className="cnb-body">
          {phone ? panel && <div className="cnb-slide" key={panel} ref={slide}>{panel === 'sections' ? sectionList : pageList}</div> : wide ? <>{only ? null : sectionList}{!bin && pageList}</> : panel && <><button type="button" className="cnb-shade" aria-label="Close the list" onClick={() => setPanel('')} /><div className="cnb-slide" key={panel} ref={slide} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); setPanel(''); } }}>{panel === 'sections' && !only ? sectionList : pageList}</div></>}
          <div className="cnb-main" hidden={phone && !!panel}>
            {find && !bin && <Find classId={classId} tabs={tabs} pages={tree.pages} pid={meta?.id ?? null} host={root} onOpen={(p) => { if (!follow) setPlace({ sid: p.sid, pid: p.id }); }} onClose={() => { setFind(false); root.current?.querySelector<HTMLElement>('.cnb-sheet')?.focus({ preventScroll: true }); }} />}
            {!ready ? <Loader full label="Opening the notebook" /> : bin ? <Bin classId={classId} tree={binTree} tabs={tabs} writes={writes} onClose={() => setBin(false)} onOpen={(sid, pid) => { setBin(false); setPlace({ sid, pid }); }} /> : follow && meta?.id !== follow ? <NotYet /> : meta && page ? (
              <>
                {!teacher && meta.locked && <p className="cnb-note-line"><UiIcon name="lock" size={14} /> You can read this page. Your teacher writes on it.</p>}
                {!teacher && !meta.locked && <p className="cnb-note-line is-seen"><UiIcon name="eye" size={14} /> {writes ? 'Everyone in your class can see and change this.' : 'Everyone in your class can see this.'}</p>}
                {teacher && !meta.shown && <p className="cnb-note-line"><UiIcon name="hide" size={14} /> Learners can’t see this page yet.</p>}
                {teacher && meta.shown && sees && <p className="cnb-note-line is-seen"><UiIcon name="eye" size={14} /> {sees} can see this page.</p>}
                <PageCanvas key={page.pid} ref={canvas} classId={classId} page={page} meta={meta} me={me} writes={mayWrite && (!phone || writing)} tool={tool} zoom={zoom} setZoom={setZoom} mayTitle={ownPage(meta, { ...me, teacher })}
                  onTitle={(t) => { if (t !== meta.title) void renamePage(classId, meta.id, t).catch((e) => console.error('notebook title', e)); }} onEditor={setEditor} onLink={onLink} onUploading={onUploading} onTool={setTool} onSound={(file) => setSound({ from: 'upload', file })} />
              </>
            ) : <Nothing tab={tab} none={!tabs.length} writes={writes} teacher={teacher} onAdd={() => void newPage()} onSection={() => void newSection()} waiting={!!meta} />}
          </div>
          {pageSettings && !phone && (onPane ? pane && createPortal(pageSettings, pane) : settings && <>
            {!wide && <button type="button" className="cnb-shade" aria-label="Close the page settings" onClick={() => setSettings(false)} />}
            <div className="cnb-pane" ref={paneBox} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) setSettings(false); }}><SettingsPane label="Page settings" first="Page">{pageSettings}</SettingsPane></div>
          </>)}
        </div>
        {gone && <div className="cnb-gone" role="status">{gone.length > 1 ? `${gone.length} pages are in the bin` : `“${gone[0].title || 'Untitled page'}” is in the bin`}<button type="button" className="btn link" onClick={() => { const g = gone; setGone(null); void Promise.all(g.map((p) => restorePage(classId, p, !tab?.hidden))).then(() => setPlace({ sid: g[0].sid, pid: g[0].id }), fail); }}>Undo</button></div>}
        {print && <Suspense fallback={null}><PrintNotebook classId={classId} tabs={tabs} pages={tree.pages} page={meta} tab={tab} open={page} first={print} only={!!only} teacher={teacher} onClose={() => setPrint(null)} /></Suspense>}
        {history && page && meta && <Suspense fallback={null}><History classId={classId} page={page} meta={meta} me={me} onClose={() => setHistory(false)} /></Suspense>}
        {teacher && <input ref={fileInput} type="file" multiple hidden aria-label="Files for this page" onChange={(e) => { [...(e.target.files ?? [])].forEach((f) => void canvas.current?.addFile(f)); e.target.value = ''; }} />}
        {sound && <Suspense fallback={null}><MediaDialog into="page" about={meta?.title} classId={classId} tab={sound.from} file={sound.file} onClose={() => setSound(null)} onPick={(p) => { setSound(null); canvas.current?.addSound(p); }} onMake={teacher ? make : undefined} /></Suspense>}
        {picture && <PictureDialog classId="" onClose={() => setPicture(false)} pick={{ title: 'Add a picture', options: null, open: true, onPick: (src, about) => void fetch(src).then((r) => r.blob()).then((b) => canvas.current?.addPicture(b, about.alt, about.credit)).catch(fail) }} />}
        {editor && !editor.isDestroyed && <>
          <DefinitionPop editor={editor} open={define} onClose={() => setDefine(false)} />
          <LinkPop editor={editor} open={link} onClose={() => setLink(false)} places={[]} />
        </>}
      </div>
    </EditorClassContext.Provider>
  );
}

/** The same object while nothing in it changes, so the page isn't opened again. */
function useSteady(me: Me, teacher: boolean) {
  return useMemo(() => ({ uid: me.uid, name: me.name, teacher }), [me.uid, me.name, teacher]);
}

function Status({ provider }: { provider?: RtdbProvider }) {
  return provider ? <StatusOf provider={provider} /> : null;
}
function StatusOf({ provider }: { provider: RtdbProvider }) {
  const s = useCollabSaveStatus(provider);
  useCloseGuard(s !== 'saved');
  return s === 'error' ? <span className="cnb-problem" role="status">We can’t save right now. Your notes are still here, and we’ll keep trying.</span> : null;
}

function People({ people }: { people: Person[] }) {
  const each = people.filter((p, i) => people.findIndex((q) => q.uid === p.uid) === i);
  if (!each.length) return null;
  return <span className="cnb-people" role="group" aria-label={`Also here: ${each.map((p) => p.name).join(', ')}`}>
    {each.slice(0, 5).map((p) => <span key={p.uid} data-tip={p.name} style={{ ['--who' as string]: p.color }}><PersonFace id={p.uid} name={p.name} size={26} /></span>)}
    {each.length > 5 && <span className="cnb-people-more">+{each.length - 5}</span>}
  </span>;
}

function Nothing({ tab, none, writes, teacher, onAdd, onSection, waiting }: { tab?: Tab; none: boolean; writes: boolean; teacher: boolean; onAdd: () => void; onSection: () => void; waiting: boolean }) {
  if (waiting || (writes && tab && !tab.doc)) return <Loader full label="Opening the page" />;
  let words: ReactNode, button: ReactNode = null;
  if (none) { words = teacher ? 'Each lesson in the class has a section here. You can also add your own sections.' : 'Your class’s notes will be here.'; if (teacher && writes) button = <button type="button" className="btn primary" onClick={onSection}>Add a section</button>; }
  else { words = writes ? 'No pages here yet. Add one and everyone in the class can write on it.' : 'No pages here yet.'; if (writes) button = <button type="button" className="btn primary" onClick={onAdd}>Add a page</button>; }
  return <div className="cnb-empty"><p>{words}</p>{button}</div>;
}

/** The teacher is on a page this learner can't see, or one that is still on its way. */
function NotYet() {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setLate(true), 1500); return () => window.clearTimeout(t); }, []);
  return late ? <div className="cnb-empty" role="status"><p>Your teacher is on a page that isn’t ready yet. It will open here when it is.</p></div> : <Loader full label="Opening the page" />;
}

function PageList({ backTo, foot, list, place, teacher, title, locked, onBack, onOpen, onAdd, menu, onMove }: {
  /** Words for the way back, when it isn't the section's name. */ backTo?: string; /** Under the pages, in a lesson: the bin. */ foot?: ReactNode;
  list: Page[]; place: Place; teacher: boolean; title: string; /** The teacher is moving the class. */ locked?: boolean; onBack?: () => void; onOpen: (p: Page) => void; onAdd?: () => void; menu?: (p: Page) => MenuItem[]; onMove: (id: string, before: string | null) => void;
}) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null); // the page it would go before; '' is the end
  const drop = (e: DragEvent) => { e.preventDefault(); if (drag && over !== null && over !== drag) onMove(drag, over || null); setDrag(null); setOver(null); };
  return (
    <nav className="cnb-pages" aria-label="Pages">
      {onBack && <button type="button" className="cnb-back" onClick={onBack}><UiIcon name="back" size={16} /><span>{backTo ?? title}</span></button>}
      {onAdd && <button type="button" className="cnb-add" onClick={onAdd}><UiIcon name="plus" size={16} /> Add a page</button>}
      <ul ref={mayCarry} onDragOver={(e) => { if (drag) { e.preventDefault(); if (e.target === e.currentTarget) setOver(''); } }} onDrop={drop}>
        {list.map((p) => (
          <li key={p.id} className={(over === p.id && drag ? 'is-over' : '') + (drag === p.id ? ' is-dragged' : '')} draggable={teacher} data-pid={p.id} onPointerDown={teacher ? (e) => { if (!(e.target as Element).closest('.cnb-more')) carryRow(e, { name: p.title || 'Untitled page', onto: '.cnb-pages li', within: e.currentTarget.parentElement, drop: (to, after) => { const i = list.findIndex((x) => x.id === to.dataset.pid) + (after ? 1 : 0); if (to.dataset.pid !== p.id && list[i]?.id !== p.id) onMove(p.id, list[i]?.id ?? null); } }); } : undefined} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.title); setDrag(p.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}
            onDragOver={(e) => { if (!drag) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(), i = list.indexOf(p); setOver(e.clientY < r.top + r.height / 2 ? p.id : list[i + 1]?.id ?? ''); }}>
            <button type="button" className={'cnb-page' + (p.id === place.pid ? ' on' : '')} style={{ paddingLeft: 12 + p.level * 16 }} aria-current={p.id === place.pid ? 'page' : undefined} disabled={locked && p.id !== place.pid} data-tip={locked && p.id !== place.pid ? 'Your teacher is moving the class' : undefined} onClick={() => onOpen(p)} onContextMenu={(e) => menu && openMenu(e, menu(p))}>
              <span className="cnb-page-name">{p.title || 'Untitled page'}</span>
              {p.locked && <span className="cnb-flag" data-tip="Learners can only read"><UiIcon name="lock" size={13} /><span className="sr-only">Learners can only read</span></span>}
              {teacher && p.hidden && <span className="cnb-flag" data-tip="Hidden from learners"><UiIcon name="hide" size={13} /><span className="sr-only">Hidden from learners</span></span>}
            </button>
            {menu && <button type="button" className="cnb-more" aria-label={`${p.title || 'Untitled page'}: more`} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, menu(p))}><UiIcon name="more" size={16} /></button>}
          </li>
        ))}
      </ul>
      {over === '' && drag && <span className="cnb-drop-end" aria-hidden="true" />}
      {foot}
    </nav>
  );
}

/** A lesson's own section (the lesson's Notebook button). */
export const sectionOfLesson = lessonSection;
