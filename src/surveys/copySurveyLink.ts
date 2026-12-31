import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { copyLink } from '../lib/shareLink';
import { docLink } from '../lib/sharedDocs';
import { linkTo, openNow, roundNow, type SurveyState } from './store';

/** “Copy link” in the menu of a survey: where people answer, when it is open to anyone with the link, else the survey itself. */
export async function copySurveyLink(id: string) {
  // A colleague who writes it too can't see who is asked.
  const s = await getDoc(doc(db, 'surveys', id)).then((x) => (x.exists() ? (x.data() as SurveyState) : null), () => null);
  if (s?.link && openNow(roundNow(s))) return copyLink(linkTo(s.link.token), 'Link copied. Anyone with it can answer the survey.', true);
  return copyLink(docLink(id), 'Link copied. It opens the survey for the people who write it with you. Nobody can answer from it. To ask people, choose Share.', true);
}
