import { onPhone } from '../lib/useMedia';
import { byTouch } from '../lib/touch';
import { tr } from '../lib/terms';
import { STUDIO_FORMS } from '../collab/studioForms';
import { Fragment, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { favAdds, onFavs, recentAdds, noteAdd, toggleFav } from '../lib/slashUse';
import { Chevron } from '../components/Chevron';
import { pairPreviews } from '../communicative/pairGallery';
import { AddWindow } from '../components/AddWindow';
import { PlayWays } from '../components/PlayWays';
import { UiIcon } from '../components/UiIcon';
import { REDRAWN } from './addPictures';
import { fishDrawing } from '../communicative/fishPictures';
import { gameForLesson } from '../minigames/fromFile';
import { readyIn } from '../minigames/kinds';
import { isMiniLook, lookOf, MINI_GAMES, miniName, type MiniGame, type MiniKind } from '../minigames/model';
import { useAuth } from '../lib/auth';
import { useMyDocs, type SharedDoc } from '../lib/sharedDocs';
import { MiniStyle } from '../minigames/together';
import { pictureOf } from '../minigames/worlds';
import { ReadingSample } from './ReadingSample';
import { BOX_STYLES } from './TextBox';
import { ADD_CARDS, ADD_GROUPS, ADD_TITLE, TRY_WORDS, addLabel, addName, cardOfKey, everyday, groupOf, hiddenGroups, kindOfKey, liveKinds, paperWord, screenAndPaper, type AddCard, type AddGroupId, type AddHost, type AddKind } from './addCatalogue';
import { searchAdds, withOwnGames, type AddHit } from './addSearch';
import './add-pictures.css';
import './add-things.css';

// The Add window (SOW-016): everything a task, a document or a message can hold, in eight groups
// from one catalogue (addCatalogue.ts), opening on Start here. Each card has a picture of the real
// thing, its name and one line saying what learners do; look-alikes are one card with kinds. The
// search bar is the way in: it knows teachers' words and says why each thing matched. Built on the
// shared picker window (AddWindow). The "/" menu stays for quick typing and uses the same names.

export type GalleryCmd = { key: string; label: string; hint: string };

// Small schematic pictures. They use the same colours as the real elements.
const Line = ({ w = '100%', faint }: { w?: string; faint?: boolean }) => <span className={'gl-line' + (faint ? ' faint' : '')} style={{ width: w }} />;
const Gap = ({ w = 34, pen }: { w?: number; pen?: string }) => <span className="gl-gap" style={{ width: w }}>{pen}</span>;
const Chip = ({ children, on, pen }: { children: ReactNode; on?: boolean; pen?: boolean }) => <span className={'gl-chip' + (on ? ' on' : '') + (pen ? ' pen' : '')}>{children}</span>;
const Sent = ({ children }: { children: ReactNode }) => <span className="gl-sent">{children}</span>;
const Box = ({ label, tone = 'sand', children, sym }: { label?: string; tone?: string; children?: ReactNode; sym?: string }) => (
  <span className={'gl-box t-' + tone}>
    {label && (
      <span className="gl-box-label">
        {sym && <b>{sym}</b>}
        {label}
      </span>
    )}
    {children ?? (
      <>
        <Line w="90%" faint />
        <Line w="70%" faint />
      </>
    )}
  </span>
);
const Lines = ({ n = 3 }: { n?: number }) => (
  <span className="gl-lines">
    {Array.from({ length: n }, (_, i) => (
      <Line key={i} w={['92%', '80%', '60%', '85%'][i % 4]} faint />
    ))}
  </span>
);
const Radio = ({ on, children }: { on?: boolean; children: ReactNode }) => (
  <span className="gl-radio">
    <i className={on ? 'on' : ''} />
    {children}
  </span>
);
const Speaker = () => <span className="gl-speaker"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z" /></svg></span>;
const Grid = ({ cells, cols, dark }: { cells: string[]; cols: number; dark?: boolean }) => (
  <span className="gl-grid" style={{ gridTemplateColumns: `repeat(${cols}, 14px)` }}>
    {cells.map((c, i) => (
      <i key={i} className={c === '#' ? 'blk' : c === '.' ? '' : 'on'} style={dark && c !== '#' ? { background: '#fff' } : undefined}>
        {c !== '#' && c !== '.' ? c : ''}
      </i>
    ))}
  </span>
);
const Cards = ({ kind }: { kind: 'cards' | 'wheel' | 'boxes' }) =>
  kind === 'wheel' ? (
    <span className="gl-wheel" />
  ) : (
    <span className="gl-cards">
      {[0, 1, 2].map((i) => (
        <i key={i} className={kind === 'boxes' ? 'box' : ''} style={{ transform: kind === 'cards' ? `rotate(${(i - 1) * 6}deg)` : undefined }}>
          {kind === 'boxes' ? '?' : ''}
        </i>
      ))}
    </span>
  );

function CalendarPreview({ blank = false }: { blank?: boolean }) {
  return <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    <rect x="12" y="5" width="176" height="59" rx="3" fill="var(--gl-tint)" stroke="currentColor" />
    <path d="M12 23h176M12 43h176M70 5v59M129 5v59" fill="none" stroke="currentColor" opacity=".45" />
    {['Mon','Tue','Wed'].map((day, i) => <text key={day} x={40 + 59 * i} y="18" textAnchor="middle" fill="currentColor" fontSize="10">{day}</text>)}
    <text x="21" y="38" fill="currentColor" fontSize="10">Class</text>
    {blank ? <path d="M78 38h41" stroke="currentColor" strokeDasharray="3 2" /> : <text x="77" y="38" fill="currentColor" fontSize="10">Lunch</text>}
  </svg>;
}

// Two small weeks, A and B, and the one hour they share.
function CalendarPairPreview() {
  return <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    {[0, 1].map(k => <g key={k} transform={`translate(${12 + k * 92} 8)`}>
      <rect width="84" height="54" rx="3" fill="var(--gl-tint)" stroke="currentColor" />
      <text x="6" y="12" fill="currentColor" fontSize="9" fontWeight="700">{k ? 'B' : 'A'}</text>
      {[0, 1, 2].map(c => [0, 1].map(r => <rect key={`${c}${r}`} x={8 + c * 25} y={18 + r * 16} width="20" height="12" rx="2" fill={(c + r + k) % 2 || (c === 2 && r === 1) ? 'none' : 'currentColor'} opacity={(c + r + k) % 2 || (c === 2 && r === 1) ? 1 : .18} stroke="currentColor" strokeWidth={c === 2 && r === 1 ? 1.6 : .6} />))}
    </g>)}
  </svg>;
}

// A clock face at ten past ten; the question shows the hand being moved.
function ClockPreview({ ask = false }: { ask?: boolean }) {
  const face = <svg viewBox="0 0 64 64" width="58" height="58" aria-hidden="true">
    <circle cx="32" cy="32" r="29" fill="var(--paper)" stroke="currentColor" strokeWidth="2" />
    {Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return <line key={i} x1={32 + Math.sin(a) * 24} y1={32 - Math.cos(a) * 24} x2={32 + Math.sin(a) * 27} y2={32 - Math.cos(a) * 27} stroke="currentColor" strokeWidth={i % 3 ? 1 : 2} />; })}
    <line x1="32" y1="32" x2="19.2" y2="23.4" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    <line x1="32" y1="32" x2="50.2" y2="21.5" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
    {ask && <circle cx="47.6" cy="23" r="4" fill="var(--paper)" stroke="var(--accent)" strokeWidth="2" />}
    <circle cx="32" cy="32" r="2.6" fill="currentColor" />
  </svg>;
  return <span className="gl-two">{face}<span className="gl-col">{ask ? <><Sent>Show ten past ten.</Sent><Chip on>10:10</Chip></> : <><Sent>What time is it?</Sent><Sent><Gap w={60} /></Sent></>}</span></span>;
}

