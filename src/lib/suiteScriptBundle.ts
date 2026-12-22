import type { JSONContent } from '@tiptap/react';
import type { PaperLook } from './tasks';
import type { ActivityIdentity } from './identity';
import type { Audience } from './groups';
import { isSuiteScript, parseSuiteScript, unfenceSuiteScript, readSuiteScriptDirective, toSuiteScript, type SuiteScriptTypes, SUITE_SCRIPT_MAX_CHARS } from './suiteScript';

// Whole-task/activity drafts are an explicit, structural workflow. Rich-text
// paste never calls this parser, so a field paste cannot change metadata or
// create another learner version.
export type SuiteScriptTaskDraft = {
  title: string;
  kind: 'task' | 'section';
  layout?: 'single' | 'two' | 'two-wide' | 'media';
  afterCheck?: 'reveal' | 'retry' | 'none';
  showScore?: boolean;
  hidden?: boolean;
  locked?: boolean;
  colScroll?: 'separate' | 'together';
  paper?: Pick<PaperLook, 'gap' | 'lines' | 'show' | 'icon' | 'place'>;
  anchor?: string;
  identity?: ActivityIdentity;
  audience?: Audience;
  /** A linked version: A, B, C, D or Easier, Standard, Challenge. Consecutive versioned tasks form one set. */
  version?: SuiteScriptVersion;
  instructions: JSONContent[];
  content: JSONContent[];
  teacherNotes: JSONContent[];
  paperInstructions: JSONContent[];
};
export type SuiteScriptActivityDraft = {
  title: string;
  level?: string;
  aim?: string;
  minutes?: number;
  summary?: string;
  focus?: string;
  tasks: SuiteScriptTaskDraft[];
};
export type SuiteScriptBundle = { kind: 'task'; task: SuiteScriptTaskDraft } | { kind: 'activity'; activity: SuiteScriptActivityDraft };
export type BundleResult = { bundle: SuiteScriptBundle | null; errors: string[] };
type Directive = NonNullable<ReturnType<typeof readSuiteScriptDirective>>;
const SECTION = new Set(['instructions', 'content', 'teacherNotes', 'paperInstructions']);
const ACTIVITY_FIELDS = new Set(['title', 'level', 'aim', 'minutes', 'summary', 'focus']);
const TASK_FIELDS = new Set(['title', 'kind', 'layout', 'afterCheck', 'showScore', 'hidden', 'locked', 'colScroll', 'paper', 'anchor', 'identity', 'audience', 'version']);

// Versions. A task's linked versions are A, B, C, D (learner roles) or Easier, Standard, Challenge
// (levels), as in Classes (lib/groups.ts). In a script, versions of one task are written one after
// another, each as its own @task with version: "…". A new set starts when a label comes round again.
export const SUITE_SCRIPT_ROLE_VERSIONS = ['A', 'B', 'C', 'D'] as const;
export const SUITE_SCRIPT_LEVEL_VERSIONS = ['Easier', 'Standard', 'Challenge'] as const;
export type SuiteScriptVersion = typeof SUITE_SCRIPT_ROLE_VERSIONS[number] | typeof SUITE_SCRIPT_LEVEL_VERSIONS[number];
export function readSuiteScriptVersion(value: unknown): SuiteScriptVersion {
  if (typeof value !== 'string') throw new Error('version must be quoted, for example version: "A".');
  const plain = value.trim().replace(/^(learner|version)\s+/i, '');
  const role = SUITE_SCRIPT_ROLE_VERSIONS.find(label => label === plain.toUpperCase() && plain.length === 1);
  if (role) return role;
  const level = SUITE_SCRIPT_LEVEL_VERSIONS.find(label => label.toLowerCase() === plain.toLowerCase());
  if (level) return level;
  throw new Error(`Unknown version "${value}". Use A, B, C, D or Easier, Standard, Challenge.`);
}
const isLevel = (label: SuiteScriptVersion) => (SUITE_SCRIPT_LEVEL_VERSIONS as readonly string[]).includes(label);
/** The task indexes of each version set, in order. Tasks without a version are left out. */
export function suiteScriptVersionSets(tasks: Pick<SuiteScriptTaskDraft, 'version'>[]): number[][] {
  const sets: number[][] = [];
  let current: number[] = [];
  tasks.forEach((task, index) => {
    const label = task.version;
    if (!label) { if (current.length) sets.push(current); current = []; return; }
    const first = current.length ? tasks[current[0]].version! : null;
    if (current.length && (current.some(i => tasks[i].version === label) || isLevel(first!) !== isLevel(label))) { sets.push(current); current = []; }
    current.push(index);
  });
  if (current.length) sets.push(current);
  return sets;
}
function checkVersionSets(tasks: SuiteScriptTaskDraft[]): void {
  for (const set of suiteScriptVersionSets(tasks)) {
    const names = set.map(index => `task ${index + 1}`).join(', ');
    // One labelled task on its own is a copied version (Copy as SuiteScript names the version it came
    // from). It replaces that version, or is added as a plain task.
    if (set.length < 2) continue;
    if (set.length > 4) throw new Error(`A task can have at most four versions (${names}).`);
    if (set.some(index => tasks[index].kind !== 'task')) throw new Error(`Only learner tasks can have versions (${names}).`);
  }
}

