import type { Item, Topic } from './classes';
import { copyText } from './copyText';
import { learnersOpenIt, modeOfItem } from './lessonMode';
import { shutBy } from './lessonOpen';
import { docLink, documentAccessLink, type SharedDoc } from './sharedDocs';
import { learnOrigin, siteOrigin } from './site';
import { PHONE } from './useMedia';

// Links on a phone. An app on the home screen has no address bar to copy from, so what a computer copies there is a row
// of the menu here (“Copy link”), and it says when it has. The phone's own share sheet is components/ShareOut.tsx.

export const onPhone = () => typeof window !== 'undefined' && window.matchMedia(PHONE).matches;

/** Copies a link. A phone says so: the menu it was chosen in has gone. */
export async function copyLink(url: string, said = 'Link copied', always = onPhone()) {
  if (!(await copyText(url)) || !always) return;
  (await import('../components/Window')).showToast(said);
}

type Row = { label: string; icon: string; onClick: () => void };
/** “Copy link” for a menu, on a phone only: a computer has the address bar. */
export const linkRows = (url: string, said?: string): Row[] => (onPhone() ? [{ label: 'Copy link', icon: 'link', onClick: () => void copyLink(url, said) }] : []);

/** The link of a file: the one that lets people in, where its owner has turned it on. */
export const fileLinkRows = (d: SharedDoc): Row[] => {
  // A survey has two links, and the one people answer at isn't in the address bar: which was copied is said every time.
  if (d.kind === 'survey') return [{ label: 'Copy link', icon: 'link', onClick: () => void import('../surveys/copySurveyLink').then((m) => m.copySurveyLink(d.id)) }];
  const open = documentAccessLink(d);
  return linkRows(open || docLink(d.id), open ? undefined : 'Link copied. Only people with access can open the file.');
};

/** An activity in the Resource Hub. */
export const hubLink = (id: string) => `${siteOrigin()}/resource-hub?activity=${encodeURIComponent(id)}`;

/** Why learners can’t open a class lesson now, or ''. */
export function shutToLearners(item: Pick<Item, 'hidden' | 'locked' | 'topicId' | 'type' | 'mode'>, topics: Pick<Topic, 'id' | 'hidden' | 'locked'>[]): string {
  if (item.hidden) return 'Hidden from learners';
  if (item.locked) return 'Locked';
  if (!learnersOpenIt(modeOfItem(item as Item))) return 'Only on paper';
  const topic = item.topicId ? topics.find((t) => t.id === item.topicId) : undefined, shut = topic && shutBy(topic);
  return shut === 'hidden' ? 'The topic is hidden' : shut === 'locked' ? 'The topic is locked' : '';
}
/** “Copy link for learners”, in the lesson’s menus: on a computer too, because the address there is the teacher’s own. */
export const learnersLinkRow = (item: Item, topics: Topic[], sent?: () => void) => {
  const shut = shutToLearners(item, topics);
  return { label: 'Copy link for learners', icon: 'link', hint: shut || undefined, why: true, disabled: !!shut, onClick: () => (sent?.(), void copyLink(`${learnOrigin()}/learn/${encodeURIComponent(item.id)}`, 'Link copied. Learners in the class can open the lesson.', true)) };
};
