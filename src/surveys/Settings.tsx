import { useEffect, useState, type KeyboardEvent } from 'react';
import { brokenRules, isScoredType, optionsOf, questionsOf, testsOf, type SurveyCond, type SurveyForm, type SurveyLayout, type SurveyQ, type SurveyRule, type SurveyType } from '../../functions/surveys/model.js';
import { PCheck, PField, PHint, PRow, PRows, PSection, PSeg, PSelect } from '../editor/ElementPanel';
import { PointsInput, ScoreRanges, StepPoints } from '../editor/SurveyScoring';
import { THEMES } from '../lib/themes';
import { surveyColour } from './colour';
import { answersOf, before, changeKind, KINDS, LAYOUT_NAMES, mapQuestion, mapSection, nameOf, newRule, sectionName, testWord } from './making';
import type { Sel } from './Canvas';
import { KIND_GROUPS } from './AddQuestion';
import { KindArt } from './KindArt';
import { LanguageSettings, type LangTools } from './Languages';
import { LookPicker, type PreviewAbout } from './LookPicker';

// The right of a survey's page: the settings of the question or section that is chosen, and of the survey itself. Everything
// people read is written on the page; here is only how it behaves.

type P = { survey: SurveyForm; change: (s: SurveyForm) => void };

/** “When question 2 is Yes”: rows of a rule, and whether all or any of them must be true. */
function Rules({ survey, cond, from, onChange, words }: { survey: SurveyForm; cond: SurveyCond; /** The questions it can ask about. */ from: SurveyQ[]; onChange: (c: SurveyCond | null) => void; words: string }) {
  const set = (i: number, r: SurveyRule) => onChange({ ...cond, rules: cond.rules.map((x, k) => (k === i ? r : x)) });
  return (
    <div className="svs-rules" role="group" aria-label={words}>
      {cond.rules.map((r, i) => {
        const q = questionsOf(survey).find((x) => x.id === r.q), can = from.some((x) => x.id === r.q), list = q ? answersOf(q) : [];
        return (
          <div key={i} className="svs-rule">
            <PSelect label={i ? (cond.any ? 'or when' : 'and when') : words} aria={`Rule ${i + 1}: question`} value={r.q} options={[...(can ? [] : [[r.q, `${nameOf(survey, r.q)} (comes later)`] as const]), ...from.map((x) => [x.id, nameOf(survey, x.id)] as const)]}
              set={(id) => { const x = from.find((y) => y.id === id); if (x) set(i, newRule([x])!); }} />
            {q && <div className="svs-two">
              <PSelect label="" aria={`Rule ${i + 1}: how`} value={r.is} options={testsOf(q).map((t) => [t, testWord(q, t)] as const)} set={(is) => set(i, is === 'any' || is === 'none' ? { q: r.q, is } : { q: r.q, is, a: is === 'over' || is === 'under' ? (typeof r.a === 'number' && (r.is === 'over' || r.is === 'under') ? r.a : 3) : typeof r.a === 'number' && (r.is === 'is' || r.is === 'not') ? r.a : 0 })} />
              {(r.is === 'is' || r.is === 'not') && <PSelect label="" aria={`Rule ${i + 1}: answer`} value={String(r.a)} options={list.map(([a, t]) => [String(a), t] as const)} set={(v) => set(i, { ...r, a: v === 'other' ? 'other' : Number(v) })} />}
              {(r.is === 'over' || r.is === 'under') && <input className="svs-num" type="number" aria-label={`Rule ${i + 1}: number`} value={typeof r.a === 'number' ? r.a : 0} onChange={(e) => { if (e.target.value !== '') set(i, { ...r, a: Number(e.target.value) }); }} />}
            </div>}
            <button type="button" className="btn small-btn svs-off" onClick={() => onChange(cond.rules.length > 1 ? { ...cond, rules: cond.rules.filter((_, k) => k !== i) } : null)}>Remove</button>
          </div>
        );
      })}
      {cond.rules.length > 1 && <PSeg label="Which must be true" value={cond.any ? 'any' : 'all'} options={[['all', 'All of them'], ['any', 'Any of them']]} set={(v) => onChange({ ...cond, any: v === 'any' })} />}
      {cond.rules.length < 8 && <button type="button" className="el-add" onClick={() => { const r = newRule(from); if (r) onChange({ ...cond, rules: [...cond.rules, r] }); }}>+ Add another rule</button>}
    </div>
  );
}

