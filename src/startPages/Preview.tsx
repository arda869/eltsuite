import { useEffect, useMemo, useRef, useState } from 'react';
import { theme } from '../lib/themes';
import { Piece, useShadowCss } from '../lessons/sheetPiece';
import { docHtml } from './docHtml';
import { INK, WEIGHT, DASH } from './pageLook';
import { PAGE_WORDS } from './pageWords';
import { miniName, type MiniKind } from '../minigames/model';
import { newWorld } from '../minigames/worlds';
import { A4, type DocTemplate, type LessonTemplate, type PageDrawing, type SayTemplate, type StartTemplate, type SurveyTemplate, type TalkTemplate, type CardSetTemplate, type WordSetTemplate, type WriteTemplate } from './types';
import { optionsOf, questionsOf } from '../../functions/surveys/model.js';
import { surveyColour } from '../surveys/colour';
import { kindName } from '../surveys/making';
import './start-pages.css';

// A template's first page, drawn small. A lesson is laid out by the print engine from the tasks the lesson
// will have; a document is the HTML it will start from; a page to write on is the same shapes as its PDF; a word set
// is its game's world with its words.

const PAGE_W = 794, PAGE_H = 1123; // A4 at 96 px an inch, as the Paper view and Collab use
type Sheet = { css: string; band: string; pieces: string[]; side: number; pad: number };

// Lessons are laid out one at a time, when the page is quiet, and kept.
const sheets = new Map<string, Promise<Sheet>>();
let queue: Promise<unknown> = Promise.resolve();
const quiet = () => new Promise<void>((done) => ('requestIdleCallback' in window ? window.requestIdleCallback(() => done(), { timeout: 400 }) : setTimeout(done, 30)));
function sheetOf(t: LessonTemplate): Promise<Sheet> {
  if (!sheets.has(t.id)) {
    const p = queue.then(async () => {
      const [{ importLesson }, ws, { sheetParts }] = await Promise.all([import('../lib/textformat'), import('../lib/worksheet'), import('../lib/worksheetHtml')]);
      await quiet();
      const items = ws.withFreshRefs(importLesson(t.text).tasks).map((task): import('../lib/worksheet').WsItem => (task.kind === 'section' ? { kind: 'section', title: task.title } : { kind: 'task', task: ws.flattenTask(task, t.style) }));
      const s = sheetParts(t.name, items, { lessonStyle: t.style, header: true, key: false, paper: 'A4', columns: 1, density: 'cozy', accent: theme().accent, origin: location.origin });
      return { css: s.css, band: s.band, pieces: s.pieces, side: s.layout.side, pad: s.layout.pad };
    });
    queue = p.catch(() => {});
    p.catch(() => sheets.delete(t.id));
    sheets.set(t.id, p);
  }
  return sheets.get(t.id)!;
}

function LessonPage({ t }: { t: LessonTemplate }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    let on = true;
    setSheet(null);
    sheetOf(t).then((s) => on && setSheet(s), () => {});
    return () => void (on = false);
  }, [t]);
  return sheet ? <LessonSheet sheet={sheet} /> : <span className="mk-wait"><i /><i /><i /><i /><i /></span>;
}
function LessonSheet({ sheet }: { sheet: Sheet }) {
  const css = useShadowCss(sheet.css);
  return (
    <>
      <Piece css={css} html={sheet.band} />
      <div style={{ padding: `${sheet.pad}mm ${sheet.side}mm 0` }}>{sheet.pieces.slice(0, 7).map((html, i) => <Piece key={i} css={css} html={html} />)}</div>
    </>
  );
}

