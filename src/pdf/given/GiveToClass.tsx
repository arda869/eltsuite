import { useState } from 'react';
import { useAppOn } from '../../lib/admin';
import { shownPlural } from './words';
import { useDirectory } from '../../lib/directory';
import { placeCard, sendEach } from '../../lib/sendMaterial';
import { DateField } from '../../components/DateField';
import { useNextLesson } from '../../lib/sessions';
import { Window } from '../../components/Window';
import { UiIcon } from '../../components/UiIcon';
import { AccessRow } from '../../components/ShareShell';
import { giveToClass, whyNotGiven } from './given';
import './given.css';

// Giving the open PDF to a class: each learner answers a copy of their own. Reached from its Share window.
const endOf = (d: string) => (d ? new Date(`${d}T23:59:00`).getTime() : null);
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export function GiveToClass({ fileId, title, cls, onBack, onGiven }: { fileId: string; title: string; cls: { id: string; name: string }; onBack: () => void; onGiven: (said: string) => void }) {
  const next = useNextLesson(cls.id), dir = useDirectory(), messages = useAppOn()('messages');
  const [say, setSay] = useState(''), [due, setDue] = useState(''), [tell, setTell] = useState(true), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const learners = (dir?.groups.find((g) => g.id === cls.id)?.people ?? []).filter((p) => p.role === 'learner');
  const give = async () => {
    setBusy('Making the learners’ copy…'); setError('');
    try {
      const { itemId } = await giveToClass(fileId, cls.id, { title, say: say.trim(), due: endOf(due) });
      let said = `Given to ${cls.name}. Each learner has a copy of their own.`;
      if (tell && messages && dir && learners.length) {
        setBusy('Telling your learners…');
        const told = await sendEach(dir.me, learners, () => placeCard({ kind: 'lesson', title, to: `/class/${cls.id}/lesson/${itemId}` }, dir.me, say.trim() || `I’ve given you a PDF: ${title}.`)).catch(() => null);
        const missed = told ? told.failed.length + told.notAllowed.length : learners.length;
        if (missed) said += ` We couldn’t send ${missed === learners.length ? 'the message' : `the message to ${shownPlural(missed, 'learner')}`}, but the PDF is on every learner’s Home page.`;
      }
      onGiven(said);
    } catch (e) { console.error('give', e); setError(whyNotGiven(e)); setBusy(''); }
  };
  return (
    <Window title={<>Share “{title}”</>} label={`Give “${title}” to ${cls.name}`} size="md" steady className="s2" bodyClassName="s2-body" onClose={onBack}
      note={error && <span className="s2-msg err" role="alert">{error}</span>}
      actions={<><button type="button" className="btn" disabled={!!busy} onClick={onBack}>Back</button><button type="button" className="btn primary" disabled={!!busy} onClick={() => void give()}>{busy || 'Give to the class'}</button></>}>
      <section>
        <h3>Shared with</h3>
        <div className="s2-list"><AccessRow face={<span className="s2-class"><UiIcon name="groups" size={18} /></span>} name={cls.name} sub={dir?.loading && !learners.length ? 'Class' : shownPlural(learners.length, 'learner')} right={<span className="s2-fixed">Each learner answers a copy</span>} /></div>
      </section>
      <div className="gv-give">
        <label className="field"><span>What to do</span><textarea rows={2} maxLength={600} value={say} disabled={!!busy} placeholder="Read the story. Then answer A and B." onChange={(e) => setSay(e.target.value)} /></label>
        <label className="field"><span>Hand in by</span><DateField label="Hand in by" min={today()} max="2099-12-31" value={due} disabled={!!busy} next={next} onChange={(d) => setDue(d)} /></label>
        <p className="hint">Your answers aren’t in the copies. Your own PDF doesn’t change, and learners can’t see each other’s answers.</p>
      </div>
      {messages && <label className="s2-check"><input type="checkbox" checked={tell} disabled={!!busy} onChange={(e) => setTell(e.target.checked)} />Send the PDF in Messages<span className="s2-msg">in your chat with each learner</span></label>}
    </Window>
  );
}