/** How people answer: the three groups, and in each the ways as pictures of themselves. */
function Kinds({ value, set, tone }: { value: SurveyType; set: (t: SurveyType) => void; tone: string }) {
  const now = KINDS.find((k) => k.k === value)!, [group, setGroup] = useState(now.group), list = KINDS.filter((k) => k.group === group);
  useEffect(() => setGroup(now.group), [now.group]);
  const move = (e: KeyboardEvent<HTMLElement>) => {
    const way = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0, all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')], i = all.indexOf(document.activeElement as HTMLElement);
    if (!way || i < 0) return;
    e.preventDefault();
    const next = (i + way + all.length) % all.length; set(list[next].k); all[next].focus();
  };
  return (
    <div className="svk" style={{ ['--svy' as string]: tone }}>
      <PSeg label="How people answer" value={group} options={KIND_GROUPS.map((g) => [g, g] as const)} set={setGroup} />
      <div className="svk-tiles" role="radiogroup" aria-label={`${group}: how people answer`} onKeyDown={move}>
        {list.map((k, i) => <button key={k.k} type="button" role="radio" aria-checked={value === k.k} tabIndex={value === k.k || (group !== now.group && !i) ? 0 : -1} onClick={() => { if (value !== k.k) set(k.k); }}><span className="ka-ground"><KindArt kind={k.k} /></span><span>{k.name}</span></button>)}
      </div>
      {group === now.group && <PHint>{now.about}.</PHint>}
    </div>
  );
}

function QuestionSettings({ survey, change, q }: P & { q: SurveyQ }) {
  const put = (patch: Partial<SurveyQ>) => change(mapQuestion(survey, q.id, (x) => ({ ...x, ...patch }))), earlier = before(survey, { q: q.id });
  const scored = !!survey.score && isScoredType(q.type) && !q.unscored, num = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined), list = q.type === 'single' || q.type === 'multi' || q.type === 'picture' || q.type === 'yesno';
  return (
    <>
      <PSection title="This question">
        <Kinds value={q.type} tone={surveyColour(survey.colour, survey.look)} set={(t) => change(mapQuestion(survey, q.id, (x) => changeKind(x, t)))} />
        <PCheck on={!!q.needed} set={(v) => put({ needed: v || undefined })}>People have to answer it</PCheck>
        {(q.type === 'single' || q.type === 'multi' || q.type === 'rank' || q.type === 'picture') && <PCheck on={!!q.mixed} set={(v) => put({ mixed: v || undefined })}>Mix the choices for each person</PCheck>}
        {q.type === 'scale' && <PSeg label="Numbers" value={String(q.max ?? 5)} options={[['5', '1 to 5'], ['10', '1 to 10']]} set={(v) => put({ max: Number(v) })} />}
        {q.type === 'number' && <><div className="svs-two"><PField label="Least" inputMode="numeric" value={q.least === undefined ? '' : String(q.least)} set={(v) => put({ least: num(v) })} /><PField label="Most" inputMode="numeric" value={q.most === undefined ? '' : String(q.most)} set={(v) => put({ most: num(v) })} /></div><PField label="What is counted" value={q.unit ?? ''} placeholder="hours" set={(v) => put({ unit: v || undefined })} /></>}
      </PSection>
      <PSection title="When it shows">
        {!earlier.length ? <PHint>This is the first question, so everyone sees it.</PHint>
          : q.showIf ? <Rules survey={survey} cond={q.showIf} from={earlier} words="Show this question when" onChange={(c) => put({ showIf: c ?? undefined })} />
          : <><PHint>Everyone sees it.</PHint><button type="button" className="btn small-btn svs-start" onClick={() => { const r = newRule(earlier); if (r) put({ showIf: { any: false, rules: [r] } }); }}>Show it only sometimes</button></>}
      </PSection>
      {survey.score && isScoredType(q.type) && (
        <PSection title="Points">
          <PCheck on={!q.unscored} set={(v) => put({ unscored: v ? undefined : true })}>Count this question</PCheck>
          {scored && (list ? <PRows>{(q.type === 'yesno' ? optionsOf(q) : q.options ?? []).map((o, i) => <PRow key={i} name="points"><span className="el-crit"><span>{o.trim() || `Choice ${i + 1}`}</span><span className="is-n"><PointsInput q={q} at={i} label={`Points for ${o.trim() || `choice ${i + 1}`}`} onChange={(points) => put({ points })} /></span></span></PRow>)}</PRows>
            : <StepPoints words={optionsOf(q)} q={q.type === 'nps' ? { ...q, type: 'scale', max: 11, points: q.points ?? optionsOf(q).map((_, i) => i) } : q} onChange={(points) => put({ points })} />)}
        </PSection>
      )}
    </>
  );
}