function asString(value: unknown, field: string, required = false): string {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string' || (required && !value.trim())) throw new Error(`${field} must be quoted${required ? ' and non-empty' : ''}.`);
  return value;
}
function directive(line: string, number: number): Directive | null {
  try { return readSuiteScriptDirective(line); }
  catch (error) { throw new Error(`Line ${number}: ${error instanceof Error ? error.message : String(error)}`); }
}
function structuralDirective(lines: string[], start: number): { marker: Directive | null; next: number } {
  const first = lines[start]?.trimStart() ?? '';
  if (!/^@(task|activity)\(/.test(first)) return { marker: directive(first, start + 1), next: start + 1 };
  for (let end = start; end < Math.min(lines.length, start + 200); end++) {
    const text = [first, ...lines.slice(start + 1, end + 1)].join('\n');
    if (text.length > 20_000) throw new Error(`Line ${start + 1}: This structural command is too long.`);
    try {
      const marker = directive(text, start + 1);
      if (marker) return { marker, next: end + 1 };
      throw new Error(`Line ${start + 1}: The structural command has text after its closing bracket.`);
    } catch (error) {
      if (error instanceof Error && /Unclosed @(?:task|activity) command/.test(error.message)) continue;
      throw error;
    }
  }
  throw new Error(`Line ${start + 1}: Close the structural command with ).`);
}
function onlyNamed(d: Directive, allowed: Set<string>): void {
  const unknown = Object.keys(d.named).filter(key => !allowed.has(key));
  if (unknown.length) throw new Error(`Unsupported ${d.name} field: ${unknown.join(', ')}.`);
}
function parseSection(lines: string[], start: number, labels: SuiteScriptTypes): JSONContent[] {
  if (!lines.length) return [];
  const result = parseSuiteScript(`SuiteScript v1\n${lines.join('\n')}`, labels);
  if (result.errors.length) throw new Error(result.errors.map(error => error.replace(/^Line (\d+):/, (_all, line: string) => `Line ${Number(line) + start - 2}:`)).join('\n'));
  return result.content;
}

export function parseSuiteScriptBundle(source: string, labels: SuiteScriptTypes = {}): BundleResult {
  source = unfenceSuiteScript(source);
  if (!isSuiteScript(source)) return { bundle: null, errors: ['Missing SuiteScript v1 header.'] };
  if (source.length > SUITE_SCRIPT_MAX_CHARS) return { bundle: null, errors: [`SuiteScript is too long (maximum ${SUITE_SCRIPT_MAX_CHARS} characters).`] };
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const errors: string[] = [];
  try {
    let at = 1;
    const firstRead = structuralDirective(lines, at);
    const first = firstRead.marker;
    if (!first || !['task', 'activity'].includes(first.name)) throw new Error('Line 2: Start a whole-task or whole-activity draft with @task(...) or @activity(...).');
    let activity: Omit<SuiteScriptActivityDraft, 'tasks'> | null = null;
    if (first.name === 'activity') {
      onlyNamed(first, ACTIVITY_FIELDS);
      if (first.positional.length > 1) throw new Error('Line 2: @activity accepts only one title.');
      const title = asString(first.named.title ?? first.positional[0] ?? '', 'Activity title');
      const minutes = first.named.minutes;
      if (minutes !== undefined && (!Number.isInteger(minutes) || Number(minutes) < 1 || Number(minutes) > 240)) throw new Error('Line 2: Activity minutes must be a whole number from 1 to 240.');
      activity = { title, ...Object.fromEntries(['level', 'aim', 'summary', 'focus'].filter(key => first.named[key] !== undefined).map(key => [key, asString(first.named[key], key)])), ...(minutes === undefined ? {} : { minutes: Number(minutes) }) };
      at = firstRead.next;
    }
    const tasks: SuiteScriptTaskDraft[] = [];
    for (; at < lines.length;) {
      const line = lines[at];
      if (!line.trim()) { at++; continue; }
      const markerRead = structuralDirective(lines, at);
      const marker = markerRead.marker;
      if (marker?.name === 'endactivity') {
        if (!activity || marker.positional.length || Object.keys(marker.named).length) throw new Error(`Line ${at + 1}: Unexpected @endactivity().`);
        if (!tasks.length) throw new Error(`Line ${at + 1}: An activity needs at least one task.`);
        if (lines.slice(at + 1).some(rest => rest.trim())) throw new Error(`Line ${at + 2}: Content after @endactivity() is not allowed.`);
        checkVersionSets(tasks);
        return { bundle: { kind: 'activity', activity: { ...activity, tasks } }, errors: [] };
      }
      if (marker?.name !== 'task') throw new Error(`Line ${at + 1}: Expected @task(...).`);
      if (tasks.length >= 100) throw new Error(`Line ${at + 1}: A SuiteScript activity can contain at most 100 tasks.`);
      onlyNamed(marker, TASK_FIELDS);
      if (marker.positional.length > 1) throw new Error(`Line ${at + 1}: @task accepts only one title.`);
      const title = asString(marker.named.title ?? marker.positional[0] ?? '', 'Task title');
      const kind = marker.named.kind === undefined ? 'task' : marker.named.kind;
      if (kind !== 'task' && kind !== 'section') throw new Error(`Line ${at + 1}: Task kind must be task or section.`);
      const layout = marker.named.layout;
      if (layout !== undefined && !['single', 'two', 'two-wide', 'media'].includes(String(layout))) throw new Error(`Line ${at + 1}: Unsupported task layout.`);
      const afterCheck = marker.named.afterCheck;
      if (afterCheck !== undefined && !['reveal', 'retry', 'none'].includes(String(afterCheck))) throw new Error(`Line ${at + 1}: Unsupported answer-check mode.`);
      const showScore = marker.named.showScore;
      if (showScore !== undefined && typeof showScore !== 'boolean') throw new Error(`Line ${at + 1}: showScore must be true or false.`);
      const hidden = marker.named.hidden, locked = marker.named.locked;
      if (hidden !== undefined && typeof hidden !== 'boolean') throw new Error(`Line ${at + 1}: hidden must be true or false.`);
      if (locked !== undefined && typeof locked !== 'boolean') throw new Error(`Line ${at + 1}: locked must be true or false.`);
      const colScroll = marker.named.colScroll;
      if (colScroll !== undefined && colScroll !== 'separate' && colScroll !== 'together') throw new Error(`Line ${at + 1}: Unsupported column scrolling.`);
      const paper = marker.named.paper;
      if (paper !== undefined && (typeof paper !== 'object' || paper === null || Array.isArray(paper) || Object.keys(paper).some(key => !['gap', 'lines', 'show', 'icon', 'place'].includes(key)))) throw new Error(`Line ${at + 1}: Unsupported paper settings.`);
      if (paper !== undefined) {
        const value = paper as Record<string, unknown>;
        if ((value.gap !== undefined && !['fit', 'short', 'medium', 'long'].includes(String(value.gap)))
          || (value.lines !== undefined && value.lines !== null && (!Number.isInteger(value.lines) || Number(value.lines) < 0 || Number(value.lines) > 50))
          || (value.show !== undefined && !['both', 'paper', 'screen'].includes(String(value.show)))
          || (value.place !== undefined && value.place !== null && !['sheet', 'lesson'].includes(String(value.place)))
          || (value.icon !== undefined && (typeof value.icon !== 'string' || value.icon.length > 80))) throw new Error(`Line ${at + 1}: Invalid paper settings.`);
      }
      const anchor = marker.named.anchor;
      if (anchor !== undefined && (typeof anchor !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(anchor))) throw new Error(`Line ${at + 1}: Invalid activity anchor.`);
      const identity = marker.named.identity;
      if (identity !== undefined && (typeof identity !== 'object' || identity === null || Array.isArray(identity) || !['id', 'name', 'colour', 'icon'].every(key => typeof (identity as Record<string, unknown>)[key] === 'string') || Object.keys(identity).some(key => !['id', 'name', 'colour', 'icon'].includes(key)))) throw new Error(`Line ${at + 1}: Invalid activity identity.`);
      let version: SuiteScriptVersion | undefined;
      if (marker.named.version !== undefined) {
        try { version = readSuiteScriptVersion(marker.named.version); }
        catch (error) { throw new Error(`Line ${at + 1}: ${error instanceof Error ? error.message : String(error)}`); }
      }
      const audience = marker.named.audience;
      if (audience !== undefined) {
        if (!audience || typeof audience !== 'object' || Array.isArray(audience)) throw new Error(`Line ${at + 1}: Invalid audience setting.`);
        const value = audience as Record<string, unknown>;
        if (!['all', 'groups', 'learners'].includes(String(value.mode)) || Object.keys(value).some(key => !['mode', 'groupSetId', 'groupIds', 'learnerIds'].includes(key))) throw new Error(`Line ${at + 1}: Invalid audience setting.`);
        if (value.mode === 'all' && Object.keys(value).some(key => key !== 'mode')) throw new Error(`Line ${at + 1}: Everyone does not need a learner or group list.`);
        if (value.mode === 'groups' && (typeof value.groupSetId !== 'string' || !Array.isArray(value.groupIds) || value.groupIds.some(id => typeof id !== 'string') || value.learnerIds !== undefined)) throw new Error(`Line ${at + 1}: Choose a group set and group IDs.`);
        if (value.mode === 'learners' && (!Array.isArray(value.learnerIds) || value.learnerIds.some(id => typeof id !== 'string') || value.groupSetId !== undefined || value.groupIds !== undefined)) throw new Error(`Line ${at + 1}: Choose learner IDs.`);
      }
      at = markerRead.next;
      const parts: Record<string, { lines: string[]; start: number }> = {};
      const seen = new Set<string>();
      let section = 'content';
      parts.content = { lines: [], start: at + 1 };
      let ended = false;
      while (at < lines.length) {
        const current = lines[at];
        // Only a section, task or end marker is read as a command here. Every other line is content,
        // and a multi-line command in it (a board game, a map) is read whole by parseSection.
        const marker = /^\s*@([A-Za-z]+)\(/.exec(current)?.[1] ?? '';
        if (['task', 'activity', 'endactivity'].includes(marker)) throw new Error(`Line ${at + 1}: Close the current task with @endtask() first.`);
        const action = SECTION.has(marker) || marker === 'endtask' ? directive(current, at + 1) : null;
        if (action && (SECTION.has(action.name) || action.name === 'endtask')) {
          if (action.positional.length || Object.keys(action.named).length) throw new Error(`Line ${at + 1}: @${action.name} takes no arguments.`);
          if (action.name === 'endtask') { ended = true; at++; break; }
          section = action.name;
          if (seen.has(section)) throw new Error(`Line ${at + 1}: @${section} appears twice in one task.`);
          seen.add(section);
          parts[section] = { lines: [], start: at + 2 };
          at++; continue;
        }
        parts[section].lines.push(current);
        at++;
      }
      if (!ended) throw new Error(`Line ${at + 1}: Missing @endtask().`);
      const parsed = Object.fromEntries([...SECTION].map(name => [name, parseSection(parts[name]?.lines ?? [], parts[name]?.start ?? at + 1, labels)])) as Record<string, JSONContent[]>;
      tasks.push({ title, kind, ...(layout === undefined ? {} : { layout: layout as SuiteScriptTaskDraft['layout'] }), ...(afterCheck === undefined ? {} : { afterCheck: afterCheck as SuiteScriptTaskDraft['afterCheck'] }), ...(showScore === undefined ? {} : { showScore }), ...(hidden === undefined ? {} : { hidden }), ...(locked === undefined ? {} : { locked }), ...(colScroll === undefined ? {} : { colScroll: colScroll as SuiteScriptTaskDraft['colScroll'] }), ...(paper === undefined ? {} : { paper: paper as SuiteScriptTaskDraft['paper'] }), ...(anchor === undefined ? {} : { anchor: anchor as string }), ...(identity === undefined ? {} : { identity: identity as ActivityIdentity }), ...(audience === undefined ? {} : { audience: audience as Audience }), ...(version === undefined ? {} : { version }), instructions: parsed.instructions, content: parsed.content, teacherNotes: parsed.teacherNotes, paperInstructions: parsed.paperInstructions });
      if (!activity && lines.slice(at).every(rest => !rest.trim())) return { bundle: { kind: 'task', task: tasks[0] }, errors: [] };
      if (!activity) throw new Error(`Line ${at + 1}: A single-task draft cannot include another task.`);
    }
    if (activity) throw new Error(`Line ${lines.length}: Missing @endactivity().`);
    throw new Error(`Line ${lines.length}: Missing @endtask().`);
  } catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
  return { bundle: null, errors };
}

const body = (nodes: JSONContent[], labels: SuiteScriptTypes) => toSuiteScript(nodes, labels).split('\n').slice(1).join('\n');
function taskSource(task: SuiteScriptTaskDraft, labels: SuiteScriptTypes): string {
  const fields = [`title: ${JSON.stringify(task.title)}`, `kind: ${JSON.stringify(task.kind)}`, ...(task.version ? [`version: ${JSON.stringify(task.version)}`] : []), ...(['audience', 'layout', 'afterCheck', 'showScore', 'hidden', 'locked', 'colScroll', 'paper', 'anchor', 'identity'] as const).filter(key => task[key] !== undefined).map(key => `${key}: ${JSON.stringify(task[key])}`)];
  const lines = ['@task(', ...fields.map((field, index) => `  ${field}${index < fields.length - 1 ? ',' : ''}`), ')'];
  for (const [name, nodes] of [['instructions', task.instructions], ['content', task.content], ['teacherNotes', task.teacherNotes], ['paperInstructions', task.paperInstructions]] as const) {
    if (!nodes.length && name !== 'content') continue;
    lines.push(`@${name}()`, body(nodes, labels));
  }
  lines.push('@endtask()');
  return lines.join('\n');
}
export function toSuiteScriptBundle(bundle: SuiteScriptBundle, labels: SuiteScriptTypes = {}): string {
  if (bundle.kind === 'task') return `SuiteScript v1\n${taskSource(bundle.task, labels)}`;
  const a = bundle.activity;
  const fields = ['level', 'aim', 'minutes', 'summary', 'focus'].filter(key => a[key as keyof SuiteScriptActivityDraft] !== undefined).map(key => `${key}: ${JSON.stringify(a[key as keyof SuiteScriptActivityDraft])}`);
  return `SuiteScript v1\n@activity(\n  title: ${JSON.stringify(a.title)}${fields.length ? ',' : ''}\n${fields.map((field, index) => `  ${field}${index < fields.length - 1 ? ',' : ''}`).join('\n')}\n)\n${a.tasks.map(task => taskSource(task, labels)).join('\n')}\n@endactivity()`;
}