const PREVIEW: Record<string, () => ReactNode> = {
  'activity-board': () => <span className="gl-two"><svg viewBox="0 0 120 62" width="100%" height="62" aria-hidden="true"><path d="M12 15H108V47H12" fill="none" stroke="var(--accent)" strokeWidth="3"/>{[0,1,2,3,4,5,6,7].map(n=><g key={n} transform={`translate(${n<4?12+n*32:108-(n-4)*32} ${n<4?15:47})`}><rect x="-10" y="-10" width="20" height="20" rx="4" fill="var(--paper)" stroke="var(--accent)"/><text textAnchor="middle" y="4" fontSize="10" fill="currentColor">{n+1}</text></g>)}<circle cx="44" cy="15" r="5" fill="var(--accent)"/></svg><span className="gl-col"><Chip on>Die · 3</Chip><Sent>Roll, move, speak.</Sent></span></span>,
  'activity-bingo': () => <span className="gl-two"><Grid cols={3} cells={['✓','.','.','.','✓','.','.','.','✓']}/><span className="gl-col"><Sent>Listen and mark.</Sent><Chip on>Bingo</Chip></span></span>,
  'activity-dominoes': () => <span className="gl-two"><Box tone="sky"><Sent>harbour │ tracks</Sent></Box><span>→</span><Box tone="sage"><Sent>tram │ stalls</Sent></Box></span>,
  'activity-memory': () => <span className="gl-two"><Box label="Matching pair"><Sent><Chip on>harbour</Chip></Sent><Sent><Chip pen>boats</Chip></Sent></Box><Cards kind="cards"/></span>,
  'activity-languageMaze': () => <span className="gl-col"><Sent><Chip on>Start</Chip> → went → <Chip>Finish</Chip></Sent><Sent>go · goes · went</Sent></span>,
  'activity-logicGrid': () => <span className="gl-col"><Sent>Clue: Alex takes the train.</Sent><Sent>Alex <Chip on>✓ Train</Chip><Chip>× Bus</Chip></Sent></span>,
  'activity-formFill': () => <Box label="Booking form"><Sent>Name <Gap w={60} /></Sent><Sent>Date <Gap w={55} /></Sent></Box>,
  'activity-passWrite': () => <Box label="Pass and write · 4 of 6"><Sent><Gap w={90} /></Sent><Sent>…and that’s when the lights went out.</Sent><Sent><Chip on>Pass it on</Chip></Sent></Box>,
  'activity-tiles': () => <span className="gl-col"><Sent><Chip>go | went</Chip><Chip>eat | ate</Chip></Sent><Sent><Chip on>see | saw</Chip><Chip>↻ Turn</Chip></Sent></span>,
  'activity-goFish': () => <svg className="gl-draw" viewBox="0 0 201 72" aria-hidden="true">
    {([['apple', ['orange', 'lemon', 'grapes'], -9, 30], ['chocolate', ['sandwich', 'nuts', 'crisps'], 0, 66], ['milk', ['water', 'coffee', 'juice'], 9, 102]] as const).map(([card, rest, turn, x]) => <g key={card} transform={`rotate(${turn} ${x} 90)`}><rect x={x - 18} y="10" width="36" height="54" rx="4" fill="var(--paper)" stroke="var(--gl-rule)" /><image href={fishDrawing(card)} x={x - 14} y="13" width="28" height="30" /><path d={`M${x - 14} 47h28`} stroke="var(--gl-hair)" />{rest.map((r, n) => <image key={r} href={fishDrawing(r)} x={x - 15.500 + n * 10.500} y="50" width="10" height="10" />)}</g>)}
    <path d="M132 14h58a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6h-46l-8 8v-8h-4a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" fill="var(--gl-tint-2)" stroke="var(--gl-hair)" /><text x="161" y="26" textAnchor="middle" style={{ fontSize: 8.5 }}>Do you have</text><text x="161" y="38" textAnchor="middle" style={{ fontSize: 8.5 }}>an apple?</text>
  </svg>,
  'activity-ships': () => <svg className="gl-draw" viewBox="0 0 201 72" aria-hidden="true">
    <rect x="34" y="16" width="75" height="48" rx="3" fill="var(--gl-tint)" stroke="var(--gl-rule)" />{[1, 2, 3, 4].map((n) => <path key={n} d={`M${34 + n * 15} 16v48`} stroke="var(--gl-hair)" />)}{[1, 2, 3].map((n) => <path key={n} d={`M34 ${16 + n * 12}h75`} stroke="var(--gl-hair)" />)}
    <path d="M51 46h40l-5 9H56zM62 46v-6h15v6" fill="var(--accent)" /><circle cx="56.500" cy="22" r="2.500" fill="none" stroke="currentColor" /><path d="M83.500 45l6 6m0-6l-6 6" stroke="var(--paper)" strokeWidth="2" />
    <text x="30" y="25" textAnchor="end" style={{ fontSize: 8 }}>I</text><text x="30" y="37" textAnchor="end" style={{ fontSize: 8 }}>she</text><text x="30" y="49" textAnchor="end" style={{ fontSize: 8 }}>they</text><text x="71" y="11" textAnchor="middle" style={{ fontSize: 8 }}>play   cook   read</text>
    <path d="M128 22h62a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6h-50l-8 8v-8h-4a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z" fill="var(--gl-tint-2)" stroke="var(--gl-hair)" /><text x="159" y="38" textAnchor="middle" style={{ fontSize: 9 }}>They cook.</text>
  </svg>,
  'activity-secretPicture': () => <svg className="gl-draw" viewBox="0 0 201 72" aria-hidden="true">
    {[0, 1, 2, 3, 4, 5].map((x) => [0, 1, 2, 3].map((y) => <circle key={`${x}${y}`} cx={26 + x * 17} cy={10 + y * 15} r="1.300" fill="var(--gl-rule)" />))}
    <path d="M26 40l17 15h51l17-15zM60 40V10l34 30" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />{[[26, 40], [43, 55], [94, 55], [111, 40], [60, 10], [94, 40]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.800" fill="var(--accent)" />)}
    <text x="15" y="13" textAnchor="middle" style={{ fontSize: 8 }}>A</text><text x="15" y="28" textAnchor="middle" style={{ fontSize: 8 }}>B</text><text x="15" y="43" textAnchor="middle" style={{ fontSize: 8 }}>C</text><text x="15" y="58" textAnchor="middle" style={{ fontSize: 8 }}>D</text><text x="26" y="69" textAnchor="middle" style={{ fontSize: 8 }}>1</text><text x="60" y="69" textAnchor="middle" style={{ fontSize: 8 }}>3</text><text x="94" y="69" textAnchor="middle" style={{ fontSize: 8 }}>5</text>
    <path d="M138 22h50a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6h-38l-8 8v-8h-4a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z" fill="var(--gl-tint-2)" stroke="var(--gl-hair)" /><text x="163" y="38" textAnchor="middle" style={{ fontSize: 9 }}>Three A.</text>
  </svg>,
  'activity-snap': () => <span className="gl-col"><Sent><Chip>big</Chip><Chip on>large</Chip></Sent><Sent><Chip on>Snap</Chip></Sent></span>,
  'activity-counters': () => <span className="gl-col"><Sent><Chip>Start</Chip> — <Chip on>I’d like…</Chip> — <Chip>Finish</Chip></Sent><Sent>Accept the move?</Sent></span>,
  'activity-strips': () => <span className="gl-col"><Sent><b>2</b> Buy a ticket. <span className="gl-arrows">↑</span></Sent><Sent><b>1</b> Choose a place. <span className="gl-arrows">↓</span></Sent><Sent><b>3</b> Enjoy the trip.</Sent></span>,
  'activity-cue': () => <span className="gl-two"><Box label="Learner A" tone="sky"><Sent>Budget £20</Sent><Sent>Private</Sent></Box><Box label="Learner B" tone="sage"><Sent>Price £15</Sent><Sent>Ask A.</Sent></Box></span>,
  'activity-survey': () => <Box label="How do you travel?"><Sent>Bus <span className="gl-gap" style={{width:60,background:'var(--accent)',height:7,border:0}}/> 4</Sent><Sent>Walk <span className="gl-gap" style={{width:30,background:'var(--accent)',height:7,border:0}}/> 2</Sent></Box>,
  'activity-findSomeone': () => <Box label="Find someone who…"><Sent>has a pet <Gap pen="Sam" w={45}/></Sent><Sent>can swim <Gap pen="Alex" w={45}/></Sent></Box>,
  'activity-ranking': () => <span className="gl-two"><span className="gl-col"><Sent><b>1</b> Park</Sent><Sent><b>2</b> Museum</Sent><Sent><b>3</b> Gallery</Sent></span><Chip on>We agree</Chip></span>,
  'activity-opinion': () => <span className="gl-col"><svg viewBox="0 0 200 35" height="35" width="100%" aria-hidden="true"><path d="M10 24H190M10 19v10M190 19v10" stroke="var(--accent)" strokeWidth="2"/>{[35,98,160].map((x,n)=><g key={x}><path d={`M${x} 14v10`} stroke="var(--accent)"/><circle cx={x} cy="10" r="8" fill="var(--accent)"/><text x={x} y="13" textAnchor="middle" fontSize="9" fill="var(--paper)">{n+1}</text></g>)}</svg><Sent>Disagree ← → Agree</Sent></span>,
  'activity-spot': () => <span className="gl-two">{[false,true].map(changed=><svg key={String(changed)} viewBox="0 0 90 65" width="100%" height="65" aria-hidden="true"><rect x="1" y="1" width="88" height="63" rx="5" fill="var(--paper)" stroke="var(--accent)"/><path d="M2 48H88V63H2z" fill="var(--gl-tint)"/><circle cx="19" cy="17" r="7" fill="var(--accent)"/><rect x="38" y="29" width="20" height="20" fill={changed?'var(--accent)':'currentColor'}/>{changed&&<circle cx="48" cy="39" r="17" fill="none" stroke="var(--accent)" strokeDasharray="3 2"/>}<text x="75" y="14" fontSize="10" fill="currentColor">{changed?'B':'A'}</text></svg>)}</span>,
  'activity-taboo': () => <Box label="Describe this word" tone="rose"><Sent><b>harbour</b></Sent><Sent><s>boats · water · port</s></Sent></Box>,
  'activity-speaking': () => <Box label="Your speaking turn" tone="sky"><Sent><b>0:45</b> · Describe a place.</Sent><Sent>Partner: ask one question.</Sent></Box>,
  'activity-guessChart': () => <span className="gl-two"><svg viewBox="0 0 120 64" width="100%" height="64" aria-hidden="true" fill="var(--paper)" stroke="var(--accent)" strokeLinejoin="round"><g transform="translate(2 2) scale(.42)" strokeWidth="2.4"><path d="M4 4H62V34L53 43H4Z"/></g><g transform="translate(46 2) scale(.42)" strokeWidth="2.4"><path d="M2 5H64V18a5.5 5.5 0 0 0 0 11V42H2V29a5.5 5.5 0 0 0 0-11Z"/></g><g transform="translate(90 2) scale(.42)" strokeWidth="2.4"><ellipse cx="33" cy="23.5" rx="31" ry="20.5"/></g><g transform="translate(24 36) scale(.42)" strokeWidth="2.4"><path d="M3 4H63V39L58 43 53 39 48 43 43 39 38 43 33 39 28 43 23 39 18 43 13 39 8 43 3 39Z"/></g><g transform="translate(68 36) scale(.42)" strokeWidth="2.4"><rect x="2" y="4" width="62" height="39" rx="2"/></g><g stroke="none" fill="currentColor" fontSize="8" textAnchor="middle"><text x="16" y="15">Rome</text><text x="60" y="15">7</text><text x="104" y="15">tea</text><text x="38" y="49">Ana</text><text x="82" y="49">2019</text></g></svg><Sent>Is 7 your number?</Sent></span>,
  'dg-mind': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="78" y="25" width="44" height="20" rx="6" fill="var(--gl-tint)" stroke="var(--accent)"/><path d="M78 35H40M122 35h38M100 25V12M100 45v13" stroke="var(--accent)" stroke-width="1.6"/><rect x="8" y="27" width="32" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="160" y="27" width="32" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="84" y="0" width="32" height="12" rx="4" fill="#fff" stroke="var(--accent)"/><rect x="84" y="58" width="32" height="12" rx="4" fill="#fff" stroke="var(--accent)"/>' }} />,
  'dg-venn': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<ellipse cx="78" cy="35" rx="58" ry="31" fill="var(--gl-tint)" stroke="var(--accent)" stroke-width="1.6"/><ellipse cx="122" cy="35" rx="58" ry="31" fill="rgba(93,127,168,.1)" stroke="#5d7fa8" stroke-width="1.6"/>' }} />,
  'dg-compare': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M20 18H180M100 8V64" stroke="var(--accent)" stroke-width="2"/><rect x="30" y="4" width="40" height="6" rx="3" fill="currentColor" opacity=".5"/><rect x="130" y="4" width="40" height="6" rx="3" fill="currentColor" opacity=".5"/><rect x="30" y="30" width="50" height="5" rx="2.5" fill="currentColor" opacity=".25"/><rect x="120" y="30" width="50" height="5" rx="2.5" fill="currentColor" opacity=".25"/>' }} />,
  'dg-cline': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M14 20H186" stroke="var(--accent)" stroke-width="2"/><path d="M20 14l-7 6 7 6M180 14l7 6-7 6" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M45 14v12M80 14v12M115 14v12M150 14v12" stroke="var(--accent)" stroke-width="2"/><rect x="31" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/><rect x="66" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/><rect x="101" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/><rect x="136" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/>' }} />,
  'dg-flow': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="6" y="25" width="40" height="20" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="80" y="25" width="40" height="20" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="154" y="25" width="40" height="20" rx="6" fill="#fff" stroke="var(--accent)"/><path d="M50 35h24M124 35h24M70 30l5 5-5 5M144 30l5 5-5 5" fill="none" stroke="var(--accent)" stroke-width="1.8"/>' }} />,
  'dg-steps': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="30" y="2" width="140" height="15" rx="2" fill="#fff" stroke="currentColor" opacity=".7"/><rect x="50" y="27" width="100" height="15" rx="2" fill="#fff" stroke="currentColor" opacity=".7"/><rect x="40" y="52" width="120" height="15" rx="2" fill="#fff" stroke="currentColor" opacity=".7"/><path d="M98 18h4v4h4l-6 5-6-5h4zM98 43h4v4h4l-6 5-6-5h4z" fill="var(--accent)"/><path d="M80 9.5h14M60 34.5h8M108 59.5h16" stroke="var(--accent)" stroke-width="1.6"/>' }} />,
  'dg-cycle': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="80" y="2" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="150" y="27" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="80" y="52" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="10" y="27" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><path d="M124 10Q160 12 166 24M166 46Q160 58 124 60M76 60Q40 58 34 46M34 24Q40 12 76 10" fill="none" stroke="var(--accent)" stroke-width="1.6"/>' }} />,
  'dg-tree': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="78" y="2" width="44" height="18" rx="6" fill="var(--gl-tint)" stroke="var(--accent)"/><path d="M100 20v12M36 32H164M36 32v14M100 32v14M164 32v14" fill="none" stroke="var(--accent)" stroke-width="1.6"/><rect x="16" y="46" width="40" height="18" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="80" y="46" width="40" height="18" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="144" y="46" width="40" height="18" rx="6" fill="#fff" stroke="var(--accent)"/>' }} />,
  'dg-quad': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M40 35H160M100 4V66" stroke="var(--accent)" stroke-width="2"/><rect x="55" y="14" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/><rect x="115" y="14" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/><rect x="55" y="50" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/><rect x="115" y="50" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/>' }} />,
  'dg-pyramid': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M84 4h32l14 20H70z" fill="var(--accent)" opacity=".45"/><path d="M68 27h64l14 20H54z" fill="var(--accent)" opacity=".3"/><path d="M52 50h96l14 18H38z" fill="var(--accent)" opacity=".18"/>' }} />,
  gap: () => (
    <Sent>
      She <Gap pen="has" /> never been to Japan.
    </Sent>
  ),
  wordform: () => (
    <Sent>
      a famous <Gap pen="writer" /> <b className="gl-stem">WRITE</b>
    </Sent>
  ),
  lettergap: () => (
    <Sent>
      I was <span className="gl-letters">r<i /><i /><i /><i /><i /><i /><i /><i /></span> to go.
    </Sent>
  ),
  dropdown: () => (
    <Sent>
      She <Chip>go</Chip>
      <Chip on>goes</Chip>
      <Chip>going</Chip> to work.
    </Sent>
  ),
  radio: () => (
    <span className="gl-col">
      <Sent>Which sentence is correct?</Sent>
      <Radio>He don't like tea.</Radio>
      <Radio on>He doesn't like tea.</Radio>
    </span>
  ),
  truefalse: () => (
    <Sent>
      London is in France. <Chip>True</Chip>
      <Chip on>False</Chip>
    </Sent>
  ),
  notgiven: () => (
    <Sent>
      <Chip>True</Chip>
      <Chip>False</Chip>
      <Chip on>Not given</Chip>
    </Sent>
  ),
  match: () => (
    <span className="gl-two">
      <span className="gl-col">
        <Chip>happy</Chip>
        <Chip>big</Chip>
      </span>
      <span className="gl-arrows">→</span>
      <span className="gl-col">
        <Chip pen>joyful</Chip>
        <Chip pen>large</Chip>
      </span>
    </span>
  ),
  drop: () => (
    <span className="gl-col">
      <Sent>
        Yesterday I <Gap pen="went" /> to the shop.
      </Sent>
      <span className="gl-bank">
        <Chip>bought</Chip>
        <Chip>go</Chip>
      </span>
    </span>
  ),
  bank: () => (
    <span className="gl-bank">
      <Chip>went</Chip>
      <Chip>bought</Chip>
      <Chip>go</Chip>
      <Chip>buy</Chip>
    </span>
  ),
  order: () => (
    <span className="gl-col">
      <span className="gl-bank">
        <Chip>been</Chip>
        <Chip>I</Chip>
        <Chip>have</Chip>
        <Chip>there</Chip>
      </span>
      <Sent>
        <Chip pen>I</Chip>
        <Chip pen>have</Chip>
        <Gap w={60} />
      </Sent>
    </span>
  ),
  'pq-fix': () => (
    <Sent>
      She <Chip on>have</Chip> never been there. → <Gap pen="has" />
    </Sent>
  ),
  'pq-transform': () => (
    <span className="gl-col">
      <Sent>I last saw him in May.</Sent>
      <Sent>
        I <Gap pen="haven't seen him since" w={90} /> <b className="gl-stem">SINCE</b> May.
      </Sent>
    </span>
  ),
  'pq-highlight': () => (
    <Sent>
      I have <Chip on>eaten</Chip> sushi and <Chip on>seen</Chip> Mount Fuji.
    </Sent>
  ),
  'pq-categorise': () => (
    <span className="gl-two">
      <Box label="Countable">
        <Chip pen>apple</Chip>
      </Box>
      <Box label="Uncountable">
        <Chip pen>rice</Chip>
      </Box>
    </span>
  ),
  'pq-sentences': () => (
    <span className="gl-col">
      <span className="gl-row-num">
        <b>1</b>
        <Line w="80%" />
      </span>
      <span className="gl-row-num">
        <b>2</b>
        <Line w="65%" />
      </span>
      <span className="gl-row-num">
        <b>3</b>
        <Line w="75%" />
      </span>
    </span>
  ),
  'pq-gapped': () => (
    <span className="gl-col">
      <Lines n={2} />
      <Sent>
        <Gap pen="B" w={22} /> …and that was the end.
      </Sent>
      <span className="gl-bank">
        <Chip>A</Chip>
        <Chip on>B</Chip>
        <Chip>C</Chip>
      </span>
    </span>
  ),
  'pq-matching': () => (
    <span className="gl-col">
      <Sent>
        Who regrets a decision? <Chip>A</Chip>
        <Chip on>B</Chip>
        <Chip>C</Chip>
      </Sent>
      <Sent>
        Who moved abroad? <Chip>A</Chip>
        <Chip>B</Chip>
        <Chip on>C</Chip>
      </Sent>
    </span>
  ),
  'pq-label': () => (
    <span className="gl-pic">
      <i className="dot" style={{ left: '20%', top: '30%' }}>
        1
      </i>
      <i className="dot" style={{ left: '65%', top: '55%' }}>
        2
      </i>
      <span className="gl-bank" style={{ position: 'absolute', right: 4, bottom: 4 }}>
        <Chip>roof</Chip>
        <Chip>door</Chip>
      </span>
    </span>
  ),
  'pq-odd': () => (
    <Sent>
      <Chip>apple</Chip>
      <Chip>pear</Chip>
      <Chip on>carrot</Chip>
      <Chip>plum</Chip>
    </Sent>
  ),
  'pq-dictation': () => (
    <span className="gl-col">
      <span className="gl-row">
        <Speaker /> <span className="gl-hint">2 plays left</span>
      </span>
      <Gap w={150} pen="She has never be to Japan" />
    </span>
  ),
  'pq-pairs': () => (
    <span className="gl-col">
      <span className="gl-row">
        <Speaker /> <Chip on>ship</Chip>
        <Chip>sheep</Chip>
      </span>
      <span className="gl-row">
        <Speaker /> <Chip>live</Chip>
        <Chip on>leave</Chip>
      </span>
    </span>
  ),
  ipa: () => (
    <Sent>
      photograph <span className="gl-ipa">/ˈfəʊtəɡrɑːf/</span> <Speaker />
    </Sent>
  ),
  stress: () => (
    <Sent>
      <span className="gl-stress">
        <b>pho</b>to<span>graph</span>
      </span>
    </Sent>
  ),
  'pq-crossword': () => <Grid cols={5} cells={['#', '1', '.', '.', '#', '2', 'A', 'P', 'P', 'L', '#', 'T', '#', '.', '#', '#', '.', '#', '.', '#']} />,
  'pq-snake': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path id="gl-snk-p" d="M8 44C38 16 62 18 92 36S152 60 192 26" fill="none" stroke="var(--gl-tint)" stroke-width="18" stroke-linecap="round"/><path d="M60 26C68 22 77 24 86 30" fill="none" stroke="var(--accent)" stroke-width="15" stroke-linecap="round" opacity=".3"/><text font-size="11" font-weight="700" letter-spacing="1.6" fill="currentColor" dy="4"><textPath href="#gl-snk-p">MYHELLOWHOAREWHENBOOKWHY</textPath></text>' }} />,
  'pq-wordsearch': () => <Grid cols={5} cells={['Q', 'B', 'R', 'E', 'A', 'A', 'P', 'K', 'T', 'U', 'C', 'H', 'E', 'E', 'S', 'J', 'M', 'I', 'L', 'K']} dark />,
  flashdeck: () => (
    <span className="gl-deck">
      <span className="gl-deck-card"><b>take off</b></span>
      <span className="gl-deck-row"><Chip>Still learning</Chip><Chip on>I know it</Chip></span>
    </span>
  ),
  'flash-flip': () => (
    <span className="gl-deck">
      <span className="gl-deck-card gl-deck-back">to put something off until later</span>
      <span className="gl-deck-row"><Chip>Turn over</Chip></span>
    </span>
  ),
  'flash-match': () => (
    <span className="gl-tiles">
      <i>delay</i><i className="on">late</i><i className="gone" /><i>aisle seat</i><i className="on">delay</i><i>by the walkway</i>
    </span>
  ),
  'flash-learn': () => (
    <span className="gl-col">
      <Sent>a plan of a journey</Sent>
      <span className="gl-deck-row"><Chip>luggage</Chip><Chip on>itinerary</Chip><Chip>customs</Chip></span>
    </span>
  ),
  'flash-write': () => (
    <span className="gl-col">
      <Sent>when something is late</Sent>
      <Sent><Gap w={70} pen="delay" /></Sent>
    </span>
  ),
  'flash-spell': () => (
    <span className="gl-col">
      <Sent><Speaker /> Listen</Sent>
      <Sent><Gap w={80} pen="customs" /></Sent>
    </span>
  ),
  'flash-test': () => (
    <span className="gl-col">
      <Sent>1 itinerary = a plan of a journey</Sent>
      <span className="gl-deck-row"><Chip on>True</Chip><Chip>False</Chip></span>
      <Sent>2 when something is late <Gap w={40} /></Sent>
    </span>
  ),
  'flash-race': () => (
    <span className="gl-race">
      <span><b style={{ width: '72%' }} /><em>Blue</em></span>
      <span><b style={{ width: '48%' }} /><em>Orange</em></span>
      <span><b style={{ width: '30%' }} /><em>Purple</em></span>
    </span>
  ),
  drawcard: () => <Cards kind="cards" />,
  wheel: () => <Cards kind="wheel" />,
  boxes: () => <Cards kind="boxes" />,
  writing: () => (
    <span className="gl-col">
      <Sent>Describe your last holiday.</Sent>
      <span className="gl-textarea">
        <span className="gl-pen">Last summer I went to…</span>
      </span>
      <span className="gl-hint">42 words · up to 150</span>
    </span>
  ),
  'pq-speaking': () => (
    <span className="gl-two">
      <span className="gl-photo" />
      <span className="gl-photo" />
      <span className="gl-timer">0:60</span>
    </span>
  ),
  survey: () => (
    <span className="gl-col">
      <Sent>How confident are you?</Sent>
      <span className="gl-row">
        <Chip>1</Chip>
        <Chip>2</Chip>
        <Chip on>3</Chip>
        <Chip>4</Chip>
        <Chip>5</Chip>
      </span>
    </span>
  ),
  'survey-file': () => (
    <span className="gl-col">
      <Sent><b>End of course</b></Sent>
      <span className="gl-row"><Chip on>Answer the survey</Chip></span>
    </span>
  ),
  'survey-scored': () => (
    <span className="gl-col">
      <span className="gl-row">
        <Chip>a</Chip>
        <Chip on>b</Chip>
        <Chip>c</Chip>
      </span>
      <Sent>
        You scored 14: <b>The planner</b>
      </Sent>
    </span>
  ),
  reflect: () => (
    <span className="gl-col">
      <Sent>How did it go?</Sent>
      <span className="gl-stars">★★★★☆</span>
    </span>
  ),
  peer: () => (
    <span className="gl-col">
      <Sent>
        Rate <Chip on>Mia</Chip>
      </Sent>
      <span className="gl-stars">★★★★★</span>
    </span>
  ),
  board: () => (
    <span className="gl-col">
      <span className="gl-post">
        <b>Mia</b> I think the second one is right.
      </span>
      <span className="gl-post">
        <b>Tom</b> Agree! Because of "ever".
      </span>
    </span>
  ),
  postits: () => (
    <span className="gl-row">
      <span className="gl-sticky y">travel</span>
      <span className="gl-sticky p">food</span>
      <span className="gl-sticky g">music</span>
    </span>
  ),
  textbox: () => (
    <Box tone="paper">
      <Lines n={4} />
    </Box>
  ),
  ...Object.fromEntries(BOX_STYLES.map((s) => ['read-' + s.key, () => <ReadingSample style={s.key} />])),
  info: () => (
    <Box label="Grammar" sym="!" tone="sand">
      <Sent>have / has + past participle</Sent>
    </Box>
  ),
  reveal: () => (
    <span className="gl-reveal">
      <Chip on>Show the answer <Chevron /></Chip>
    </span>
  ),
  'tt-analysis': () => (
    <span className="gl-tt">
      <i className="m">Meaning</i>
      <i className="f">Form</i>
      <i className="p">Pron.</i>
    </span>
  ),
  'tt-plan': () => (
    <span className="gl-col">
      <Line w="60%" />
      <span className="gl-tt-rows">
        <i />
        <i />
        <i />
      </span>
    </span>
  ),
  'tt-observe': () => (
    <span className="gl-col">
      <span className="gl-tt-rate"><Line w="50%" faint /><b /><b className="on" /><b /></span>
      <span className="gl-tt-rate"><Line w="40%" faint /><b /><b /><b className="on" /></span>
      <span className="gl-tt-rate"><Line w="55%" faint /><b className="on" /><b /><b /></span>
    </span>
  ),
  'tt-loop': () => (
    <span className="gl-reveal">
      <Chip on>Step back +</Chip>
    </span>
  ),
  dictcut: () => (
    <span className="gl-dcut">
      <b>re·luc·tant</b> <i>adj.</i>
      <Line w="80%" faint />
      <Line w="60%" faint />
    </span>
  ),
  subst: () => (
    <span className="gl-kara">
      I want to go to{' '}
      <span className="subs" style={{ fontSize: 11 }}>
        <span className="subs-o">Lisbon</span>
        <span className="subs-o">Istanbul</span>
        <span className="subs-o">Hong Kong</span>
      </span>{' '}
      this summer.
    </span>
  ),
  linkcard: () => (
    <span className="gl-link">
      <i>▶</i>
      <span className="gl-col">
        <Line w="70%" />
        <Line w="40%" faint />
      </span>
    </span>
  ),
  image: () => <span className="gl-picture"><span className="gl-photo wide" /><small>A street market</small></span>,
  collab: () => (
    <span className="gl-col">
      <span className="gl-collab">
        <i style={{ background: '#3d6fb6' }} />
        <i style={{ background: '#b8508f' }} />
        <i style={{ background: '#c7772f' }} />
      </span>
      <span className="gl-kara">
        We went <b>to the beach</b> and <s>swam</s> swam.
      </span>
    </span>
  ),
  dialogue: () => (
    <span className="gl-dlg">
      <span><b>A</b> Do you <i /> tennis?</span>
      <span><b>B</b> Yes, I do.</span>
    </span>
  ),
  panels: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: [10, 72, 134].map((x) => `<rect x="${x}" y="4" width="56" height="62" rx="6" fill="#fff" stroke="rgba(0,0,0,.14)"/><rect x="${x + 5}" y="9" width="22" height="10" rx="3" fill="#262420"/><rect x="${x + 8}" y="22" width="40" height="22" rx="3" fill="var(--gl-tint)"/><path d="M${x + 6} 52h40M${x + 6} 59h30" stroke="currentColor" stroke-width="2" opacity=".45"/>`).join('') }} />,
  'panels-bubbles': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: [10, 72, 134].map((x) => `<rect x="${x}" y="4" width="56" height="62" rx="6" fill="#fff" stroke="rgba(0,0,0,.14)"/><rect x="${x + 8}" y="20" width="40" height="22" rx="3" fill="var(--gl-tint)"/><rect x="${x + 22}" y="8" width="30" height="12" rx="6" fill="#fff" stroke="currentColor" stroke-width="1.2"/><rect x="${x + 6}" y="49" width="16" height="8" rx="4" fill="var(--accent)"/><path d="M${x + 26} 56h24" stroke="currentColor" stroke-width="1.4"/>`).join('') }} />,
  cuecards: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<g transform="rotate(-5 60 36)"><rect x="18" y="8" width="84" height="56" rx="5" fill="#fffdf7" stroke="rgba(0,0,0,.12)"/><rect x="18" y="8" width="84" height="4" rx="2" fill="var(--accent)"/><rect x="26" y="19" width="26" height="6" rx="3" fill="var(--gl-tint)"/><path d="M26 33h56M30 41h40M30 48h46M30 55h34" stroke="currentColor" stroke-width="2.2" opacity=".45"/></g><g transform="rotate(4 140 36)"><rect x="98" y="8" width="84" height="56" rx="5" fill="#fffdf7" stroke="rgba(0,0,0,.12)"/><rect x="98" y="8" width="84" height="4" rx="2" fill="var(--accent)"/><rect x="106" y="19" width="26" height="6" rx="3" fill="var(--gl-tint)"/><path d="M106 33h60M110 41h44M110 48h38M110 55h48" stroke="currentColor" stroke-width="2.2" opacity=".45"/></g>' }} />,
  calendar: () => <CalendarPreview />,
  'calendar-q': () => <CalendarPreview blank />,
  'calendar-pair': () => <CalendarPairPreview />,
  clock: () => <ClockPreview ask />,
  'clock-show': () => <ClockPreview />,
  chart: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    <path d="M18 8v52h170" fill="none" stroke="currentColor" />
    {[22,37,29,46].map((h,i) => <rect key={i} x={30+i*40} y={59-h} width="24" height={h} fill="var(--gl-tint)" stroke="currentColor" />)}
  </svg>,
  map: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    <rect x="12" y="4" width="176" height="61" rx="3" fill="var(--gl-tint)" stroke="currentColor" />
    <path d="M14 41l56-19 52 22 65-16M76 4l-6 18 13 42" fill="none" stroke="currentColor" strokeWidth="2" />
    <g fill="currentColor"><rect x="30" y="13" width="17" height="11" /><rect x="97" y="12" width="23" height="15" /><circle cx="151" cy="49" r="8" /></g>
  </svg>,
  timeline: () => (
    <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
      <line x1="8" y1="40" x2="192" y2="40" stroke="currentColor" strokeWidth="2" />
      <path d="M186 35l7 5-7 5" fill="none" stroke="currentColor" strokeWidth="2" />
      <line x1="125" y1="30" x2="125" y2="50" stroke="currentColor" strokeWidth="2" />
      <path d="M52 34l10 12M62 34l-10 12" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
      <path d="M57 30Q91 2 125 30" fill="none" stroke="var(--accent)" strokeWidth="2" />
      <text x="125" y="64" textAnchor="middle" fontSize="9" fill="currentColor">NOW</text>
    </svg>
  ),
  upload: () => (
    <span className="gl-files">
      <span className="gl-file pdf"><b>PDF</b><small>my-poster.pdf</small></span>
      <span className="gl-file img"><span className="gl-photo" /><small>photo.jpg</small></span>
      <span className="gl-file add" aria-hidden="true">↑</span>
    </span>
  ),
  media: () => (
    <span className="gl-col">
      <span className="gl-media">
        <i />
        <span className="gl-media-track">
          <span />
        </span>
      </span>
      <span className="gl-kara">
        <b>She has never</b> been to Japan.
      </span>
    </span>
  ),
  table: () => (
    <span className="gl-table">
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={i < 3 ? 'h' : ''} />
      ))}
    </span>
  ),
  heading: () => (
    <span className="gl-col">
      <b className="gl-h">Reading</b>
      <Lines n={2} />
    </span>
  ),
  list: () => (
    <span className="gl-col">
      <span className="gl-row-num">
        <b>•</b>
        <Line w="70%" />
      </span>
      <span className="gl-row-num">
        <b>•</b>
        <Line w="55%" />
      </span>
    </span>
  ),
  numbered: () => (
    <span className="gl-col">
      <span className="gl-row-num">
        <b>1.</b>
        <Line w="70%" />
      </span>
      <span className="gl-row-num">
        <b>2.</b>
        <Line w="55%" />
      </span>
    </span>
  ),
  quote: () => (
    <span className="gl-quote">
      <Lines n={2} />
    </span>
  ),
  pagebreak: () => (
    <span className="gl-col" aria-label="The next content starts on a new page">
      <Line w="55%" />
      <span style={{ borderTop: '1px dashed var(--accent)', paddingTop: 5, fontSize: 11, color: 'var(--accent)' }}>Next page</span>
      <Line w="70%" />
    </span>
  ),
  column: () => (
    <span className="gl-two">
      <Lines n={4} />
      <span className="gl-col">
        <Sent>
          1 <Gap w={30} />
        </Sent>
        <Sent>
          2 <Gap w={30} />
        </Sent>
      </span>
    </span>
  ),
  'b-aims': () => (
    <Box label="In this lesson you will" sym="→" tone="sky">
      <Lines n={2} />
    </Box>
  ),
  'b-useful': () => (
    <Box label="Useful language" sym="✎" tone="sage">
      <Lines n={2} />
    </Box>
  ),
  'b-dialogue': () => (
    <span className="gl-col">
      <span className="gl-bubble l">Have you ever been to Japan?</span>
      <span className="gl-bubble r">Yes, I have.</span>
    </span>
  ),
  'b-notice': () => (
    <Box label="Notice" sym="?" tone="grey">
      <Lines n={1} />
      <Chip on>Show the answer <Chevron /></Chip>
    </Box>
  ),
  'b-tip': () => (
    <Box label="Exam tip" sym="★" tone="sage">
      <Lines n={2} />
    </Box>
  ),
  'b-watch': () => (
    <Box label="Watch out" sym="≠" tone="rose">
      <Sent>
        <s>I have seen him yesterday.</s>
      </Sent>
    </Box>
  ),
  'b-wordbox': () => (
    <Box label="Word box" tone="grey">
      <Sent>journey · luggage · passport</Sent>
    </Box>
  ),
  'b-glossary': () => (
    <Box label="Glossary" tone="grey">
      <Sent>
        <b>reluctant</b> (adj.) not wanting to
      </Sent>
    </Box>
  ),
  'b-pron': () => (
    <Box label="Pronunciation" sym="♪" tone="sky">
      <Sent>
        <span className="gl-ipa">/ˈfəʊtəɡrɑːf/</span> <Speaker />
      </Sent>
    </Box>
  ),
  'b-discuss': () => (
    <Box label="Talk about it" sym="✎" tone="sand">
      <Lines n={2} />
    </Box>
  ),
  'b-didyouknow': () => (
    <Box label="Did you know?" sym="i" tone="sky">
      <Lines n={2} />
    </Box>
  ),
  'b-note': () => (
    <span className="gl-sticky y big">
      milk
      <br />
      eggs
    </span>
  ),
  'b-cando': () => (
    <span className="gl-col">
      <Radio on>I can talk about experiences</Radio>
      <Radio>I can use ever and never</Radio>
    </span>
  ),
  drawboard: () => (
    <span className="gl-board">
      <svg viewBox="0 0 120 50" width="120" height="50" aria-hidden="true">
        <path d="M8 40 C 30 5, 50 45, 70 15 S 100 30, 112 12" fill="none" stroke="#b5683b" strokeWidth="3" strokeLinecap="round" />
        <rect x="80" y="28" width="28" height="16" rx="3" fill="none" stroke="#777" strokeWidth="2" />
      </svg>
    </span>
  ),
  grammarlink: () => (
    <span className="gl-link">
      <i>§</i>
      <span className="gl-col">
        <Sent>Present perfect</Sent>
        <span className="gl-hint">Grammar bank →</span>
      </span>
    </span>
  ),
  vocablink: () => (
    <span className="gl-link">
      <i>Aa</i>
      <span className="gl-col">
        <Sent>Travel words</Sent>
        <span className="gl-hint">Vocabulary bank →</span>
      </span>
    </span>
  ),
};

