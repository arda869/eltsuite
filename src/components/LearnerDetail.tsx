import { MARKING_AGAIN } from '../lib/markingAgain';
import { useSaidWork } from '../lib/useSaidWork';
import { said } from '../lib/said';
import { nearDay } from '../lib/days';
import { tell } from '../lib/ask';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ClassDoc, Item } from '../lib/classes';
import { useAuth } from '../lib/auth';
import { canEdit, keepsClass } from '../lib/coteach';
import type { Learner } from '../lib/learners';
import { isOnline, usePresence } from '../lib/presence';
import { averageOf, FIRST_COUNTS, fromPieces, isIn, itemResult, scoreSays, timeInClass, triesSay, statusText, useAttendance, useMyAnswers } from '../lib/reports';
import { useMistakes } from '../lib/mistakes';
import { useLearnerAvatars } from '../lib/avatars';
import { ago, useLearnerTimeline, type Activity } from '../lib/activity';
import { openAsLearner } from '../lib/proxy';
import { Avatar } from './avatars';
import { UiIcon } from './UiIcon';
import { ReportDownload } from './ReportDownload';
import type { Report } from '../lib/reportFiles';
import { GROUP_ONE, groupOf, isWork } from '../lib/itemKind';
import { hasReports, modeOfItem } from '../lib/lessonMode';
import { LearnerPortfolioPage } from './Portfolio';
import { theme } from '../lib/themes';
import { PhoneSheet, SheetRow } from './phone/PhoneSheet';
import { ReportSheet } from './ReportDownload';
import { LearnerSupport } from './LearnerSupport';
import { PhoneLearner, useInside, type Inside } from './PhoneClass';

// Everything one learner has done: whether they are here now, how they are doing, and a
// timeline of their work, live lessons, discussion posts and files.

const KIND: Record<Activity['kind'], { icon: string; label: string }> = {
  submit: { icon: 'check', label: 'Work' },
  check: { icon: 'answers', label: 'Work' },
  work: { icon: 'edit', label: 'Work' },
  live: { icon: 'present', label: 'Live' },
  post: { icon: 'discuss', label: 'Discussion' },
  reply: { icon: 'discuss', label: 'Discussion' },
  file: { icon: 'upload', label: 'Files' },
};
const FILTERS = ['All', 'Work', 'Live', 'Discussion', 'Files'];
const dayOf = (at: number) => {
  return nearDay(at) || said(at, { weekday: 'long', day: 'numeric', month: 'long' });
};
const clock = (at: number) => said(at, { hour: 'numeric', minute: '2-digit' });

