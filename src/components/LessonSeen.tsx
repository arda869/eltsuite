import type { ClassDoc, Item, Topic } from '../lib/classes';
import { pressSeen } from '../lib/lessonSeen';
import { UiIcon } from './UiIcon';
import './lesson-seen.css';

/** Who can see the lesson, in its bar: it says so, and pressing it changes it. On a phone it is a line under the bar. */
export function LessonSeen({ c, item, topics, line = false }: { c: ClassDoc; item: Item; topics: Topic[]; line?: boolean }) {
  const topic = topics.find((t) => t.id === item.topicId), hidden = item.hidden || !!topic?.hidden, says = hidden ? 'Hidden from learners' : 'Learners can see this';
  const does = item.hidden ? 'Show to learners' : topic?.hidden ? 'Show its topic to learners' : 'Hide from learners';
  // The lesson itself first: its topic is asked about once the lesson is shown.
  const press = () => void pressSeen(c, item, item.hidden ? undefined : topic);
  const locked = !hidden && (item.locked || topic?.locked) ? 'It’s locked, so they can’t open it yet.' : '';
  if (line) return <div className="lesson-seen-line"><span><UiIcon name={hidden ? 'hide' : 'eye'} size={18} />{says}</span><button type="button" className="btn" aria-label={does} onClick={press}>{hidden ? 'Show' : 'Hide'}</button></div>;
  return <button type="button" className="lesson-seen" data-hidden={hidden || undefined} aria-label={`${says}. ${does}`} data-tip={[does, locked].filter(Boolean).join('. ')} onClick={press}><UiIcon name={hidden ? 'hide' : 'eye'} size={16} /><span>{says}</span></button>;
}
