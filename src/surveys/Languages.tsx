import { UiIcon } from '../components/UiIcon';
import { useMemo, useRef, useState } from 'react';
import { dirOf, hasPage, isOpen, languageName, LANGUAGES, MOST_LANGUAGES, ownName } from '../../functions/surveys/languages.js';
import { isWritten, questionsOf, themesAllowed, type SurveyForm } from '../../functions/surveys/model.js';
import { checkedNow, howFar, linedUp, mainOf, MOST_BYTES, sizeOf, withLines, type HowFar, type LinedUp } from '../../functions/surveys/translation.js';
import { AiLive } from '../ai/live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { AiButton } from '../components/AiMark';
import { Window } from '../components/Window';
import { PHint, PSection, PSelect } from '../editor/ElementPanel';
import { useMyOrg } from '../lib/admin';
import { ask } from '../lib/ask';
import { saidOr } from '../lib/saidOr';
import { Grow } from './Grow';
import './languages.css';

// The languages of a survey, in its settings: the one it is written in, the others, and what written answers are read in. Each
// other language is checked in a window beside the original. AI can write the first version; a language is only sent once its
// maker has said that it is checked, and a line whose original changes has to be looked at again (functions/surveys/translation.js).

const translate = liveCallable<{ id: string; code: string }, { lines: Record<string, [string, string]>; left: number }>('surveyTranslate', { timeout: 300000 });
const lines = (n: number) => (n === 1 ? '1 line' : `${n} lines`);
const names = LANGUAGES.map((l) => [l.code, l.own === l.name ? l.name : `${l.name} · ${l.own}`] as const);
/** How far a language is, in a few words. */
export const farWords = (h: HowFar) => (h.ready ? 'Ready to send' : h.missing === h.all ? 'Nothing here yet' : h.missing ? `${lines(h.missing)} missing` : h.changed ? `${lines(h.changed)} to look at again` : 'Not checked yet');
/** Languages people can't have yet, by name: said before a survey goes out. */
export const notReady = (s: SurveyForm, title: string) => (s.langs ?? []).filter((l) => !howFar(s, title, l).ready).map((l) => languageName(l.code));
const listed = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export { listed };

