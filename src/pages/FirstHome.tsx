import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { collectionLevelColour } from '../lib/collectionHeader';
import type { HubActivity, HubCollection } from '../resourceHub/catalog';
import type { HubResourceEdition } from '../resourceHub/hubEditorData';
import { HubPagePic } from '../resourceHub/HubPagePic';
import { LevelChip } from '../resourceHub/LevelChip';
import { homeCards } from '../resourceHub/hubPublicShelf';
import { publishedResourceToActivity } from '../resourceHub/usePublishedHubResources';
import { getShownCollections } from '../resourceHub/usePublishedHubCollections';
import demoLesson from './demo-lesson.jpg'; // the top of the demo lesson's first printed page

// What Home shows a teacher who has no class yet, beside “Make your first class”: the demo class, and three
// activities they could teach today. It goes as soon as they have a class.

export function LookRound({ step, error, onTry }: { step: string; error: string; onTry: () => void }) {
  return (
    <section className="hm-sheet hm-look" aria-labelledby="hm-look">
      <header className="hm-h"><h2 id="hm-look">Or look round first</h2></header>
      <p>The demo class has 6 learners and a sample lesson that uses every question type.</p>
      <div className="hm-acts"><button type="button" className="btn" disabled={!!step} onClick={onTry}>{step ? step + '…' : 'Try a demo class'}</button></div>
      {error && <p className="error" role="alert">{error}</p>}
      <span className="hm-look-page" aria-hidden="true" data-light-ok=""><img src={demoLesson} alt="" draggable={false} /></span>
    </section>
  );
}

const SHOWN = 3;
type Starter = { activity: HubActivity; collection: HubCollection };
/** Three published activities: those chosen for the public homepage first, then the newest. Only what is needed is
 *  asked for. None when nothing is published or there is no connection. */
async function starters(): Promise<Starter[]> {
  const collections = await getShownCollections();
  const chosen = await homeCards().then((cards) => Promise.all(cards.slice(0, SHOWN).map((card) => getDoc(doc(db, 'resourceHubPublished', card.id)))), () => []);
  const editions = chosen.filter((x) => x.exists()).map((x) => x.data() as HubResourceEdition);
  const take = () => {
    const out = new Map<string, Starter>();
    for (const edition of editions) {
      const shown = collections.find((x) => x.id === edition.collectionId);
      if (shown && out.size < SHOWN) out.set(edition.id, { activity: publishedResourceToActivity(edition), collection: shown });
    }
    return [...out.values()];
  };
  if (take().length < SHOWN) editions.push(...(await getDocs(query(collection(db, 'resourceHubPublished'), orderBy('publishedAt', 'desc'), limit(SHOWN * 2)))).docs.map((x) => x.data() as HubResourceEdition));
  return take();
}

export function ReadyToTeach() {
  const [list, setList] = useState<Starter[]>([]);
  useEffect(() => {
    let on = true;
    void starters().then((found) => on && setList(found), () => undefined);
    return () => { on = false; };
  }, []);
  if (!list.length) return null;
  return (
    <section aria-labelledby="hm-ready">
      <header className="hm-h"><h2 id="hm-ready">Ready to teach</h2><Link to="/resource-hub">Resource Hub</Link></header>
      <ul className="hm-cards hm-hub">{list.map(({ activity, collection: of }) => (
        <li key={activity.id} style={{ '--cc': collectionLevelColour(activity.level) } as CSSProperties}>
          <Link to={`/resource-hub?activity=${encodeURIComponent(activity.id)}`}>
            <span className="hm-hubpic" data-light-ok=""><HubPagePic activity={activity} collection={of} look="card" /></span>
            <span className="hm-cardin">
              <span className="hm-cn"><b>{activity.title}</b></span>
              <em>{activity.focus.split(':')[0]}</em>
              <small><LevelChip level={activity.level} />{activity.minutes > 0 && `${activity.minutes} min`}</small>
            </span>
          </Link>
        </li>
      ))}</ul>
    </section>
  );
}
