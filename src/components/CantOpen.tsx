import type { ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { TopBar } from './TopBar';
import { Wordmark } from './Wordmark';
import './cant-open.css';

// One page for every link and file that can’t be opened: what happened, what to do, and somewhere to go.
// A teacher who is signed in keeps the bar; everyone else sees ELT Suite’s mark.
export function CantOpen({ title, children, actions, account, part, after }: { title: string; children: ReactNode; actions?: ReactNode; account?: boolean; part?: boolean; after?: ReactNode }) {
  const { user, profile } = useAuth();
  const teacher = !!user && profile?.role === 'teacher';
  const block = (
    <div className="cant-open" role="alert">
      {!teacher && !part && <Wordmark />}
      <h1>{title}</h1>
      <p>{children}</p>
      {actions && <div className="cant-open-acts">{actions}</div>}
      {account && user?.email && <p className="cant-open-me">You’re signed in as {user.email}.</p>}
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
