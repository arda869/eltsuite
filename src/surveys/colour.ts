import type { SurveyLook } from '../../functions/surveys/model.js';
import { strongAccent } from '../lib/lessonStyle';
import { theme } from '../lib/themes';

/** The same colours with more life in them: each is at least 5 to 1 against white. */
const RICH: Record<string, string> = { flame: '#b4502c', ochre: '#8c630f', clay: '#99503a', plum: '#75529b', slate: '#3f609c', teal: '#1d7478', graphite: '#4d4d4d' };
/** The survey's colour: the maker's choice, else the class's. Dark enough for white words. A survey from before looks (none
 *  is saved) keeps the shade it has always had. */
export const surveyColour = (key?: string, look?: SurveyLook) => (look && RICH[key || 'teal']) || strongAccent(theme(key || 'teal').accent);
