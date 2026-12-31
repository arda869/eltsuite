import type { SurveyForm } from '../../functions/surveys/model.js';
import { lookOf, titleSize, useLook } from './look';

/** Over a survey's dashboard: its name, as its look writes it. The charts are the same in every look. */
export function DashHead({ title, survey, tone }: { title: string; survey: Pick<SurveyForm, 'look' | 'art'>; tone: string }) {
  const worn = useLook(lookOf(survey)), Head = worn?.parts.Dash;
  return <div className="dsh-look" data-sv-look={worn?.k} data-title={titleSize(title)} style={{ ['--svy' as string]: tone }}>{Head && <Head title={title} tone={tone} motif={survey.art ?? 'hills'} />}</div>;
}