Object.assign(PREVIEW, pairPreviews({ Box, Sent, Chip }));

// Every insertable element has an illustrative preview, including document-only
// commands. These are schematic native UI previews, not decorative stock images.
Object.assign(PREVIEW, {
 'classroom-game':()=> <Box label="Classroom game" tone="sky"><Sent><Chip on>Team A · 120</Chip><Chip>Team B · 100</Chip></Sent><Sent>Choose your next challenge →</Sent></Box>,
 game:()=> <span className="gl-game"><b>Where do you borrow a book?</b><span className="gl-game-cards"><i style={{['--c' as string]:'#c8643c'}}><u>A</u>bakery</i><i className="on" style={{['--c' as string]:'#1f8a80'}}><u>B</u>library</i><i style={{['--c' as string]:'#c99a1e'}}><u>C</u>bank</i><i style={{['--c' as string]:'#7a4f9a'}}><u>D</u>garage</i></span></span>,
 h1:()=> <span className="gl-sample-heading" style={{fontSize:25}}>A new chapter</span>,
 h2:()=> <span className="gl-sample-heading" style={{fontSize:21}}>The big question</span>,
 h3:()=> <span className="gl-sample-heading" style={{fontSize:17}}>Look more closely</span>,
 text:()=> <span className="gl-col"><Sent>Every story begins with</Sent><Sent>something worth sharing.</Sent><Line w="65%" faint/></span>,
 checklist:()=> <span className="gl-col"><Sent>☑ Choose a topic</Sent><Sent>☐ Compare your ideas</Sent><Sent>☐ Make a decision</Sent></span>,
 divider:()=> <span className="gl-col"><Line w="75%" faint/><span style={{width:170,borderTop:'2px solid var(--accent)',margin:'12px 0'}}/><Line w="55%" faint/></span>,
 cite:()=> <span className="gl-col"><Sent>Language grows through use.</Sent><Chip pen>(Ellis, 2003, p. 42)</Chip></span>,
 reflist:()=> <Box label="References" tone="grey"><Sent>Ellis, R. (2003). <i>Task-based</i></Sent><Sent><i>language learning and teaching.</i></Sent><Line w="80%" faint/></Box>,
 subtask:()=> <span className="gl-col"><Sent><b>a</b> Read and compare.</Sent><Line w="80%" faint/><Sent><b>b</b> Share your opinion.</Sent><Line w="65%" faint/></span>,
 'inline-video':()=> <span className="gl-video-preview"><span>▶</span><small>0:32 ━━━━━━ 1:45</small></span>,
 pdf:()=> <Box label="PDF worksheet" tone="grey"><Sent><b>1</b> Read and choose.</Sent><Line w="80%" faint/><Sent><b>2</b> Tell your partner.</Sent></Box>,
 speaking:()=> <span className="gl-col"><Chip>What would you choose?</Chip><Sent>◖ ▂ ▅ ▇ ▃ ▆ ▂ ◗</Sent><Chip pen>Start speaking · 2:00</Chip></span>,
 pronunciation:()=> <span className="gl-col"><Sent>They <b><u>live</u></b> near the station.</Sent><Sent>◖ ▂ ▅ ▇ ▃ ▆ ▂ ◗</Sent><Chip pen>Record</Chip></span>,
 phonchart:()=> <Grid cols={5} cells={['iː','ɪ','ʊ','uː','e','ə','ɜː','ɔː','æ','ʌ','ɑː','ɒ','p','b','t']} />,
 phoncard:()=> <Box label="Sound card" tone="sky"><Sent><b>/ʃ/</b> ship · shop · wish</Sent><Speaker/></Box>,
 phonhow:()=> <Box label="Make the sound" tone="sky"><Sent>/θ/ · thin</Sent><Sent>Tongue between your teeth.</Sent><Speaker/></Box>,
 'tt-org':()=> <Box label="Your organisation’s form"><Sent>Focus <Gap w={95}/></Sent><Sent>Evidence <Gap w={75}/></Sent><Sent>Next step <Gap w={72}/></Sent></Box>,
 'tt-rehearsal':()=> <Box label="Rehearse → notice → retry"><Sent>Teaching move <Gap w={70}/></Sent><Sent>Peer evidence <Gap w={75}/></Sent></Box>,
 'tt-exam':()=> <Box label="Exam strategy"><Sent>Task demand → approach</Sent><Sent>Time: 8 min · Evidence: ___</Sent></Box>,
 'tt-reflection':()=> <Box label="Reflect and investigate"><Sent>I noticed… <Gap w={85}/></Sent><Sent>Next time… <Gap w={75}/></Sent></Box>,
 corpus:()=> <span className="gl-col">{['we need to','would love to','are going to'].map(t=><Sent key={t}>{t} <Chip on>make</Chip> a change</Sent>)}</span>,
 discourse:()=> <Box label="Conversation analysis"><Sent>A: So, what do you think?</Sent><Sent>B: Well… [pause] maybe.</Sent></Box>,
 'language-awareness':()=> <Box label="Notice the language"><Sent>She <Chip on>has been</Chip> waiting.</Sent><Sent>Meaning · form · use</Sent></Box>,
 pragmatics:()=> <Box label="Context changes meaning"><Sent>“Could you open the window?”</Sent><Sent>Request · relationship · tone</Sent></Box>,
 'learner-development':()=> <Box label="Evidence over time"><Sent>First attempt → revision</Sent><Sent>What changed? <Gap w={60}/></Sent></Box>,
 research:()=> <Box label="A classroom inquiry"><Sent>Question → evidence → insight</Sent><Line w="85%" faint/></Box>,
});
// In the look the class's games have.
const GameWorld = ({ game }: { game: MiniKind }) => <img className="gl-world" src={pictureOf(game, useContext(MiniStyle))} alt="" loading="lazy" />;
for (const g of MINI_GAMES) PREVIEW['mini-' + g.k] = () => <GameWorld game={g.k} />;
for(const form of STUDIO_FORMS)PREVIEW['studio-'+form.kind]=()=> <Box label={form.name} tone="grey">{form.fields.slice(0,2).map(([key,label])=><Sent key={key}>{label}<Gap w={45}/></Sent>)}</Box>;
// ------------------------------------------------------------------ pictures

