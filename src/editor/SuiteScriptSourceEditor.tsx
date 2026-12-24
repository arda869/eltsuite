import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLivePopout } from '../components/LivePopout';
import { SuiteScriptAnswerReview, SuiteScriptRepair, useSuiteScriptRepairDestination } from './SuiteScriptRepair';
import { OwnAiWindow } from './OwnAiWindow';
import { SuiteScriptIcon, SuiteScriptPalette, SuiteScriptRecovery, type SuiteScriptAction } from './SuiteScriptTools';
import { SuiteScriptDock, SuiteScriptFind, SuiteScriptIdentity, SuiteScriptMini, SuiteScriptMinimap, SuiteScriptProblems, SuiteScriptWindowControls, explainProblems, problemText } from './SuiteScriptWorkbench';
import { SUITE_POPOUT_SIZES } from '../components/PopoutSizeSwitch';
import type { Editor, JSONContent } from '@tiptap/react';
import { AddWindow } from '../components/AddWindow';
import { FileBrowser } from '../components/FileBrowser';
import { FileIcon } from '../components/FileIcon';
import { auth } from '../lib/firebase';
import { libName, useDrive, useMyOrg, type DriveFolder } from '../lib/admin';
import { useFolderDocs, useMyDocs, type SharedDoc, type SharedFolder } from '../lib/sharedDocs';
import { parseSuiteScript, SUITE_SCRIPT_HEADER, type SuiteScriptTypes } from '../lib/suiteScript';
import { formatSuiteScript } from '../lib/suiteScriptFormat';
import { prettySuiteScript } from '../lib/suiteScriptPretty';
import { suiteScriptGuide, type SuiteScriptCatalogEntry } from '../lib/suiteScriptGuide';
import { ensureSuiteScriptReference, validSuiteScriptReference, type SuiteScriptDestination } from '../lib/suiteScriptReferences';
import type { ArchiveItem } from '../lib/archive';
import { CALENDAR_STARTER, CHART_STARTER, MAP_STARTER, TIMELINE_STARTER, findSuiteScriptSuggestion, formatNativeStarter, freshen, starterCatalog, starterFor, starterIds, SuiteScriptSuggestionList, type Suggestion, type SuggestionState } from './suiteScriptSuggest';
import './suite-script-source.css';

