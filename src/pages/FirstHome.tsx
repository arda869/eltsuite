import demoLesson from './demo-lesson.jpg'; // the top of the demo lesson's first printed page

// What Home shows a teacher who has no class yet, beside “Make your first class”: the demo class, and three
// activities they could teach today (ReadyToTeach.tsx). It goes as soon as they have a class.

export function LookRound({ step, error, onTry }: { step: string; error: string; onTry: () => void }) {
  return (
    <section className="hm-sheet hm-look" aria-labelledby="hm-look">
      <header className="hm-h"><h2 id="hm-look">Or look round first</h2></header>
      <p>The demo class has 6 learners and a sample lesson that uses every question type.</p>
      <div className="hm-acts"><button type="button" className="btn" disabled={!!step} onClick={onTry}>{step ? step + '…' : 'Try a demo class'}</button></div>
      {error && <p className="error" role="alert">{error}</p>}
      <span className="hm-look-page" aria-hidden="true" data-light-ok=""><img src={demoLesson} alt="" draggable={false} /></span>
    </section>
  );
}