export type LangTools = { id: string; title: string; /** The survey as it is this moment. */ latest: () => SurveyForm; /** Keeps what is still to be kept. */ save: () => Promise<unknown>; /** Written answers with names are read in another language from now on. */ onInto: (to: string) => void };
export function LanguageSettings({ survey, change, anonymous, tools }: { survey: SurveyForm; change: (s: SurveyForm) => void; anonymous: boolean; tools: LangTools }) {
  const main = mainOf(survey), langs = survey.langs ?? [], [open, setOpen] = useState(''), org = useMyOrg(), others = langs.filter((l) => l.code !== main), { title } = tools;
  const far = useMemo(() => new Map(langs.map((l) => [l.code, howFar(survey, title, l)])), [survey, title]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (code: string) => { change({ ...survey, langs: [...langs, { code, checked: false, words: {} }] }); setOpen(code); };
  const setMain = async (code: string) => {
    const has = langs.find((l) => l.code === code);
    if (has && Object.keys(has.words).length && !(await ask(`Is this survey written in ${languageName(code)}? Your ${languageName(code)} translation goes. You can’t undo this.`, { ok: `It’s written in ${languageName(code)}`, danger: true }))) return;
    const { lang: _was, ...rest } = survey;
    change({ ...rest, ...(code === 'en' ? {} : { lang: code }), langs: langs.filter((l) => l.code !== code && !(l.code === main && !hasPage(main))) });
  };
  // A language whose page isn't ours needs those words too, also when the survey is written in it.
  const own = !hasPage(main) && main !== 'en', row = (code: string, what: string) => { const h = far.get(code); return (
    <li key={code}><span><b>{what}</b><small>{h ? farWords(h) : 'Nothing here yet'}</small></span><button type="button" className="btn small-btn" aria-label={`${h?.ready ? 'Open' : 'Check'}: ${what}`} onClick={() => (h ? setOpen(code) : add(code))}>{h?.ready ? 'Open' : h ? 'Check' : 'Start'}</button></li>
  ); }, big = sizeOf(survey) > MOST_BYTES * 0.9, written = questionsOf(survey).some((q) => isWritten(q) || q.other);
  // Only languages whose page words a native speaker has checked. With English alone there is nothing to choose.
  const offered = names.filter(([c]) => isOpen(c)), several = offered.length > 1 || langs.length > 0 || main !== 'en';
  if (!several && !written) return null;
  return (
    <PSection title="Languages">
      {several && <PSelect label="Written in" value={main} options={names.filter(([c]) => isOpen(c) || c === main)} set={(c) => void setMain(c)} />}
      {(others.length > 0 || own) && <ul className="svl-langs">{own && row(main, `Buttons and messages in ${languageName(main)}`)}{others.map((l) => row(l.code, l.code === 'en' ? 'English' : `${languageName(l.code)} · ${ownName(l.code)}`))}</ul>}
      {offered.length < 2 ? null : big ? <PHint>This survey is as long as it can be, so you can’t add a language. Take a question or a language away first.</PHint> : others.length < MOST_LANGUAGES ? <PSelect label="Add a language" value="" options={[['', 'Choose a language'] as const, ...offered.filter(([c]) => c !== main && !langs.some((l) => l.code === c))]} set={(c) => c && add(c)} /> : <PHint>A survey can have {MOST_LANGUAGES} other languages.</PHint>}
      {offered.length > 1 && !others.length && <PHint>Ask people in more than one language. All the answers come together in one result.</PHint>}
      {written && themesAllowed(org) && <><PSelect label="You read written answers in" value={survey.translate ?? 'en'} options={[...names, ['off', 'The language they are written in'] as const]} set={(to) => { const { translate: _was, ...rest } = survey; change({ ...rest, ...(to === 'en' ? {} : { translate: to }) }); tools.onInto(to); }} />
        <PHint>{survey.translate === 'off' ? 'AI translates nothing.' : `AI translates answers in other languages, without names. It uses a little of your weekly AI. People are told before they start.${anonymous ? ' Because the survey is anonymous, this happens when it has closed.' : ''}`}</PHint></>}
      {written && !themesAllowed(org) && <PHint>Your organisation hasn’t turned on AI for survey answers, so written answers aren’t translated.</PHint>}
      {open && langs.some((l) => l.code === open) && <CheckLanguage survey={survey} change={change} code={open} tools={tools} onClose={() => setOpen('')} />}
    </PSection>
  );
}

const PLACE = (l: LinedUp): string => (l.part === 'page' ? 'Buttons and messages' : l.part === 'title' || l.part === 'intro' ? 'The start' : l.part === 'section' || l.part === 'sectionText' ? 'A section' : l.part === 'end' || l.part === 'endText' ? 'The end' : l.part === 'score' || l.part === 'scoreText' ? 'What the score means' : `Question ${l.n}`);
const WHAT: Partial<Record<LinedUp['part'], string>> = { title: 'Name', intro: 'Introduction', help: 'Note', picture: 'What the picture shows', low: 'Low end', high: 'High end', unit: 'What is counted' };
const STATE = { missing: 'Missing', changed: 'The original has changed', draft: '', ok: '' };

/** One language beside the original, line by line. */
function CheckLanguage({ survey, change, code, tools, onClose }: { survey: SurveyForm; change: (s: SurveyForm) => void; code: string; tools: LangTools; onClose: () => void }) {
  const live = useLiveAi(), lang = survey.langs!.find((l) => l.code === code)!, main = mainOf(survey), { title } = tools, box = useRef<HTMLDivElement>(null);
  const all = useMemo(() => linedUp(survey, title, lang), [survey, title, lang]), far = howFar(survey, title, lang), [note, setNote] = useState(''), [wrong, setWrong] = useState(''), [few, setFew] = useState(false), kept = useRef(new Set<string>()), working = live.showing, name = languageName(code);
  const put = (key: string, text: string) => { setNote(''); setWrong(''); kept.current.add(key); change(withLines(tools.latest(), title, code, { [key]: text })); };
  const draft = async () => {
    setNote(''); setWrong('');
    try {
      await tools.save();
      const { data } = await live.run(translate, { id: tools.id, code }), now = tools.latest(), at = new Map(linedUp(now, title, now.langs?.find((l) => l.code === code) ?? { code, words: {} }).map((l) => [l.key, l.mark]));
      const got = Object.fromEntries(Object.entries(data.lines).flatMap(([k, [mark, t]]) => (at.get(k) === mark ? [[k, [t, 1]] as [string, [string, 1]]] : [])));
      change(withLines(now, title, code, got));
      setNote(data.left ? `AI couldn’t translate ${lines(data.left)}. Write ${data.left === 1 ? 'it' : 'them'} yourself, or press Translate with AI again.` : `AI has written ${lines(Object.keys(got).length)}. Read them beside the original, and change what isn’t right. Then press “I’ve checked ${name}”.`);
    } catch (e) { if (!wasStopped(e)) setWrong(saidOr(e, 'We couldn’t translate the survey just now. Try again in a moment. Your survey hasn’t changed.')); }
  };
  const done = () => {
    const next = checkedNow(tools.latest(), title, code);
    if (next) { change(next); return onClose(); }
    setNote(far.missing ? `${lines(far.missing)} ${far.missing === 1 ? 'is' : 'are'} still missing. Write ${far.missing === 1 ? 'it' : 'them'} first, or press Translate with AI.` : `The original of ${lines(far.changed)} has changed. Look at ${far.changed === 1 ? 'it' : 'them'} first.`);
    box.current?.querySelector<HTMLElement>('[data-state="missing"] textarea, [data-state="changed"] textarea')?.focus();
  };
  const remove = async () => { if (!(await ask(`Remove ${name} from this survey? Its translation goes. Answers you already have stay. You can’t undo this.`, { ok: `Remove ${name}`, danger: true }))) return; onClose(); const now = tools.latest(); change({ ...now, langs: (now.langs ?? []).filter((l) => l.code !== code) }); };
  const shown = few ? all.filter((l) => l.state !== 'ok' || kept.current.has(l.key)) : all, groups: [string, LinedUp[]][] = [], look = far.missing + far.changed + far.draft;
  for (const l of shown) { const at = PLACE(l), g = groups.at(-1); if (g && g[0] === at && l.part !== 'section') g[1].push(l); else groups.push([at, [l]]); }
  return (
    <Window steady size="lg" title={name} sub={title || 'Survey'} className="svl-win" onClose={onClose}
      note={!working ? <button type="button" className="btn" onClick={() => void remove()}>Remove {name}</button> : undefined}
      actions={!working ? <><button type="button" className="btn" onClick={onClose}>Close</button>{!far.ready && <button type="button" className="btn primary" onClick={done}>I’ve checked {name}</button>}</> : undefined}>
      {working && <AiLive live={live} {...suiteWork.surveyLanguage} />}
      <div className="svl-check" ref={box} hidden={working}>
        <p className="svl-how">{far.ready ? `${name} is ready. If you change the original of a line, it asks you to look at that line again.` : `Nobody sees ${name} until you press “I’ve checked ${name}”. Your changes are saved as you write.`}</p>
        {hasPage(code) && <p className="hint">The buttons and messages of the page are already in {name}.</p>}
        {far.missing + far.changed > 0 && <div className="svl-act"><AiButton className="btn primary" credits={1} uses="surveyLanguages" onClick={() => void draft()}>{far.missing === far.all ? 'Translate with AI' : `Translate ${lines(far.missing + far.changed)} with AI`}</AiButton><span className="hint">Or write the lines yourself.</span></div>}
        {wrong && <p className="error" role="alert">{wrong}</p>}
        <p role="status" className={note ? 'svl-note' : 'sr-only'}>{note}</p>
        {look > 0 && look < all.length && <div className="seg" role="group" aria-label="Which lines show"><button type="button" className={few ? '' : 'on'} aria-pressed={!few} onClick={() => setFew(false)}>All lines</button><button type="button" className={few ? 'on' : ''} aria-pressed={few} onClick={() => { kept.current.clear(); setFew(true); }}>To check ({look})</button></div>}
        {groups.map(([at, list], i) => (
          <section key={i + at} aria-label={at}><h3>{at}</h3>
            <ul>{list.map((l) => (
              <li key={l.key} data-state={l.state} data-line={l.key}>
                <div className="svl-was" lang={l.part === 'page' ? 'en' : main} dir={l.part === 'page' ? 'ltr' : dirOf(main)}>{WHAT[l.part] && <small lang="en" dir="ltr">{WHAT[l.part]}</small>}<p>{l.text}</p></div>
                <div className="svl-now"><div><Grow className="fs-in" lang={code} dir={dirOf(code)} aria-label={`${name} for “${l.text.length > 60 ? l.text.slice(0, 59) + '…' : l.text}”`} value={l.to} maxLength={4000} onText={(t) => put(l.key, t)} />
                  {l.state === 'draft' ? <button type="button" className="svl-tick" title="It’s right" aria-label={`It’s right: ${l.text.slice(0, 40)}`} onClick={() => put(l.key, l.to)}><UiIcon name="check" size={16} /></button> : l.state === 'ok' && !far.ready && <span className="svl-tick" data-on="" role="img" aria-label="Checked"><UiIcon name="check" size={16} /></span>}</div>
                  {STATE[l.state] && <span className="svl-state">{STATE[l.state]}{l.state === 'changed' && <button type="button" className="btn small-btn" aria-label={`Still right: ${l.text.slice(0, 40)}`} onClick={() => put(l.key, l.to)}>Still right</button>}</span>}</div>
              </li>
            ))}</ul>
          </section>
        ))}
        {!all.length && <p className="hint">Write your questions first. Then their lines show here.</p>}
      </div>
    </Window>
  );
}
