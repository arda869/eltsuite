import type { JSONContent } from '@tiptap/react';
import type { SuiteScriptBundle, SuiteScriptTaskDraft } from './suiteScriptBundle';
import type { ExportTask } from './textformat';
import { paperPlacement, type PaperPlacement } from './paperPlacement';
import { briefOf } from './mediaBrief';

export type A4Image = { id: string; task: number; section: 'instructions' | 'content' | 'paperInstructions'; path: number[]; title: string; variant: string; source: string; reference: string; pending: boolean; explicit: boolean; placement: PaperPlacement };
const sections = ['instructions', 'content', 'paperInstructions'] as const;
const textOf = (nodes: JSONContent[]): string => nodes.map(node => node.text || (node.content ? textOf(node.content) : '')).join(' ').trim();
export const fitTasks = (bundle: SuiteScriptBundle): SuiteScriptTaskDraft[] => bundle.kind === 'task' ? [bundle.task] : bundle.activity.tasks;

export function a4Images(bundle: SuiteScriptBundle): A4Image[] {
  const found: A4Image[] = [];
  fitTasks(bundle).forEach((task, taskIndex) => sections.forEach(section => {
    const visit = (nodes: JSONContent[], prefix: number[]) => nodes.forEach((node, index) => {
      const path = [...prefix, index];
      if (node.type === 'picture' || node.type === 'mediaBrief' && node.attrs?.brief?.kind === 'image') {
        const brief = node.type === 'mediaBrief' ? briefOf(node.attrs?.brief) : null;
        const raw = node.attrs?.placement || (brief?.kind === 'image' ? brief.placement : undefined);
        const shape = brief?.kind === 'image' ? brief.size.split(':').map(Number) : [Number(node.attrs?.ar) || 4 / 3, 1];
        const width = Math.min(184, Math.max(9.2, Number(node.attrs?.w) * 46 / 300 || (brief ? 84 : ({ s: 28, m: 46, l: 70, full: 184 } as Record<string, number>)[String(node.attrs?.size || 'm')])));
        const placement = paperPlacement(raw) || { widthMm: width, heightMm: Math.round(width * shape[1] / shape[0] * 10) / 10, fit: 'contain', lockAspect: true, clearanceMm: 2 };
        found.push({ id: `task-${taskIndex + 1}-${section}-${path.map(n => n + 1).join('-')}`, task: taskIndex, section, path, title: brief?.kind === 'image' ? brief.alt || 'Picture to make' : String(node.attrs?.alt || 'Picture'), variant: brief?.kind === 'image' ? brief.variant : '', source: String(node.attrs?.src || ''), reference: String(node.attrs?.suiteRef || ''), pending: !!brief, explicit: !!raw, placement });
      }
      if (node.content) visit(node.content, path);
    });
    visit(task[section], []);
  }));
  return found;
}

export function applyImagePlacement(bundle: SuiteScriptBundle, image: A4Image, value: PaperPlacement): SuiteScriptBundle {
  const placement = paperPlacement(value)!;
  const next = structuredClone(bundle);
  let nodes = fitTasks(next)[image.task]?.[image.section];
  let node: JSONContent | undefined;
  image.path.forEach((index, i) => { node = nodes?.[index]; if (i < image.path.length - 1) nodes = node?.content || []; });
  if (!node || !['picture', 'mediaBrief'].includes(node.type || '')) throw Error('This picture changed. Select it again.');
  if (node.type === 'mediaBrief') node.attrs = { ...node.attrs, brief: { ...node.attrs?.brief, placement } };
  else node.attrs = { ...node.attrs, placement, w: Math.round(placement.widthMm * 300 / 46) };
  return next;
}

const placeholder = (label: string, placement: PaperPlacement) => {
  const safe = label.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${placement.widthMm * 4}" height="${placement.heightMm * 4}" viewBox="0 0 400 300"><rect x="2" y="2" width="396" height="296" rx="8" fill="#f2eee5" stroke="#787266" stroke-width="2" stroke-dasharray="8 6"/><text x="200" y="132" text-anchor="middle" fill="#48443c" font-size="18" font-family="sans-serif">${safe.slice(0, 80)}</text><text x="200" y="166" text-anchor="middle" fill="#48443c" font-size="15" font-family="sans-serif">${placement.widthMm} × ${placement.heightMm} mm</text><text x="200" y="200" text-anchor="middle" fill="#48443c" font-size="14" font-family="sans-serif">Teachers only · not generated</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
};

/** Preview-only annotations never enter the saved task or public learner body. */
export function a4ExportTasks(bundle: SuiteScriptBundle, sources: Record<string, string> = {}): ExportTask[] {
  const images = a4Images(bundle);
  return fitTasks(bundle).map((task, taskIndex) => {
    const content = (section: typeof sections[number]): JSONContent => {
      const visit = (nodes: JSONContent[], prefix: number[]): JSONContent[] => nodes.map((node, index) => {
        const path = [...prefix, index];
        const image = images.find(entry => entry.task === taskIndex && entry.section === section && entry.path.join('.') === path.join('.'));
        if (image) return { type: 'picture', attrs: { ...node.attrs, paperComponentId: image.id, src: sources[image.id] || image.source || placeholder(image.pending ? 'Picture to make' : 'Picture unavailable', image.placement), alt: image.title, size: node.attrs?.size || 'm', ...(image.pending || image.explicit || !sources[image.id] && !image.source ? { placement: image.placement } : {}), mark: node.attrs?.mark || '' }, ...(node.content ? { content: node.content } : {}) };
        return { ...node, ...(node.content ? { content: visit(node.content, path) } : {}) };
      });
      return { type: 'doc', content: visit(task[section], []) };
    };
    return { id: `task-${taskIndex + 1}`, anchor: task.anchor, identity: task.identity, title: task.title, kind: task.kind, instructions: textOf(task.instructions), instrDoc: content('instructions'), content: content('content'), notes: textOf(task.teacherNotes), hidden: task.hidden, print: { ...task.paper, instrDoc: task.paperInstructions.length ? content('paperInstructions') : undefined } };
  });
}