function SectionSettings({ survey, change, id }: P & { id: string }) {
  const i = survey.sections.findIndex((s) => s.id === id), s = survey.sections[i], from = before(survey, { section: id }), jumps = s.next ?? [];
  const places = [...survey.sections.slice(i + 1).map((x) => [x.id, sectionName(survey, x.id)] as const), ['end', 'The end'] as const];
  const set = (next: typeof jumps) => change(mapSection(survey, id, (x) => ({ ...x, next: next.length ? next : undefined })));
  return (
    <PSection title="After this section">
      <PHint>{jumps.length ? 'The first rule that is true decides where people go. Everyone else goes to the next section.' : i === survey.sections.length - 1 ? 'People come to the end.' : 'Everyone goes to the next section.'}</PHint>
      {jumps.map((j, k) => (
        <div key={k} className="svs-jump">
          <Rules survey={survey} cond={j.when} from={from} words="When" onChange={(c) => set(c ? jumps.map((x, n) => (n === k ? { ...x, when: c } : x)) : jumps.filter((_, n) => n !== k))} />
          <PSelect label="go to" aria="Go to" value={j.to} options={places.some(([p]) => p === j.to) ? places : [[j.to, 'Choose a later section'] as const, ...places]} set={(to) => set(jumps.map((x, n) => (n === k ? { ...x, to } : x)))} />
        </div>
      ))}
      {!!from.length && i < survey.sections.length - 1 && jumps.length < 8 && <button type="button" className="btn small-btn svs-start" onClick={() => { const r = newRule(from); if (r) set([...jumps, { when: { any: false, rules: [r] }, to: places[Math.min(1, places.length - 1)][0] }]); }}>Skip to another place</button>}
      {!from.length && <PHint>Write a question first. Then people’s answers can decide where they go.</PHint>}
    </PSection>
  );
}

export function SurveySettings({ survey, change, anonymous, locked, small, langs, look }: P & { langs: LangTools; /** To draw each look small. */ look: { survey: SurveyForm; about: PreviewAbout }; anonymous: boolean; /** Somebody has answered. */ locked: boolean; /** The smallest class it is sent to, when that is under five. */ small?: string }) {
  const problems = brokenRules(survey).length;
  return (
    <>
      <PSection title="How it looks">
        <LookPicker {...look} set={(l) => { if (l !== (survey.look ?? 'professional')) change({ ...survey, look: l, art: survey.art ?? 'hills' }); }} setArt={(art) => change({ ...survey, art })} />
        <div className="el-field"><span className="el-label" id="svs-colour">Colour</span>
          <span className="svs-colours" role="radiogroup" aria-labelledby="svs-colour">
            <button type="button" role="radio" aria-checked={!survey.colour} onClick={() => change({ ...survey, colour: undefined })} className="is-class">Class colour</button>
            {THEMES.filter((t) => t.key !== 'plum').map((t) => <button key={t.key} type="button" role="radio" aria-checked={survey.colour === t.key} aria-label={t.name} data-tip={t.name} style={{ ['--c' as string]: surveyColour(t.key, survey.look) }} onClick={() => change({ ...survey, colour: t.key })} />)}
          </span>
        </div>
      </PSection>
      <PSection title="Who sees the answers">
        {locked ? <PHint>{anonymous ? 'This survey is anonymous.' : 'This survey is with names.'} Somebody has answered, so this can’t change any more.</PHint> : (
          <>
            <PSeg label="Answers are" value={anonymous ? 'anon' : 'names'} options={[['names', 'With names'], ['anon', 'Anonymous']]} set={(v) => change({ ...survey, anonymous: v === 'anon' })} />
            <PHint>{anonymous ? 'You see the results when you close the survey, if five people or more have answered. You never see who wrote an answer, but you read what people write word for word. You can’t change this after the first answer.' : 'You see each person’s answers beside their name. People are told this before they start. You can’t change this after the first answer.'}</PHint>
            {small && <PHint>{small} has fewer than five learners, so it can only be asked with names.</PHint>}
          </>
        )}
      </PSection>
      <LanguageSettings survey={survey} change={change} anonymous={anonymous} tools={langs} />
      <PSection title="Questions on a page">
        <PSelect label="People see" value={survey.layout} options={(['one', 'section', 'all'] as SurveyLayout[]).map((k) => [k, LAYOUT_NAMES[k]] as const)} set={(layout) => change({ ...survey, layout })} />
      </PSection>
      <PSection title="Score">
        <PCheck on={!!survey.score} set={(v) => change({ ...survey, score: v ? { on: true, show: true, profiles: [] } : undefined })}>Add up a score and say what it means</PCheck>
        {survey.score && <><PCheck on={survey.score.show} set={(show) => change({ ...survey, score: { ...survey.score!, show } })}>Show people their score at the end</PCheck>
          <div className="sv-edit"><ScoreRanges questions={questionsOf(survey).filter((q) => !q.unscored)} profiles={survey.score.profiles} onChange={(profiles) => change({ ...survey, score: { ...survey.score!, profiles } })} /></div></>}
      </PSection>
      {!!problems && <PHint>Some rules need another look. They are marked on the page.</PHint>}
    </>
  );
}

export function ChosenSettings({ sel, ...p }: P & { sel: Sel }) {
  const q = sel && typeof sel === 'object' && 'q' in sel ? questionsOf(p.survey).find((x) => x.id === sel.q) : undefined, s = sel && typeof sel === 'object' && 's' in sel ? p.survey.sections.find((x) => x.id === sel.s) : undefined;
  return q ? <QuestionSettings key={q.id} {...p} q={q} /> : s ? <SectionSettings key={s.id} {...p} id={s.id} /> : <PHint>Choose a question on the page to see its settings.</PHint>;
}
