// Parts every SuiteScript window shares: the docked window, the minimap, Find and the Problems panel.
// The field editor, the whole-task editor and the whole-lesson editor all use these, so they work alike.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { SuiteScriptIcon } from './SuiteScriptTools';
import { AiMark, CreditCost } from '../components/AiMark';
import { PopoutSizeSwitch } from '../components/PopoutSizeSwitch';
import type { PopoutSize } from '../components/LivePopout';
import { problemFocus } from '../../functions/ai/suite-script-excerpt.js';
import './suite-script-workbench.css';

const HOST_ATTRIBUTES = ['data-spelling', 'data-spelling-editor', 'data-spelling-disabled', 'data-spelling-question-override'];
/**
 * A window moved to the end of the page keeps the settings of the place it was opened from
 * (the class’s spelling settings), so it behaves as it did in place.
 */
export function useHostAttributes() {
  const anchor = useRef<HTMLSpanElement>(null);
  const [attributes, setAttributes] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    const node = anchor.current; if (!node) return;
    const found: Record<string, string> = {};
    for (const name of HOST_ATTRIBUTES) { const host = node.closest(`[${name}]`); if (host) found[name] = host.getAttribute(name) ?? ''; }
    setAttributes(found);
  }, []);
  return { anchor: <span ref={anchor} hidden />, attributes };
}

/** Docked over the page, 24 px in from the edges, with the page dimmed below. No site header or footer shows. */
export function SuiteScriptDock({ children, docked = true }: { children: ReactNode; docked?: boolean }) {
  const { anchor, attributes } = useHostAttributes();
  if (!docked) return <>{children}</>;
  return <>{anchor}{createPortal(<div className="ss-dock" role="presentation" {...attributes}>{children}</div>, document.body)}</>;
}

/** The SuiteScript mark, then what is open: the top left of every SuiteScript window. */
export function SuiteScriptIdentity({ kind, title }: { kind: string; title: string }) {
  return <span className="ss-identity"><span className="ss-identity__mark" aria-hidden="true">S</span><span className="ss-identity__text"><small>{kind}</small><strong title={title}>{title}</strong></span></span>;
}

/** Pop out and Close: the only window controls, always top right. Popped out, the size switch joins them. */
export function SuiteScriptWindowControls({ popped, onPop, onClose, closeLabel, closeTip, size, onSize }: { popped: boolean; onPop: () => void; onClose: () => void; closeLabel: string; closeTip?: string; size?: PopoutSize; onSize?: (size: PopoutSize) => void }) {
  return <span className="ss-window-controls">
    {popped && size && onSize && <PopoutSizeSwitch value={size} onChange={onSize} />}
    <button type="button" className="ss-window-controls__pop" onClick={onPop} aria-label={popped ? 'Dock SuiteScript' : 'Pop out SuiteScript'} data-tip={popped ? 'Dock back (Ctrl Shift W)' : 'Pop out (Ctrl Shift W)'}><SuiteScriptIcon name={popped ? 'dock' : 'popout'} /></button>
    <button type="button" className="ss-window-controls__close ss-source__close" onClick={onClose} aria-label={closeLabel} data-tip={closeTip ?? 'Close (Esc)'}><SuiteScriptIcon name="close" /></button>
  </span>;
}

/** The compact pop-out: the mark, what is open, whether it is saved and where the cursor is. */
export function SuiteScriptMini({ kind, title, state, error, where, size, onSize, onDock, onClose, closeLabel }: { kind: string; title: string; state: string; error: boolean; where: string; size: PopoutSize; onSize: (size: PopoutSize) => void; onDock: () => void; onClose: () => void; closeLabel: string }) {
  return <div className="ss-mini" role="region" aria-label="SuiteScript, compact">
    <span className="ss-identity__mark" aria-hidden="true">S</span>
    <span className="ss-mini__state"><strong title={`${kind} · ${title}`}>{title}</strong><span><span className={error ? 'is-error' : 'is-ready'}>● {state}</span> · {where}</span></span>
    <PopoutSizeSwitch value={size} onChange={onSize} />
    <button type="button" onClick={onDock} aria-label="Dock SuiteScript" data-tip="Dock back"><SuiteScriptIcon name="dock" /></button>
    <button type="button" onClick={onClose} aria-label={closeLabel} data-tip="Close"><SuiteScriptIcon name="close" /></button>
  </div>;
}