function DocPagePreview({ t }: { t: DocTemplate }) {
  const html = useMemo(() => docHtml(t.content()).replace(/<input[^>]*>/g, '<i class="mk-check"></i>'), [t]); // a tick box in a picture isn’t one
  return (
    <div className="mk-doc cd-doc doc">
      <div className="ProseMirror" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function PageArt({ d }: { d: PageDrawing }) {
  return (
    <svg className="mk-page" viewBox={`0 0 ${A4.w} ${A4.h}`} width={PAGE_W} height={PAGE_H}>
      {d.lines.map((l, i) => <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={INK[l.ink ?? 'line']} strokeWidth={(l.weight ?? WEIGHT) * 1.4} strokeDasharray={l.dots ? `0 ${l.dots}` : l.dash ? DASH.join(' ') : undefined} strokeLinecap={l.dots ? 'round' : undefined} />)}
      {d.words?.map((w, i) => <path key={i} d={PAGE_WORDS[w.word]} transform={`translate(${w.x} ${w.y})`} fill={INK.word} />)}
    </svg>
  );
}

// A word set: the world of the game it opens in, then its words and clues.
function WordSetPage({ t }: { t: WordSetTemplate }) {
  return (
    <div className="mk-words">
      <img src={newWorld(t.game)} alt="" />
      <p><b>{miniName(t.game)}</b><span>{t.level}</span></p>
      <ul>{t.items.map((i, n) => <li key={n}><b>{i.w}</b>{i.c && <span>{i.c}</span>}</li>)}</ul>
    </div>
  );
}
// A survey: its cover in its own colour, then its first question.
function SurveyPage({ t }: { t: SurveyTemplate }) {
  const all = questionsOf(t.form()), q = all.find((x) => ['single', 'multi', 'scale', 'yesno'].includes(x.type)) ?? all[0];
  return (
    <div className="mk-survey" style={{ ['--app' as string]: surveyColour(t.colour, 'professional') }}>
      <b>{t.name}</b>
      <div><strong>{q.prompt}</strong>{q.type === 'scale' ? <p>{optionsOf(q).map((o) => <i key={o}>{o}</i>)}</p> : (q.options ?? optionsOf(q)).slice(0, 3).map((o) => <span key={o}>{o}</span>)}</div>
    </div>
  );
}
/** Every question of a survey, to read before it is chosen. */
export const SurveyAsks = ({ t }: { t: SurveyTemplate }) => {
  const s = t.form();
  return <div className="mk-look-asks">{s.sections.map((x, i) => <section key={x.id}>{x.title && <h4>{x.title}</h4>}<ol start={1 + s.sections.slice(0, i).reduce((n, y) => n + y.questions.length, 0)}>{x.questions.map((q) => <li key={q.id}><span>{q.prompt}</span><small>{kindName(q.type)}{q.type === 'grid' ? `: ${q.rows!.join(' · ')}` : q.options?.length ? `: ${[...q.options, ...(q.other ? ['Other'] : [])].join(' · ')}` : ''}</small></li>)}</ol></section>)}</div>;
};
// A set of cards: its first three words in a pile, the first one with its meaning.
const CardsPage = ({ t }: { t: CardSetTemplate }) => (
  <div className="mk-pile">
    <i>{t.level}</i>
    {t.items.slice(0, 3).reverse().map((x, n, all) => <span key={x.w}><b>{x.w}</b>{n === all.length - 1 && <small>{x.c}</small>}</span>)}
  </div>
);
// A situation or a writing task: its level and how it begins.
const WordsPage = ({ t }: { t: TalkTemplate | WriteTemplate | SayTemplate }) => (
  <div className={'mk-begin is-' + t.app}>
    <i>{t.level}</i><b>{t.app === 'talks' ? t.say : t.app === 'pronunciation' ? <>{t.face[0]}<u>{t.face[1]}</u>{t.face[2]}</> : t.open}</b>
    {t.app === 'talks' ? <span className="mk-voice">{[8, 16, 12, 24, 8, 16, 8].map((h, i) => <s key={i} style={{ height: h * 3.5 }} />)}</span> : t.app === 'writing' && <span className="mk-ruled" />}
  </div>
);
/** A game's world, filling its card: a new minigame. */
export const GameWorld = ({ game }: { game: MiniKind }) => <span className="mk-world" data-light-ok="" aria-hidden="true"><img src={newWorld(game)} alt="" /></span>;

/** The first page at the width it is given. Decoration for a card whose name says what it is. */
export function TemplatePage({ t }: { t: StartTemplate }) {
  const box = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span className="mk-paper" data-light-ok="" ref={box} aria-hidden="true" {...{ inert: '' }}>
      <span className="mk-sheet" style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${width / PAGE_W || 0.15})` }}>
        {t.app === 'flashcards' ? <CardsPage t={t} /> : t.app === 'talks' || t.app === 'writing' || t.app === 'pronunciation' ? <WordsPage t={t} /> : t.app === 'lessons' ? <LessonPage t={t} /> : t.app === 'collab' ? <DocPagePreview t={t} /> : t.app === 'minigames' ? <WordSetPage t={t} /> : t.app === 'surveys' ? <SurveyPage t={t} /> : <PageArt d={t.draw} />}
      </span>
    </span>
  );
}
/** An empty page with a plus: a blank file. */
export const BlankPage = () => <span className="mk-paper mk-blank" data-light-ok="" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span>;
/** A page going up: bring your own file. */
export const UploadPage = () => <span className="mk-paper mk-blank" data-light-ok="" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15.5V5M8 8.8l4-3.8 4 3.8M5 15.5V19h14v-3.5" /></svg></span>;
