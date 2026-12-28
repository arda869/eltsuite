import { Link } from 'react-router-dom';
import { LearningCards } from '../components/LearningCards';
import { soonInClass, useLearning } from '../lib/learning';
import './classes-home.css';

/** On Home: the classes where this teacher is a learner, when one has a lesson today or work due soon. */
export function LearningOnHome({ uid }: { uid: string }) {
  const soon = (useLearning(uid) ?? []).filter((c) => soonInClass(c));
  if (!soon.length) return null;
  return (
    <section className="hm-learning" aria-labelledby="hm-learning">
      <header className="hm-h"><h2 id="hm-learning">Learning</h2><Link to="/classes">All classes</Link></header>
      <LearningCards classes={soon} />
    </section>
  );
}