// New pictures for things that had none of their own (SOW-016 item 9).
/** One of the teacher's own: in the look chosen for it, or this class's, as the game will be in the lesson. */
const OwnWorld = ({ game }: { game: MiniGame }) => <img className="gl-world" src={pictureOf(game.game, lookOf(isMiniLook(game.look) ? game : { game: game.game }, useContext(MiniStyle)))} alt="" loading="lazy" />;
const DRAWN: Record<string, string> = {
  // Two cards with a fact each and a gap each, so learners have to ask.
  'activity-cue-pair': '<span class="gl-two"><span class="gl-box t-sky tight"><span class="gl-box-label">Learner A</span><span class="gl-sent gl-nw">Time: 10.15</span><span class="gl-sent gl-nw">Price: <span class="gl-gap" style="width:26px"></span></span></span><span class="gl-box t-sage tight"><span class="gl-box-label">Learner B</span><span class="gl-sent gl-nw">Time: <span class="gl-gap" style="width:26px"></span></span><span class="gl-sent gl-nw">Price: £12</span></span></span>',
  'activity-strips': '<svg class="gl-draw" viewBox="0 0 201 72" aria-hidden="true"><g><rect x="30" y="4" width="141" height="18" rx="4" fill="var(--paper)" stroke="var(--gl-hair)"/><text x="42" y="17">We bought our tickets.</text></g><g transform="translate(8 -2) rotate(-3 100 37)"><rect x="30" y="27" width="141" height="18" rx="4" fill="var(--gl-tint)" stroke="var(--accent)"/><text x="42" y="40">Then the train was late.</text></g><g><rect x="30" y="50" width="141" height="18" rx="4" fill="var(--paper)" stroke="var(--gl-hair)"/><text x="42" y="63">At last we got home.</text></g><path d="M20 9v4M20 32v4M20 55v4" stroke="var(--gl-rule)" stroke-width="2" stroke-linecap="round"/></svg>',
  pagebreak: '<svg class="gl-draw" viewBox="0 0 201 72" aria-hidden="true"><rect x="40" y="2" width="121" height="26" rx="2" fill="var(--paper)" stroke="var(--gl-hair)"/><path d="M50 10h90M50 17h70" stroke="var(--gl-bar)" stroke-width="4" stroke-linecap="round"/><path d="M30 36h141" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="5 4"/><text class="k" x="100.5" y="39.5" text-anchor="middle" fill="var(--accent-text)" style="paint-order:stroke;stroke:var(--paper-soft, var(--paper));stroke-width:6px">New page</text><rect x="40" y="44" width="121" height="26" rx="2" fill="var(--paper)" stroke="var(--gl-hair)"/><path d="M50 53h96M50 60h60" stroke="var(--gl-bar)" stroke-width="4" stroke-linecap="round"/></svg>',
  'block-plan': '<span class="gl-box t-plain tight"><span class="gl-box-label">Lesson plan</span><span class="gl-sent t"><b>Aims</b></span><span class="gl-sent t">By the end of the lesson, learners can …</span><span class="gl-sent t"><b>Stages</b> · 5 min warmer · 10 min lead-in</span></span>',
  'block-reflection': '<span class="gl-box t-plain tight"><span class="gl-box-label">Lesson reflection</span><span class="gl-sent t"><b>What went well</b></span><span class="gl-sent t"><b>What to change</b></span><span class="gl-sent t"><b>Next time</b></span></span>',
  'block-reading': '<span class="gl-box t-plain tight"><span class="gl-box-label">Reading log</span><span class="gl-sent t"><b>Source</b> · Title, author, year</span><span class="gl-sent t"><b>Main ideas</b></span><span class="gl-sent t"><b>For my teaching</b></span></span>',
  'block-observation': '<span class="gl-box t-plain tight"><span class="gl-box-label">Observation notes</span><span class="gl-sent t"><b>Focus</b> · Instructions</span><span class="gl-sent t">10:05 · Clear model, then pairs.</span><span class="gl-sent t"><b>Next steps</b></span></span>',
  'block-meeting': '<span class="gl-box t-plain tight"><span class="gl-box-label">Meeting notes</span><span class="gl-sent t"><b>Who came</b> · Ana, Sam, Lee</span><span class="gl-sent t"><b>Agreed</b> · New reading list</span><span class="gl-sent t"><b>Actions</b></span></span>',
};

