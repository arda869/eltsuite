import { ProblemButton } from './ProblemWindow';
import type { ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { isLearnerEmail } from '../lib/learners';
import { TopBar } from './TopBar';
import { Wordmark } from './Wordmark';
import './cant-open.css';

// One page for every link and file that can’t be opened: what happened, what to do, and somewhere to go.
// A teacher who is signed in keeps the bar; everyone else sees ELT Suite’s mark.
export function CantOpen({ title, children, actions, account, part, after }: { title: string; children: ReactNode; actions?: ReactNode; account?: boolean; part?: boolean; after?: ReactNode }) {
  const { user, profile } = useAuth();
  const teacher = !!user && profile?.role === 'teacher';
  // A learner’s sign-in name is ours, not theirs: they see the name their teacher gave them.
  const me = isLearnerEmail(user?.email) || profile?.role === 'learner' ? profile?.displayName : user?.email;
  const block = (
    <div className="cant-open" role="alert">
      {!teacher && !part && <Wordmark />}
      <h1>{title}</h1>
      <p>{children}</p>
      {(actions || (teacher && !part)) && <div className="cant-open-acts">{actions}{!part && <ProblemButton />}</div>}
      {account && me && <p className="cant-open-me">You’re signed in as {me}.</p>}
    </div>
  );
  if (part) return block;
  return (
    <div className="shell cant-open-page">
      {teacher && <TopBar title="ELT Suite" path={[{ label: 'Home', to: '/' }]} />}
      <main>{after ? <div className="cant-open-with">{block}{after}</div> : block}</main>
    </div>
  );
}
