import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmailLink, mail } from './EmailLink';
import { EmailSchools, MainButton, PublicLayout } from './PublicSite';
import { Faq } from './Faq';
import './pricing.css';

// Pricing: three plans side by side, then everything compared. The owner set these on 23 December 2026.
// Payments aren't built yet, and nothing here is enforced for one teacher yet: change both together.
const PLANS: { name: string; price: string; per: string; line: string; gives: string[]; action: 'join' | 'later' | 'school'; main?: boolean }[] = [
  { name: 'Free', price: '£0', per: 'for as long as you like', line: 'For trying ELT Suite with a small class.', action: 'join',
    gives: ['1 class, with up to 6 learners', '10 lessons', 'Teach live with your own video tool', 'Print lessons and worksheets'] },
  { name: 'Teacher', price: '£10', per: 'a month, VAT included', line: 'For teachers who use it every week.', action: 'later', main: true,
    gives: ['As many classes, learners and lessons as you need', '100 AI credits every month', '5 hours a week of ELT Suite video (beta)', 'The full Resource Hub'] },
  { name: 'Schools', price: 'Talk to us', per: 'and we’ll find what fits', line: 'For schools, training centres and teaching teams.', action: 'school',
    gives: ['Your teachers together in one place', 'Admins choose the rules and the apps', 'Your logo on every page and worksheet', 'Data processing terms included'] },
];
const ROWS: [string, string, string, string][] = [
  ['Classes', '1', 'Unlimited', 'Agreed with you'],
  ['Learners', '6 in total', 'Unlimited', 'Agreed with you'],
  ['Lessons', '10 in total, in your class or on their own', 'Unlimited', 'Unlimited'],
  ['Live teaching', 'Up to 6 learners', 'Unlimited', 'Unlimited'],
  ['Your own video tool, such as Zoom or Teams', 'Yes', 'Yes', 'Yes'],
  ['ELT Suite video (beta)', 'Not included', '5 hours a week', 'Agreed with you'],
  ['AI', 'Not included', '100 credits every month', 'Agreed with you'],
  ['Resource Hub', 'Up to 10 activities, yours to keep', 'Everything', 'Everything'],
];

export function PricingPage() {
  const [shown, setShown] = useState(0);
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page pr">
        <header className="pr-intro">
          <h1>Pricing</h1>
          <p>We made ELT Suite because we love English language teaching. Start free and take your time. Pay only if it helps you teach.</p>
        </header>
        <ul className="pr-plans">
          {PLANS.map((p) => (
            <li key={p.name} className={p.main ? 'is-main' : undefined}>
              <h2>{p.name}{p.action === 'later' && <span className="pr-soon">Not open yet</span>}</h2>
              <p className="pr-line">{p.line}</p>
              <p className="pr-price"><strong>{p.price}</strong> <span>{p.per}</span></p>
              {p.action === 'school' ? <EmailSchools className="pub-secondary">Email us</EmailSchools>
                : p.action === 'later' ? <EmailLink className="pub-secondary" href={mail('Tell me when the Teacher plan opens')} title="Tell me when it opens" hint="Send us an email. We’ll write to you before the Teacher plan opens. Until then, everything you make on the Free plan is yours to keep.">Tell me when it opens</EmailLink>
                : <MainButton />}
              <ul>{p.gives.map((g) => <li key={g}>{g}</li>)}</ul>
            </li>
          ))}
        </ul>
        <section className="pr-video" aria-labelledby="pr-v">
          <h2 id="pr-v">Teach with the video tool you like</h2>
          <p>If you already use Zoom or Teams, carry on. ELT Suite works beside it.</p>
          <p>Our own video is new, so it’s in beta. It’s made for language lessons: the call sits next to the task, you can put learners in groups and listen in, and you can see who needs help.</p>
          <p>If your 5 hours run out during a lesson, you get one more hour, so nobody is cut off. That hour comes off your next week.</p>
        </section>
        <section aria-labelledby="pr-c">
          <h2 id="pr-c">Compare the plans</h2>
          {/* On a phone the table shows one plan at a time. */}
          <div className="pr-pick" role="group" aria-label="Plan to show">{PLANS.map((p, i) => <button key={p.name} type="button" aria-pressed={shown === i} onClick={() => setShown(i)}>{p.name}</button>)}</div>
          <div className="pr-table-wrap">
            <table className="pr-table" data-plan={shown + 1}>
              <thead><tr><td /><th scope="col">Free</th><th scope="col">Teacher</th><th scope="col">Schools</th></tr></thead>
              <tbody>{ROWS.map(([h, ...cells]) => <tr key={h}><th scope="row">{h}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>
        <p className="pr-thirteen">Stay with us for 12 months and your 13th month is on us. You don’t need to do anything.</p>
        <section className="pr-questions" aria-labelledby="pr-q">
          <h2 id="pr-q">Questions about pricing</h2>
          <Faq list={[
            ['What is a credit?', 'Credits pay for things you make with AI, such as a task, a picture or a dialogue. The button shows the cost before you start.'],
            ['Is there a time limit on the free plan?', 'No. Use it for as long as you like.'],
            ['Do I have to use ELT Suite video?', 'No. Use Zoom, Teams or any tool you like, on every plan. Lessons in the classroom don’t need video at all.'],
            ['What happens to my work if I stop paying?', 'Your lessons stay yours. You go back to the free plan.'],
            ['Can I cancel any time?', 'Yes. You pay month by month.'],
            ['Is there a plan for schools?', <>Yes. <EmailSchools>Email us</EmailSchools> and tell us about your teachers and learners. We’ll work out a plan and a price with you.</>],
          ]} />
          <p>Something else? <Link to="/contact">Contact us</Link>. We’re happy to help.</p>
        </section>
      </main>
    </PublicLayout>
  );
}