const HEADER_START = SUITE_SCRIPT_HEADER.length + 1;
const PROBLEM_WINDOW_DELAY = 20000;
const MAX_HISTORY = 120;
function foldEnd(lines: string[], start: number): number {
  if (!/^\s*@[\w-]+\(/.test(lines[start] ?? '')) return start;
  let depth = 0;
  let quoted = false;
  let escape = false;
  for (let row = start; row < lines.length; row++) {
    for (const char of lines[row]) {
      if (escape) { escape = false; continue; }
      if (quoted && char === '\\') { escape = true; continue; }
      if (char === '"') { quoted = !quoted; continue; }
      if (!quoted && char === '(') depth++;
      if (!quoted && char === ')') depth--;
    }
    if (depth <= 0) return row > start ? row : start;
  }
  return start;
}


type Prepared = { content: JSONContent[]; warnings?: string[] };
export type SuiteScriptSourceEditorProps = {
  editor: Editor;
  labels: SuiteScriptTypes;
  commands: SuiteScriptCatalogEntry[];
  /** Convert existing media to authorised typed references before code is shown. */
  loadSource: () => Promise<string>;
  /** Resolve file permissions and limit content to this editor's audience. */
  prepareContent: (parsed: JSONContent[]) => Promise<Prepared>;
  /** Apply an already validated document to the original field. May reject on an external edit. */
  applyContent: (content: JSONContent[]) => void | Promise<void>;
  onClose: () => void;
  /** Open “Use your own AI” over the editor as soon as it opens. */
  startWithOwnAi?: boolean;
  /** Where the field belongs to a task: switch to the whole task (title, type, who sees it, both instructions). */
  onWholeTask?: () => void;
  className?: string;
  title?: string;
  textOnly?: boolean;
  previewClassId?: string;
  /** Zero-based seat represented by the current learner version. */
  previewLearnerSeat?: number;
  /** A private teacher field must never be presented as learner-visible. */
  previewAudience?: 'learner' | 'teacher';
  /** File choices are shown only where the resolver can make them usable. */
  referenceDestination: SuiteScriptDestination;
  /** Optional host picker for saved questions and organisation-specific forms. */
  chooseDynamic?: (key: 'tt-org') => Promise<string | null>;
};

type Issue = { line: number; text: string };
type FileChoice = { kind: 'audio' | 'video' | 'image' | 'pdf'; start: number; end: number };

function sharedFileFits(doc: SharedDoc, kind: FileChoice['kind'], classId: string): boolean {
  const uid = auth.currentUser?.uid;
  if (!uid || (doc.owner !== uid && !doc.memberIds?.includes(uid))) return false;
  if (doc.kind === 'file' && doc.uploadStatus !== 'ready') return false;
  const sharedWithClass = !!doc.classes?.[classId]?.role;
  if (kind === 'pdf') return (sharedWithClass && doc.kind === 'pdf') || (doc.kind === 'file' && doc.file?.type === 'application/pdf');
  if (kind === 'image') return doc.kind === 'file' && ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(doc.file?.type ?? '');
  if (kind === 'audio') return doc.kind === 'file' && ['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/ogg'].includes(doc.file?.type ?? '');
  if (kind === 'video') return doc.kind === 'file' && ['video/mp4', 'video/webm'].includes(doc.file?.type ?? '');
  return false;
}

function SharedFileList({ kind, classId, files, busy, onPick, empty }: { kind: FileChoice['kind']; classId: string; files: SharedDoc[] | null; busy: boolean; onPick: (doc: SharedDoc) => void; empty: string }) {
  const [query, setQuery] = useState('');
  const shown = (files ?? []).filter(doc => sharedFileFits(doc, kind, classId) && doc.title.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="fb">
    <div className="fb-bar"><span className="fb-search"><input type="search" aria-label="Search files" placeholder="Search files" value={query} onChange={event => setQuery(event.target.value)} /></span></div>
    <div className="fb-scroll"><div className="fb-items list">
      {files === null ? <p className="hint fb-wait">Opening files…</p> : shown.length ? shown.map(doc => <button key={doc.id} type="button" className="fb-item" disabled={busy} onClick={() => onPick(doc)}><span className="fb-kind"><FileIcon kind={doc.kind} size={18} /></span><span className="fb-name">{doc.title}</span></button>) : <p className="hint fb-wait">{query ? 'No files match this search.' : empty}</p>}
    </div></div>
  </div>;
}

function MySharedFiles({ kind, classId, busy, onPick }: { kind: FileChoice['kind']; classId: string; busy: boolean; onPick: (doc: SharedDoc) => void }) {
  const { mine, withMe } = useMyDocs(auth.currentUser?.uid);
  const files = mine === null || withMe === null ? null : [...new Map([...mine, ...withMe].map(doc => [doc.id, doc])).values()];
  return <SharedFileList kind={kind} classId={classId} files={files} busy={busy} onPick={onPick} empty={kind === 'pdf' ? "No available PDFs here." : "No available files here."} />;
}

function OrgFolderFiles({ folder, uid, kind, classId, busy, onPick }: { folder: DriveFolder; uid: string; kind: FileChoice['kind']; classId: string; busy: boolean; onPick: (doc: SharedDoc) => void }) {
  const files = useFolderDocs(folder as unknown as SharedFolder, uid);
  return <SharedFileList kind={kind} classId={classId} files={files} busy={busy} onPick={onPick} empty={kind === 'pdf' ? 'No available PDFs in this folder.' : `No ${kind === 'image' ? 'pictures' : kind === 'audio' ? 'recordings' : 'videos'} in this folder.`} />;
}

function OrganisationFiles({ kind, classId, busy, onPick }: { kind: FileChoice['kind']; classId: string; busy: boolean; onPick: (doc: SharedDoc) => void }) {
  const org = useMyOrg();
  const folders = useDrive(org);
  const uid = auth.currentUser?.uid ?? '';
  const available = (folders ?? []).filter(folder => folder.owner === uid || (folder.memberIds ?? []).includes(uid));
  const [folderId, setFolderId] = useState('');
  const chosen = available.find(folder => folder.id === folderId) ?? available[0];
  if (!org) return <p className="hint fb-wait">Join an organisation to browse its files.</p>;
  if (!folders) return <p className="hint fb-wait">Opening {libName(org)}…</p>;
  if (!chosen) return <p className="hint fb-wait">No organisation folders are available to you.</p>;
  return <div className="fb"><div className="fb-bar"><nav className="fb-path" aria-label="Organisation folder">{available.map(folder => <button key={folder.id} type="button" className={chosen.id === folder.id ? 'on' : ''} onClick={() => setFolderId(folder.id)}>{folder.name}</button>)}</nav></div><OrgFolderFiles key={chosen.id} folder={chosen} uid={uid} kind={kind} classId={classId} busy={busy} onPick={onPick} /></div>;
}

function stripHeaders(value: string): string {
  let text = value.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  while (text === SUITE_SCRIPT_HEADER || text.startsWith(`${SUITE_SCRIPT_HEADER}\n`)) text = text === SUITE_SCRIPT_HEADER ? '' : text.slice(HEADER_START);
  return text;
}
function protectedSource(value: string): string {
  const normal = value.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const body = normal.startsWith(`${SUITE_SCRIPT_HEADER}\n`) ? normal.slice(HEADER_START) : normal === SUITE_SCRIPT_HEADER ? '' : normal;
  return `${SUITE_SCRIPT_HEADER}\n${stripHeaders(body)}`;
}
function lineAt(value: string, at: number): number { return value.slice(0, at).split('\n').length; }
function parseIssue(error: string): Issue {
  const match = error.match(/^Line (\d+):\s*(.*)$/s);
  return { line: match ? Number(match[1]) : 1, text: match ? match[2] : error };
}
function sourceIssues(value: string): Issue[] {
  const issues: Issue[] = [];
  value.split('\n').forEach((line, index) => {
    if (index > 0 && /^\s*SuiteScript v1(?:[ \t]+|$)/.test(line)) {
      issues.push({ line: index + 1, text: 'Extra SuiteScript v1 header. Keep the header on line 1 only; remove it from this line.' });
    }
  });
  const placeholder = /‹[^›]+›/g;
  for (const match of value.matchAll(placeholder)) issues.push({ line: lineAt(value, match.index), text: 'Fill this placeholder before the change can appear.' });
  for (const match of value.matchAll(/ELTSUITE-[A-Za-z0-9-]+/g)) {
    if (!validSuiteScriptReference(match[0])) issues.push({ line: lineAt(value, match.index), text: 'This file reference has an invalid check digit. Choose the exact file again.' });
  }
  return issues;
}
function collectInternalIds(value: unknown, output = new Set<string>()): Set<string> {
  if (Array.isArray(value)) { value.forEach(item => collectInternalIds(item, output)); return output; }
  if (!value || typeof value !== 'object') return output;
  for (const [key, item] of Object.entries(value)) {
    if (['id', 'activityItemId', 'docKey'].includes(key) && typeof item === 'string' && item) output.add(item);
    collectInternalIds(item, output);
  }
  return output;
}
function remapIds(content: JSONContent[], originals: Set<string>, generated: Map<string, string>): JSONContent[] {
  const seen = new Set<string>();
  const replaceStrings = (value: unknown, map: Map<string, string>): unknown => {
    if (typeof value === 'string') return map.get(value) ?? value;
    if (Array.isArray(value)) return value.map(item => replaceStrings(item, map));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'text' ? item : replaceStrings(item, map)]));
  };
  return content.map((block, index) => {
    const map = new Map<string, string>();
    const ids = collectInternalIds(block);
    for (const id of ids) {
      const duplicate = seen.has(id);
      seen.add(id);
      if (!duplicate && (!starterIds.has(id) || originals.has(id))) continue;
      const key = `${index}:${id}`;
      if (!generated.has(key)) generated.set(key, crypto.randomUUID().replace(/-/g, '').slice(0, 12));
      map.set(id, generated.get(key)!);
    }
    return map.size ? replaceStrings(block, map) as JSONContent : block;
  });
}
function aiInstructions(commands: SuiteScriptCatalogEntry[], textOnly: boolean): string {
  if (textOnly) return `${SUITE_SCRIPT_HEADER}\nWrite one instruction as ordinary prose with inline @bold, @italic, @underline, @strike, @audio or @video commands. Use exact authorised ELTSUITE references for media. Keep short commands within prose; break commands with several fields or nested data into indented lines without splitting quoted text. Do not add headings, questions, blocks, another learner version, private notes or activity metadata. Return the SuiteScript v1 line followed by only the instruction, in one code block.`;
  const starters = starterCatalog.map(item => `${item.section} — ${item.label} [${item.key}]\n${item.key === 'tt-org' ? 'Choose the actual item in ELT Suite. Do not invent its private ID.' : item.key === 'timeline' ? TIMELINE_STARTER : item.key === 'chart' ? CHART_STARTER : item.key === 'map' ? MAP_STARTER : item.key === 'calendar' || item.key === 'calendar-q' ? CALENDAR_STARTER : item.key === 'image' ? '@image("‹Choose an image›", alt: "‹Describe the image›")' : item.key === 'pdf' ? '@pdf("‹Type a PDF reference›")' : item.body ? formatNativeStarter(item.body) : ''}`).join('\n\n');
  return `${suiteScriptGuide(commands)}\n\nCOMPLETE NATIVE STARTERS (${starterCatalog.length} Add entries)\nThese are genuine starting structures from the editor insertion registry. Replace visible sample content, but keep each native data shape. An existing media file needs its exact authorised ELTSUITE reference. A timeline can contain any number of named marks in its marks list.\n\n${starters}`;
}
function escaped(text: string): string { return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char)); }
// Colours the code the way a code editor does: commands, keys, text in quotes, numbers and true/false.
// Prose stays plain. Brackets take one of three colours by how deep they are, the pair around the
// cursor is marked, and indentation inside a command shows faint guides.
function bracketPairs(text: string): Map<number, number> {
  const pairs = new Map<number, number>(); const stack: number[] = []; let quoted = false;
  for (let i = text.indexOf('\n') + 1; i > 0 && i < text.length; i++) {
    const c = text[i];
    if (!stack.length) {
      if (c === '@' && text[i + 1] === '@') { i++; continue; }
      if (c === '@') { const m = /^@[A-Za-z][\w-]*\(/.exec(text.slice(i, i + 64)); if (m) { i += m[0].length - 1; stack.push(i); } }
      continue;
    }
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') { quoted = true; continue; }
    if (c === '(' || c === '[' || c === '{') stack.push(i);
    else if (c === ')' || c === ']' || c === '}') { const o = stack.pop(); if (o !== undefined) { pairs.set(o, i); pairs.set(i, o); } }
  }
  return pairs;
}
function matchAt(pairs: Map<number, number>, text: string, caret: number): [number, number] | null {
  for (const at of [caret - 1, caret]) {
    if (at >= 0 && '()[]{}'.includes(text[at] ?? '') && pairs.has(at)) return [at, pairs.get(at)!];
  }
  return null;
}
function highlighted(text: string, match: [number, number] | null = null): string {
  const firstBreak = text.indexOf('\n');
  const head = firstBreak < 0 ? text : text.slice(0, firstBreak);
  let html = `<span class="ss-hdr">${escaped(head)}</span>`;
  if (firstBreak < 0) return html + '\n';
  const marked = new Set(match ?? []);
  let depth = 0; let lineStart = true;
  const bracket = (c: string, at: number, d: number) => `<span class="ss-b${d % 3}${marked.has(at) ? ' ss-match' : ''}">${c}</span>`;
  for (let i = firstBreak; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') { html += '\n'; lineStart = true; continue; }
    if (lineStart && depth > 0 && c === ' ') {
      let j = i; while (text[j] === ' ') j++;
      html += `<span class="ss-indent">${text.slice(i, j)}</span>`; i = j - 1; lineStart = false; continue;
    }
    lineStart = false;
    if (depth === 0) {
      if (c === '@' && text[i + 1] === '@') { html += '@@'; i++; continue; }
      if (c === '@') {
        const m = /^@[A-Za-z][\w-]*(?=\()/.exec(text.slice(i, i + 64));
        if (m) { html += `<span class="ss-command">${escaped(m[0])}</span>`; i += m[0].length; html += bracket('(', i, 0); depth = 1; continue; }
      }
      html += escaped(c); continue;
    }
    if (c === '"') {
      let j = i + 1; while (j < text.length && text[j] !== '"' && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      const str = text.slice(i, Math.min(j + 1, text.length));
      const isKey = /^\s*:/.test(text.slice(j + 1, j + 8));
      html += `<span class="${isKey ? 'ss-key' : 'ss-string'}">${escaped(str)}</span>`; i = Math.min(j, text.length - 1); continue;
    }
    if ('([{'.includes(c)) { html += bracket(c, i, depth); depth++; continue; }
    if (')]}'.includes(c)) { depth = Math.max(0, depth - 1); html += bracket(c, i, depth); continue; }
    if (c === '@') { const m = /^@[A-Za-z][\w-]*(?=\()/.exec(text.slice(i, i + 64)); if (m) { html += `<span class="ss-command">${escaped(m[0])}</span>`; i += m[0].length - 1; continue; } }
    const word = /^(?:-?\d+(?:\.\d+)?|true|false|null)\b/.exec(text.slice(i, i + 24));
    if (word && !/[\w$]/.test(text[i - 1] ?? '')) { html += `<span class="ss-number">${word[0]}</span>`; i += word[0].length - 1; continue; }
    const key = /^[A-Za-z_$][\w$-]*(?=\s*:)/.exec(text.slice(i, i + 64));
    if (key && !/[\w$]/.test(text[i - 1] ?? '')) { html += `<span class="ss-key">${escaped(key[0])}</span>`; i += key[0].length - 1; continue; }
    html += c === ',' || c === ':' ? `<span class="ss-punct">${c}</span>` : escaped(c);
  }
  return html + '\n';
}

// Toolbar symbols, drawn to match the rest of ELT Suite rather than borrowed characters.
const Ti = ({ k }: { k: string }) => <SuiteScriptIcon name={k} />;
type FieldSession = { source: string; applied: string; history: string[]; index: number; host: string };
const fieldSessions = new WeakMap<Editor, FieldSession>();

export function SuiteScriptSourceEditor({ editor, labels, commands, loadSource, prepareContent, applyContent, onClose, startWithOwnAi = false, onWholeTask, className = '', title = 'SuiteScript', textOnly = false, referenceDestination, chooseDynamic }: SuiteScriptSourceEditorProps) {
  const inheritedRepairDestination = useSuiteScriptRepairDestination();
  const repairDestination = referenceDestination.mode === 'class' ? { kind: 'class' as const, classId: referenceDestination.classId } : referenceDestination.mode === 'resourceHub' ? { kind: 'resourceHub' as const } : inheritedRepairDestination;
  const [repairOpen, setRepairOpen] = useState(false);
  const [value, setValue] = useState(`${SUITE_SCRIPT_HEADER}\n`);
  const [loading, setLoading] = useState(true);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [caret, setCaret] = useState(HEADER_START);
  const [scrollTop, setScrollTop] = useState(0);
  const [codeWidth, setCodeWidth] = useState(0);
  const [currentTop, setCurrentTop] = useState(14);
  const [foldedStart, setFoldedStart] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionState | null>(null);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [findOpen, setFindOpen] = useState(false);
  const [spellcheck, setSpellcheck] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [ownAiOpen, setOwnAiOpen] = useState(startWithOwnAi);
  const [answer, setAnswer] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [recoveryClosing, setRecoveryClosing] = useState(false);
  const [dismissedIssue, setDismissedIssue] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspector, setInspector] = useState<'outline' | null>(null);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [findReplace, setFindReplace] = useState(false);
  const [showMap, setShowMap] = useState(() => { try { return localStorage.getItem('ss.minimap') !== 'off'; } catch { return true; } });
  const { popout, popOut, dock, blocked, size: popSize, resize: resizePop } = useLivePopout(`suite-field-${title}`, { title: `${title} · SuiteScript`, className: 'ss-popout-body', sizes: SUITE_POPOUT_SIZES, sizeKey: 'suitescript', defaultSize: 'wide' });
  const [fileChoice, setFileChoice] = useState<FileChoice | null>(null);
  const [fileSource, setFileSource] = useState<'my' | 'org'>('my');
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [selectedIssue, setSelectedIssue] = useState<number | null>(null);
  // Code editor comforts: text size, wrapping long lines, go to a line, and how much is selected.
  const [fontSize, setFontSize] = useState(() => { try { return Math.min(16, Math.max(11, Number(localStorage.getItem('ss.fontSize')) || 13)); } catch { return 13; } });
  const [wrap, setWrap] = useState(() => { try { return localStorage.getItem('ss.wrap') !== 'off'; } catch { return true; } });
  const [gotoOpen, setGotoOpen] = useState(false);
  const [gotoText, setGotoText] = useState('');
  const [selection, setSelection] = useState(0);
  const [note, setNote] = useState('');
  useEffect(() => { try { localStorage.setItem('ss.fontSize', String(fontSize)); localStorage.setItem('ss.wrap', wrap ? 'on' : 'off'); localStorage.setItem('ss.minimap', showMap ? 'on' : 'off'); } catch { /* private browsing */ } }, [fontSize, wrap, showMap]);
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(''), 2200); return () => window.clearTimeout(t); }, [note]);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const codePane = useRef<HTMLDivElement>(null);
  const loadRef = useRef(loadSource);
  const prepareRef = useRef(prepareContent);
  const applyRef = useRef(applyContent);
  const valueRef = useRef(value);
  const revision = useRef(0);
  const applyQueue = useRef<Promise<void>>(Promise.resolve());
  const saveTimer = useRef<number>();
  const alive = useRef(true);
  const applied = useRef('');
  const history = useRef<string[]>([]);
  const historyIndex = useRef(-1);
  const lastHost = useRef(JSON.stringify(editor.getJSON()));
  const originalIds = useRef(collectInternalIds(editor.getJSON().content ?? []));
  const generatedIds = useRef(new Map<string, string>());
  const sourceLines = value.split('\n');
  const foldedEnd = foldedStart === null ? -1 : foldEnd(sourceLines, foldedStart);
  const visibleLines = foldedEnd > foldedStart! ? [...sourceLines.slice(0, foldedStart! + 1), `  … ${foldedEnd - foldedStart!} lines folded`, ...sourceLines.slice(foldedEnd + 1)] : sourceLines;
  const visibleValue = visibleLines.join('\n');
  const currentLine = lineAt(value, caret);
  useLayoutEffect(() => {
    const pane = codePane.current;
    if (!pane) return;
    const observer = new ResizeObserver(() => setCodeWidth(pane.clientWidth));
    observer.observe(pane);
    setCodeWidth(pane.clientWidth);
    return () => observer.disconnect();
  }, [loading, popout]);
  useLayoutEffect(() => {
    const row = gutter.current?.children[currentLine - 1] as HTMLElement | undefined;
    setCurrentTop(row ? row.offsetTop : 14 + (currentLine - 1) * 24);
  }, [currentLine, visibleValue, codeWidth]);
  prepareRef.current = prepareContent;
  applyRef.current = applyContent;

  useEffect(() => {
    let active = true; alive.current = true;
    void loadRef.current().then(source => {
      if (!active) return;
      const next = protectedSource(source);
      lastHost.current = JSON.stringify(editor.getJSON());
      const cached = fieldSessions.get(editor);
      const sameHost = cached?.host === JSON.stringify(editor.getJSON());
      const recovered = sameHost ? cached!.source : next;
      history.current = cached ? [...cached.history.slice(0, cached.index + 1), ...(cached.history[cached.index] === recovered ? [] : [recovered])].slice(-MAX_HISTORY) : [recovered];
      historyIndex.current = history.current.length - 1;
      valueRef.current = recovered; applied.current = sameHost ? cached!.applied : next;
      setValue(recovered); setLoading(false);
      window.setTimeout(() => textarea.current?.focus(), 0);
    }).catch(error => {
      if (!active) return;
      const message = error instanceof Error ? error.message : 'Could not prepare this field for SuiteScript.';
      setLoadError(referenceDestination.mode !== 'class' && /file|picture|recording|media|pdf|reference|shared document/i.test(message)
        ? 'File editing in SuiteScript is available in Classes only. This item is unchanged. Use the rich text editor here.'
        : message);
      setLoading(false);
    });
    return () => { active = false; alive.current = false; revision.current++; window.clearTimeout(saveTimer.current); rememberSession(); };
  }, []);

  const available = useMemo(() => {
    const keys = new Set(commands.map(command => command.key));
    return textOnly ? [] : starterCatalog.filter(item => keys.has(item.key) && (item.body || item.key === 'timeline' || item.key === 'chart' || item.key === 'map' || item.key === 'calendar' || item.key === 'calendar-q' || item.key === 'image' || item.key === 'pdf' || (item.key === 'tt-org' && chooseDynamic)));
  }, [commands, textOnly, chooseDynamic]);

  function rememberSession() {
    if (!history.current.length) return;
    fieldSessions.set(editor, { source: valueRef.current, applied: applied.current, history: [...history.current], index: historyIndex.current, host: lastHost.current });
  }
  async function saveCurrent(next: string, generation = revision.current): Promise<boolean> {
    const parsed = parseSuiteScript(next, labels);
    const nextIssues = [...sourceIssues(next), ...parsed.errors.map(parseIssue)];
    setIssues(nextIssues);
    if (nextIssues.length) { setBusy(false); return false; }
    if (next === applied.current) { setBusy(false); setStatusError(''); return true; }
    setBusy(true);
    try {
      const prepared = await prepareRef.current(remapIds(parsed.content, originalIds.current, generatedIds.current));
      if (generation !== revision.current || next !== valueRef.current) return false;
      if (prepared.warnings?.length) { setWarnings(prepared.warnings); setStatusError(''); setBusy(false); return false; }
      editor.schema.nodeFromJSON({ type: 'doc', content: prepared.content.length ? prepared.content : [{ type: 'paragraph' }] }).check();
      let didApply = false;
      const applyCurrent = async () => {
        if (generation !== revision.current || next !== valueRef.current || next === applied.current) return;
        if (JSON.stringify(editor.getJSON()) !== lastHost.current) throw new Error('This field changed outside SuiteScript. Keep your draft and reopen the field to review the latest version.');
        await applyRef.current(prepared.content);
        lastHost.current = JSON.stringify(editor.getJSON());
        // A later invalid edit must not erase knowledge of the last completed save.
        applied.current = next; didApply = true; rememberSession();
      };
      const queued = applyQueue.current.then(applyCurrent, applyCurrent);
      applyQueue.current = queued.then(() => {}, () => {});
      await queued;
      if (!alive.current || generation !== revision.current || next !== valueRef.current) return false;
      setWarnings([]); setStatusError(''); setBusy(false);
      return didApply || next === applied.current;
    } catch (error) {
      if (alive.current && generation === revision.current && next === valueRef.current) { setStatusError(error instanceof Error ? error.message : String(error)); setBusy(false); }
      return false;
    }
  }
  useEffect(() => {
    if (loading || !history.current.length) return;
    const generation = ++revision.current;
    const parsed = parseSuiteScript(value, labels);
    const nextIssues = [...sourceIssues(value), ...parsed.errors.map(parseIssue)];
    setIssues(nextIssues); setWarnings([]);
    rememberSession();
    if (nextIssues.length) { setBusy(false); return; }
    if (value === applied.current) { setBusy(false); setStatusError(''); return; }
    setBusy(true);
    saveTimer.current = window.setTimeout(() => { void saveCurrent(value, generation); }, 180);
    return () => window.clearTimeout(saveTimer.current);
  }, [value, labels, loading, editor]);
  useEffect(() => {
    if (loading || loadError || (!issues.length && !statusError && !warnings.length) || dismissedIssue === value || confirmClose || ownAiOpen || answer !== null) return;
    // The window never jumps in mid-word: the status bar and the line show the problem at once,
    // the window only when the same problem is still there after 20 seconds, or on close.
    const timer = window.setTimeout(() => { setRecoveryClosing(false); setConfirmClose(true); }, PROBLEM_WINDOW_DELAY);
    return () => window.clearTimeout(timer);
  }, [value, loading, loadError, issues, statusError, warnings, dismissedIssue, confirmClose, ownAiOpen, answer]);

  function remember(next: string) {
    if (history.current[historyIndex.current] !== next) {
      revision.current++;
      history.current = [...history.current.slice(0, historyIndex.current + 1), next].slice(-MAX_HISTORY);
      historyIndex.current = history.current.length - 1;
    }
    valueRef.current = next; setValue(next); setConfirmClose(false); rememberSession();
  }
  function reveal(start: number, end: number) {
    const node = textarea.current; if (!node) return;
    setFoldedStart(null);
    window.requestAnimationFrame(() => {
      node.setSelectionRange(start, end); setCaret(start);
      const line = lineAt(valueRef.current, start), row = gutter.current?.children[line - 1] as HTMLElement | undefined;
      const top = row ? row.offsetTop : (line - 1) * 24;
      if (top < node.scrollTop || top > node.scrollTop + node.clientHeight - 48) node.scrollTop = Math.max(0, top - node.clientHeight / 3);
    });
  }
  function select(start: number, end = start) { window.requestAnimationFrame(() => { textarea.current?.focus(); textarea.current?.setSelectionRange(start, end); setCaret(start); }); }
  function replaceRange(start: number, end: number, text: string) {
    const a = Math.max(HEADER_START, start), b = Math.max(a, end);
    const next = valueRef.current.slice(0, a) + text + valueRef.current.slice(b);
    remember(protectedSource(next)); select(a + text.length);
  }
  function insert(text: string) {
    const node = textarea.current; if (!node) return;
    replaceRange(node.selectionStart, node.selectionEnd, stripHeaders(text));
    setSuggestions(null);
  }
  function undo() { if (historyIndex.current <= 0) return; revision.current++; historyIndex.current--; valueRef.current = history.current[historyIndex.current]; setValue(valueRef.current); select(Math.min(textarea.current?.selectionStart ?? HEADER_START, valueRef.current.length)); }
  function formatCode() {
    try {
      const formatted = formatSuiteScript(valueRef.current, labels);
      if (formatted !== valueRef.current) { remember(formatted); setFoldedStart(null); select(Math.min(textarea.current?.selectionStart ?? HEADER_START, formatted.length)); }
      setStatusError(''); setNote(formatted !== valueRef.current ? 'Formatted' : 'Already formatted');
    } catch (error) { setStatusError(error instanceof Error ? error.message : String(error)); }
  }
  function redo() { if (historyIndex.current >= history.current.length - 1) return; revision.current++; historyIndex.current++; valueRef.current = history.current[historyIndex.current]; setValue(valueRef.current); select(Math.min(textarea.current?.selectionStart ?? HEADER_START, valueRef.current.length)); }
  function movePlaceholder(reverse = false) {
    const node = textarea.current; if (!node) return false;
    const places = [...valueRef.current.matchAll(/‹[^›]+›/g)].map(match => ({ start: match.index, end: match.index + match[0].length }));
    const found = reverse ? places.filter(place => place.start < node.selectionStart).at(-1) : places.find(place => place.start >= node.selectionEnd);
    if (!found) return false;
    select(found.start, found.end); return true;
  }
  function insertTemplate(body: string, start: number, end: number) {
    replaceRange(start, end, body); setSuggestions(null);
    const place = /‹[^›]+›/.exec(body);
    if (place) select(start + place.index, start + place.index + place[0].length);
  }
  // Line-based edits, as in a code editor. Line 1 (the SuiteScript v1 line) never moves.
  function linesAround(a: number, b: number): [number, number] {
    const v = valueRef.current;
    const start = Math.max(HEADER_START, v.lastIndexOf('\n', a - 1) + 1);
    const lastEnd = b > a && v[b - 1] === '\n' ? b - 1 : b;
    let end = v.indexOf('\n', lastEnd); if (end < 0) end = v.length;
    return [start, end];
  }
  function indentLines(out: boolean) {
    const node = textarea.current; if (!node) return;
    const [start, end] = linesAround(node.selectionStart, node.selectionEnd);
    const block = valueRef.current.slice(start, end);
    const next = block.split('\n').map(line => out ? line.replace(/^ {1,2}/, '') : (line ? '  ' + line : line)).join('\n');
    replaceRange(start, end, next); select(start, start + next.length);
  }
  function moveLines(dir: -1 | 1, copy = false) {
    const node = textarea.current; if (!node) return;
    const v = valueRef.current;
    const [start, end] = linesAround(node.selectionStart, node.selectionEnd);
    const block = v.slice(start, end);
    const offset = node.selectionStart - start, length = node.selectionEnd - node.selectionStart;
    if (copy) { replaceRange(end, end, '\n' + block); const at = dir > 0 ? end + 1 + offset : start + offset; select(at, at + length); return; }
    if (dir < 0) {
      if (start <= HEADER_START) return;
      const prevStart = Math.max(HEADER_START, v.lastIndexOf('\n', start - 2) + 1);
      const prev = v.slice(prevStart, start - 1);
      replaceRange(prevStart, end, block + '\n' + prev); select(prevStart + offset, prevStart + offset + length);
    } else {
      if (end >= v.length) return;
      let nextEnd = v.indexOf('\n', end + 1); if (nextEnd < 0) nextEnd = v.length;
      const after = v.slice(end + 1, nextEnd);
      replaceRange(start, nextEnd, after + '\n' + block); const at = start + after.length + 1 + offset; select(at, at + length);
    }
  }
  function deleteLines() {
    const node = textarea.current; if (!node) return;
    const [start, end] = linesAround(node.selectionStart, node.selectionEnd);
    const v = valueRef.current;
    replaceRange(start, Math.min(v.length, end + 1), ''); select(Math.min(start, valueRef.current.length));
  }
  function goToLine(n: number) {
    const lines = valueRef.current.split('\n');
    const line = Math.max(1, Math.min(lines.length, Math.round(n) || 1));
    const at = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0);
    setFoldedStart(null); select(Math.max(HEADER_START, at), Math.max(HEADER_START, at) + (lines[line - 1]?.length ?? 0));
  }
  function selectNextMatch() {
    const node = textarea.current; if (!node) return;
    const word = node.selectionStart === node.selectionEnd
      ? (/[\w-]+$/.exec(valueRef.current.slice(0, node.selectionStart))?.[0] ?? '') + (/^[\w-]+/.exec(valueRef.current.slice(node.selectionStart))?.[0] ?? '')
      : valueRef.current.slice(node.selectionStart, node.selectionEnd);
    if (!word) return;
    if (node.selectionStart === node.selectionEnd) { const a = node.selectionStart - (/[\w-]+$/.exec(valueRef.current.slice(0, node.selectionStart))?.[0].length ?? 0); select(a, a + word.length); return; }
    let at = valueRef.current.indexOf(word, node.selectionEnd);
    if (at < HEADER_START) at = valueRef.current.indexOf(word, HEADER_START);
    if (at >= HEADER_START) select(at, at + word.length);
  }
  // Brackets and quotes come in pairs; Enter keeps the indentation and opens a bracket onto its own lines.
  const PAIR: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"' };
  function typePair(key: string, node: HTMLTextAreaElement): boolean {
    const v = valueRef.current, a = node.selectionStart, b = node.selectionEnd;
    if (a < HEADER_START) return false;
    if (a !== b && PAIR[key]) { replaceRange(a, b, key + v.slice(a, b) + PAIR[key]); select(a + 1, b + 1); return true; }
    const next = v[a] ?? '', prev = v[a - 1] ?? '';
    if ((key === ')' || key === ']' || key === '}' || key === '"') && next === key) {
      if (key !== '"' || ((v.slice(v.lastIndexOf('\n', a - 1) + 1, a).replace(/\\./g, '').match(/"/g) ?? []).length % 2 === 1)) { select(a + 1); return true; }
    }
    if (!PAIR[key]) return false;
    if (key === '"') {
      const before = v.slice(v.lastIndexOf('\n', a - 1) + 1, a).replace(/\\./g, '');
      const insideString = (before.match(/"/g) ?? []).length % 2 === 1;
      const insideCommand = /@[A-Za-z][\w-]*\(/.test(v.slice(Math.max(0, v.lastIndexOf('\n@', a)), a)) || /^\s/.test(v.slice(v.lastIndexOf('\n', a - 1) + 1, a + 1));
      if (insideString || /[\w\\]/.test(prev) || !insideCommand) return false;
    }
    if (/[\w]/.test(next)) return false;
    replaceRange(a, b, key + PAIR[key]); select(a + 1); return true;
  }
  function smartEnter(node: HTMLTextAreaElement): boolean {
    const v = valueRef.current, a = node.selectionStart, b = node.selectionEnd;
    if (a < HEADER_START) return false;
    const lineStart = v.lastIndexOf('\n', a - 1) + 1;
    const indent = /^ */.exec(v.slice(lineStart, a))![0];
    const prev = v.slice(lineStart, a).trimEnd().slice(-1);
    const next = v.slice(b).trimStart()[0] ?? '';
    if ('([{'.includes(prev) && prev) {
      const inner = indent + '  ';
      if (next && PAIR[prev] === next && v.slice(b, v.indexOf(next, b)).trim() === '') { const close = v.indexOf(next, b); replaceRange(a, close, '\n' + inner + '\n' + indent); select(a + 1 + inner.length); return true; }
      replaceRange(a, b, '\n' + inner); return true;
    }
    if (!indent) return false;
    replaceRange(a, b, '\n' + indent); return true;
  }
  function syncCaret() { const node = textarea.current; if (!node) return; setCaret(node.selectionStart); setSelection(node.selectionEnd - node.selectionStart); }
  function syncScroll() {
    const node = textarea.current; if (!node) return;
    setScrollTop(node.scrollTop);
    if (mirror.current) { mirror.current.scrollTop = node.scrollTop; mirror.current.scrollLeft = node.scrollLeft; }
    if (gutter.current) gutter.current.scrollTop = node.scrollTop;
  }

  const suggestion = useMemo((): SuggestionState | null => {
    if (loading || fileChoice || findOpen) return null;
    return findSuiteScriptSuggestion({ value, caret, available, textOnly, node: textarea.current, fontSize });
  }, [available, caret, fileChoice, findOpen, loading, textOnly, value, fontSize]);

  useEffect(() => { setSuggestions(suggestion); setSuggestionIndex(0); }, [suggestion]);

  async function choose(item: Suggestion, start: number, end: number) {
    setSuggestions(null);
    if (item.kind === 'file') {
      if (item.fileAction === 'type') { textarea.current?.focus(); return; }
      const before = valueRef.current.slice(0, start);
      const match = before.match(/@(audio|video|image|pdf)\("$/);
      const kind = match?.[1] as FileChoice['kind'] | undefined;
      if (kind) { setFileSource('my'); setFileChoice({ kind, start, end }); }
      return;
    }
    if (item.kind === 'dynamic') {
      if (!chooseDynamic) return;
      try { const body = await chooseDynamic(item.key as 'tt-org'); if (body) insertTemplate(body, start, end); }
      catch (error) { setStatusError(error instanceof Error ? error.message : String(error)); }
      return;
    }
    if (item.kind === 'question') {
      const from = valueRef.current.lastIndexOf('\n', start - 1) + 1;
      const lineEnd = valueRef.current.indexOf('\n', end);
      insertTemplate(freshen(item.body ?? ''), from, lineEnd < 0 ? valueRef.current.length : lineEnd);
      return;
    }
    const body = item.body ?? starterFor(starterCatalog.find(starter => starter.key === item.key) ?? { key: item.key, label: item.label, section: '' });
    if (body) insertTemplate(body, start, end);
  }
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const key = event.key.toLowerCase();
    const mod = event.metaKey || event.ctrlKey;
    const node = event.currentTarget;
    const editable = foldedStart === null && !loading && !loadError;
    if (event.shiftKey && event.altKey && key === 'f') { event.preventDefault(); formatCode(); return; }
    if (mod && key === 'g') { event.preventDefault(); setGotoOpen(true); window.setTimeout(() => document.querySelector<HTMLInputElement>('.ss-source__goto input')?.focus(), 0); return; }
    if (mod && (key === '=' || key === '+')) { event.preventDefault(); setFontSize(size => Math.min(16, size + 1)); return; }
    if (mod && key === '-') { event.preventDefault(); setFontSize(size => Math.max(11, size - 1)); return; }
    if (mod && key === 'd') { event.preventDefault(); selectNextMatch(); return; }
    if (editable && !suggestions) {
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) { event.preventDefault(); moveLines(event.key === 'ArrowUp' ? -1 : 1, event.shiftKey); return; }
      if (mod && event.shiftKey && key === 'k') { event.preventDefault(); deleteLines(); return; }
      if (event.key === 'Tab' && node.value.slice(node.selectionStart, node.selectionEnd).includes('\n')) { event.preventDefault(); indentLines(event.shiftKey); return; }
      if (mod && (event.key === ']' || event.key === '[')) { event.preventDefault(); indentLines(event.key === '['); return; }
      if (!mod && !event.altKey && event.key.length === 1 && '()[]{}"'.includes(event.key) && typePair(event.key, node)) { event.preventDefault(); return; }
      if (event.key === 'Backspace' && node.selectionStart === node.selectionEnd && node.selectionStart > HEADER_START) {
        const v = valueRef.current, a = node.selectionStart;
        if (PAIR[v[a - 1]] && PAIR[v[a - 1]] === v[a]) { event.preventDefault(); replaceRange(a - 1, a + 1, ''); return; }
      }
      if (event.key === 'Enter' && !mod && !event.shiftKey && !event.altKey && smartEnter(node)) { event.preventDefault(); return; }
    }
    if ((event.metaKey || event.ctrlKey) && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
    if ((event.metaKey || event.ctrlKey) && key === 'y') { event.preventDefault(); redo(); return; }
    if ((event.metaKey || event.ctrlKey) && key === 'f') { event.preventDefault(); setFindReplace(false); setFindOpen(true); return; }
    if ((event.metaKey || event.ctrlKey) && key === 'h') { event.preventDefault(); setFindReplace(true); setFindOpen(true); return; }
    if (event.key === 'F8') { event.preventDefault(); const lines = issues.map(issue => issue.line); const here = lineAt(valueRef.current, event.currentTarget.selectionStart); const next = event.shiftKey ? [...lines].reverse().find(line => line < here) ?? lines.at(-1) : lines.find(line => line > here) ?? lines[0]; if (next) goToLine(next); return; }
    if ((event.metaKey || event.ctrlKey) && ['b', 'i', 'u'].includes(key) && event.currentTarget.selectionStart !== event.currentTarget.selectionEnd) {
      event.preventDefault(); const node = event.currentTarget, a = Math.max(HEADER_START, node.selectionStart), b = Math.max(HEADER_START, node.selectionEnd);
      const text = valueRef.current.slice(a, b).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
      replaceRange(a, b, `@${{ b: 'bold', i: 'italic', u: 'underline' }[key as 'b' | 'i' | 'u']}("${text}")`); return;
    }
    if (event.key === 'Tab' && event.shiftKey) { event.preventDefault(); setSuggestions(null); movePlaceholder(true); return; }
    if (suggestions && ['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setSuggestionIndex(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.items.length) % suggestions.items.length); return; }
    if (suggestions && ['Enter', 'Tab'].includes(event.key)) {
      if (event.key === 'Tab' && /^‹[^›]+›$/.test(valueRef.current.slice(event.currentTarget.selectionStart, event.currentTarget.selectionEnd))) { event.preventDefault(); setSuggestions(null); movePlaceholder(event.shiftKey); return; }
      event.preventDefault(); void choose(suggestions.items[suggestionIndex], suggestions.start, suggestions.end); return;
    }
    if (suggestions && event.key === 'Escape') { event.preventDefault(); setSuggestions(null); return; }
    if (event.key === 'Tab') { event.preventDefault(); if (!movePlaceholder(event.shiftKey) && !event.shiftKey) insert('  '); return; }
    if (event.key === 'Backspace' && event.currentTarget.selectionStart <= HEADER_START && event.currentTarget.selectionEnd <= HEADER_START) { event.preventDefault(); return; }
    if (event.key === 'Delete' && event.currentTarget.selectionStart < HEADER_START && event.currentTarget.selectionEnd <= HEADER_START) { event.preventDefault(); return; }
  }
  function changeSource(raw: string, selection: number) {
    const next = protectedSource(raw);
    remember(next);
    const at = Math.max(HEADER_START, Math.min(selection + next.length - raw.length, next.length));
    setCaret(at);
    if (next !== raw) select(at);
  }
  // Pasted commands arrive laid out on readable lines (format on paste), the words untouched.
  function pasteReady(text: string): string {
    const clean = text.replace(/\r\n?/g, '\n');
    if (!/^@[A-Za-z][\w-]*\(/m.test(clean) || clean.length < 90) return clean;
    try { return prettySuiteScript(`${SUITE_SCRIPT_HEADER}\n${stripHeaders(clean)}`).slice(SUITE_SCRIPT_HEADER.length + 1); } catch { return clean; }
  }
  async function close(after = onClose) {
    window.clearTimeout(saveTimer.current);
    if (loadError) { after(); return; }
    revision.current++;
    if (await saveCurrent(valueRef.current)) { rememberSession(); after(); }
    else { setRecoveryClosing(true); setConfirmClose(true); }
  }

  async function copy(text: string) { try { await navigator.clipboard.writeText(text); setStatusError(''); } catch { setStatusError('Clipboard access is unavailable. Use your browser’s Copy shortcut.'); } }
  async function paste() { try { insert(pasteReady(await navigator.clipboard.readText())); } catch { setStatusError('Use your browser’s Paste shortcut in the code area.'); } }
  async function pickFile(items: ArchiveItem[]) {
    const chosen = items[0]; if (!chosen || !fileChoice) return;
    setFileBusy(true); setFileError('');
    try {
      const ref = await ensureSuiteScriptReference('archive', chosen.id);
      if (!validSuiteScriptReference(ref)) throw new Error('The file reference could not be verified.');
      insertFileReference(ref);
    } catch (error) { setFileError(error instanceof Error ? error.message : String(error)); }
    finally { setFileBusy(false); }
  }
  function insertFileReference(ref: string) {
    if (!fileChoice) return;
    const target = /^‹[^›\n]+›/.exec(valueRef.current.slice(fileChoice.start));
    const start = fileChoice.start;
    const after = valueRef.current.slice(start + (target?.[0].length ?? 0));
    const close = after.startsWith('"') ? '' : '")';
    replaceRange(start, start + (target?.[0].length ?? 0), ref + close);
    setFileChoice(null);
  }
  async function pickSharedFile(doc: SharedDoc) {
    setFileBusy(true); setFileError('');
    try {
      const ref = await ensureSuiteScriptReference('sharedDoc', doc.id);
      if (!validSuiteScriptReference(ref)) throw new Error('The file reference could not be verified.');
      insertFileReference(ref);
    } catch (error) { setFileError(error instanceof Error ? error.message : String(error)); }
    finally { setFileBusy(false); }
  }
  const pairs = useMemo(() => foldedStart === null ? bracketPairs(value) : new Map<number, number>(), [value, foldedStart]);
  const bracketMatch = foldedStart === null && selection === 0 ? matchAt(pairs, value, caret) : null;
  const errorByLine = new Map(issues.map(issue => [issue.line, issue.text]));
  const status = loading ? 'Opening SuiteScript…' : loadError ? 'Use rich text here' : statusError ? `Could not update: ${statusError}` : issues.length ? `${issues.length} ${issues.length === 1 ? 'error' : 'errors'} · Line ${issues[0].line}: ${issues[0].text}` : busy ? 'Updating…' : warnings.length ? `${warnings.length} ${warnings.length === 1 ? 'warning' : 'warnings'}` : 'No problems';
  const allProblems = [...issues.map(issue => `Line ${issue.line}: ${issue.text}`), ...(loadError ? [loadError] : []), ...(statusError ? [statusError] : []), ...warnings];
  const openIssue = selectedIssue === null ? null : issues.find(issue => issue.line === selectedIssue);
  const removeExtraHeader = (lineNumber: number) => {
    const lines = valueRef.current.split('\n');
    if (!/^\s*SuiteScript v1(?:[ \t]+|$)/.test(lines[lineNumber - 1] ?? '')) return;
    lines[lineNumber - 1] = lines[lineNumber - 1].replace(/^(\s*)SuiteScript v1[ \t]*/, '$1');
    remember(lines.join('\n'));
    setSelectedIssue(null);
  };
  const outline = sourceLines.flatMap((line, index) => /^\s*@[A-Za-z][\w-]*\(/.test(line) ? [{ line: index + 1, label: line.trim().slice(0, 100) }] : []);
  const actions: SuiteScriptAction[] = [
    { id: 'format', label: 'Format SuiteScript', shortcut: 'Shift Alt F', run: formatCode },
    { id: 'find', label: 'Find and replace', shortcut: 'Ctrl F', run: () => setFindOpen(true) },
    { id: 'own-ai', label: 'Use your own AI…', run: () => setOwnAiOpen(true) },
    { id: 'outline', label: 'Show outline', shortcut: 'Ctrl Shift O', run: () => setInspector('outline') },
    { id: 'problems', label: 'Show problems', shortcut: 'Ctrl Shift M', run: () => setProblemsOpen(true) },
    { id: 'next-problem', label: 'Go to the next problem', shortcut: 'F8', run: () => { const here = currentLine; const next = issues.find(issue => issue.line > here) ?? issues[0]; if (next) goToLine(next.line); } },
    { id: 'minimap', label: showMap ? 'Hide the minimap' : 'Show the minimap', run: () => setShowMap(on => !on) },
    { id: 'wrap', label: 'Toggle line wrap', shortcut: 'Alt Z', run: () => setWrap(current => !current) },
    { id: 'undo', label: 'Undo', shortcut: 'Ctrl Z', run: undo, disabled: historyIndex.current <= 0 },
    { id: 'redo', label: 'Redo', shortcut: 'Ctrl Shift Z', run: redo, disabled: historyIndex.current >= history.current.length - 1 },
    { id: 'popout', label: popout ? 'Dock SuiteScript' : 'Pop out SuiteScript', shortcut: 'Ctrl Shift W', run: () => { if (popout) dock(); else void popOut(); } },
  ];
  const body: ReactNode = loading ? <div className="ss-source__loading" role="status">Preparing your editable SuiteScript…</div> : loadError ? <div className="ss-source__loading ss-source__unavailable" role="alert"><p>{loadError}</p><button type="button" onClick={onClose}>Return to rich text editor</button></div> : (
    <div className={`ss-source__codebox${wrap ? '' : ' is-nowrap'}`} style={{ ['--ss-font' as string]: `${fontSize}px` }}>
      <div className="ss-source__current" style={{ top: `${currentTop - scrollTop}px` }} aria-hidden="true" />
      <div className="ss-source__gutter" ref={gutter}>{visibleLines.map((line, index) => { const sourceLine = foldedEnd > foldedStart! && index > foldedStart! ? index + foldedEnd - foldedStart! : index; const canFold = foldEnd(sourceLines, sourceLine) > sourceLine; return <div key={index} className={errorByLine.has(sourceLine + 1) ? 'ss-source__gutter-error' : ''} title={errorByLine.get(sourceLine + 1)}>{errorByLine.has(sourceLine + 1) && <button type="button" className="ss-source__issue-marker" aria-label={`Explain error on line ${sourceLine + 1}`} onClick={() => setSelectedIssue(selectedIssue === sourceLine + 1 ? null : sourceLine + 1)}>!</button>}{canFold && <button type="button" className="ss-source__fold" aria-label={`${foldedStart === sourceLine ? 'Expand' : 'Collapse'} line ${sourceLine + 1}`} onClick={() => setFoldedStart(foldedStart === sourceLine ? null : sourceLine)}><Ti k={foldedStart === sourceLine ? 'right' : 'down'} /></button>}<span className="ss-source__line-number">{sourceLine + 1}</span><span className="ss-source__line-measure" style={{ width: Math.max(80, codeWidth - 40) }}>{line || '\u00a0'}</span></div>; })}</div>
      <div className="ss-source__codepane" ref={codePane}>
        <pre ref={mirror} className="ss-source__highlight" aria-hidden="true" dangerouslySetInnerHTML={{ __html: highlighted(visibleValue, bracketMatch) }} />
        <textarea ref={textarea} data-emoji="off" className="ss-source__textarea" aria-label="SuiteScript source" aria-multiline="true" aria-autocomplete="list" aria-expanded={!!suggestions} value={visibleValue} readOnly={foldedStart !== null} wrap={wrap ? 'soft' : 'off'} spellCheck={spellcheck} onChange={event => changeSource(event.target.value, event.target.selectionStart)} onPaste={event => { if (foldedStart !== null) return; event.preventDefault(); insert(pasteReady(event.clipboardData.getData('text/plain'))); }} onClick={syncCaret} onKeyUp={syncCaret} onSelect={syncCaret} onScroll={syncScroll} onKeyDown={onKeyDown} />
      </div>
      {showMap && <SuiteScriptMinimap lines={visibleLines} problemLines={issues.map(issue => issue.line)} currentLine={currentLine} scroller={textarea} scrollTop={scrollTop} />}
      {openIssue && <div className="ss-source__issue-detail" role="alert" style={{ top: Math.max(12, Math.min(260, ((gutter.current?.children[openIssue.line - 1] as HTMLElement | undefined)?.offsetTop ?? 14) - scrollTop)) }}><strong>Line {openIssue.line}</strong><span>{openIssue.text}</span>{openIssue.text.startsWith('Extra SuiteScript v1 header.') && <button type="button" onClick={() => removeExtraHeader(openIssue.line)}>Remove extra header</button>}<button type="button" aria-label="Close error details" onClick={() => setSelectedIssue(null)}>×</button></div>}
      {suggestions && <SuiteScriptSuggestionList state={suggestions} index={suggestionIndex} onChoose={item => void choose(item, suggestions.start, suggestions.end)} />}
    </div>
  );
  const view = <section className={`ss-source ${className}`} aria-label={title} onKeyDown={event => {
    if (event.defaultPrevented) return;
    const key = event.key.toLowerCase(), modifier = event.ctrlKey || event.metaKey;
    if (modifier && event.shiftKey && ['p', 'o', 'm', 'w'].includes(key)) {
      event.preventDefault();
      if (key === 'p') setPaletteOpen(true);
      else if (key === 'o') setInspector(current => current === 'outline' ? null : 'outline');
      else if (key === 'm') setProblemsOpen(open => !open);
      else if (popout) dock(); else void popOut();
    } else if (event.altKey && key === 'z') { event.preventDefault(); setWrap(current => !current); }
    else if (event.key === 'Escape' && (ownAiOpen || answer !== null)) { event.preventDefault(); if (answer !== null) setAnswer(null); else setOwnAiOpen(false); }
    else if (event.key === 'Escape' && !confirmClose && !paletteOpen) { event.preventDefault(); if (findOpen) setFindOpen(false); else if (inspector) setInspector(null); else void close(); }
  }}>
    {popout && <SuiteScriptMini kind="SuiteScript" title={title === 'SuiteScript' ? 'This text' : title} state={issues.length ? `${issues.length} ${issues.length === 1 ? 'problem' : 'problems'}` : busy ? 'Saving…' : 'Saved'} error={!!issues.length || !!statusError} where={`Ln ${currentLine}`} size={popSize} onSize={resizePop} onDock={dock} onClose={() => void close()} closeLabel="Return to rich text editor" />}
    <header className="ss-source__toolbar ss-bar" role="toolbar" aria-label="SuiteScript tools">
      <SuiteScriptIdentity kind="SuiteScript" title={title === 'SuiteScript' ? 'This text' : title} />
      <span className="ss-bar__tools">
        <button type="button" onClick={undo} disabled={historyIndex.current <= 0} aria-label="Undo" data-tip="Undo (Ctrl or Command Z)"><Ti k="undo" /></button>
        <button type="button" onClick={redo} disabled={historyIndex.current >= history.current.length - 1} aria-label="Redo" data-tip="Redo (Ctrl or Command Shift Z)"><Ti k="redo" /></button>
        <span className="ss-bar__sep" aria-hidden="true" />
        <button type="button" onClick={() => void paste()} disabled={loading || !!loadError} aria-label="Paste plain text" data-tip="Paste plain text"><Ti k="paste" /></button>
        <button type="button" onClick={() => void copy(value)} disabled={loading || !!loadError} aria-label="Copy all SuiteScript" data-tip="Copy all SuiteScript"><Ti k="copy" /></button>
        <button type="button" className="ss-source__format" onClick={formatCode} disabled={loading || !!loadError} aria-label="Format SuiteScript" data-tip="Lay out every command on tidy, indented lines (Shift Alt F)"><Ti k="format" /></button>
        <span className="ss-bar__sep" aria-hidden="true" />
        <button type="button" onClick={() => { setFindReplace(false); setFindOpen(open => !open); }} aria-expanded={findOpen} aria-label="Find and replace" data-tip="Find and replace (Ctrl or Command F)"><Ti k="find" /></button>
        <button type="button" onClick={() => setInspector(current => current === 'outline' ? null : 'outline')} aria-expanded={inspector === 'outline'} aria-label="Outline" data-tip="Outline (Ctrl Shift O)"><Ti k="outline" /></button>
        <button type="button" onClick={() => setProblemsOpen(open => !open)} aria-expanded={problemsOpen} aria-label="Problems" data-tip="Problems (Ctrl Shift M)"><Ti k="problems" /></button>
        <button type="button" onClick={() => setShowMap(on => !on)} aria-pressed={showMap} aria-label="Minimap" data-tip="Minimap"><Ti k="minimap" /></button>
        <span className="ss-bar__sep" aria-hidden="true" />
        <button type="button" onClick={() => setWrap(on => !on)} aria-pressed={wrap} aria-label="Wrap long lines" data-tip="Wrap long lines (Alt Z)"><Ti k="wrap" /></button>
        <button type="button" onClick={() => setFontSize(size => Math.max(11, size - 1))} disabled={fontSize <= 11} aria-label="Smaller text" data-tip="Smaller text (Ctrl or Command −)"><Ti k="smaller" /></button>
        <button type="button" onClick={() => setFontSize(size => Math.min(16, size + 1))} disabled={fontSize >= 16} aria-label="Larger text" data-tip="Larger text (Ctrl or Command +)"><Ti k="larger" /></button>
        <button type="button" onClick={() => setSpellcheck(on => !on)} aria-pressed={spellcheck} aria-label="Spelling" data-tip="Spelling"><Ti k="spell" /></button>
        <button type="button" onClick={() => setHelpOpen(open => !open)} aria-expanded={helpOpen} aria-label="SuiteScript help" data-tip="SuiteScript help"><Ti k="help" /></button>
        <button type="button" onClick={() => setPaletteOpen(true)} aria-label="Command palette" data-tip="Command palette (Ctrl Shift P)"><Ti k="palette" /></button>
        {onWholeTask && <><span className="ss-bar__sep" aria-hidden="true" /><button type="button" className="ss-source__whole is-word" onClick={() => void close(onWholeTask)} data-tip="Title, activity type, who sees it, screen and paper instructions, and the task"><Ti k="task" /><span>Whole task</span></button></>}
      </span>
      <SuiteScriptWindowControls popped={!!popout} size={popSize} onSize={resizePop} onPop={() => { if (popout) dock(); else void popOut(); }} onClose={() => void close()} closeLabel="Return to rich text editor" closeTip="Back to the rich text editor (Esc)" />
    </header>
    {blocked && <div className="ss-source__inspector" role="status">Your browser blocked the window. Allow popups for this site, then try again.</div>}
    {inspector && <div className="ss-source__inspector" aria-label="SuiteScript outline">{outline.length ? outline.map(row => <button type="button" key={row.line} onClick={() => { goToLine(row.line); setInspector(null); }}><span>{row.line}</span>{row.label}</button>) : <p>No commands yet. Type @ to add one.</p>}</div>}
    {gotoOpen && <form className="ss-source__find ss-source__goto" role="search" onSubmit={event => { event.preventDefault(); goToLine(Number(gotoText)); setGotoOpen(false); setGotoText(''); }}><label>Go to line<input type="number" min={1} max={sourceLines.length} value={gotoText} onChange={event => setGotoText(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { setGotoOpen(false); textarea.current?.focus(); } }} placeholder={`1 to ${sourceLines.length}`} /></label><button type="submit">Go</button><button type="button" onClick={() => setGotoOpen(false)}>Close</button></form>}
    {findOpen && <SuiteScriptFind value={value} from={HEADER_START} focusReplace={findReplace} selection={() => [textarea.current?.selectionStart ?? HEADER_START, textarea.current?.selectionEnd ?? HEADER_START]} onSelect={reveal} onReplace={(start, end, text) => { replaceRange(start, end, text); reveal(start, start + text.length); }} onReplaceAll={next => remember(protectedSource(next))} onClose={() => { setFindOpen(false); textarea.current?.focus(); }} />}
    {helpOpen && <div className="ss-source__help"><strong>Write naturally. Add power with @.</strong><p>Type @ to add a command. Use Tab and Shift+Tab between placeholders. A valid edit updates the real lesson preview. Keep answers teacher-only.</p><dl className="ss-source__keys"><dt>Shift Alt F</dt><dd>Format</dd><dt>Alt ↑ / ↓</dt><dd>Move lines</dd><dt>Shift Alt ↑ / ↓</dt><dd>Copy lines</dd><dt>Ctrl Shift K</dt><dd>Delete lines</dd><dt>Tab, Shift Tab</dt><dd>Indent selected lines</dd><dt>Ctrl D</dt><dd>Select the word, then the next one</dd><dt>Ctrl G</dt><dd>Go to a line</dd><dt>Ctrl F, Ctrl H</dt><dd>Find, replace</dd><dt>Ctrl + / −</dt><dd>Text size</dd></dl><button type="button" onClick={() => void copy(aiInstructions(commands, textOnly))}>{textOnly ? 'Copy AI instructions for this field' : `Copy AI instructions for all ${starterCatalog.length} Add items`}</button><button type="button" onClick={() => { setHelpOpen(false); setOwnAiOpen(true); }}>How to use your own AI</button></div>}
    <div className={`ss-source__workspace${loadError ? ' is-unavailable' : ''}`}>
      {body}
    </div>
    {problemsOpen && <SuiteScriptProblems problems={explainProblems(value, allProblems)} onGo={line => goToLine(line)} onFix={repairDestination && issues.length ? () => setRepairOpen(true) : undefined} onClose={() => setProblemsOpen(false)} />}
    <footer className="ss-source__status"><span className={loadError || issues.length || statusError || warnings.length ? 'is-error' : busy ? 'is-busy' : 'is-ready'} tabIndex={0} role="button" aria-expanded={problemsOpen} onClick={() => setProblemsOpen(open => !open)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setProblemsOpen(open => !open); } }} aria-label={[status, ...allProblems].join('. ')} title={allProblems.join('\n') || status}><span className="ss-source__status-label">● {status}</span>{!!allProblems.length && <span className="ss-source__tooltip">{allProblems.slice(0, 6).map((problem, index) => <span key={index}>{problem}</span>)}</span>}</span>{note && <span className="ss-source__note" role="status">{note}</span>}<span>Ln {currentLine}, Col {(value.slice(0, caret).split('\n').at(-1) ?? '').length + 1}{selection > 0 ? ` (${selection} selected)` : ''}</span><span>Spaces: 2</span><span>{fontSize}px</span><span className="ss-source__version">SuiteScript v1</span></footer>
    {paletteOpen && <SuiteScriptPalette actions={actions} onClose={() => setPaletteOpen(false)} />}
    {confirmClose && <SuiteScriptRecovery problems={explainProblems(value, allProblems).map(problemText)} closing={recoveryClosing} onGo={line => { setConfirmClose(false); setDismissedIssue(value); goToLine(line); }} onRepair={repairDestination && issues.length ? () => { setConfirmClose(false); setRepairOpen(true); } : undefined} onContinue={() => { setDismissedIssue(value); setConfirmClose(false); textarea.current?.focus(); }} onRestore={() => { remember(applied.current); setConfirmClose(false); }} onClose={() => { rememberSession(); onClose(); }} />}

    {ownAiOpen && !loading && !loadError && <OwnAiWindow options={[{ send: 'text', label: 'This text', detail: title === 'SuiteScript' ? 'What’s in this editor now' : title }]} title={title === 'SuiteScript' ? '' : title} labels={labels} guide={() => aiInstructions(commands, textOnly)} load={async () => valueRef.current} useLabel="Review the answer" onUse={found => setAnswer(found.source)} onClose={() => { setOwnAiOpen(false); textarea.current?.focus(); }} />}
    {answer !== null && <SuiteScriptAnswerReview before={value} after={answer} onUse={() => remember(answer)} onClose={() => setAnswer(null)} />}
    {repairOpen && repairDestination && <SuiteScriptRepair source={value} problems={allProblems} scope="field" destination={repairDestination} validate={candidate => { const checked = parseSuiteScript(candidate, labels); const errors = [...sourceIssues(candidate).map(issue => issue.text), ...checked.errors]; if (errors.length) throw new Error(`The proposed repair still has problems: ${errors.join(' ')}`); editor.schema.nodeFromJSON({ type: 'doc', content: checked.content.length ? checked.content : [{ type: 'paragraph' }] }).check(); }} onApply={remember} onClose={() => setRepairOpen(false)} />}
    {fileChoice && <AddWindow<'my' | 'org'>
      title={`Choose ${fileChoice.kind === 'audio' ? 'a recording' : fileChoice.kind === 'image' ? 'an image' : fileChoice.kind === 'pdf' ? 'a PDF' : 'a video'}`}
      sources={[{ k: 'my', label: 'My Files', icon: 'folder' }, { k: 'org', label: 'Organisation Files', icon: 'folder' }]}
      source={fileSource}
      onSource={setFileSource}
      onClose={() => setFileChoice(null)}
      status={referenceDestination.mode !== 'class'
        ? 'SuiteScript file references are available in Classes. This destination cannot provide learner access to those files yet.'
        : fileError || (fileBusy ? 'Preparing this file…' : fileChoice.kind === 'pdf' ? 'Choose a PDF to copy into this Class. A Collab PDF must already be shared with this Class.' : 'Choose an item to copy into this Class.')}
      wide
    >
      {referenceDestination.mode !== 'class'
        ? <p className="hint fb-wait">Files cannot be added to this lesson with SuiteScript yet. Use a Class lesson for files, or continue editing text here.</p>
        : fileSource === 'org'
          ? <OrganisationFiles kind={fileChoice.kind} classId={referenceDestination.classId} busy={fileBusy} onPick={doc => void pickSharedFile(doc)} />
          : fileChoice.kind === 'pdf'
            ? <MySharedFiles kind="pdf" classId={referenceDestination.classId} busy={fileBusy} onPick={doc => void pickSharedFile(doc)} />
            : <FileBrowser uid={auth.currentUser?.uid} kind={fileChoice.kind} busy={fileBusy} onPick={items => void pickFile(items)} />}
    </AddWindow>}
  </section>;
  return popout ? <><div className="ss-popout-placeholder"><span>SuiteScript is open in its own window.</span><button type="button" onClick={() => popout.window.focus()}>Show window</button><button type="button" onClick={dock}>Dock back</button></div>{createPortal(view, popout.target)}</> : <SuiteScriptDock>{view}</SuiteScriptDock>;
}
