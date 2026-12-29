import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmailLink, mail } from './EmailLink';
import { EmailSchools, MainButton, PublicLayout } from './PublicSite';
import { Faq } from './Faq';
import { AI_WORDS, planOf, VIDEO_WORDS, type Plan as Key } from '../lib/plans';
import './pricing.css';

// Pricing: four plans for a teacher side by side, schools under them, then everything compared. The owner
// set these on 28 December 2026 (names, prices and the AI words: lib/plans.ts). Payments aren't built yet, and nothing here is enforced for one teacher
// yet: change both together. Home and Contact name the lowest prices too.
type Plan = { k: Key; per: string; line: string; gives: string[]; state: string; soon?: boolean; main?: boolean };
const LIST: Plan[] = [
  { k: 'free', per: 'for as long as you like', line: 'Try ELT Suite with a small class.', state: 'Open today',
    gives: ['1 class, with up to 6 learners', '10 lessons', 'Up to 10 Resource Hub activities', 'Teach live and print lessons'] },
  { k: 'teacher', per: 'a month, VAT included', line: 'Everything you need to plan and teach.', state: 'Not open yet', main: true,
    gives: ['Unlimited classes and learners', 'Unlimited lessons', 'The full Resource Hub', 'Teach live and print lessons'] },
  { k: 'ai', per: 'a month, VAT included', line: 'For quicker planning, with you in charge.', state: 'Not open yet',
    gives: ['Everything in Teacher', AI_WORDS.gives, 'Tasks, pictures and dialogues made with AI'] },
  { k: 'video', per: 'a month, VAT included', line: 'For teaching online, all in one place.', state: 'Coming soon', soon: true,
    gives: ['Everything in Teacher with AI, and video', VIDEO_WORDS.one, VIDEO_WORDS.group, 'Learners in groups, and you can listen to each one'] },
];
const PLANS = LIST.map((p) => ({ ...p, name: planOf(p.k).label, price: planOf(p.k).price }));
// On a phone the comparison shows one plan at a time: its price is the button, and its name is above the table.
const COLUMNS: [string, string][] = [...PLANS.map((p): [string, string] => [p.name, p.price]), ['Schools', 'Schools']];
const BETA = 'In beta for now, up to 5 hours a week';
const ROWS: [string, ...string[]][] = [
  ['Classes', '1', 'Unlimited', 'Unlimited', 'Unlimited', 'Agreed with you'],
  ['Learners', '6 in total', 'Unlimited', 'Unlimited', 'Unlimited', 'Agreed with you'],
  ['Lessons', '10 in total', 'Unlimited', 'Unlimited', 'Unlimited', 'Unlimited'],
  ['Resource Hub', 'Up to 10 activities to keep', 'Everything', 'Everything', 'Everything', 'Everything'],
  ['Live teaching', 'Up to 6 learners', 'Unlimited', 'Unlimited', 'Unlimited', 'Unlimited'],
  ['Your own video tool, such as Zoom or Teams', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'],
  ['AI', 'Not included', 'Not included', AI_WORDS.cell, AI_WORDS.cell, 'Agreed with you'],
  // No plan stops a teacher using the video beta today: change these three when Teacher with video opens.
  ['ELT Suite video', BETA, BETA, BETA, `${VIDEO_WORDS.one}. ${VIDEO_WORDS.group}. Coming soon`, 'Agreed with you'],
];

export function PricingPage() {
  const [shown, setShown] = useState(0);
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page pr">
        <header className="pr-intro">
          <h1>Pricing</h1>
          <p>We made ELT Suite because we love English language teaching. Start with the free plan, and pay only if you need more.</p>
          <p className="pr-today">Only the free plan is open today. Until the other plans open, teachers can go on using everything they have now, including AI and video. We’ll show you the price and what’s included again before you pay for anything.</p>
        </header>
        <div className="pr-offer">
          <ul className="pr-plans">
            {PLANS.map((p, i) => (
              <li key={p.name} className={p.main ? 'is-main' : undefined}>
                <p className={'pr-state' + (p.soon ? ' is-soon' : '')}><span>{p.state}</span></p>
                <h2 id={`pr-plan-${i}`}>{p.name}</h2>
                <p className="pr-price"><strong>{p.price}</strong> <span>{p.per}</span></p>
                <p className="pr-line">{p.line}</p>
                {i ? <EmailLink className="pub-secondary" aria-describedby={`pr-plan-${i}`} href={mail(`Tell me when the ${p.name} plan opens`)} title={`When ${p.name} opens`} hint={`Send us an email, and we’ll write to you before the ${p.name} plan opens. Until then, everything you make on the free plan stays yours.`}>Tell me when this plan opens</EmailLink>
                  : <MainButton />}
                <ul className="pr-gives">{p.gives.map((g) => <li key={g}>{g}</li>)}</ul>
              </li>
            ))}
          </ul>
          <section className="pr-schools" aria-labelledby="pr-s">
            <div><h2 id="pr-s">Schools</h2><p>For schools, training centres and teaching teams. Tell us what you need, and we’ll suggest a plan and a price.</p></div>
            <ul><li>Your teachers together in one place</li><li>Admins choose the rules and the apps</li><li>Your logo on every page and worksheet</li><li>Data processing terms included</li></ul>
            <EmailSchools className="pub-secondary">Email us</EmailSchools>
          </section>
        </div>
        <section className="pr-video" aria-labelledby="pr-v">
          <div>
            <h2 id="pr-v">How much video you get</h2>
            <p>Teacher with video is for both kinds of lesson. {VIDEO_WORDS.one}. {VIDEO_WORDS.group}.</p>
            <p className="pr-hours">A group lesson of an hour uses one hour, whatever the size of the class.</p>
          </div>
          <div>
            <h2>What you can do today</h2>
            <p>Teacher with video is coming soon. Until then, you can use ELT Suite video in beta, for up to 5 hours a week.</p>
            <p>If you already use Zoom or Teams, carry on. They work alongside ELT Suite on every plan.</p>
          </div>
        </section>
        <section aria-labelledby="pr-c">
          <h2 id="pr-c">Compare the plans</h2>
          <div className="pr-pick" role="group" aria-label="Plan to show">{COLUMNS.map(([name, short], i) => <button key={name} type="button" aria-label={short === name ? undefined : `${short}, ${name}`} aria-pressed={shown === i} onClick={() => setShown(i)}>{short}</button>)}</div>
          <p className="pr-shown" role="status">{COLUMNS[shown][0]}</p>
          <div className="pr-table-wrap">
            <table className="pr-table">
              <thead><tr><td />{COLUMNS.map(([name, short]) => <th key={name} scope="col">{name}{short !== name && <span>{short}</span>}</th>)}</tr></thead>
              <tbody>{ROWS.map(([h, ...cells]) => <tr key={h}><th scope="row">{h}</th>{cells.map((c, i) => <td key={i} className={[c === 'Not included' && 'is-none', i === shown && 'is-shown'].filter(Boolean).join(' ') || undefined}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>
        <p className="pr-thirteen">After 12 paid months, your 13th month is free. We add it automatically.</p>
        <section className="pr-questions" aria-labelledby="pr-q">
          <h2 id="pr-q">Questions about pricing</h2>
          <Faq list={[
            [AI_WORDS.question, AI_WORDS.answer],
            ['What counts as a group lesson?', 'A video lesson with two or more learners. Time counts only while you and at least two learners are in the call.'],
            ['What happens when I’ve used my group hours?', 'Your next group lesson runs without video, until the hours start again on Monday. A lesson that’s already on isn’t stopped, and one-to-one lessons still have video.'],
            ['Can I choose a paid plan now?', 'Not yet. Only the free plan is open today. Choose “Tell me when this plan opens” and we’ll write to you.'],
            ['Is there a time limit on the free plan?', 'No. Use it for as long as you like.'],
            ['Do I have to use ELT Suite video?', 'No. You can use Zoom, Teams or another tool on every plan. Lessons in the classroom don’t need video at all.'],
            ['What happens to my work if I stop paying?', 'Your lessons are still yours, and you go back to the free plan.'],
            ['Can I cancel any time?', 'Yes. You pay monthly.'],
            ['Is there a plan for schools?', <>Yes. <EmailSchools>Email us</EmailSchools> and tell us about your teachers and learners. We’ll suggest a plan and a price.</>],
          ]} />
          <p>Something else? <Link to="/contact">Contact us</Link>. We’re happy to help.</p>
        </section>
      </main>
    </PublicLayout>
  );
}
