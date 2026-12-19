import type { JSONContent } from '@tiptap/core';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { auth } from '../lib/firebase';
import { useLivePopout } from '../components/LivePopout';
import { SuiteScriptIcon, SuiteScriptPalette, SuiteScriptRecovery, type SuiteScriptAction } from './SuiteScriptTools';
import { SuiteScriptAnswerReview, SuiteScriptRepair } from './SuiteScriptRepair';
import { SuiteScriptFind, SuiteScriptIdentity, SuiteScriptMini, SuiteScriptMinimap, SuiteScriptProblems, SuiteScriptWindowControls, explainProblems, problemText, useHostAttributes } from './SuiteScriptWorkbench';
import { SUITE_POPOUT_SIZES } from '../components/PopoutSizeSwitch';
import { A4FitPanel } from './A4FitPanel';
import { parseSuiteScriptBundle, toSuiteScriptBundle, type SuiteScriptBundle } from '../lib/suiteScriptBundle';
import { toSuiteScript } from '../lib/suiteScript';
import { a4Images, fitTasks } from '../lib/a4Fit';
import { formatSuiteScript } from '../lib/suiteScriptFormat';
import { suiteScriptScopeGroups, suiteScriptScopeIds, type SuiteScriptScopeRow } from '../lib/suiteScriptStructureScope';
import { SUITE_TYPES } from './TaskEditor';
import { findSuiteScriptSuggestion, freshen, starterCatalog, starterFor, suggestionKey, SuiteScriptSuggestionList, type Suggestion } from './suiteScriptSuggest';
import './suite-script-source.css';
import './suite-script-structure.css';

