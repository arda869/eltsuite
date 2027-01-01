import { useState } from 'react';
import type { Chat, ChatAnswer, Msg } from '../../lib/chat';
import type { Responses } from '../../lib/tasks';
import { questionIds } from '../../lib/questions';
import { shownAnswers } from '../../lib/keptPlaces';
import { Window } from '../../components/Window';
import { Chevron } from '../../components/Chevron';
import { PersonFace } from '../../components/avatars';
import { TaskRenderer } from '../../components/TaskRenderer';
import { choicesIn, chosenIn, resultOf, sumUp } from './tally';
import './question.css';

/** Who answered what, a line for each person. One multiple choice shows what each chose; anything longer opens under the name. */
export function EachAnswer({ m, c, me, asked, answers, title, onClose }: { m: Msg; c: Chat; me: string; asked: string[]; answers: ChatAnswer[]; title: string; onClose: () => void }) {
  const [open, setOpen] = useState('');
  const choices = choicesIn(m.content), one = choices.length === 1 && questionIds(m.content ?? null).length === 1 ? choices[0] : null;
  const name = (k: string) => (k === me ? 'You' : c.names[k] ?? answers.find((a) => a.by === k)?.name ?? 'Someone');
  const of = (k: string) => answers.find((a) => a.by === k);
  // Those who answered first, each half by name.
  const people = [...asked].sort((a, b) => Number(!of(a)) - Number(!of(b)) || name(a).localeCompare(name(b)));
  return (
    <Window title={title} size="md" steady className="aq-each" onClose={onClose} note={sumUp(asked.length, answers)} actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
      <ul className="aq-people">
        {people.map((k) => {
          const a = of(k), said = a && one ? chosenIn(shownAnswers(m.content, a.responses as Responses)[one.id]).map((i) => one.options[i]).filter(Boolean).join(', ') : '';
          const mark = a && <b className={'aq-mark' + (!a.total ? '' : a.score >= a.total ? ' is-right' : a.total === 1 && resultOf(a) === 'Not right' ? ' is-wrong' : '')}>{resultOf(a)}</b>;
          const who = <><PersonFace id={k} name={name(k)} size={32} /><span className="aq-who"><b>{name(k)}</b>{a ? said && <span className="aq-said">{said}</span> : <span className="hint">Not answered yet</span>}</span>{mark}</>;
          return (
            <li key={k}>
              {a && !one ? (
                <>
                  <button type="button" className="aq-person" aria-expanded={open === k} onClick={() => setOpen(open === k ? '' : k)}>{who}<Chevron open={open === k} /></button>
                  {open === k && <div className="aq-theirs doc aq-card"><TaskRenderer content={m.content ?? null} responses={a.responses as Responses} results={m.key ?? {}} disabled classId={'chat:' + c.id} /></div>}
                </>
              ) : <div className="aq-person">{who}</div>}
            </li>
          );
        })}
      </ul>
    </Window>
  );
}
