import { useState } from 'react';
import { lookAgain, useLate, useSending, wayKey } from '../lib/soundOnWay';
import type { Manifest } from '../lib/archive';

const Again = ({ on }: { on: () => void }) => <button type="button" className="btn small-btn" onClick={on}>Try again</button>;

/** In place of the player while the sound is on its way up (`coming` on its record). */
export function SoundComing({ classId, mediaId, m, teacher, inline }: { classId: string; mediaId: string; m: Manifest; teacher: boolean; inline?: boolean }) {
  const key = wayKey(classId, mediaId), mine = useSending(key), late = useLate(m), [none, setNone] = useState(false);
  const Tag = inline ? 'span' : 'div', failed = mine ? mine.failed : late;
  const name = m.title ? `“${m.title}”` : 'This sound';
  return <Tag className="mp mp-missing" role="status">{
    !teacher ? (late ? 'This sound isn’t ready yet. Ask your teacher.' : 'The sound is coming…')
      : !failed ? 'This sound is on its way…'
        : none ? `${name} didn’t arrive. To upload the sound, open ELT Suite in the browser where you made it. Or make the sound again.`
          : <>{name} didn’t arrive. Check your connection and try again. <Again on={() => (mine ? mine.again() : void lookAgain(key).then((ok) => setNone(!ok), () => setNone(true)))} /></>
  }</Tag>;
}
/** Under a player that plays from this tab, when the sound couldn't go up: nobody else has it yet. */
export function NotUpYet({ classId, mediaId }: { classId: string; mediaId: string }) {
  const mine = useSending(wayKey(classId, mediaId));
  return mine?.failed ? <span className="mp-note" role="status">The upload didn’t finish. Only you can hear the sound for now. <Again on={mine.again} /></span> : null;
}