/** The picture of one thing (a card's usual kind, or one kind). */
export function addPicture(key: string): ReactNode {
  const html = REDRAWN[key] ?? DRAWN[key];
  if (html) return <span className="gl-fit" dangerouslySetInnerHTML={{ __html: html }} />;
  return PREVIEW[key]?.() ?? null;
}
export const hasGalleryPreview = (key: string) => !!(REDRAWN[key] || DRAWN[key] || PREVIEW[key]);

// ------------------------------------------------------------------ small drawn parts

const Star = ({ on }: { on?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9L3.4 9.5l6-.8z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);
const Magnifier = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 20 20" /></svg>
);
const Cross = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
);
const Eye = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></svg>
);
const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

/** Marks the words of the search in a name. */
function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const low = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const on = new Array(text.length).fill(false);
  for (const w of words) {
    let i = low.indexOf(w);
    while (i >= 0) {
      if (i === 0 || !/[\p{L}\p{N}]/u.test(low[i - 1])) for (let j = i; j < i + w.length && j < on.length; j++) on[j] = true;
      i = low.indexOf(w, i + 1);
    }
  }
  const out: ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && on[j] === on[i]) j++;
    out.push(on[i] ? <mark key={i}>{text.slice(i, j)}</mark> : text.slice(i, j));
    i = j;
  }
  return <>{out}</>;
}

