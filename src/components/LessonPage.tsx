import { lessonSpace } from '../lib/media';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClassLesson } from '../lib/classFiles';
import { cardPage, keptCard, type CardLesson } from '../lib/lessonPages';
import type { SharedDoc } from '../lib/sharedDocs';

/** A lesson in My Files, for its card. Nothing for a file of another kind. */
export const pageOfFile = (d?: SharedDoc): CardLesson | undefined =>
  d?.kind === 'lesson' ? { classId: `file:${d.id}`, itemId: d.id, exam: d.ltype === 'exam', media: lessonSpace(d.id, d.owner), style: d.lessonStyle, says: [d.title, d.lessonStyle, d.updatedAt?.toMillis?.()].join('|') } : undefined;
/** A lesson in a class, for its card. */
export const pageOfLesson = (l: Pick<ClassLesson, 'classId' | 'itemId' | 'title' | 'className' | 'themeColor'> & { type?: string }): CardLesson =>
  ({ classId: l.classId, itemId: l.itemId, exam: l.type === 'exam', media: l.classId, says: [l.title, l.className, l.themeColor].join('|') });

/** A lesson's own first page on its card. `instead` (the drawn sketch, the same size) until it is ready, when it can't
 *  be made and when nothing in the lesson prints. */
export function LessonPage({ of: l, instead }: { of: CardLesson; instead: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null), now = useRef(l), [url, setUrl] = useState('');
  now.current = l;
  useEffect(() => {
    let live = true, seen = false, asked = false;
    const show = (u: string) => {
      if (!u) return setUrl('');
      const img = new Image();
      img.src = u;
      void img.decode().then(() => live && setUrl(u), () => {});
    };
    const look = async () => {
      if (!live || !seen || asked || document.hidden) return;
      asked = true;
      const kept = await keptCard(now.current);
      if (!live) return;
      if (kept) show(kept.url);
      const made = kept?.fresh ? null : await cardPage(now.current, () => live && seen);
      if (!live) return;
      if (made !== null) show(made);
      // Its turn came while it was off the screen: asked again when it is back.
      asked = false;
    };
    const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; void look(); }, { rootMargin: '100px' });
    if (box.current) io.observe(box.current);
    const back = () => void look(); // from the lesson, in another tab
    document.addEventListener('visibilitychange', back);
    return () => { live = false; io.disconnect(); document.removeEventListener('visibilitychange', back); };
  }, [l.classId, l.itemId, l.says]);
  return <span ref={box} className="fh-lesson">{url ? <span className="fh-prev page"><img src={url} alt="" draggable={false} data-light-ok="" /></span> : instead}</span>;
}