type Props = {
  kind: 'task' | 'activity';
  title: string;
  rows: SuiteScriptScopeRow[];
  classId?: string;
  fileId?: string;
  sharedMetadata?: boolean;
  loadSource: (ids: string[]) => Promise<string>;
  applyBundle: (bundle: SuiteScriptBundle, ids: string[]) => Promise<void>;
  inline?: boolean;
  onPreview?: (bundle: SuiteScriptBundle | null) => void;
  /** An answer from the teacher’s own AI, shown side by side once the script opens. Nothing changes until it is used. */
  proposal?: string | null;
  /** The task as it prints, kept up to date as the script saves: shown beside the code while the window covers the page. */
  preview?: ReactNode;
  /** saved: whether anything from this window reached the lesson. */
  onClose: (saved?: boolean) => void;
  /** Changes whenever the lesson changes. The script then follows the lesson, unless it has changes of its own still to save. */
  syncKey?: string;
};
type LineIssue = { line: number; text: string };
const HEADER = 'SuiteScript v1';
// The problem window waits until a problem has stayed for 20 seconds, so it never jumps in mid-word.
const PROBLEM_WINDOW_DELAY = 20000;
const issueOf = (message: string): LineIssue => {
  const match = message.match(/^Line (\d+):\s*(.*)$/s);
  return { line: match ? Number(match[1]) : 1, text: match ? match[2] : message };
};
const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] ?? character));
function highlight(value: string): string {
  return value.split('\n').map((line, index) => {
    if (index === 0) return `<span class="ss-hdr">${escapeHtml(line)}</span>`;
    let html = '', last = 0;
    const pattern = /(@[A-Za-z][\w-]*)(?=\()|("(?:\\.|[^"\\])*")|\b(\d+(?:\.\d+)?|true|false)\b|\b(title|kind|level|aim|minutes|summary|focus|layout|afterCheck|showScore|hidden|locked|teacherOnly|prompt|options)(?=\s*:)/g;
    for (const match of line.matchAll(pattern)) {
      const at = match.index ?? 0;
      html += escapeHtml(line.slice(last, at));
      html += `<span class="${match[1] ? 'ss-command' : match[2] ? 'ss-string' : match[3] ? 'ss-number' : 'ss-key'}">${escapeHtml(match[0])}</span>`;
      last = at + match[0].length;
    }
    return html + escapeHtml(line.slice(last));
  }).join('\n') + '\n';
}
const normalize = (value: string): string => value.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
// A paste this long arrives as a card, not as text dumped into the code.
const LONG_PASTE_CHARACTERS = 1500, LONG_PASTE_LINES = 30;
const isLongPaste = (text: string): boolean => text.length >= LONG_PASTE_CHARACTERS || text.split('\n').length >= LONG_PASTE_LINES;
type Pasted = { id: string; name: string; text: string; at: number; end: number; script: boolean };
const pasteName = (text: string): string => {
  if (text === HEADER || text.startsWith(`${HEADER}\n`)) return 'Pasted SuiteScript';
  const first = text.split('\n').map(line => line.trim()).find(Boolean) ?? '';
  return first ? (first.length > 48 ? `${first.slice(0, 47)}…` : first) : 'Pasted text';
};
const pasteSize = (text: string): string => {
  const bytes = new Blob([text]).size, lines = text.split('\n').length;
  return `${bytes < 1024 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`} · ${lines} ${lines === 1 ? 'line' : 'lines'}`;
};
// Toolbar tools, in groups. Those that don’t fit a narrow window fold into •••.
type Tool = { id: string; group: number; label: string; tip: string; icon: string; run: () => void; disabled?: boolean; pressed?: boolean; expanded?: boolean };
const TOOL_WIDTH = 34, GROUP_GAP = 13;
const shortcutOf = (tip: string): string => /\(([^)]+)\)$/.exec(tip)?.[1] ?? '';
function foldEnd(lines: string[], start: number): number {
  if (!/^\s*@[\w-]+\(/.test(lines[start] ?? '')) return start;
  let depth = 0, quoted = false, escaped = false;
  for (let row = start; row < lines.length; row++) {
    for (const char of lines[row]) {
      if (escaped) { escaped = false; continue; }
      if (quoted && char === '\\') { escaped = true; continue; }
      if (char === '"') { quoted = !quoted; continue; }
      if (!quoted && char === '(') depth++;
      if (!quoted && char === ')') depth--;
    }
    if (depth <= 0) return row > start ? row : start;
  }
  return start;
}

// The structure commands only these editors take, offered first in the @ menu.
const TASK_STARTER = '@task(\n  title: "‹Task title›",\n  kind: "task"\n)\n@instructions()\n‹Instruction›\n@content()\n‹Task content›\n@endtask()';
const STRUCTURE: Suggestion[] = [
  { key: 'task', label: '@task (a new task)', body: TASK_STARTER, kind: 'command' },
  { key: 'instructions', label: '@instructions', body: '@instructions()\n‹Instruction›', kind: 'command' },
  { key: 'paperInstructions', label: '@paperInstructions', body: '@paperInstructions()\n‹Instruction on paper›', kind: 'command' },
  { key: 'content', label: '@content', body: '@content()\n‹Task content›', kind: 'command' },
  { key: 'teacherNotes', label: '@teacherNotes', body: '@teacherNotes()\n‹Notes only you see›', kind: 'command' },
  { key: 'endtask', label: '@endtask', body: '@endtask()', kind: 'command' },
];
const STARTERS = starterCatalog.filter(item => item.key !== 'tt-org' && (item.body || ['timeline', 'chart', 'map', 'calendar', 'calendar-q', 'image', 'pdf'].includes(item.key)));

type DraftSession = { source: string; lastGood: string; history: string[]; index: number };
// Drafts live only in this signed-in browser session, never in a public document.
const sessions = new Map<string, DraftSession>();

/** Structural autosave uses the host's permission and optimistic concurrency checks. */
export function SuiteScriptStructureEditor({ kind, title, rows, classId, fileId, sharedMetadata = false, loadSource, applyBundle, inline = false, onPreview, proposal = null, preview, onClose, syncKey }: Props) {
  const groups = useMemo(() => suiteScriptScopeGroups(rows), [rows]);
  const [repairOpen, setRepairOpen] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const proposalShown = useRef(false);
  const savedAny = useRef(false);
  const [showPreview, setShowPreview] = useState(() => { try { return localStorage.getItem('ss.preview') !== 'off'; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem('ss.preview', showPreview ? 'on' : 'off'); } catch { /* private browsing */ } }, [showPreview]);
  const repairDestination = classId ? { kind: 'class' as const, classId } : fileId ? { kind: 'file' as const, fileId } : { kind: 'resourceHub' as const };
  const [choices, setChoices] = useState<Record<string, string>>(() => Object.fromEntries(groups.map(group => [group.id, group.options[0].id])));
  const [ids, setIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState(`${HEADER}\n`);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [caret, setCaret] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [codeWidth, setCodeWidth] = useState(0);
  const [currentTop, setCurrentTop] = useState(14);
  const [foldedStart, setFoldedStart] = useState<number | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [findReplace, setFindReplace] = useState(false);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [showMap, setShowMap] = useState(() => { try { return localStorage.getItem('ss.minimap') !== 'off'; } catch { return true; } });
  const [spellcheck, setSpellcheck] = useState(true);
  const [wrap, setWrap] = useState(true);
  const [fontSize, setFontSize] = useState(13);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [tab, setTab] = useState<'source' | 'fit'>('source');
  const [inspector, setInspector] = useState<'outline' | null>(null);
  useEffect(() => { try { localStorage.setItem('ss.minimap', showMap ? 'on' : 'off'); } catch { /* private browsing */ } }, [showMap]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [recovery, setRecovery] = useState<'idle' | 'close' | null>(null);
  const [dismissedError, setDismissedError] = useState('');
  const [historyCount, setHistoryCount] = useState(0);
  const history = useRef<string[]>([]);
  const historyIndex = useRef(0);
  const sourceRef = useRef(source);
  const lastGood = useRef('');
  const activeIds = useRef<string[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(true);
  const saveTimer = useRef<number>();
  const sessionKey = useRef('');
  const opened = useRef(false);
  const applyRef = useRef(applyBundle); applyRef.current = applyBundle;
  const previewRef = useRef(onPreview); previewRef.current = onPreview;
  const textarea = useRef<HTMLTextAreaElement>(null);
  const loadRef = useRef(loadSource); loadRef.current = loadSource;
  const rowsRef = useRef(rows); rowsRef.current = rows;
  const choicesRef = useRef(choices); choicesRef.current = choices;
  const loadingRef = useRef(loading); loadingRef.current = loading;
  // The lesson as SuiteScript when the script last matched it, so the lesson’s echo of a save is not taken for a change.
  const lastExport = useRef('');
  const lastEditAt = useRef(0);
  const [outsideChange, setOutsideChange] = useState<string | null>(null);
  const [pastes, setPastes] = useState<Pasted[]>([]);
  const [showProblem, setShowProblem] = useState(false);
  const toolsBox = useRef<HTMLSpanElement>(null);
  const [shownTools, setShownTools] = useState(99);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBox = useRef<HTMLSpanElement>(null);
  const [suggestIndex, setSuggestIndex] = useState(0);
  // Escape closes the @ menu until the caret moves.
  const [suggestClosedAt, setSuggestClosedAt] = useState(-1);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const codePane = useRef<HTMLDivElement>(null);
  const { popout, popOut, dock, blocked, size: popSize, resize: resizePop } = useLivePopout(`suite-${classId ?? 'local'}-${rows[0]?.id ?? kind}`, { title: `${title} · SuiteScript`, className: 'ss-popout-body', sizes: SUITE_POPOUT_SIZES, sizeKey: 'suitescript', defaultSize: 'wide' });
  const parsed = useMemo(() => parseSuiteScriptBundle(source, SUITE_TYPES), [source]);
  const issues = useMemo(() => parsed.errors.map(issueOf), [parsed.errors]);
  const valid = parsed.bundle?.kind === kind && !issues.length && (parsed.bundle.kind !== 'activity' || parsed.bundle.activity.tasks.length === ids.length);
  const actionError = loadError || saveError || (!loading && issues.length ? issues[0].text : !loading && parsed.bundle?.kind !== kind ? `This view needs @${kind}(…).` : !loading && kind === 'activity' && parsed.bundle?.kind === 'activity' && parsed.bundle.activity.tasks.length !== ids.length ? `This script has ${parsed.bundle.activity.tasks.length} tasks; this version scope has ${ids.length}.` : '');
  const problems = [...issues.map(issue => `Line ${issue.line}: ${issue.text}`), ...(actionError && !issues.some(issue => issue.text === actionError) ? [actionError] : [])];
  const sourceLines = source.split('\n');
  const currentLine = source.slice(0, caret).split('\n').length;
  const foldedEnd = foldedStart === null ? -1 : foldEnd(sourceLines, foldedStart);
  const visibleLines = foldedEnd > foldedStart! ? [...sourceLines.slice(0, foldedStart! + 1), `  … ${foldedEnd - foldedStart!} lines folded`, ...sourceLines.slice(foldedEnd + 1)] : sourceLines;
  const visibleValue = visibleLines.join('\n');
  const suggestion = useMemo(() => loading || tab !== 'source' || findOpen || foldedStart !== null || suggestClosedAt === caret ? null
    : findSuiteScriptSuggestion({ value: source, caret, available: STARTERS, extra: kind === 'activity' ? STRUCTURE : STRUCTURE.filter(item => item.key !== 'task'), files: false, node: textarea.current, fontSize }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [loading, tab, findOpen, foldedStart, suggestClosedAt, caret, source, kind, fontSize]);
  useEffect(() => setSuggestIndex(0), [suggestion?.start, suggestion?.items.length]);
  const outline = sourceLines.flatMap((line, index) => /^\s*@(activity|task|instructions|content|teacherNotes|paperInstructions|question|image|make|page)\(/.test(line) ? [{ line: index + 1, label: line.trim().slice(0, 110) }] : []);
  const scopeMessage = kind === 'task' ? 'Only this task changes. Other tasks and learner versions keep their own content.' : sharedMetadata ? 'The selected learner versions change. Shared resource details stay in their own controls.' : 'One destination from each A/B set. Other learner versions keep their own content.';

  const rememberSession = () => {
    if (!sessionKey.current || !history.current.length) return;
    sessions.set(sessionKey.current, { source: sourceRef.current, lastGood: lastGood.current, history: [...history.current], index: historyIndex.current });
    if (sessions.size > 30) sessions.delete(sessions.keys().next().value!);
  };
  const select = (at: number, end = at) => requestAnimationFrame(() => { textarea.current?.focus(); textarea.current?.setSelectionRange(at, end); setCaret(at); });
  const setEditorValue = (value: string, selection?: number) => {
    const next = normalize(value);
    if (next !== sourceRef.current) {
      history.current = [...history.current.slice(0, historyIndex.current + 1), next].slice(-120);
      historyIndex.current = history.current.length - 1;
      setHistoryCount(history.current.length);
    }
    sourceRef.current = next; setSource(next); setFoldedStart(null); setSaveError(''); setRecovery(null);
    lastEditAt.current = Date.now();
    rememberSession();
    if (selection !== undefined) select(selection);
  };
  const choose = (item: Suggestion) => {
    if (!suggestion) return;
    let { start, end } = suggestion;
    let body = item.body ?? starterFor(starterCatalog.find(starter => starter.key === item.key) ?? { key: item.key, label: item.label, section: '' }) ?? '';
    if (item.kind === 'question') {
      // A question type replaces the whole @question line with its starter.
      start = sourceRef.current.lastIndexOf('\n', start - 1) + 1;
      const lineEnd = sourceRef.current.indexOf('\n', end); end = lineEnd < 0 ? sourceRef.current.length : lineEnd;
      body = freshen(body);
    }
    if (!body) return;
    const next = sourceRef.current.slice(0, start) + body + sourceRef.current.slice(end);
    const place = /‹[^›]+›/.exec(body);
    setEditorValue(next);
    if (place) requestAnimationFrame(() => { textarea.current?.focus(); textarea.current?.setSelectionRange(start + place.index, start + place.index + place[0].length); setCaret(start + place.index); });
    else select(start + body.length);
  };
  const travelHistory = (direction: number) => {
    const index = historyIndex.current + direction;
    if (index < 0 || index >= history.current.length) return;
    historyIndex.current = index; sourceRef.current = history.current[index]; setSource(sourceRef.current); setSaveError(''); setFoldedStart(null); setRecovery(null); setHistoryCount(history.current.length); rememberSession(); select(Math.min(caret, sourceRef.current.length));
  };
  const validRef = useRef(false); validRef.current = valid;
  // Takes the lesson’s version into the script without saving it back.
  const adopt = (value: string, nextIds: string[]) => {
    const field = textarea.current, focused = !!field && field.ownerDocument.activeElement === field, at = field?.selectionStart ?? 0;
    lastGood.current = value; lastExport.current = value; activeIds.current = nextIds;
    if (kind === 'activity') sessionKey.current = `${auth.currentUser?.uid ?? 'local'}:${classId ?? fileId ?? 'hub'}:${kind}:${nextIds.join(',')}`;
    history.current = [...history.current.slice(0, historyIndex.current + 1), value].slice(-120);
    historyIndex.current = history.current.length - 1;
    sourceRef.current = value; setSource(value); setIds(nextIds); setHistoryCount(history.current.length); setFoldedStart(null); setSaveError(''); setOutsideChange(null);
    rememberSession();
    previewRef.current?.(parseSuiteScriptBundle(value, SUITE_TYPES).bundle ?? null);
    if (focused) requestAnimationFrame(() => { const place = Math.min(at, value.length); field!.setSelectionRange(place, place); setCaret(place); });
  };
  const save = (value: string, destination = activeIds.current): Promise<void> => {
    const run = async () => {
      if (value === lastGood.current) return;
      const result = parseSuiteScriptBundle(value, SUITE_TYPES);
      if (result.errors.length || result.bundle?.kind !== kind || (result.bundle.kind === 'activity' && result.bundle.activity.tasks.length !== destination.length)) throw new Error(result.errors[0] || 'Correct the script before updating the lesson.');
      if (mounted.current) setSaving(true);
      await applyRef.current(result.bundle, destination);
      savedAny.current = true;
      lastGood.current = value;
      // What the lesson now reads as, so its echo of this save leaves the teacher’s text alone.
      try { lastExport.current = normalize(await loadRef.current(destination)); } catch { /* the next change from the lesson reloads it */ }
      rememberSession();
      previewRef.current?.(result.bundle);
      if (mounted.current) { setSaveError(''); setSaving(false); }
    };
    const pending = queue.current.then(run, run);
    queue.current = pending.then(() => {}, error => { if (mounted.current) { setSaveError(error instanceof Error ? error.message : String(error)); setSaving(false); } });
    return pending;
  };
  const openScript = async (selected: Record<string, string>) => {
    setLoading(true); setLoadError(''); setSaveError('');
    try {
      const selectedIds = kind === 'task' ? [rows[0]?.id].filter(Boolean) : suiteScriptScopeIds(rows, selected);
      if (!selectedIds.length) throw new Error('Choose a task before editing SuiteScript.');
      const value = normalize(await loadSource(selectedIds));
      if (!value.startsWith(`${HEADER}\n`)) throw new Error('This task could not be exported as SuiteScript.');
      if (!mounted.current) return;
      const key = `${auth.currentUser?.uid ?? 'local'}:${classId ?? fileId ?? 'hub'}:${kind}:${selectedIds.join(',')}`;
      const cached = sessions.get(key);
      // Retain the timeline, but make a fresh host export the authoritative working version.
      // An unfinished draft is recovered only while its previous working source still matches.
      const recovered = cached && cached.lastGood === value ? cached.source : value;
      history.current = cached ? [...cached.history.slice(0, cached.index + 1), ...(cached.history[cached.index] === recovered ? [] : [recovered])].slice(-120) : [recovered];
      historyIndex.current = history.current.length - 1;
      sessionKey.current = key; activeIds.current = selectedIds; lastGood.current = value; lastExport.current = value; sourceRef.current = recovered;
      setChoices(selected); setIds(selectedIds); setSource(recovered); setHistoryCount(history.current.length); setFoldedStart(null); setLoading(false); rememberSession(); select(0);
    } catch (error) { if (mounted.current) { setLoadError(error instanceof Error ? error.message : 'This script could not be opened.'); setLoading(false); } }
  };
  const close = async () => {
    window.clearTimeout(saveTimer.current);
    if (loadError) { onClose(savedAny.current); return; }
    if (!valid || saveError) { setRecovery('close'); return; }
    try { await save(sourceRef.current); onClose(savedAny.current); } catch { setRecovery('close'); }
  };
  const changeScope = async (selected: Record<string, string>) => {
    window.clearTimeout(saveTimer.current);
    if (!valid || saveError) { setRecovery('idle'); return; }
    try { await save(sourceRef.current); rememberSession(); await openScript(selected); } catch { setRecovery('idle'); }
  };
  useEffect(() => {
    mounted.current = true;
    if (!opened.current) { opened.current = true; void openScript(choices); }
    return () => { mounted.current = false; window.clearTimeout(saveTimer.current); rememberSession(); };
    // The destination is deliberately fixed until the scope menu is used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Back to what is already saved (an undo, or a fix that restores it): nothing is waiting to save.
    if (!loading && valid && !saveError && source === lastGood.current) { setSaving(false); return; }
    if (loading || !valid || source === lastGood.current || saveError) return;
    setSaving(true);
    saveTimer.current = window.setTimeout(() => { void save(source).catch(() => {}); }, 250);
    return () => window.clearTimeout(saveTimer.current);
    // Host callbacks are kept current in refs. A rejected save waits for a correction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, valid, loading]);
  // The lesson changed (in the lesson editor, another window or by a colleague): the script follows it.
  // Never while the teacher is typing or a save is on its way, and never over changes not saved yet.
  const syncedOnce = useRef(false);
  useEffect(() => {
    if (syncKey === undefined) return;
    if (!syncedOnce.current) { syncedOnce.current = true; return; }
    let cancelled = false, timer = 0;
    const attempt = (wait: number) => { timer = window.setTimeout(() => void follow(), wait); };
    const follow = async () => {
      if (cancelled || !mounted.current) return;
      if (loadingRef.current || Date.now() - lastEditAt.current < 1500 || sourceRef.current !== lastGood.current && validRef.current) { attempt(700); return; }
      await queue.current;
      const nextIds = kind === 'task' ? activeIds.current : suiteScriptScopeIds(rowsRef.current, choicesRef.current);
      if (!nextIds.length) return;
      let exported: string;
      try { exported = normalize(await loadRef.current(nextIds)); } catch { return; }
      if (cancelled || !mounted.current || !exported.startsWith(`${HEADER}\n`)) return;
      const sameScope = nextIds.join() === activeIds.current.join();
      if (sameScope && exported === lastExport.current) return;
      lastExport.current = exported;
      if (sourceRef.current !== lastGood.current) { setOutsideChange(exported); return; }
      adopt(exported, nextIds);
    };
    attempt(600);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);
  // A problem is shown plainly once typing pauses, so it never flashes mid-word.
  useEffect(() => {
    if (loading || !actionError) { setShowProblem(false); return; }
    const timer = window.setTimeout(() => setShowProblem(true), 1200);
    return () => window.clearTimeout(timer);
  }, [loading, actionError, source]);
  useEffect(() => {
    if (loading || loadError || !proposal || proposalShown.current) return;
    proposalShown.current = true; setAnswer(normalize(proposal));
  }, [loading, loadError, proposal]);
  useEffect(() => {
    if (loading || !actionError || actionError === dismissedError || recovery || repairOpen || answer !== null) return;
    const timer = window.setTimeout(() => setRecovery('idle'), PROBLEM_WINDOW_DELAY);
    return () => window.clearTimeout(timer);
  }, [source, loading, actionError, dismissedError, recovery, repairOpen, answer]);
  useLayoutEffect(() => {
    const pane = codePane.current; if (!pane) return;
    const observer = new ResizeObserver(() => setCodeWidth(pane.clientWidth)); observer.observe(pane); setCodeWidth(pane.clientWidth);
    return () => observer.disconnect();
  }, [loading, popout, tab]);
  useLayoutEffect(() => { const row = gutter.current?.children[currentLine - 1] as HTMLElement | undefined; setCurrentTop(row ? row.offsetTop : 14 + (currentLine - 1) * 24); }, [currentLine, source, codeWidth]);
  const formatCode = () => { try { const value = formatSuiteScript(sourceRef.current, SUITE_TYPES, kind); setEditorValue(value, Math.min(caret, value.length)); } catch (error) { setSaveError(error instanceof Error ? error.message : String(error)); } };
  // A long paste waits on a card: put it in the script, compare a whole script, or remove it.
  const receivePaste = (text: string, at?: number, end?: number): boolean => {
    const clean = normalize(text);
    if (!isLongPaste(clean)) return false;
    const field = textarea.current, from = at ?? field?.selectionStart ?? sourceRef.current.length;
    setPastes(list => [...list, { id: `${Date.now()}-${list.length}`, name: pasteName(clean), text: clean, at: from, end: end ?? field?.selectionEnd ?? from, script: clean === HEADER || clean.startsWith(`${HEADER}\n`) }]);
    return true;
  };
  const takePaste = (item: Pasted) => {
    setPastes(list => list.filter(entry => entry.id !== item.id));
    if (item.script) { setAnswer(item.text); return; }
    const from = Math.min(item.at, sourceRef.current.length), to = Math.max(from, Math.min(item.end, sourceRef.current.length));
    setEditorValue(sourceRef.current.slice(0, from) + item.text + sourceRef.current.slice(to), from + item.text.length);
  };
  const pasteText = (text: string) => {
    const clean = normalize(text), field = textarea.current;
    if (clean === HEADER || clean.startsWith(`${HEADER}\n`)) { setEditorValue(clean, clean.length); return; }
    const from = field?.selectionStart ?? source.length, to = field?.selectionEnd ?? from;
    setEditorValue(sourceRef.current.slice(0, from) + clean + sourceRef.current.slice(to), from + clean.length);
  };
  const reveal = (start: number, end: number) => {
    const field = textarea.current; if (!field) return;
    setTab('source'); setFoldedStart(null);
    requestAnimationFrame(() => {
      field.setSelectionRange(start, end); setCaret(start);
      const line = sourceRef.current.slice(0, start).split('\n').length, row = gutter.current?.children[line - 1] as HTMLElement | undefined;
      const top = row ? row.offsetTop : (line - 1) * 24;
      if (top < field.scrollTop || top > field.scrollTop + field.clientHeight - 48) { field.scrollTop = Math.max(0, top - field.clientHeight / 3); setScrollTop(field.scrollTop); }
    });
  };
  const goToLine = (line: number) => { setTab('source'); setFoldedStart(null); select(sourceLines.slice(0, line - 1).reduce((total, row) => total + row.length + 1, 0)); };
  const selectPaperComponent = (componentId: string) => {
    const bundle = parsed.bundle;
    if (!bundle) return;
    const match = /^task-(\d+)(?:-(.*))?$/.exec(componentId);
    if (!match) return;
    const taskIndex = Number(match[1]) - 1;
    const task = fitTasks(bundle)[taskIndex];
    if (!task) return;
    const taskStarts = [...source.matchAll(/^\s*@task\(/gm)].map(entry => entry.index!);
    const start = taskStarts[taskIndex] ?? 0;
    const end = taskStarts[taskIndex + 1] ?? source.length;
    const image = a4Images(bundle).find(entry => entry.id === componentId);
    const section = image?.section ?? 'content';
    const marker = new RegExp(`@${section}\\(\\)`);
    const sectionStart = source.slice(start, end).search(marker);
    let at = sectionStart < 0 ? start : start + sectionStart;
    let node: JSONContent | undefined = image ? task[section][image.path[0]] : task.content[Math.max(0, Number(/^block-(\d+)$/.exec(match[2] ?? '')?.[1] ?? 1) - 1)];
    if (image) for (const part of image.path.slice(1)) node = node?.content?.[part];
    if (node) {
      const snippet = toSuiteScript([node], SUITE_TYPES).replace(/^SuiteScript v1\n/, '').trim();
      const exact = source.indexOf(snippet, at);
      const reference = image?.reference ? source.indexOf(image.reference, at) : -1;
      const label = image?.title ? source.indexOf(JSON.stringify(image.title), at) : -1;
      const found = exact >= at && exact < end ? exact : reference >= at && reference < end ? reference : label >= at && label < end ? label : -1;
      if (found >= 0) at = found;
    }
    setTab('source'); setFoldedStart(null);
    requestAnimationFrame(() => { select(at); const field = textarea.current; if (field) { field.scrollTop = Math.max(0, (source.slice(0, at).split('\n').length - 3) * 24); setScrollTop(field.scrollTop); } });
  };
  const tools: Tool[] = [
    { id: 'undo', group: 0, label: 'Undo', tip: 'Undo (Ctrl Z)', icon: 'undo', run: () => travelHistory(-1), disabled: historyIndex.current <= 0 },
    { id: 'redo', group: 0, label: 'Redo', tip: 'Redo (Ctrl Shift Z)', icon: 'redo', run: () => travelHistory(1), disabled: historyIndex.current >= historyCount - 1 },
    { id: 'paste', group: 1, label: 'Paste plain text', tip: 'Paste plain text', icon: 'paste', run: () => void navigator.clipboard.readText().then(text => { if (!receivePaste(text)) pasteText(text); }, () => setSaveError('Use your browser’s Paste shortcut in the code area.')) },
    { id: 'copy', group: 1, label: 'Copy all SuiteScript', tip: 'Copy all SuiteScript', icon: 'copy', run: () => void navigator.clipboard.writeText(source).catch(() => setSaveError('Use your browser’s Copy shortcut.')) },
    { id: 'format', group: 1, label: 'Format SuiteScript', tip: 'Format (Shift Alt F)', icon: 'format', run: formatCode },
    { id: 'find', group: 2, label: 'Find and replace', tip: 'Find and replace (Ctrl F)', icon: 'find', run: () => { setFindReplace(false); setFindOpen(current => !current); }, expanded: findOpen },
    { id: 'outline', group: 2, label: 'Outline', tip: 'Outline (Ctrl Shift O)', icon: 'outline', run: () => setInspector(current => current === 'outline' ? null : 'outline'), expanded: inspector === 'outline' },
    { id: 'problems', group: 2, label: 'Problems', tip: 'Problems (Ctrl Shift M)', icon: 'problems', run: () => setProblemsOpen(open => !open), expanded: problemsOpen },
    { id: 'minimap', group: 2, label: 'Minimap', tip: 'Minimap', icon: 'minimap', run: () => setShowMap(on => !on), pressed: showMap },
    { id: 'spell', group: 3, label: 'Spelling', tip: 'Spelling', icon: 'spell', run: () => setSpellcheck(current => !current), pressed: spellcheck },
    { id: 'wrap', group: 3, label: 'Wrap long lines', tip: 'Wrap long lines (Alt Z)', icon: 'wrap', run: () => setWrap(current => !current), pressed: wrap },
    { id: 'smaller', group: 3, label: 'Smaller text', tip: 'Smaller text', icon: 'smaller', run: () => setFontSize(size => Math.max(11, size - 1)) },
    { id: 'larger', group: 3, label: 'Larger text', tip: 'Larger text', icon: 'larger', run: () => setFontSize(size => Math.min(18, size + 1)) },
    ...(preview ? [{ id: 'preview', group: 3, label: 'Paper preview', tip: 'Paper preview: the task as it prints', icon: 'preview', run: () => setShowPreview(on => !on), pressed: showPreview }] : []),
    { id: 'palette', group: 3, label: 'Command palette', tip: 'Command palette (Ctrl Shift P)', icon: 'palette', run: () => setPaletteOpen(true) },
  ];
  // As many tools as the bar has room for; the rest fold into •••.
  useLayoutEffect(() => {
    const box = toolsBox.current; if (!box) return;
    const fit = () => {
      const room = box.clientWidth, widths = tools.map((tool, index) => TOOL_WIDTH + (index > 0 && tool.group !== tools[index - 1].group ? GROUP_GAP : 0));
      if (widths.reduce((sum, width) => sum + width, 0) <= room) { setShownTools(tools.length); return; }
      let used = 0, count = 0;
      for (const width of widths) { if (used + width > room) break; used += width; count++; }
      setShownTools(count);
    };
    const observer = new ResizeObserver(fit); observer.observe(box); fit();
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tools.length, loading, popout]);
  useEffect(() => {
    if (!moreOpen) return;
    const doc = moreBox.current?.ownerDocument ?? document;
    const away = (event: PointerEvent) => { if (!moreBox.current?.contains(event.target as Node)) setMoreOpen(false); };
    doc.addEventListener('pointerdown', away);
    requestAnimationFrame(() => moreBox.current?.querySelector<HTMLButtonElement>('[role=menu] button:not(:disabled)')?.focus());
    return () => doc.removeEventListener('pointerdown', away);
  }, [moreOpen]);
  const actions: SuiteScriptAction[] = [
    { id: 'format', label: 'Format SuiteScript', shortcut: 'Shift Alt F', run: formatCode },
    { id: 'find', label: 'Find and replace', shortcut: 'Ctrl F', run: () => setFindOpen(true) },
    { id: 'outline', label: 'Show outline', shortcut: 'Ctrl Shift O', run: () => setInspector('outline') },
    { id: 'problems', label: 'Show problems', shortcut: 'Ctrl Shift M', run: () => setProblemsOpen(true) },
    { id: 'next-problem', label: 'Go to the next problem', shortcut: 'F8', run: () => { const next = issues.find(issue => issue.line > currentLine) ?? issues[0]; if (next) goToLine(next.line); } },
    { id: 'minimap', label: showMap ? 'Hide the minimap' : 'Show the minimap', run: () => setShowMap(on => !on) },
    { id: 'wrap', label: 'Toggle line wrap', shortcut: 'Alt Z', run: () => setWrap(current => !current) },
    { id: 'fit', label: 'Check A4 fit', run: () => setTab('fit') },
    { id: 'undo', label: 'Undo', shortcut: 'Ctrl Z', run: () => travelHistory(-1), disabled: historyIndex.current === 0 },
    { id: 'redo', label: 'Redo', shortcut: 'Ctrl Shift Z', run: () => travelHistory(1), disabled: historyIndex.current >= historyCount - 1 },
    { id: 'popout', label: popout ? 'Dock SuiteScript' : 'Pop out SuiteScript', shortcut: 'Ctrl Shift W', run: () => { if (popout) dock(); else void popOut(); } },
  ];
  // Docked over the lesson editor, never inside the page's own header and footer.
  const host = useHostAttributes();
  const editor = <div className={popout ? 'sss-inline' : 'sss-overlay ss-dock'} {...(popout ? {} : host.attributes)} onMouseDown={event => { if (!popout && event.target === event.currentTarget) void close(); }}>
    <section className="sss-dialog" role={inline || popout ? 'region' : 'dialog'} aria-modal={inline || popout ? undefined : 'true'} aria-label={`Edit ${kind} as SuiteScript`}>
      <div className="ss-source sss-workbench" onKeyDown={event => {
        const key = event.key.toLowerCase(), modifier = event.ctrlKey || event.metaKey;
        if (modifier && event.shiftKey && ['p', 'o', 'm', 'w'].includes(key)) { event.preventDefault(); if (key === 'p') setPaletteOpen(true); else if (key === 'o') setInspector(current => current === 'outline' ? null : 'outline'); else if (key === 'm') setProblemsOpen(open => !open); else if (popout) dock(); else void popOut(); }
        else if (event.key === 'F8' && issues.length) { event.preventDefault(); const lines = issues.map(issue => issue.line); const next = event.shiftKey ? [...lines].reverse().find(line => line < currentLine) ?? lines.at(-1) : lines.find(line => line > currentLine) ?? lines[0]; if (next) goToLine(next); }
        else if (event.altKey && event.shiftKey && key === 'f') { event.preventDefault(); formatCode(); }
        else if (event.altKey && key === 'z') { event.preventDefault(); setWrap(current => !current); }
        else if (modifier && ['f', 'h'].includes(key)) { event.preventDefault(); setFindReplace(key === 'h'); setFindOpen(true); }
        else if (modifier && key === 'g') { event.preventDefault(); const line = window.prompt(`Go to line (1–${sourceLines.length})`, String(currentLine)); if (line) goToLine(Math.max(1, Math.min(sourceLines.length, Number(line) || 1))); }
        else if (event.key === 'Escape' && answer !== null) { event.preventDefault(); setAnswer(null); }
        else if (event.key === 'Escape' && !recovery && !paletteOpen) { event.preventDefault(); if (findOpen) setFindOpen(false); else if (inspector) setInspector(null); else void close(); }
      }}>
        {popout && <SuiteScriptMini kind={kind === 'task' ? 'Whole task' : 'Whole lesson'} title={title} state={actionError ? `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}` : saving ? 'Saving…' : 'Saved'} error={!!actionError} where={`Ln ${currentLine} · ${kind === 'task' ? rows[0]?.version || 'Selected task' : `${ids.length} tasks`}`} size={popSize} onSize={resizePop} onDock={dock} onClose={() => void close()} closeLabel="Close SuiteScript" />}
        <div className="ss-source__toolbar ss-bar" role="toolbar" aria-label="SuiteScript tools">
          <SuiteScriptIdentity kind={kind === 'task' ? 'Whole task' : 'Whole lesson'} title={title} />
          <div className="sss-toolbar-tabs" role="tablist" aria-label="SuiteScript view"><button type="button" role="tab" aria-selected={tab === 'source'} onClick={() => setTab('source')}><SuiteScriptIcon name="task" />{kind === 'task' ? 'Whole task' : 'Whole lesson'}</button><button type="button" role="tab" aria-selected={tab === 'fit'} onClick={() => setTab('fit')}>A4 fit</button></div>
          {groups.length > 0 && kind === 'activity' && <button type="button" className="is-word" aria-expanded={scopeOpen} title={scopeMessage} onClick={() => setScopeOpen(current => !current)}>Versions<SuiteScriptIcon name="down" /></button>}
          <span ref={toolsBox} className="ss-bar__tools">
            {tools.slice(0, shownTools).map((tool, index) => <span key={tool.id} className="ss-bar__slot">{index > 0 && tool.group !== tools[index - 1].group && <span className="ss-bar__sep" aria-hidden="true" />}<button type="button" onClick={tool.run} disabled={tool.disabled} aria-label={tool.label} data-tip={tool.tip} aria-pressed={tool.pressed} aria-expanded={tool.expanded}><SuiteScriptIcon name={tool.icon} /></button></span>)}
          </span>
          {shownTools < tools.length && <span ref={moreBox} className="ss-bar__more">
            <button type="button" aria-label="More tools" data-tip="More tools" aria-haspopup="menu" aria-expanded={moreOpen} onClick={() => setMoreOpen(open => !open)}><SuiteScriptIcon name="more" /></button>
            {moreOpen && <div className="ss-bar__menu" role="menu" aria-label="More tools" onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setMoreOpen(false); (moreBox.current?.querySelector('button') as HTMLButtonElement | null)?.focus(); return; }
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
              event.preventDefault();
              const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], at = items.indexOf(event.target as HTMLButtonElement);
              items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
            }}>
              {tools.slice(shownTools).map(tool => <button key={tool.id} type="button" role={tool.pressed === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={tool.pressed} disabled={tool.disabled} onClick={() => { setMoreOpen(false); tool.run(); }}>
                <SuiteScriptIcon name={tool.icon} /><span>{tool.label}</span>{tool.pressed && <span className="ss-bar__on">On</span>}{shortcutOf(tool.tip) && <kbd>{shortcutOf(tool.tip)}</kbd>}
              </button>)}
            </div>}
          </span>}
          <span className={'ss-save-chip' + (actionError ? ' is-error' : saving ? ' is-busy' : '')} role="status" title="Changes save as you go, so you can close this at any time.">{loading ? 'One moment…' : actionError ? 'Not saved yet' : saving ? 'Saving…' : 'Saved'}</span>
          <SuiteScriptWindowControls popped={!!popout} size={popSize} onSize={resizePop} onPop={() => { if (popout) dock(); else void popOut(); }} onClose={() => void close()} closeLabel="Close SuiteScript" />
        </div>
        {scopeOpen && <div className="sss-scope-menu">{groups.map(group => <label key={group.id}>{group.title}<select value={choices[group.id] ?? ''} disabled={loading || saving} onChange={event => void changeScope({ ...choices, [group.id]: event.target.value })}>{group.options.map(option => <option key={option.id} value={option.id}>{option.version || option.title}</option>)}</select></label>)}<p>{scopeMessage}</p></div>}
        {blocked && <div className="ss-source__inspector" role="status">Your browser blocked the window. Allow popups for this site, then try again.</div>}
        {findOpen && <SuiteScriptFind value={source} from={HEADER.length + 1} focusReplace={findReplace} selection={() => [textarea.current?.selectionStart ?? 0, textarea.current?.selectionEnd ?? 0]} onSelect={reveal} onReplace={(start, end, text) => { setEditorValue(sourceRef.current.slice(0, start) + text + sourceRef.current.slice(end)); reveal(start, start + text.length); }} onReplaceAll={next => setEditorValue(next)} onClose={() => { setFindOpen(false); textarea.current?.focus(); }} />}
        {inspector && <div className="ss-source__inspector" aria-label="SuiteScript outline">{outline.length ? outline.map(row => <button type="button" key={row.line} onClick={() => { goToLine(row.line); setInspector(null); }}><span>{row.line}</span>{row.label}</button>) : <p>No commands yet. Type @ to add one.</p>}</div>}
        {showProblem && actionError && !loadError && <div className="sss-note is-error" role="status"><p><strong>The lesson isn’t updated yet.</strong> {issues.length ? `Line ${issues[0].line}: ${issues[0].text}` : actionError} The lesson keeps its last saved version until this is fixed.</p>{issues.length > 0 && <button type="button" onClick={() => goToLine(issues[0].line)}>Go to line {issues[0].line}</button>}</div>}
        {outsideChange !== null && <div className="sss-note" role="status"><p><strong>The lesson changed.</strong> Your script has changes that aren’t saved, so it wasn’t updated.</p><button type="button" onClick={() => adopt(outsideChange, kind === 'task' ? activeIds.current : suiteScriptScopeIds(rowsRef.current, choicesRef.current))}>Use the lesson’s version</button><button type="button" onClick={() => setOutsideChange(null)}>Keep mine</button></div>}
        {pastes.length > 0 && <ul className="sss-pastes" aria-label="Pasted text">{pastes.map(item => <li key={item.id} className="sss-paste">
          <span className="sss-paste__icon" aria-hidden="true"><SuiteScriptIcon name="file" size={20} /></span>
          <span className="sss-paste__text"><strong title={item.name}>{item.name}</strong><span>{pasteSize(item.text)}</span></span>
          <button type="button" className="sss-paste__use" onClick={() => takePaste(item)}>{item.script ? 'Compare and use' : 'Put it in the script'}</button>
          <button type="button" className="sss-paste__remove" aria-label={`Remove ${item.name}`} data-tip="Remove" onClick={() => setPastes(list => list.filter(entry => entry.id !== item.id))}><SuiteScriptIcon name="close" size={15} /></button>
        </li>)}</ul>}
        {loading ? <div className="sss-loading" role="status">Opening SuiteScript…</div> : loadError ? <div className="sss-loading" role="alert">{loadError}</div> : tab === 'fit' ? <div className="sss-fit"><A4FitPanel bundle={valid ? parsed.bundle : parseSuiteScriptBundle(lastGood.current, SUITE_TYPES).bundle} classId={classId} onSelectComponent={selectPaperComponent} onApply={bundle => setEditorValue(toSuiteScriptBundle(bundle, SUITE_TYPES))} /></div> : <div className={`ss-source__workspace${preview && showPreview ? ' has-preview' : ''}`}><div className={`ss-source__codebox${wrap ? '' : ' is-nowrap'}`} style={{ ['--ss-font' as string]: `${fontSize}px` }}><div className="ss-source__current" style={{ top: currentTop - scrollTop }} /><div ref={gutter} className="ss-source__gutter">{visibleLines.map((line, index) => { const sourceLine = foldedEnd > foldedStart! && index > foldedStart! ? index + foldedEnd - foldedStart! : index; const canFold = foldEnd(sourceLines, sourceLine) > sourceLine; return <div key={index} className={issues.some(issue => issue.line === sourceLine + 1) ? 'ss-source__gutter-error' : ''} title={issues.filter(issue => issue.line === sourceLine + 1).map(issue => issue.text).join('\n')}>{canFold && <button type="button" className="ss-source__fold" aria-label={`${foldedStart === sourceLine ? 'Expand' : 'Collapse'} line ${sourceLine + 1}`} onClick={() => setFoldedStart(foldedStart === sourceLine ? null : sourceLine)}><SuiteScriptIcon name={foldedStart === sourceLine ? 'right' : 'down'} size={12} /></button>}<span className="ss-source__line-number">{sourceLine + 1}</span><span className="sss-line-measure" style={{ width: Math.max(80, codeWidth - 40), fontSize }}>{line || '\u00a0'}</span></div>; })}</div><div ref={codePane} className="ss-source__codepane"><pre ref={highlightRef} className="ss-source__highlight" aria-hidden="true" dangerouslySetInnerHTML={{ __html: highlight(visibleValue) }} /><textarea ref={textarea} className="ss-source__textarea" wrap={wrap ? 'soft' : 'off'} aria-label="SuiteScript source" aria-autocomplete="list" aria-expanded={!!suggestion} value={visibleValue} readOnly={foldedStart !== null} spellCheck={spellcheck} onChange={event => { setEditorValue(event.target.value); setCaret(event.target.selectionStart); }} onClick={event => setCaret(event.currentTarget.selectionStart)} onKeyUp={event => setCaret(event.currentTarget.selectionStart)} onScroll={event => { setScrollTop(event.currentTarget.scrollTop); if (highlightRef.current) { highlightRef.current.scrollTop = event.currentTarget.scrollTop; highlightRef.current.scrollLeft = event.currentTarget.scrollLeft; } if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop; }} onPaste={event => { const text = event.clipboardData.getData('text/plain'); if (receivePaste(text, event.currentTarget.selectionStart, event.currentTarget.selectionEnd)) { event.preventDefault(); return; } if (text === HEADER || text.startsWith(`${HEADER}\n`)) { event.preventDefault(); pasteText(text); } }} onKeyDown={event => {
          if (suggestionKey(event, suggestion, suggestIndex, setSuggestIndex, choose, () => setSuggestClosedAt(caret))) return;
          const modifier = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
          // The first line, “SuiteScript v1”, stays: Backspace and Delete (with Ctrl or not) stop at it.
          const field = event.currentTarget, headEnd = HEADER.length + 1;
          if ((event.key === 'Backspace' || event.key === 'Delete') && (field.selectionStart < headEnd || (event.key === 'Backspace' && field.selectionStart === headEnd && field.selectionEnd === headEnd))) {
            event.preventDefault();
            if (field.selectionEnd > headEnd) setEditorValue(source.slice(0, headEnd) + source.slice(field.selectionEnd), headEnd);
            return;
          }
          if (modifier && (key === 'z' || key === 'y')) { event.preventDefault(); travelHistory(key === 'y' || event.shiftKey ? 1 : -1); }
          else if (modifier && ['b', 'i', 'u'].includes(key)) { const field = event.currentTarget, from = field.selectionStart, to = field.selectionEnd; if (from !== to) { event.preventDefault(); pasteText(`@${({ b: 'bold', i: 'italic', u: 'underline' } as Record<string, string>)[key]}(${JSON.stringify(source.slice(from, to))})`); } }
          else if (event.key === 'Tab') { event.preventDefault(); const field = event.currentTarget, places = [...source.matchAll(/‹[^›]+›/g)], match = event.shiftKey ? [...places].reverse().find(item => item.index! < field.selectionStart) : places.find(item => item.index! >= field.selectionEnd); if (match) select(match.index!, match.index! + match[0].length); else if (!event.shiftKey) pasteText('  '); }
          else if (event.key === 'Enter') { event.preventDefault(); const before = source.slice(0, event.currentTarget.selectionStart), indent = before.split('\n').at(-1)?.match(/^\s*/)?.[0] ?? ''; pasteText(`\n${indent}${/[([{]\s*$/.test(before) ? '  ' : ''}`); }
        }} />{suggestion && <SuiteScriptSuggestionList state={suggestion} index={suggestIndex} onChoose={choose} />}</div>{showMap && <SuiteScriptMinimap lines={visibleLines} problemLines={issues.map(issue => issue.line)} currentLine={currentLine} scroller={textarea} scrollTop={scrollTop} />}</div>{preview && showPreview && <aside className="sss-preview" aria-label="Paper preview"><header><strong>Paper preview</strong><span>{saving ? 'Saving…' : actionError ? 'The last working version' : 'Up to date'}</span></header>{preview}</aside>}</div>}
        {problemsOpen && <SuiteScriptProblems problems={explainProblems(source, problems)} onGo={goToLine} onFix={issues.length ? () => setRepairOpen(true) : undefined} onClose={() => setProblemsOpen(false)} />}
        <div className="ss-source__status"><button type="button" className={actionError ? 'is-error' : 'is-ready'} aria-expanded={problemsOpen} onClick={() => setProblemsOpen(open => !open)}>{actionError ? `${problems.length} problem${problems.length === 1 ? '' : 's'}` : saving ? 'Saving…' : 'Saved'}</button><span>Ln {currentLine}</span><span title={scopeMessage}>{kind === 'task' ? rows[0]?.version || 'Selected task' : `${ids.length} tasks`}</span><span className="ss-source__version">SuiteScript v1</span></div>
        {paletteOpen && <SuiteScriptPalette actions={actions} onClose={() => setPaletteOpen(false)} />}
        {recovery && !repairOpen && <SuiteScriptRecovery problems={explainProblems(source, problems).map(problemText)} closing={recovery === 'close'} onGo={line => { setDismissedError(actionError); setRecovery(null); goToLine(line); }} onRepair={issues.length ? () => { setRecovery(null); setRepairOpen(true); } : undefined} onContinue={() => { setDismissedError(actionError); setRecovery(null); textarea.current?.focus(); }} onRestore={() => { setEditorValue(lastGood.current); setRecovery(null); }} onClose={() => { rememberSession(); onClose(savedAny.current); }} />}
        {answer !== null && <SuiteScriptAnswerReview before={source} after={answer} onUse={() => setEditorValue(answer, 0)} onClose={() => setAnswer(null)} />}
        {repairOpen && <SuiteScriptRepair source={source} problems={problems} scope={kind} destination={repairDestination} validate={candidate => { const checked = parseSuiteScriptBundle(candidate, SUITE_TYPES); if (checked.errors.length || checked.bundle?.kind !== kind || checked.bundle.kind === 'activity' && checked.bundle.activity.tasks.length !== ids.length) throw new Error(`The proposed repair still has problems: ${checked.errors.join(' ') || 'The task scope changed.'}`); }} onApply={candidate => setEditorValue(candidate)} onClose={() => setRepairOpen(false)} />}
      </div>
    </section>
  </div>;
  return popout ? <><div className="ss-popout-placeholder"><span>SuiteScript is open in its own window.</span><button type="button" onClick={() => popout.window.focus()}>Show window</button><button type="button" onClick={dock}>Dock back</button></div>{createPortal(editor, popout.target)}</> : <>{host.anchor}{createPortal(editor, document.body)}</>;
}
