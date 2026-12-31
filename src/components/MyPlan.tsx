import { lazy, Suspense } from 'react';
import { AiMonthOut } from '../ai/week';
import { Link } from 'react-router-dom';
import { useAccount, useMyOrg } from '../lib/admin';
import { inApp } from '../lib/whichApp';
import { planOf, VIDEO_WORDS } from '../lib/plans';
import { StorageCard } from './StorageCard';
import { WeekBars, useWeekAmounts } from './WeekBars';

const PlanPayments = lazy(() => import('./PlanPayments'));

// Settings → Plan and usage: the teacher's plan, how much of the week's amounts they have used, and their space.
export function MyPlan({ uid }: { uid: string }) {
  const a = useAccount(uid), org = useMyOrg(), week = useWeekAmounts(uid, true);
  const waiting = !a || (!!a.org && !org);
  return (
    <>
      <div className="set-row">
        <span className="set-row-t">
          <b>{waiting ? 'Your plan' : org ? org.name : 'Your plan'}</b>
          <span className="hint">{waiting ? 'One moment…' : org ? 'Your organisation decides these amounts.' : planOf(a.plan).videoHours ? `${planOf(a.plan).label}. ${VIDEO_WORDS.one}. ${VIDEO_WORDS.group}.` : planOf(a.plan).label}</span>
        </span>
        {!waiting && !org && !inApp() && <span className="set-row-c"><Link className="btn small-btn" to="/pricing">Compare the plans</Link></span>}
      </div>
      {/* Apple's rules: the iPhone app never sells a plan, says a price or leads to a page that does. */}
      {!waiting && !inApp() && <Suspense fallback={null}><PlanPayments uid={uid} account={a} org={!!org} /></Suspense>}
      {week.list.length > 0 && <div className="set-row"><WeekBars {...week} /></div>}
      <AiMonthOut />
      <StorageCard uid={uid} />
    </>
  );
}