const remember = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine */ } };
const recall = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

// ------------------------------------------------------------------ the window

type View = { at: 'start' } | { at: 'group'; id: AddGroupId } | { at: 'kinds'; card: string; back: AddGroupId | 'start' };
export type AddGoToRow = { id: string; run: () => void };

export function InsertGallery({ commands, onPick, onClose, host = 'lesson', title, where, start, query: firstQuery = '', goto = [], suggest = null, blocked, own }: {
  /** What can be added here (their keys and run). */
  commands: GalleryCmd[];
  onPick: (key: string) => void;
  onClose: () => void;
  host?: AddHost;
  title?: string;
  /** The line under the title: where the thing goes. */
  where?: string;
  /** Open on a group (the toolbar's Questions button opens Questions). */
  start?: AddGroupId;
  /** Words already typed (from the “/” menu). */
  query?: string;
  /** The Go to rows this place offers, and what each does. */
  goto?: AddGoToRow[];
  suggest?: { why: string; keys: string[] } | null;
  /** Why a key can't go where the cursor is, or null. */
  blocked?: (key: string) => string | null;
  /** A lesson's window offers the teacher's own minigames too: where the lesson keeps its media, and what puts the copy in. */
  own?: { space: string; place: (game: MiniGame) => void };
}) {
  const id = useId();
  const keys = useMemo(() => new Set(commands.map((c) => c.key)), [commands]);
  const has = (k: string) => keys.has(k);
  const hide = hiddenGroups(host);
  const cards = useMemo(() => ADD_CARDS.filter((c) => !hide.includes(c.group) && liveKinds(c, (k) => keys.has(k)).length), [keys]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = ADD_GROUPS.filter((g) => !hide.includes(g.id) && cards.some((c) => c.group === g.id));
  const [view, setView] = useState<View>(() => (start && groups.some((g) => g.id === start) ? { at: 'group', id: start } : { at: 'start' }));
  const [q, setQ] = useState(firstQuery.replace(/^\s*\/+/, ''));
  const [narrow, setNarrow] = useState<AddGroupId | null>(null);
  const [active, setActive] = useState(0);
  const [list, setList] = useState(() => recall('ll.addView') === 'list');
  const [learner, setLearner] = useState(() => recall('ll.addLearner') === '1');
  const [peek, setPeek] = useState<string | null>(null);
  const [paperPeek, setPaperPeek] = useState(false);
  const [favs, setFavs] = useState<string[]>(() => favAdds());
  useEffect(() => onFavs(setFavs), []);
  // Recently used changes only when the window opens.
  const [recent] = useState(() => recentAdds().filter((k) => keys.has(k)).slice(0, 6));
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(0);
  useEffect(() => { remember('ll.addView', list ? 'list' : 'pictures'); }, [list]);
  useEffect(() => { remember('ll.addLearner', learner ? '1' : '0'); }, [learner]);

  // ---- the teacher's own minigames, asked for once they are looked for: in Minigames, or by a search
  const { user } = useAuth();
  const canOwn = !!own && groups.some((g) => g.id === 'minigames');
  const [mineOn, setMineOn] = useState(false);
  const [asked, setAsked] = useState(false);
  const looks = canOwn && (!!q.trim() || (view.at === 'group' && view.id === 'minigames'));
  useEffect(() => { if (looks) setAsked(true); }, [looks]);
  const files = useMyDocs(asked ? user?.uid : undefined);
  const games = useMemo(() => {
    const all = new Map([...(files.mine ?? []), ...(files.withMe ?? [])].filter((d) => d.kind === 'minigame' && d.mini && keys.has('mini-' + d.mini.game)).map((d) => [d.id, d]));
    return [...all.values()].sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  }, [files.mine, files.withMe, keys]);
  const [copying, setCopying] = useState(''), [copyError, setCopyError] = useState('');
  // Closed while a game was being copied: it doesn't go in.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const addOwn = async (gameId: string) => {
    const d = games.find((g) => g.id === gameId);
    if (!d || !own || copying || blocked?.('mini-' + d.mini!.game)) return;
    setCopying(d.id); setCopyError('');
    try {
      const game = await gameForLesson(d, own.space);
      if (here.current) own.place(game);
    } catch (e) {
      console.warn(e);
      if (here.current) { setCopying(''); setCopyError(`We couldn’t add “${d.title}”. Check your connection and try again. Your lesson is as it was.`); }
    }
  };

  const gotoIds = goto.map((g) => g.id);
  const found = useMemo(() => { if (!q.trim()) return null; const all = searchAdds(q, { has: (k) => keys.has(k), goto: gotoIds, hide }); return canOwn ? withOwnGames(all, games, q) : all; }, [q, keys, games, canOwn]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = found ? found.hits.filter((h) => !narrow || h.group === narrow) : [];
  useEffect(() => { setActive(0); setCopyError(''); }, [q, narrow]);
  // A new page of the window (a card's kinds, or back): focus moves into it, so keys keep working.
  const lastView = useRef(view);
  useEffect(() => {
    setFocus(0);
    if (lastView.current === view) return;
    lastView.current = view;
    const el = document.activeElement;
    if (el && el !== document.body && bodyRef.current?.closest('.wn')?.contains(el)) return;
    window.requestAnimationFrame(() => (bodyRef.current?.querySelector<HTMLElement>('.add-back, .gallery-card[tabindex="0"]'))?.focus());
  }, [view]);

  const add = (key: string) => {
    if (blocked?.(key)) return;
    noteAdd(key);
    onPick(key);
  };
  const usualKey = (c: AddCard) => liveKinds(c, has)[0]?.key ?? '';
  const runHit = (h: AddHit | undefined) => {
    if (!h) return;
    if (h.type === 'goto') { goto.find((g) => g.id === h.goto.id)?.run(); return; }
    if (h.type === 'own') { void addOwn(h.own.id); return; }
    add(h.key);
  };
  const hitName = (h: AddHit) => (h.type === 'goto' ? h.goto.name : h.type === 'own' ? h.own.title : h.kind ? `${h.card.name} · ${h.kind.name.charAt(0).toLowerCase() + h.kind.name.slice(1)}` : h.card.name);

  const notHereLine = (c: AddCard) => `You can add ${c.name} to ${c.kinds.some((k) => k.key.startsWith('studio-') || k.key.startsWith('block-') || ['cite', 'reflist', 'h1', 'h2', 'h3', 'text', 'checklist', 'divider'].includes(k.key)) ? 'a document' : 'a lesson'}, but not to ${host === 'document' ? 'a document' : host === 'message' ? 'a message' : 'a lesson'}.`;

  // ---------------------------------------------------------------- keys

  const onKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    const inSearch = e.target === searchRef.current;
    if (e.key === 'Escape') {
      if (q) { e.preventDefault(); setQ(''); setNarrow(null); searchRef.current?.focus(); return; }
      if (view.at === 'kinds') { e.preventDefault(); setView(view.back === 'start' ? { at: 'start' } : { at: 'group', id: view.back }); return; }
      return;
    }
    if (e.key === '/' && !inSearch && !(e.target as HTMLElement).isContentEditable && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      searchRef.current?.focus();
    }
  };
  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); if (q.trim()) runHit(hits[active]); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (q.trim()) setActive((a) => Math.min(hits.length - 1, a + 1));
      else (bodyRef.current?.querySelector<HTMLElement>('[data-roving="0"], .add-pill, .gallery-card:not([tabindex="-1"])'))?.focus();
      return;
    }
    if (e.key === 'ArrowUp' && q.trim()) { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
  };
  // The grid is one Tab stop: arrow keys move between cards.
  const onGridKey = (e: ReactKeyboardEvent<HTMLElement>, n: number) => {
    if (!(e.target as HTMLElement).classList.contains('gallery-card')) return;
    const grid = e.currentTarget;
    const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? (list ? 1 : cols) : e.key === 'ArrowUp' ? (list ? -1 : -cols) : e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0;
    if (!step) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' && focus < (list ? 1 : cols)) { searchRef.current?.focus(); return; }
    const next = step === Infinity ? n - 1 : step === -Infinity ? 0 : Math.max(0, Math.min(n - 1, focus + step));
    setFocus(next);
    window.requestAnimationFrame(() => grid.querySelectorAll<HTMLElement>('.gallery-card')[next]?.focus());
  };

  // ---------------------------------------------------------------- parts

  const tags = (c: AddCard, key?: string) => {
    const paper = paperWord(c, key);
    return paper ? <span className="add-tags"><span className="add-tag">{paper}</span></span> : null;
  };

  /** A card (or a kind, on its card's page). */
  const card = ({ c, kind, i, usual }: { c: AddCard; kind?: AddKind; i: number; usual?: boolean }) => {
    const key = kind?.key ?? usualKey(c);
    const kinds = liveKinds(c, has);
    const name = kind ? kind.name : c.name;
    const line = kind ? kind.line : c.line;
    const no = blocked?.(key) ?? null;
    const ways = no ? undefined : (kind ?? c).ways;
    const starred = favs.includes(key);
    const lineId = `${id}-l-${key}`;
    const stop = i === focus ? 0 : -1;
    const label = kind ? addLabel(`${c.name} · ${name.charAt(0).toLowerCase() + name.slice(1)}`) : addLabel(c.name);
    return (
      <div className={'gallery-cell' + (no ? ' no' : '') + (kinds.length > 1 && !kind ? ' has-kinds' : '')} data-key={key} onMouseEnter={() => setPeek(key)}>
        <button type="button" className="gallery-card" tabIndex={stop} aria-label={label} aria-describedby={ways ? `${lineId}w ${lineId}` : lineId} aria-disabled={no ? true : undefined}
          onFocus={() => { setFocus(i); setPeek(key); }} onClick={() => (no ? undefined : add(key))}>
          <span className="gallery-pic" data-preview={key} aria-hidden="true">{addPicture(key)}</span>
          {list && <span className="add-row-ic" aria-hidden="true"><UiIcon name={groupOf(c.group)?.icon ?? 'plus'} size={16} /></span>}
          <span className="gallery-title">{name}{usual && <span className="add-usual">Usual</span>}</span>
          {ways && <span id={lineId + 'w'}><PlayWays ways={ways} /></span>}
          <span className="gallery-about" id={lineId}>{no ? no : <>{!kind && tags(c)}{kind && kind.paper && <span className="add-tags"><span className="add-tag">{kind.paper}</span></span>}{line}</>}</span>
          {list && <span className="add-row-sp">{screenAndPaper(c, key)}</span>}
        </button>
        {!kind && kinds.length > 1 && (
          <button type="button" className="add-kinds-pill" tabIndex={stop} aria-label={`${c.name}: choose from ${kinds.length} kinds`} onFocus={() => setFocus(i)} onClick={() => setView({ at: 'kinds', card: c.id, back: view.at === 'group' ? view.id : 'start' })}>
            {kinds.length} kinds <Chevron side size={11} />
          </button>
        )}
        <button type="button" className={'gallery-star' + (starred ? ' on' : '')} tabIndex={stop} aria-pressed={starred} aria-label={`${label} to favourites`.replace(/^Add /, 'Add ')} data-tip={starred ? 'In your favourites' : 'Add to favourites'} onFocus={() => setFocus(i)} onClick={() => toggleFav(key)}>
          <Star on={starred} />
        </button>
      </div>
    );
  };
  const grid = (items: { c: AddCard; kind?: AddKind; usual?: boolean }[], label: string) => (
    <div className={'add-grid' + (list ? ' is-list' : '')} role="group" aria-label={label} onKeyDown={(e) => onGridKey(e, items.length)}>
      {items.map((it, i) => <Fragment key={it.kind?.key ?? it.c.id}>{card({ c: it.c, kind: it.kind, usual: it.usual, i })}</Fragment>)}
    </div>
  );
  /** One of the teacher's own games: its picture as it will look here, its name, how much is in it and which game it is. */
  const ownCard = (d: SharedDoc, i: number) => {
    const no = blocked?.('mini-' + d.mini!.game) ?? null, lineId = `${id}-o-${d.id}`;
    return (
      <div className={'gallery-cell' + (no ? ' no' : '')} data-own={d.id}>
        <button type="button" className="gallery-card" tabIndex={i === focus ? 0 : -1} aria-label={addLabel(d.title)} aria-describedby={lineId} aria-disabled={no || copying ? true : undefined} onFocus={() => setFocus(i)} onClick={() => void addOwn(d.id)}>
          <span className="gallery-pic" aria-hidden="true"><OwnWorld game={d.mini!} /></span>
          {list && <span className="add-row-ic" aria-hidden="true"><UiIcon name="minigames" size={16} /></span>}
          <span className="gallery-title">{d.title}</span>
          <span className="gallery-about" id={lineId}>{no ?? (copying === d.id ? 'Adding…' : <><span className="add-tags"><span className="add-tag">{readyIn(d.mini!)}</span></span>{miniName(d.mini!.game)}</>)}</span>
        </button>
      </div>
    );
  };
  const ownBody = () => files.failed ? (
    <div className="add-none"><p role="alert">We couldn’t open your minigames. Check your connection and try again.</p><button type="button" className="btn small-btn" onClick={files.retry}>Try again</button></div>
  ) : games.length ? (
    <div className={'add-grid' + (list ? ' is-list' : '')} role="group" aria-label="Your minigames" onKeyDown={(e) => onGridKey(e, games.length)}>{games.map((d, i) => <Fragment key={d.id}>{ownCard(d, i)}</Fragment>)}</div>
  ) : files.mine === null || files.withMe === null ? <p className="hint" role="status">One moment…</p> : (
    <div className="add-none"><p><b>No minigames in My Files yet.</b> Make one in the Minigames app and it will appear here, ready to add to any lesson.</p></div>
  );
  const pill = (key: string, star?: boolean) => {
    const c = cardOfKey(key);
    if (!c) return null;
    return (
      <button type="button" key={key} className="add-pill" onClick={() => add(key)} disabled={!!blocked?.(key)} data-tip={blocked?.(key) ?? undefined}>
        {star && <Star on />}{addName(key, c.name)}
      </button>
    );
  };

  // ---------------------------------------------------------------- what the right side shows

  const atGames = canOwn && view.at === 'group' && view.id === 'minigames', fromFiles = atGames && mineOn;
  const switches = (
    <span className="add-switches">
      {atGames && <span className="seg add-seg add-from" role="group" aria-label="Which minigames">
        <button type="button" aria-pressed={!mineOn} className={!mineOn ? 'on' : ''} onClick={() => { setMineOn(false); setFocus(0); }}>New</button>
        <button type="button" aria-pressed={mineOn} className={mineOn ? 'on' : ''} onClick={() => { setMineOn(true); setFocus(0); }}>From My Files</button>
      </span>}
      <span className="seg add-seg" role="group" aria-label="Show as">
        <button type="button" aria-pressed={!list} className={!list ? 'on' : ''} onClick={() => setList(false)}>Pictures</button>
        <button type="button" aria-pressed={list} className={list ? 'on' : ''} onClick={() => setList(true)}>List</button>
      </span>
      {!fromFiles && <button type="button" className={'add-eye' + (learner ? ' on' : '')} aria-pressed={learner} onClick={() => setLearner((v) => !v)} data-tip={tr('See it as learners do')}><Eye /> {tr('As a learner')}</button>}
    </span>
  );

  let body: ReactNode;
  let peekKeys: string[] = [];
  if (found) {
    const count = hits.length;
    peekKeys = hits.filter((h) => h.type === 'card').map((h) => (h as { key: string }).key);
    body = (
      <section className="add-search-results" aria-label="Matches">
        {copyError && <p className="add-error" role="alert">{copyError}</p>}
        {count > 0 ? (
          <>
            {found.nearest && <p className="add-dym">No items match all your words. The closest are below.</p>}
            {found.didYouMean && <p className="add-dym">Did you mean <button type="button" className="add-chip" onClick={() => setQ(found.didYouMean!)}>{found.didYouMean}</button>?</p>}
            <ul className="add-results" role="listbox" aria-label="Matches" id={id + '-results'}>
              {hits.map((h, i) => {
                const name = hitName(h);
                const key = h.type === 'goto' ? 'goto-' + h.goto.id : h.key;
                const file = h.type === 'own' ? games.find((d) => d.id === h.own.id) : undefined;
                const no = h.type === 'card' ? blocked?.(h.key) ?? null : file ? blocked?.('mini-' + file.mini!.game) ?? null : null;
                return (
                  <li key={key + i} role="option" id={`${id}-r-${i}`} aria-selected={i === active} className={'add-result' + (i === active ? ' on' : '') + (no ? ' no' : '') + (h.type === 'goto' ? ' is-goto' : '')}
                    aria-label={h.type === 'goto' ? `Go to ${h.goto.name}` : addLabel(name)}
                    onMouseEnter={() => { setActive(i); if (h.type === 'card') setPeek(h.key); }} onMouseDown={(e) => e.preventDefault()} onClick={() => runHit(h)}>
                    <span className="add-row-ic" aria-hidden="true">{h.type === 'goto' ? <Arrow /> : <UiIcon name={groupOf(h.group)?.icon ?? 'plus'} size={16} />}</span>
                    <span className="add-result-text">
                      <b>{h.type === 'goto' && <span className="add-goto">Go to </span>}<Marked text={name} words={found.words} /></b>
                      <small>{no ?? (h.type === 'own' ? file && (copying === file.id ? 'Adding…' : `${miniName(file.mini!.game)} · ${readyIn(file.mini!)}`) : h.type === 'card' && h.also ? <>Also called <Marked text={h.also} words={found.words} /></> : h.type === 'goto' ? h.goto.line : h.kind ? h.kind.line : h.card.line)}</small>
                    </span>
                    <span className="add-result-group">{h.type === 'goto' ? 'Elsewhere' : h.type === 'own' ? 'From My Files' : groupOf(h.group)?.name}</span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="add-none">
            <p><b>No matches for “{q.trim()}”.</b> Try a shorter word, such as “gap”, “picture” or “speak”, or choose a group {onPhone() ? 'above' : 'on the left'}.</p>
            {found.notHere.slice(0, 2).map((c) => <p key={c.id} className="hint">{notHereLine(c)}</p>)}
            <p className="add-try-row">{['gap', 'picture', 'speak'].map((w) => <button key={w} type="button" className="add-chip" onClick={() => { setQ(w); searchRef.current?.focus(); }}>{w}</button>)}</p>
            <button type="button" className="btn small-btn" onClick={() => { setQ(''); setNarrow(null); searchRef.current?.focus(); }}>Clear the search</button>
          </div>
        )}
      </section>
    );
  } else if (view.at === 'kinds') {
    const c = ADD_CARDS.find((x) => x.id === view.card)!;
    const kinds = liveKinds(c, has);
    const backName = view.back === 'start' ? 'Start here' : groupOf(view.back)?.name ?? 'Back';
    peekKeys = kinds.map((k) => k.key);
    body = (
      <section className="add-sec" aria-label={c.name}>
        <button type="button" className="add-back" onClick={() => setView(view.back === 'start' ? { at: 'start' } : { at: 'group', id: view.back })}><Chevron side size={12} className="add-back-chev" /> {backName}</button>
        <header className="add-gh"><span><h3>{c.name}</h3><p>Choose a kind.</p></span>{switches}</header>
        {grid(kinds.map((k, i) => ({ c, kind: k, usual: i === 0 })), c.name)}
      </section>
    );
  } else if (view.at === 'group') {
    const g = groupOf(view.id)!;
    const items = cards.filter((c) => c.group === view.id);
    peekKeys = fromFiles ? [] : items.map(usualKey);
    const see = g.seeGroup && groups.some((x) => x.id === g.seeGroup) ? g.seeGroup : '';
    body = (
      <section className="add-sec" aria-labelledby={id + '-gh'}>
        <header className="add-gh"><span><h3 id={id + '-gh'}>{g.name}</h3><p>{fromFiles ? 'Games you made. A copy goes into this lesson.' : g.line}</p></span>{switches}</header>
        {fromFiles && copyError && <p className="add-error" role="alert">{copyError}</p>}
        {fromFiles ? ownBody() : grid(items.map((c) => ({ c })), g.name)}
        {g.see && see && !fromFiles && <p className="add-see"><button type="button" className="link-btn" onClick={() => setView({ at: 'group', id: see as AddGroupId })}>{g.see}</button></p>}
      </section>
    );
  } else {
    const every = everyday(host).filter((c) => cards.includes(c));
    const favKeys = favs.filter((k) => keys.has(k) && cardOfKey(k));
    const sugg = suggest?.keys.filter((k) => keys.has(k)).slice(0, 4) ?? [];
    peekKeys = every.map(usualKey);
    body = (
      <section className="add-sec add-start" aria-label="Start here">
        <p className="add-try-row"><span className="add-try">Try</span>{TRY_WORDS[host].map((w) => <button key={w} type="button" className="add-chip" onClick={() => { setQ(w); searchRef.current?.focus(); }}>{w}</button>)}</p>
        {/* Its place is kept from the start, so the first star doesn't push the cards down under the pointer. */}
        <div className="add-shelf"><h3>Your favourites</h3><div className="add-pills">{favKeys.length ? favKeys.map((k) => pill(k, true)) : <p className="hint add-star-hint">Star what you use most. {onPhone() ? 'It stays here.' : 'It stays here, and comes first when you type /.'}</p>}</div></div>
        {recent.length > 0 && <div className="add-shelf"><h3>Recently used</h3><div className="add-pills">{recent.map((k) => pill(k))}</div></div>}
        {sugg.length > 0 && <div className="add-shelf"><h3>Suggested here <small>{suggest!.why}</small></h3><div className="add-pills">{sugg.map((k) => pill(k))}</div></div>}
        <header className="add-gh"><span><h3>Everyday</h3><p>{host === 'document' ? 'What most documents need.' : host === 'message' ? 'The items you add most often.' : 'What most lessons need.'}</p></span>{switches}</header>
        {grid(every.map((c) => ({ c })), 'Everyday')}
      </section>
    );
  }

  // As a learner: the card under the pointer or the focus.
  const shownKey = peek && peekKeys.includes(peek) ? peek : found ? (hits[active]?.type === 'card' ? (hits[active] as { key: string }).key : hits[active]?.type === 'own' ? undefined : peekKeys[0]) : peekKeys[focus] ?? peekKeys[0];
  const pc = shownKey ? cardOfKey(shownKey) : undefined;
  const pk = shownKey ? kindOfKey(shownKey) : undefined;
  const pkinds = pc ? liveKinds(pc, has) : [];
  const learnerCol = learner && pc && shownKey ? (
    <aside className="add-learner" aria-label={tr('As a learner')}>
      <span className="seg add-seg" role="group" aria-label="Show">
        <button type="button" aria-pressed={!paperPeek} className={!paperPeek ? 'on' : ''} onClick={() => setPaperPeek(false)}>Screen</button>
        <button type="button" aria-pressed={paperPeek} className={paperPeek ? 'on' : ''} onClick={() => setPaperPeek(true)}>Paper</button>
      </span>
      <span className={'gallery-pic add-learner-pic' + (paperPeek ? ' is-paper' : '')} aria-hidden="true">{addPicture(shownKey)}</span>
      <b className="add-learner-name">{addName(shownKey, pc.name)}</b>
      <p>{pkinds.length > 1 && pk && pkinds[0].key !== shownKey ? pk.line : pc.line}</p>
      <dl>
        <dt>On screen</dt><dd>{paperWord(pc, shownKey) === 'Paper only' ? 'Not on screen.' : 'As in the picture.'}</dd>
        <dt>On paper</dt><dd>{paperWord(pc, shownKey) === 'Screen only' ? 'Doesn’t print.' : pk?.onPaper ?? pc.onPaper}</dd>
        {pc.words.length > 0 && <><dt>Also called</dt><dd>{[...pc.old, ...pc.words].slice(0, 3).join(', ')}</dd></>}
        {pkinds.length > 1 && <><dt>Kinds</dt><dd>{pkinds.map((k) => k.name).join(', ')}</dd></>}
      </dl>
      <button type="button" className="fb-add" onClick={() => add(shownKey)} disabled={!!blocked?.(shownKey)}>{addLabel(addName(shownKey, pc.name))}</button>
    </aside>
  ) : null;

  // ---------------------------------------------------------------- the rail and the search bar

  const counts = new Map<AddGroupId, number>();
  if (found) for (const h of found.hits) counts.set(h.group, (counts.get(h.group) ?? 0) + 1);
  const rail = [
    { k: 'start', label: 'Start here', icon: 'star', about: found ? (found.hits.length ? 'All matches' : 'No matches') : 'Everyday items and your favourites' },
    ...groups.map((g) => ({ k: g.id, label: g.name, icon: g.icon, sep: g.id === 'teacher', about: found ? (counts.get(g.id) ? `${counts.get(g.id)} ${counts.get(g.id) === 1 ? 'match' : 'matches'}` : 'No matches') : g.rail })),
  ];
  const railValue = found ? narrow ?? 'start' : view.at === 'group' ? view.id : view.at === 'kinds' ? ADD_CARDS.find((c) => c.id === view.card)?.group ?? 'start' : 'start';
  const onRail = (k: string) => {
    if (found) { setNarrow(k === 'start' ? null : (k as AddGroupId)); return; }
    setView(k === 'start' ? { at: 'start' } : { at: 'group', id: k as AddGroupId });
  };
  const n = found?.hits.length ?? 0;
  const best = hits[active];
  const status = copying ? 'Adding…' : !found ? '' : !hits.length ? `No matches for “${q.trim()}”.` : `${hits.length} ${hits.length === 1 ? 'match' : 'matches'} for “${q.trim()}”.${onPhone() ? '' : ` Enter ${best?.type === 'goto' ? 'goes to' : 'adds'} ${best ? hitName(best) : ''}.`}`;
  const search = (
    <div className={'add-bar' + (q ? ' typing' : '')}>
      <label htmlFor={id + '-q'} className="sr">Search items to add</label>
      <span className="add-bar-mag"><Magnifier /></span>
      <input ref={searchRef} id={id + '-q'} type="search" enterKeyHint="search" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" data-autofocus
        placeholder="Search items to add" value={q} aria-describedby={id + '-qd'} aria-controls={found ? id + '-results' : undefined} aria-activedescendant={found && hits.length ? `${id}-r-${active}` : undefined}
        onChange={(e) => setQ(e.target.value.replace(/^\/+/, ''))} onKeyDown={onSearchKey} />
      <span id={id + '-qd'} className="sr">Type to search.{byTouch() ? '' : ' Press Enter to add the first result.'}</span>
      {!q && <kbd className="add-bar-key" aria-hidden="true">/</kbd>}
      {q && <span className="add-bar-count" aria-hidden="true">{n ? `${hits.length} ${hits.length === 1 ? 'match' : 'matches'}` : 'No matches'}</span>}
      {q && <button type="button" className="add-bar-clear" aria-label="Clear the search" onClick={() => { setQ(''); setNarrow(null); searchRef.current?.focus(); }}><Cross /></button>}
    </div>
  );

  return (
    <AddWindow
      title={title ?? ADD_TITLE[host]}
      kicker={null}
      sub={where}
      size="large"
      search={search}
      sources={rail}
      source={railValue}
      onSource={onRail}
      onClose={onClose}
      railLabel="Groups"
      railFoot={<p className="aw-hint">You can also type / in your text to add an item without opening this window.</p>}
      onKey={onKey}
      className={'add-things' + (learner && !fromFiles ? ' with-learner' : '') + (list ? ' as-list' : '')}
      status={status}
    >
      <div className="add-body" ref={bodyRef}>
        <div className="add-main">{body}</div>
        {learnerCol}
      </div>
    </AddWindow>
  );
}
