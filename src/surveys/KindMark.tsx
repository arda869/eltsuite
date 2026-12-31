import type { SurveyType } from '../../functions/surveys/model.js';

// A small drawing of each way to answer, for the Add a question list. One line weight, in the colour of the words beside it.

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const DRAWN: Record<SurveyType, JSX.Element> = {
  single: <><circle cx="5" cy="7" r="2.6" /><circle cx="5" cy="7" r=".9" fill="currentColor" /><circle cx="5" cy="17" r="2.6" /><path d="M11.5 7H21M11.5 17H21" /></>,
  multi: <><rect x="2.4" y="4.4" width="5.2" height="5.2" rx="1.2" /><path d="m3.8 7 1.1 1.1 1.7-2" /><rect x="2.4" y="14.4" width="5.2" height="5.2" rx="1.2" /><path d="M11.5 7H21M11.5 17H21" /></>,
  yesno: <><rect x="2.4" y="7" width="8.4" height="10" rx="2" /><path d="m4.9 12 1.4 1.4 2.3-2.8" /><rect x="13.2" y="7" width="8.4" height="10" rx="2" /><path d="m15.9 10.5 3 3m0-3-3 3" /></>,
  picture: <><rect x="3" y="4.5" width="18" height="15" rx="2" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m4 17 4.8-4 3.2 2.6 3.6-3.6L20.5 17" /></>,
  rank: <><path d="M3.4 6.2 5 5v5M3.3 15c.5-1 2.9-.9 2.7.6-.1 1-2.6 1.8-2.7 3.4H6M11.5 7.5H21M11.5 17H21" /></>,
  scale: <><path d="M3 12h18" /><circle cx="4" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="17" cy="12" r="3.2" fill="var(--surface, #fff)" /></>,
  nps: <><path d="M3 18.5v-4M7.5 18.5v-6M12 18.5v-8M16.5 18.5v-10M21 18.5v-13" /></>,
  emoji: <><circle cx="12" cy="12" r="8.6" /><path d="M8.4 14.2c1.8 2.3 5.4 2.3 7.2 0" /><path d="M9.2 9.6v.2M14.8 9.6v.2" strokeWidth="2.2" /></>,
  thumbs: <path d="M7 10.5v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM7 11l3.6-7c1.3 0 2.2.9 2.2 2.2V10H19a2 2 0 0 1 2 2.3l-1 5.5a2 2 0 0 1-2 1.7H7" />,
  grid: <><path d="M3 7h6M3 12h6M3 17h6" /><g fill="currentColor" stroke="none"><circle cx="13" cy="7" r="1.3" /><circle cx="17" cy="7" r="1.3" /><circle cx="21" cy="7" r="1.3" /><circle cx="13" cy="12" r="1.3" /><circle cx="17" cy="12" r="1.3" /><circle cx="21" cy="12" r="1.3" /><circle cx="13" cy="17" r="1.3" /><circle cx="17" cy="17" r="1.3" /><circle cx="21" cy="17" r="1.3" /></g></>,
  short: <><rect x="3" y="8" width="18" height="8" rx="2" /><path d="M6.5 10.5v3" /></>,
  text: <path d="M4 6h16M4 10.5h16M4 15h16M4 19.5h9" />,
  number: <path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h16M3.5 15h16" />,
  date: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
};
export const KindMark = ({ kind }: { kind: SurveyType }) => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}>{DRAWN[kind]}</svg>;
