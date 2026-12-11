import { MainButton, PublicLayout, SCHOOLS } from './PublicSite';
import './home-top.css';
import './pricing.css';

// 2.17 Pricing: two plans, prices only (payments aren’t built yet). Spec C4, word for word; the free
// plan’s core tools use the default until Arda decides (spec F).
const ROWS: [string, string, string][] = [
  ['Resource Hub', 'Use up to 10 activities, and keep them', 'The full Resource Hub'],
  ['AI credits', '10 credits to try, one time only', '100 credits every month'],
  ['Core tools', 'All core apps', 'Every app'],
  ['Communicative activities', 'Included in your 10 activities', 'All of them'],
];
const QUESTIONS: [string, string][] = [
  ['What is a credit?', 'Each thing you make with AI uses one credit: a task, an adaptation, a song or a dialogue. The cost shows on the button before you start. Transcription and word definitions are free.'],
  ['Is there a time limit on the free plan?', 'No. Use it for as long as you like.'],
  ['What happens to my work if I stop paying?', 'Your lessons stay yours. You go back to the free plan.'],
  ['Can I cancel any time?', 'Yes. You pay month by month.'],
  ['Is there a plan for schools?', 'Not yet. Email us if you’d like to hear when there is.'],
];

export function PricingPage() {
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page pr">
        <header className="pr-intro"><h1>Pricing</h1></header>
        <div className="pr-table-wrap">
          <table className="pr-table">
            <caption className="sr-only">The Free plan and ELT Suite compared</caption>
            <thead>
              <tr><td /><th scope="col">Free</th><th scope="col">ELT Suite</th></tr>
            </thead>
            <tbody>
              <tr className="pr-price"><th scope="row">Price</th><td><strong>£0</strong></td><td><strong>£10</strong> a month, VAT included</td></tr>
              <tr className="pr-line"><th scope="row"><span className="sr-only">In short</span></th><td>Everything you need to try ELT Suite properly, for as long as you like.</td><td>The full Resource Hub and AI help every month.</td></tr>
              {ROWS.map(([h, a, b]) => <tr key={h}><th scope="row">{h}</th><td>{a}</td><td>{b}</td></tr>)}
              <tr className="pr-buttons"><th scope="row"><span className="sr-only">Start</span></th><td><MainButton /></td><td><MainButton /></td></tr>
            </tbody>
          </table>
        </div>
        <p className="pr-thirteen">Stay with us for 12 months and your 13th month is on us. You don’t need to do anything.</p>
        <section className="pr-questions" aria-labelledby="pr-q">
          <h2 id="pr-q" className="sr-only">Questions</h2>
          <dl>{QUESTIONS.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{q.startsWith('Is there a plan for schools') ? <>Not yet. <a href={SCHOOLS}>Email us</a> if you’d like to hear when there is.</> : a}</dd></div>)}</dl>
        </section>
      </main>
    </PublicLayout>
  );
}
