import type { ClassDoc, Item, Topic } from '../lib/classes';
import { pressSeen } from '../lib/lessonSeen';
import { learnersOpenIt, modeOfItem } from '../lib/lessonMode';
import { switchLessonMode } from '../lib/lessonModeSwitch';
import { tell } from '../lib/ask';
import { Chevron } from './Chevron';
import { openMenuAt } from './ContextMenu';
import { UiIcon } from './UiIcon';
import './lesson-seen.css';

/** Who can see the lesson, in its bar: it says so, and pressing it changes it. On a phone it is a line under the bar. */
export function LessonSeen({ c, item, topics, line = false }: { c: ClassDoc; item: Item; topics: Topic[]; line?: boolean }) {
  const topic = topics.find((t) => t.id === item.topicId), hidden = item.hidden || !!topic?.hidden, paper = !hidden && !learnersOpenIt(modeOfItem(item)), says = hidden ? 'Hidden from learners' : paper ? 'Learners see only the title' : 'Learners can see this';
  const does = item.hidden ? 'Show to learners' : topic?.hidden ? 'Show its topic to learners' : 'Hide from learners';
  // The lesson itself first: its topic is asked about once the lesson is shown.
  const press = () => void pressSeen(c, item, item.hidden ? undefined : topic);
  const locked = !hidden && (item.locked || topic?.locked) ? 'It’s locked, so they can’t open it yet.' : '';
  // With printouts there is more than one thing to change: whether they see the title, and whether they can open the lesson.
  const choose = (el: HTMLElement) => openMenuAt(el, [
    { label: 'Let learners open the lesson', icon: 'lessonDevices', hint: 'On their devices', onClick: () => void switchLessonMode({ classId: c.id, itemId: item.id }, 'printouts', 'devices', item.title).catch(() => tell('We couldn’t change the lesson. Check your connection and try again.')) },
    { label: 'Hide from learners', icon: 'hide', onClick: press },
  ]);
  if (paper && !line) return <button type="button" className="lesson-seen" aria-haspopup="menu" data-tip="This lesson is on paper, so learners can’t open it. Press to change that." onClick={(e) => choose(e.currentTarget)}><UiIcon name="eye" size={16} /><span>{says}</span><Chevron size={12} /></button>;
  if (line) return <div className="lesson-seen-line"><span><UiIcon name={hidden ? 'hide' : 'eye'} size={18} />{says}</span><button type="button" className="btn" aria-label={does} onClick={press}>{hidden ? 'Show' : 'Hide'}</button></div>;
  return <button type="button" className="lesson-seen" data-hidden={hidden || undefined} aria-label={`${says}. ${does}`} data-tip={[does, locked].filter(Boolean).join('. ')} onClick={press}><UiIcon name={hidden ? 'hide' : 'eye'} size={16} /><span>{says}</span></button>;
}
