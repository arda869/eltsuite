import type { ReactNode } from 'react';
import type { SurveyForm } from '../../functions/surveys/model.js';
import { lookOf, titleSize, useLook } from './look';
import './dash-head.css';

/** What an anonymous survey says while it is open: nobody sees an answer yet, whoever they are. */
export const WaitWords = ({ least }: { least?: number | null }) => <div className="dsb-wait"><h3>The survey is open</h3>
  <p>It’s anonymous, so nobody sees the answers until you close the survey. Then you see them all together, if five people or more have answered.</p>
  {least ? <p>{least} people or more have answered. This number changes once a day at most, so it never shows who has just answered.</p> : <p>When enough people have answered, a number shows here the next day.</p>}</div>;

/** The opening of a survey's dashboard and of its answers, in its own look and colour: its name, one large true number, what
 *  that number leaves out, and what can be done with it. */
export function DashHead({ title, survey, tone, when, n, of, below, acts, end, part, small, as: Title = 'h2' }: { as?: 'h1' | 'h2'; title: string; survey: Pick<SurveyForm, 'look' | 'art'>; tone: string; /** “Open”, and the round. */ when?: string; /** The number, and what it counts. */ n?: number | string; of?: string; below?: ReactNode; acts?: ReactNode; end?: boolean; part?: number; small?: boolean }) {
  const worn = useLook(lookOf(survey)), Art = worn?.parts.Dash;
  return (
    <div className="dsh-look" data-sv-look={worn?.k} style={{ ['--svy' as string]: tone }}>
      <header className="dsb" data-light-ok="" data-small={small || undefined} data-title={titleSize(title)}>
        {Art && <Art tone={tone} motif={survey.art ?? 'hills'} end={end} part={part} />}
        <div className="dsb-words">
          {when && <p className="dsb-when">{when}</p>}
          <Title>{title || 'Survey'}</Title>
          {n !== undefined && <section className="dsb-n" aria-label="People who answered"><b>{n}</b><span>{of}</span></section>}
          {below && <div className="dsb-below">{below}</div>}
          {acts && <div className="dsb-acts">{acts}</div>}
        </div>
      </header>
    </div>
  );
}
