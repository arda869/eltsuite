import { strongAccent } from '../lib/lessonStyle';
import { LOOK, RICH } from './look';
import { theme } from '../lib/themes';

/** The survey's colour: the maker's choice, else the class's. Dark enough for white words. */
export const surveyColour = (key?: string) => (LOOK && RICH[sessionStorage.getItem('svTone') || key || 'teal']) || strongAccent(theme(key || 'teal').accent);
