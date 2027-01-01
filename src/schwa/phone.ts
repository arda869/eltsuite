import type { Answer } from '../../functions/schwa/answers.js';
import type { Known } from './match';

// On a phone Schwa is on the start pages only and never speaks first. “Show me” is there for an answer whose
// buttons a phone has too; test/schwa-journeys.mjs walks these on a phone. Lessons and documents are written on a
// computer or a tablet, so their menus are never here.
export const PHONE_SHOWS = new Set([
  'search', 'dark', 'notifications', 'account', 'schwa', 'text-size', 'status', 'contact', 'problem', 'apps',
  'class-make', 'learners-add', 'learner-pin', 'pin-cards', 'message-learner', 'announcement', 'message-class', 'discussion', 'results', 'to-mark', 'attendance', 'mistakes',
  'lesson-make', 'self-practice', 'topic', 'lesson-hide', 'lesson-lock', 'lesson-date', 'lesson-delete', 'recap', 'shared', 'session',
  'learners-join', 'notebook', 'report-download', 'class-look', 'meeting-link', 'class-archive', 'public-holidays',
]);
/** An answer as a phone gives it: where a phone has the thing in another place, its own words and steps. */
const OTHER: Record<string, Pick<Answer, 'a' | 'show'>> = {
  apps: { a: 'Home, Classes, Calendar and People are along the bottom. Press Apps there for every other app.', show: ['button:Apps'] },
  search: { a: 'Press Search at the top and type a few letters. Search finds lessons, files, learners and messages.', show: ['@home', 'button:Search ELT Suite'] },
  'learner-pin': { a: 'Open the class, then Learners. Press the three dots beside the learner, then Show PIN.', show: ['@class', 'button:Learners*', 'css:.lr-row [aria-label^="More for"] | Open the menu beside a learner.', 'item:Show PIN'] },
  'message-learner': { a: 'Open the class, then Learners. Press the three dots beside the learner, then Message.', show: ['@class', 'button:Learners*', 'css:.lr-row [aria-label^="More for"] | Open the menu beside a learner.', 'item:Message'] },
  'learners-join': { a: 'Open the class, press the three dots at the top, then Invite learners. The class code, a link and a QR code are there.', show: ['@class', 'button:Class actions', 'item:Invite learners'] },
  notebook: { a: 'Open the class, then Notebook.', show: ['@class', 'button:Notebook'] },
  'report-download': { a: 'Open the class, then Reports. Press Download the report, under the learners.', show: ['@class', 'button:Reports', 'button:Download the report'] },
  session: { a: 'Open Calendar and press Add.', show: ['@calendar', 'button:Add'] },
  'public-holidays': { a: 'Yes. Open Calendar and press the view at the top. Then press Days without lessons, and Add public holidays. Choose your country, tick the days you don’t teach and press Add. Nothing is cancelled until then.', show: ['@calendar', 'css:.ttb-top-view | Open the views and calendars.', 'button:Days without lessons', 'button:Add public holidays'] },
};
export const onPhone = (a: Known): Known => ({ ...a, ...OTHER[a.id] });
/** Its place is a menu above a lesson or a file, which only a computer or a tablet has. */
export const needsWide = (a: Known) => a.show.some((s) => /^(menu:|@(lesson|doc|cards|pdffile)\b)/.test(s));
