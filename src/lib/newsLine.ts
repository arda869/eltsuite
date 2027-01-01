import { coverLine, leftLine } from '../../functions/learning/cover-rules.js';
import type { News } from './safety';

/** A short notice for one person, in words. */
export function newsLine(n: News) {
  if (n.kind === 'cover') return coverLine(n);
  if (n.kind === 'left') return leftLine(n);
  if (n.kind === 'class') return `Someone in ${n.className || 'your class'} sent a report. ${n.school || 'The ELT Suite team'} is reading it.`;
  const thing = n.what === 'post' || n.what === 'board' ? 'post' : 'message';
  if (n.result === 'down') return `We read your report. We took the ${thing} down.`;
  if (n.result === 'stopped' || n.what === 'person' || n.what === 'call') return n.result === 'none' ? 'We read your report. Thank you for telling us.' : 'We read your report and did something about it.';
  return `We read your report. We didn’t take the ${thing} down.`;
}