export function LearnerDetail({ c, learner, items, pin, movedTo, portfolio = false, onPortfolio, onBack, from = '', onInside, work, onMessage }: { /** On a phone (LearnersTab): the tab they were opened from, what the bar says and a lesson's answers. */ from?: string; onInside?: (x: Inside | null) => void; work?: (item: Item) => (() => void) | undefined; /** Writes to the learner. */ onMessage?: () => void; c: ClassDoc; learner: Learner; items: Item[]; pin?: string; /** The class they were moved to: this page is their work from before. */ movedTo?: string; portfolio?: boolean; onPortfolio?: (on: boolean) => void; onBack: () => void }) {
  const uid = learner.authUid;
  const { user } = useAuth();
  const presence = usePresence(c.id).find((p) => p.id === uid);
  const online = presence ? isOnline(presence) : false;
  const answers = useMyAnswers(c.id, uid, true);
  const attendance = useAttendance(c.id).filter((a) => a.uid === uid);
  const mistakes = useMistakes(c.id, undefined, true).filter((m) => m.learnerUid === uid && !m.done);
  const { byLearner } = useLearnerAvatars(c.id);
  const { list: timeline, missing, again } = useLearnerTimeline(c.id, uid, learner.id, items);
  const [filter, setFilter] = useState('All');
  const first = learner.displayName.split(' ')[0];

  const said = useSaidWork(c.id, items, answers, canEdit(c, user?.uid));
  const sortedItems = useMemo(() => [...said].sort((a, b) => a.order - b.order), [said]);
  // A lesson with printouts has nothing to report, unless it was taught on screen before.
  const results = sortedItems.filter(isWork).map((i) => ({ i, r: itemResult(i, answers.filter((a) => a.itemId === i.id), learner.id) })).filter(({ i, r }) => hasReports(modeOfItem(i)) || r.tasksDone > 0);
  const { pct: avg, n: scored, marking } = averageOf(results.map((x) => x.r));
  const redone = results.some((x) => x.r.first);
  const handedIn = results.filter((x) => x.r.status === 'submitted' || x.r.status === 'marked').length;
  const practice = results.filter((x) => x.i.type !== 'lesson'), assigned = practice.length, practised = practice.filter((x) => isIn(x.r.status)).length;
  const { minutes } = timeInClass(attendance, uid);
  const posts = (timeline ?? []).filter((a) => a.kind === 'post' || a.kind === 'reply').length;
  const lastAt = Math.max(presence?.at?.toMillis?.() ?? 0, timeline?.[0]?.at ?? 0);
  const nowItem = items.find((i) => i.id === presence?.itemId);

  const shown = (timeline ?? []).filter((a) => filter === 'All' || KIND[a.kind].label === filter);
  const days: [string, Activity[]][] = [];
  for (const a of shown) {
    const d = dayOf(a.at);
    if (days[days.length - 1]?.[0] !== d) days.push([d, []]);
    days[days.length - 1][1].push(a);
  }

  const report = (): Report => ({
    title: learner.displayName,
    context: `${c.name} · learner report`,
    summary: [
      ['average', avg === null ? '–' : `${avg}%`],
      ['handed in', `${handedIn}`],
      ['minutes in lessons', String(minutes)],
      [mistakes.length === 1 ? 'mistake to practise again' : 'mistakes to practise again', String(mistakes.length)],
    ],
    columns: ['Item', 'Type', 'Status', 'Score', 'Percent'],
    rows: results.map(({ i, r }) => [i.title, GROUP_ONE[groupOf(i)], statusText(r, i) + (r.late ? ', late' : ''), scoreSays(r), r.pct === null ? '' : `${r.pct}%`]),
    ...(redone ? { note: FIRST_COUNTS } : {}),
    sheets: [
      {
        title: 'Activity',
        context: `${c.name} · ${learner.displayName}`,
        columns: ['Date', 'Time', 'What', 'Where', 'Score'],
        rows: (timeline ?? []).map((a) => [new Date(a.at).toLocaleDateString('en-GB'), clock(a.at), a.title, a.where ?? '', a.pct == null ? '' : `${a.pct}%`]),
      },
    ],
  });

  const [sheet, setSheet] = useState<'' | 'more' | 'report' | 'support'>('');
  useInside(onInside, !onInside ? null : portfolio ? { title: 'Portfolio', under: learner.displayName, close: () => onPortfolio?.(false) } : { title: learner.displayName, under: from, close: onBack, more: () => setSheet('more') });
  const lost = missing.length > 0 && (
    <span role="alert" className="ld-lost">
      We couldn’t load {first}’s {missing.length > 1 ? missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1] : missing[0]}.
      <button type="button" className="btn small-btn" onClick={again}>Try again</button>
    </span>
  );
  const asThem = () => openAsLearner({ classId: c.id, classCode: c.classCode, learnerId: learner.id, name: learner.displayName, pin: pin ?? '' }) || void tell('Your browser blocked the new tab. Allow pop-ups for this site.');
  if (onInside) {
    if (portfolio) return <LearnerPortfolioPage c={c} learner={learner} items={items} />;
    const mayAct = movedTo === undefined, close = () => setSheet('');
    return <>
      <PhoneLearner classId={c.id} note={redone ? FIRST_COUNTS : ''} activity={timeline} lost={lost} empty={`${first} hasn’t done anything here yet.`}
        filters={FILTERS} kindOf={(a) => KIND[a.kind].label} now={movedTo !== undefined ? `Moved to ${movedTo}. This is their work in ${c.name}.` : online ? <><span className="online-dot" aria-hidden="true" /> Online now{nowItem ? ` · in ${nowItem.title}` : ''}</> : lastAt ? `Last active ${ago(lastAt)}` : 'Hasn’t signed in yet'}
        stats={[[marking ? '…' : avg === null ? '–' : `${avg}%`, marking ? 'average, marking again' : avg === null ? 'average' : `average ${fromPieces(scored)}`], [assigned ? `${practised} of ${assigned}` : '–', 'self-practice done'], [String(mistakes.length), mistakes.length === 1 ? 'mistake to practise' : 'mistakes to practise'], [String(attendance.length), attendance.length === 1 ? 'lesson attended' : 'lessons attended'], [String(minutes), 'minutes in lessons'], [!timeline ? '…' : missing.includes('discussion posts') ? '–' : String(posts), posts === 1 ? 'discussion post' : 'discussion posts']]}
        work={results.map(({ i, r }) => ({ id: i.id, title: i.title, type: GROUP_ONE[groupOf(i)], marking: r.marking, pct: r.pct, toMark: r.toMark, started: r.status !== 'not-started', status: statusText(r, i), to: `/class/${c.id}/lesson/${i.id}`, onOpen: work?.(i),
          tasks: (r.status === 'not-started' ? 'Not started' : `${r.tasksDone} of ${r.tasksTotal} ${r.tasksTotal === 1 ? 'task' : 'tasks'}`) + (r.first && !r.marking ? ` · ${triesSay(r)}` : '') + (r.again ? ' · opened again' : '') + (r.late ? ' · late' : '') }))} />
      {sheet === 'more' && <PhoneSheet title={learner.displayName} onClose={close}>
        <SheetRow icon="download" label="Download the report" hint="A page to share or print" disabled={!timeline || marking} onClick={() => setSheet('report')} />
        {mayAct && keepsClass(c, user?.uid) && <SheetRow icon="eye" label="As a learner" hint={pin ? `See the class as ${first} does` : `Only ${first} knows the PIN`} disabled={!pin} onClick={() => { close(); asThem(); }} />}
        {mayAct && canEdit(c, user?.uid) && <SheetRow icon="settings" label="Support" hint={`What helps ${first} read, listen and play`} onClick={() => setSheet('support')} />}
        <SheetRow icon="folder" label="Portfolio" hint={`The work ${first} has kept`} onClick={() => { close(); onPortfolio?.(true); }} />
        {onMessage && <SheetRow icon="message" label="Message" onClick={() => { close(); onMessage(); }} />}
      </PhoneSheet>}
      {sheet === 'support' && <LearnerSupport c={c} learner={learner} phone back={() => setSheet('more')} onClose={close} />}
      {sheet === 'report' && <ReportSheet make={report} accent={theme(c.themeColor).accent} onClose={close} />}
    </>;
  }

  return (
    <div className="ld">
      <button type="button" className="btn link ld-back" onClick={onBack}>
        <UiIcon name="prev" size={14} /> All learners
      </button>
      <header className="ld-head">
        <span className="ld-face">
          <Avatar k={byLearner[learner.id] ?? presence?.avatar} name={learner.displayName} size={64} />
          {online && <i className="ld-online" aria-label="Online now" />}
        </span>
        <span className="ld-who">
          <h2>{learner.displayName}</h2>
          {movedTo !== undefined ? <span className="hint">Moved to {movedTo}. This is their work in {c.name}.</span> : online ? (
            <span className="ld-now">
              <span className="online-dot" aria-hidden="true" />
              <b>Online now</b>
              {nowItem && (
                <>
                  {' · in '}
                  <Link to={`/class/${c.id}/lesson/${nowItem.id}`}>{nowItem.title}</Link>
                </>
              )}
            </span>
          ) : (
            <span className="hint">{lastAt ? `Last active ${ago(lastAt)}` : 'Hasn’t signed in yet'}</span>
          )}
        </span>
        <span className="ld-acts">
          {onMessage && <button type="button" className="btn small-btn" onClick={onMessage}><UiIcon name="message" size={16} /> Message</button>}
          <ReportDownload make={report} marking={marking} disabled={!timeline} label="Report" small />
          {movedTo === undefined && canEdit(c, user?.uid) && <button type="button" className="btn small-btn" title={`What helps ${first} read, listen and play`} onClick={() => setSheet('support')}>Support</button>}
          {movedTo === undefined && keepsClass(c, user?.uid) && <button type="button" className="btn small-btn" disabled={!pin} onClick={asThem}>
            As {first}
          </button>}
        </span>
      </header>
      {sheet === 'support' && <LearnerSupport c={c} learner={learner} onClose={() => setSheet('')} />}

      <div className="tabs ld-tabs" role="tablist" aria-label={learner.displayName}>
        {([['Activity', false], ['Portfolio', true]] as const).map(([label, on]) => (
          <button key={label} type="button" role="tab" aria-selected={portfolio === on} className={portfolio === on ? 'on' : ''} onClick={() => onPortfolio?.(on)}>{label}</button>
        ))}
      </div>

      {portfolio ? <LearnerPortfolioPage c={c} learner={learner} items={items} /> : <>
      <div className="ld-stats">
        <span>
          <b>{marking ? '…' : avg === null ? '–' : `${avg}%`}</b>
          <span>average score{marking ? ', marking again' : avg !== null && ` ${fromPieces(scored)}`}</span>
        </span>
        <span>
          <b>
            {practised}
            {assigned ? <small> of {assigned}</small> : null}
          </b>
          <span>self-practice done</span>
        </span>
        <span>
          <b>{attendance.length}</b>
          <span>{attendance.length === 1 ? 'lesson' : 'lessons'} attended · {minutes} min</span>
        </span>
        <span>
          <b>{mistakes.length}</b>
          <span>{mistakes.length === 1 ? 'mistake' : 'mistakes'} to practise again</span>
        </span>
        <span>
          <b>{!timeline ? '…' : missing.includes('discussion posts') ? '–' : posts}</b>
          <span>{posts === 1 ? 'discussion post' : 'discussion posts'}</span>
        </span>
      </div>

      <div className="ld-body">
        <section className="ld-progress" aria-label="Progress">
          <span className="eyebrow">Lessons and self-practice</span>
          {results.length === 0 && <span className="hint">Nothing in this class yet.</span>}
          {results.map(({ i, r }) => (
            <Link key={i.id} to={`/class/${c.id}/lesson/${i.id}`} className="ld-item">
              <span className="ld-item-top">
                <span className="rp-type">{GROUP_ONE[groupOf(i)]}</span>
                <span className="ld-item-t">{i.title}</span>
                <span className="ld-item-pct">{r.pct === null ? statusText(r, i) : r.marking ? MARKING_AGAIN : `${r.pct}%`}</span>
              </span>
              <span className="ld-bar" aria-hidden="true">
                <i style={{ width: `${r.tasksTotal ? Math.round((r.tasksDone / r.tasksTotal) * 100) : 0}%` }} />
              </span>
              <span className="hint">
                {r.tasksDone} of {r.tasksTotal} {(i.taskCount ?? 0) > r.tasksTotal ? 'tasks with answers' : 'tasks'}{r.first && !r.marking && ` · ${triesSay(r)}`}{r.late ? ' · late' : ''}
              </span>
            </Link>
          ))}
          {redone && <span className="hint">{FIRST_COUNTS}</span>}
        </section>

        <section className="ld-time" aria-label="Activity">
          <span className="ld-time-top">
            <span className="eyebrow">Activity</span>
            <span className="seg small-seg">
              {FILTERS.map((f) => (
                <button key={f} type="button" className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </span>
          </span>
          {lost}
          {timeline === null && <span className="hint">Gathering {first}’s activity…</span>}
          {timeline && !shown.length && !missing.length && <span className="hint">{filter === 'All' ? `${first} hasn’t done anything here yet.` : 'Nothing of this kind yet.'}</span>}
          {days.map(([d, list]) => (
            <div key={d} className="ld-day">
              <span className="ld-day-h">{d}</span>
              {list.map((a, k) => (
                <span key={k} className={'ld-ev k-' + a.kind}>
                  <span className="ld-ev-ic">
                    <UiIcon name={KIND[a.kind].icon} size={14} />
                  </span>
                  <span className="ld-ev-main">
                    <span>
                      <b>{a.title}</b> {a.where && <span className="ld-ev-where">{a.where}</span>}
                    </span>
                    {(a.pct != null || a.late) && (
                      <span className="ld-ev-tags">
                        {a.pct != null && <span className="ld-pct">{a.pct}%</span>}
                        {a.pct === 100 && <span className="ld-tag">Full marks</span>}
                        {a.late && <span className="ld-tag">Late</span>}
                      </span>
                    )}
                  </span>
                  <span className="ld-ev-at">{clock(a.at)}</span>
                </span>
              ))}
            </div>
          ))}
        </section>
      </div>
      </>}
    </div>
  );
}