const MAP_LINE = 3;
/** A small picture of the whole script. Click or drag to scroll; problems show in red. */
export function SuiteScriptMinimap({ lines, problemLines, currentLine, scroller, scrollTop }: { lines: string[]; problemLines: number[]; currentLine: number; scroller: RefObject<HTMLTextAreaElement>; scrollTop: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const dragging = useRef(false);
  useLayoutEffect(() => {
    const node = box.current; if (!node) return;
    const observer = new ResizeObserver(() => setHeight(node.clientHeight));
    observer.observe(node); setHeight(node.clientHeight);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(1, height / Math.max(1, lines.length * MAP_LINE));
  const mapHeight = lines.length * MAP_LINE * scale;
  useEffect(() => {
    const node = canvas.current; if (!node || !height) return;
    const ratio = window.devicePixelRatio || 1, width = node.clientWidth;
    node.width = width * ratio; node.height = height * ratio;
    const context = node.getContext('2d'); if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const problems = new Set(problemLines);
    lines.forEach((line, index) => {
      const y = index * MAP_LINE * scale, h = Math.max(1, (MAP_LINE - 1) * scale);
      if (problems.has(index + 1)) { context.fillStyle = '#c4645c'; context.fillRect(0, y, width, Math.max(2, h)); return; }
      const indent = (/^\s*/.exec(line)?.[0].length ?? 0), text = line.trim();
      if (!text) return;
      context.fillStyle = text.startsWith('@') ? '#d68f63' : text.startsWith('"') ? '#8fb59a' : '#7b8b97';
      context.fillRect(4 + Math.min(indent, 24) * 1.2, y, Math.min(width - 8, Math.max(4, text.length * 0.9)), h);
    });
    context.fillStyle = '#f8f4ec55';
    context.fillRect(0, (currentLine - 1) * MAP_LINE * scale, width, Math.max(2, MAP_LINE * scale));
  }, [lines, problemLines, currentLine, height, scale]);
  const area = scroller.current;
  const total = area?.scrollHeight || 1, visible = area?.clientHeight || 0;
  const viewTop = (scrollTop / total) * mapHeight, viewHeight = Math.max(12, Math.min(mapHeight, (visible / total) * mapHeight));
  const scrollTo = (y: number) => {
    const node = scroller.current; if (!node || !mapHeight) return;
    node.scrollTop = Math.max(0, (Math.min(y, mapHeight) / mapHeight) * node.scrollHeight - node.clientHeight / 2);
  };
  const at = (clientY: number) => clientY - (box.current?.getBoundingClientRect().top ?? 0);
  return <div ref={box} className="ss-minimap" aria-hidden="true"
    onPointerDown={event => { dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); scrollTo(at(event.clientY)); }}
    onPointerMove={event => { if (dragging.current) scrollTo(at(event.clientY)); }}
    onPointerUp={() => { dragging.current = false; }}>
    <canvas ref={canvas} />
    {visible < total && <span className="ss-minimap__view" style={{ top: viewTop, height: viewHeight }} />}
  </div>;
}

type Match = [number, number];
function findMatches(value: string, query: string, from: number, matchCase: boolean, wholeWord: boolean): Match[] {
  if (!query) return [];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(wholeWord ? `(?<![\\w-])${escaped}(?![\\w-])` : escaped, matchCase ? 'g' : 'gi');
  const found: Match[] = [];
  for (const match of value.matchAll(pattern)) { if (match.index! >= from) found.push([match.index!, match.index! + match[0].length]); if (found.length >= 5000) break; }
  return found;
}

/** Find and replace in place: match count, match case and whole word. Enter finds the next match. */
export function SuiteScriptFind({ value, from = 0, selection, onSelect, onReplace, onReplaceAll, onClose, focusReplace = false }: { value: string; from?: number; selection: () => Match; onSelect: (start: number, end: number) => void; onReplace: (start: number, end: number, text: string) => void; onReplaceAll: (next: string) => void; onClose: () => void; focusReplace?: boolean }) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [current, setCurrent] = useState(-1);
  const findField = useRef<HTMLInputElement>(null), replaceField = useRef<HTMLInputElement>(null);
  useEffect(() => { (focusReplace ? replaceField : findField).current?.focus(); }, [focusReplace]);
  const matches = useMemo(() => findMatches(value, query, from, matchCase, wholeWord), [value, query, from, matchCase, wholeWord]);
  // As you type, the first match from the cursor on is selected, so the count reads “1 of 3” at once.
  useEffect(() => {
    if (!query || !matches.length) return;
    const [start] = selection();
    const index = Math.max(0, matches.findIndex(([a]) => a >= start));
    setCurrent(index); onSelect(matches[index][0], matches[index][1]);
  }, [query, matchCase, wholeWord]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (reverse = false) => {
    if (!matches.length) return;
    const [start] = selection();
    let index = -1;
    if (reverse) { for (let at = matches.length - 1; at >= 0; at--) if (matches[at][0] < start) { index = at; break; } }
    else index = matches.findIndex(([a]) => a > start || (current < 0 && a === start));
    if (index < 0) index = reverse ? matches.length - 1 : 0;
    setCurrent(index); onSelect(matches[index][0], matches[index][1]);
  };
  const replaceOne = () => {
    const [start, end] = selection();
    const hit = matches.find(([a, b]) => a === start && b === end);
    if (!hit) { go(); return; }
    onReplace(hit[0], hit[1], replacement);
  };
  const replaceAll = () => {
    if (!matches.length) return;
    let next = '', last = 0;
    for (const [a, b] of matches) { next += value.slice(last, a) + replacement; last = b; }
    onReplaceAll(next + value.slice(last));
  };
  const keys = (event: KeyboardEvent<HTMLInputElement>, replacing: boolean) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
    else if (event.key === 'Enter') { event.preventDefault(); if (replacing) { if (event.ctrlKey || event.metaKey) replaceAll(); else replaceOne(); } else go(event.shiftKey); }
  };
  const count = !query ? '' : !matches.length ? 'No results' : `${current >= 0 && current < matches.length ? current + 1 : '?'} of ${matches.length}`;
  return <div className="ss-find" role="search" aria-label="Find and replace in SuiteScript">
    <div className="ss-find__row">
      <input ref={findField} type="search" aria-label="Find" placeholder="Find" value={query} onChange={event => { setQuery(event.target.value); setCurrent(-1); }} onKeyDown={event => keys(event, false)} />
      <button type="button" className="ss-find__toggle" aria-pressed={matchCase} aria-label="Match case" data-tip="Match case" onClick={() => setMatchCase(on => !on)}>Aa</button>
      <button type="button" className="ss-find__toggle" aria-pressed={wholeWord} aria-label="Whole word" data-tip="Whole word" onClick={() => setWholeWord(on => !on)}><u>ab</u></button>
      <span className="ss-find__count" role="status">{count}</span>
      <button type="button" onClick={() => go(true)} disabled={!matches.length} aria-label="Previous match" data-tip="Previous match (Shift Enter)"><SuiteScriptIcon name="up" /></button>
      <button type="button" onClick={() => go()} disabled={!matches.length} aria-label="Next match" data-tip="Next match (Enter)"><SuiteScriptIcon name="down" /></button>
      <button type="button" onClick={onClose} aria-label="Close find" data-tip="Close (Esc)"><SuiteScriptIcon name="close" /></button>
    </div>
    <div className="ss-find__row">
      <input ref={replaceField} className="ss-source__replace" aria-label="Replace with" placeholder="Replace with" value={replacement} onChange={event => setReplacement(event.target.value)} onKeyDown={event => keys(event, true)} />
      <button type="button" className="ss-find__word" onClick={replaceOne} disabled={!matches.length}>Replace</button>
      <button type="button" className="ss-find__word" onClick={replaceAll} disabled={!matches.length}>Replace all</button>
    </div>
  </div>;
}

export type SuiteScriptProblem = { line?: number; text: string };
/** Every problem with its line. Choose one to go there. Fix with AI is offered when a line can be fixed. */
export function SuiteScriptProblems({ problems, onGo, onFix, onClose }: { problems: SuiteScriptProblem[]; onGo: (line: number) => void; onFix?: () => void; onClose: () => void }) {
  return <section className="ss-problems" aria-label="Problems">
    <header><strong>Problems</strong><span className="ss-problems__count">{problems.length}</span>{onFix && problems.some(problem => problem.line) && <button type="button" className="ss-problems__fix" onClick={onFix}><AiMark size={16} />Fix with AI <CreditCost credits={1} /></button>}<button type="button" className="ss-problems__close" onClick={onClose} aria-label="Close problems" data-tip="Close (Ctrl Shift M)"><SuiteScriptIcon name="close" size={14} /></button></header>
    {problems.length ? <ol>{problems.map((problem, index) => <li key={index}><button type="button" onClick={() => problem.line && onGo(problem.line)} disabled={!problem.line}><span className="ss-problems__line">{problem.line ? `Line ${problem.line}` : 'Script'}</span><span>{problem.text}</span></button></li>)}</ol> : <p className="ss-problems__empty">No problems. Each change that reads correctly is saved to the lesson as you type.</p>}
  </section>;
}

/** Problems as “Line N: …” text, split back into line and message. */
export function problemsOf(messages: string[]): SuiteScriptProblem[] {
  return messages.map(message => { const match = message.match(/^Line (\d+):\s*(.*)$/s); return match ? { line: Number(match[1]), text: match[2] } : { text: message }; });
}

/**
 * Problems in plain words. When the reader stops inside a long command it names the line where the
 * command opens; this finds the line it actually stopped at and says what to check there.
 */
export function explainProblems(source: string, messages: string[]): SuiteScriptProblem[] {
  const lines = source.split('\n');
  return problemsOf(messages).map((problem, index) => {
    if (!problem.line || !/not valid JSON|in JSON at position|JSON input/.test(problem.text)) return problem;
    let line = problemFocus(source, [messages[index]]).find(found => found !== problem.line) ?? problem.line;
    // A short value (“yes”, “no”) is quoted without its context: look for it in the rest of the command.
    if (!/:\s*(yes|no)\b/i.test(lines[line - 1] ?? '') && /"(yes|no)" is not valid JSON/i.test(problem.text)) {
      for (let at = problem.line - 1; at < Math.min(lines.length, problem.line + 40); at++) {
        if (/:\s*(yes|no)\b/i.test(lines[at])) { line = at + 1; break; }
        if (at > problem.line - 1 && /^\s*\)\s*$/.test(lines[at])) break;
      }
    }
    const piece = (lines[line - 1] ?? '').trim();
    const word = /:\s*(yes|no)\b/i.exec(piece)?.[1];
    return { line, text: word ? `“${word}” isn’t a value SuiteScript knows. Use true or false.` : `SuiteScript can’t read this line${piece ? `: ${piece.slice(0, 80)}` : ''}. Check its quotes, commas and brackets.` };
  });
}
export const problemText = (problem: SuiteScriptProblem) => problem.line ? `Line ${problem.line}: ${problem.text}` : problem.text;
