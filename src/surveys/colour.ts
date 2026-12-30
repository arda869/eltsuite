import { strongAccent } from '../lib/lessonStyle';
import { theme } from '../lib/themes';

/** The survey's colour: the maker's choice, else the class's. Dark enough for white words. */
export const surveyColour = (key?: string) => strongAccent(theme(key || 'teal').accent);
