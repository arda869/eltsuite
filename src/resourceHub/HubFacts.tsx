import { UiIcon } from '../components/UiIcon';
import type { HubActivity } from './catalog';
import { grouping, mediumOf } from './hubFactsCore';
import { LevelChip } from './LevelChip';
import './hub.css';

/** The activity's facts in one row: level, time, grouping, Screen and Paper. */
export function HubFacts({ activity }: { activity: HubActivity }) {
  return <p className="hb-meta">
    <LevelChip level={activity.level} />
    {activity.minutes > 0 && <span><UiIcon name="timer" size={15} />{activity.minutes} min</span>}
    {activity.interaction && <span><UiIcon name="groups" size={15} />{grouping(activity.interaction)}</span>}
    <span><UiIcon name="page" size={15} />{mediumOf(activity)}</span>
  </p>;
}
