import { useMemo, useState } from 'react';
import { MakeRow, type MakeCard } from './MakeRow';
import { BlankPage, UploadPage } from './Preview';
import { TemplateBrowser } from './TemplateBrowser';
import { APP_COLOUR, TEMPLATES } from './catalogue';
import { useAppOn } from '../lib/admin';
import { asksFirst, makeLabel, useMake } from './useMake';
import type { MakingApp, StartTemplate } from './types';

// My Files' own row: a blank lesson, a blank document and a PDF first, then some of each app's templates.
// More templates has all of them, under the app each belongs to.

const PLACE: Record<MakingApp, string> = { lessons: 'Lessons', collab: 'Collab documents', pdf: 'Pages for PDF', minigames: 'Minigames', surveys: 'Surveys', flashcards: 'Flashcards', writing: 'Writing tasks', talks: 'AI conversations', pronunciation: 'Pronunciation practices' };
const PICKS: [MakingApp, string][] = [['collab', 'plan'], ['lessons', 'reading'], ['pdf', 'writing'], ['lessons', 'speaking'], ['collab', 'meeting'], ['lessons', 'grammar'], ['minigames', 'town'], ['collab', 'letter'], ['pdf', 'lined'], ['collab', 'scheme']];

export function MyFilesRow({ onUploadPdf }: { onUploadPdf: () => void }) {
  const make = useMake(), on = useAppOn();
  const has = (a: MakingApp) => on(['flashcards', 'writing', 'talks', 'pronunciation'].includes(a) ? 'files' : a);
  const [browsing, setBrowsing] = useState(false);
  const all = useMemo<StartTemplate[]>(() => (Object.keys(TEMPLATES) as MakingApp[]).flatMap((a) => TEMPLATES[a].map((t) => ({ ...t, group: PLACE[a] }))), []);
  const cards: MakeCard[] = [
    ...[{ app: 'lessons' as const, id: 'lesson', name: 'Blank lesson', about: 'For a class or on its own', art: <BlankPage />, menu: true, colour: APP_COLOUR.lessons, onPick: make.blankLesson },
    { app: 'collab' as const, id: 'doc', name: 'Blank document', about: 'Write with others in Collab', art: <BlankPage />, colour: APP_COLOUR.collab, onPick: make.blankDoc },
    { app: 'pdf' as const, id: 'pdf', name: 'Upload a PDF', about: 'Then write on it', art: <UploadPage />, colour: APP_COLOUR.pdf, onPick: onUploadPdf }].filter((x) => has(x.app)).map(({ app: _app, ...card }) => card),
    ...PICKS.filter(([a]) => has(a)).flatMap(([a, id]) => (TEMPLATES[a] as StartTemplate[]).filter((t) => t.id === id).map((t) => make.card(t, true))),
  ];
  return (
    <>
      <MakeRow app="files" title="Make something new" cards={cards} onNear={() => make.near()} more={() => setBrowsing(true)} />
      {browsing && <TemplateBrowser list={all.filter((t) => has(t.app))} makeLabel={makeLabel} menu={asksFirst} onMake={make.fromTemplate} onClose={() => setBrowsing(false)} />}
    </>
  );
}
