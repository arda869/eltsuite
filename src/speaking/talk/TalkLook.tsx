import { PARTNERS, partnerOf } from '../../../functions/speaking/partners.js';
import { PCheck } from '../../editor/ElementPanel';
import type { SpeakingConfig } from '../types';
import { Portrait } from './people';
import './partners.css';

type Look = Pick<SpeakingConfig, 'bubbles' | 'partner'> & { id?: string };
/** Who learners talk to, and whether they read the words. The same in a lesson, in AI Language Feedback and on a phone. */
export function TalkLook({ value, set }: { value: Look; set: (p: Look) => void }) {
  const now = partnerOf(value);
  return <>
    <fieldset className="tl-who"><legend>The AI partner’s face and voice</legend><div>{PARTNERS.map((p) => <label key={p.id} data-tip={p.name}><input type="radio" name="talk-partner" aria-label={p.name} checked={now === p.id} onChange={() => set({ partner: p.id })} /><Portrait id={p.id} /></label>)}</div></fieldset>
    <div className="tl-words"><PCheck on={value.bubbles === true} set={(bubbles) => set({ bubbles })}>Show speech bubbles</PCheck><p>Learners can read the words while they talk. They can always read them afterwards. Turn this on for learners who don’t hear well.</p></div>
  </>;
}
