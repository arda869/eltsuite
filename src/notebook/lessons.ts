import type { Item, Topic } from '../lib/classes';
import type { Lesson } from './data';

/** The class's lessons in the order its page lists them: topic by topic, then the ones in no topic. */
export function lessonsInOrder(topics: Topic[], items: Item[]): Lesson[] {
  const by = (a: { order: number }, b: { order: number }) => a.order - b.order, sorted = [...topics].sort(by);
  const lessons = items.filter((i) => i.type === 'lesson').sort(by);
  return [...sorted.flatMap((t) => lessons.filter((i) => i.topicId === t.id)), ...lessons.filter((i) => !i.topicId || !topics.some((t) => t.id === i.topicId))]
    .map((i) => ({ id: i.id, title: i.title || 'Untitled lesson', order: Math.max(0, Math.round(i.order) || 0), hidden: !!i.hidden || !!topics.find((t) => t.id === i.topicId)?.hidden }));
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
