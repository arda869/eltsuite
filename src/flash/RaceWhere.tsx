import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import type { Item } from '../lib/classes';
import { db } from '../lib/firebase';
import { canTeachLive, modeOfItem } from '../lib/lessonMode';
import { placeOf } from '../lib/openFile';
import type { SharedDoc } from '../lib/sharedDocs';
import { usesOf, type UsedIn } from '../tools/model';
import '../tools/tools.css';

// Race in class, from the set. A race runs only while a lesson with these cards is taught live (RaceHost.tsx), so
// this asks which lesson, then opens it live with the race's own window. With no such lesson, it says what to do.

/** The lessons the set was added to that still have it and can be taught live. */
async function raceLessons(d: SharedDoc): Promise<UsedIn[]> {
  const uses = usesOf(d.used).filter((u) => u.taskId && u.taskId !== u.itemId).slice(0, 20);
  const found = await Promise.all(uses.map(async (u) => {
    const at = ['classes', u.classId, 'items', u.itemId] as const;
    const [item, task] = await Promise.all([getDoc(doc(db, ...at)), getDoc(doc(db, ...at, 'tasks', u.taskId))]).catch(() => [null, null]);
    const x = item?.data() as Item | undefined;
    return x?.type === 'lesson' && canTeachLive(modeOfItem(x)) && JSON.stringify(task?.data()?.content ?? null).includes(`"setId":"${d.id}"`) ? { ...u, lesson: x.title } : null;
  }));
  return found.filter((u, i): u is UsedIn => !!u && found.findIndex((v) => v?.itemId === u.itemId) === i);
}

export function RaceWhere({ d, onAdd, onClose }: { d: SharedDoc; onAdd: () => void; onClose: () => void }) {
  const navigate = useNavigate(), here = placeOf(useLocation(), d.title);
  const [list, setList] = useState<UsedIn[] | null>(null);
  const [to, setTo] = useState('');
  useEffect(() => {
    let on = true;
    void raceLessons(d).then((l) => { if (on) { setList(l); setTo(l[0]?.itemId ?? ''); } });
    return () => void (on = false);
  }, [d.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = list?.find((x) => x.itemId === to);
  return (
    <Window title="Race in class" sub={d.title} size="md" onClose={onClose} bodyClassName="xt-add"
      actions={!list ? undefined : <>
        <button type="button" className={'btn' + (list.length ? '' : ' primary')} onClick={onAdd}>{list.length ? 'Add to another lesson' : 'Add to a lesson'}</button>
        {u && <button type="button" className="btn primary" onClick={() => { onClose(); navigate(`/class/${u.classId}/lesson/${u.itemId}?task=${u.taskId}&teach=1&race=1`, { state: { from: here } }); }}>Teach live</button>}
      </>}>
      {!list ? <p className="xt-wait" role="status">One moment…</p> : !list.length ? <>
        <p className="xt-note">A race runs while you teach a lesson live, so the cards need to be in a lesson. Add them to one, then choose Race in class again.</p>
        <p className="xt-note">Are they in a lesson already? Open it, teach live, then choose Flashcards race in Tools.</p>
      </> : <>
        <p className="xt-note">A race runs while you teach a lesson live. The lesson opens live for your learners, then you set up the teams.</p>
        <div className="field"><span id="race-lessons">Lesson</span>
          <div className="xt-lessons" role="radiogroup" aria-labelledby="race-lessons">
            {list.map((x) => <button key={x.itemId} type="button" role="radio" aria-checked={to === x.itemId} onClick={() => setTo(x.itemId)}><span><b>{x.lesson}</b><small>{x.className}</small></span>{to === x.itemId && <UiIcon name="check" size={18} />}</button>)}
          </div>
        </div>
      </>}
    </Window>
  );
}
