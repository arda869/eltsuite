import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CoverArt } from '../components/Covers';
import type { ClassDoc, Item } from '../lib/classes';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { keptPages, lessonPages } from '../lib/lessonPages';
import '../components/paper-wait.css';

/** The next lesson's own printed pages, lying on the desk on Home: the first in front, the second behind it.
 *  Sheets with their lines while they are drawn, so nothing moves (dark ones in the dark; the drawn page is paper and stays white); a lesson with nothing to print shows its class's cover. */
export function LessonPagesPic({ uid, c, item, to }: { uid: string; c: ClassDoc; item: Item; to: string }) {
  const [pages, setPages] = useState<string[] | null | undefined>(() => lastKnown(`pages ${item.id}`));
  useEffect(() => {
    let on = true, timer = 0;
    void keptPages(uid, item.id).then((kept) => {
      if (!on) return;
      if (kept) setPages(keepKnown(`pages ${item.id}`, kept.pages));
      if (kept?.fresh) return;
      // After the page itself has settled: drawing pages must never hold up Home.
      timer = window.setTimeout(() => lessonPages(uid, c, item).then((made) => { const now = keepKnown(`pages ${item.id}`, made?.pages ?? null); if (on) setPages(now); }, () => on && setPages((was) => was ?? null)), 300);
    });
    return () => { on = false; window.clearTimeout(timer); };
  }, [uid, c.id, item.id, item.title, item.density]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pages === null) return <CoverArt cover={c.cover} classId={c.id} className="hm-art" />;
  return (
    <Link to={to} className={'hm-pages' + (pages?.length === 1 ? ' one' : '')} tabIndex={-1} aria-hidden="true">
      {pages?.length !== 1 && <span className={pages?.[1] ? 'back' : 'back paper-wait'} data-light-ok={pages?.[1] ? '' : undefined}>{pages?.[1] && <img src={pages[1]} alt="" draggable={false} />}</span>}
      <span className={pages?.[0] ? 'front' : 'front paper-wait'} data-light-ok={pages?.[0] ? '' : undefined}>{pages?.[0] && <img src={pages[0]} alt="" draggable={false} />}</span>
    </Link>
  );
}
