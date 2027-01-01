import type { Item, Topic } from '../lib/classes';
import type { Lesson } from './data';

/** The class's lessons in the order its page lists them: topic by topic, then the ones in no topic. */
export function lessonsInOrder(topics: Topic[], items: Item[]): Lesson[] {
  const by = (a: { order: number }, b: { order: number }) => a.order - b.order, sorted = [...topics].sort(by);
  const lessons = items.filter((i) => i.type === 'lesson').sort(by);
  return [...sorted.flatMap((t) => lessons.filter((i) => i.topicId === t.id)), ...lessons.filter((i) => !i.topicId || !topics.some((t) => t.id === i.topicId))]
    .map((i) => ({ id: i.id, title: i.title || 'Untitled lesson', order: Math.max(0, Math.round(i.order) || 0), hidden: !!i.hidden || !!topics.find((t) => t.id === i.topicId)?.hidden }));
}

/** On a computer the class page's tab is in its address, with the learner or discussion open in it, so a refresh and the browser's Back find them.
 *  `go`: another tab or learner is a step of its own, so Back goes to the one before and not out of the class. Without it, the address of this step is changed. */
export function keepTab(tab: string, open: { learner?: string; thread?: string | null }, go?: (to: string) => void) {
  try {
    const u = new URL(location.href), set = (k: string, v?: string | null) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    set('tab', tab === 'lessons' ? '' : tab); set('learner', tab === 'learners' || tab === 'portfolio' ? open.learner : ''); set('thread', tab === 'discussion' ? open.thread : '');
    if (tab !== 'notebook') { set('section'); set('page'); }
    if (tab !== 'reports') { set('item'); set('view'); }
    if (tab !== 'learners') set('add');
    if (u.href !== location.href) go ? go(u.pathname + u.search + u.hash) : window.history.replaceState(window.history.state, '', u);
  } catch { /* the address is a convenience */ }
}

/** The open page stays in the address, so a link or a reload opens it. `tab`: the class page's tab; null when it closes. */
export function keepPlace(p: { sid: string; pid: string | null } | null, tab?: boolean) {
  try {
    const u = new URL(location.href), set = (k: string, v?: string | null) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    if (tab) { if (p) set('tab', 'notebook'); else if (u.searchParams.get('tab') === 'notebook') set('tab'); }
    set('section', p?.sid); set('page', p?.pid);
    if (u.href !== location.href) window.history.replaceState(window.history.state, '', u);
  } catch { /* the address is a convenience */ }
}
