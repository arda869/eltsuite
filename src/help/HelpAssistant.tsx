import { helpIsGone, helpIsReady, type HelpAsk } from './early';
import { NSelect } from '../components/Select';
import { useAiActivity } from '../components/AiActivity';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AiLiveLine } from '../ai/live/AiLive';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useAiPilot } from '../ai/pilot';
import { useAccount } from '../lib/admin';
import { useAppOn } from '../lib/admin';
import { isProxyTab } from '../lib/proxy';
import { useMedia } from '../lib/useMedia';
import { Chevron } from '../components/Chevron';
import { WinCloseIcon } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import data from '../../functions/help/library.json';
import {exactArticles, searchArticles} from '../../functions/help/search.js';
import { mail } from '../public/EmailLink';
import { FeatureTips } from '../discovery/FeatureDiscovery';
import './help.css';

type Article = typeof data.articles[number];
type Turn = { id: number; question: string; articleIds: string[]; unavailable?: boolean; rating?: string };
const call = httpsCallable<Record<string, unknown>, { articleIds?: string[]; version?: string }>(getFunctions(app, 'us-central1'), 'helpAssistant', { timeout: 210000 });
const topics = data.articles;
// The questions offered first, for the app you’re in. Each is one the library answers by itself.
const STARTERS: [RegExp, string[]][] = [
  [/^\/org-admin/, ['How do I invite teachers to my school?', 'How do I see my organisation’s limits?', 'How do I manage a school library?', 'What happens when a teacher leaves our school?', 'How do I add our school logo?']],
  [/^\/resource-hub/, ['How do I find an activity in the Resource Hub?', 'How do I add a Resource Hub activity to my class?', 'How do I teach a Resource Hub activity live?', 'How do I print a Resource Hub activity?']],
  [/^\/timetable/, ['How do I plan my week?', 'How do I repeat a weekly class?', 'How do I join a video class?', 'Can I connect Google Calendar?']],
  [/^\/media/, ['How do I record my voice?', 'How do I cut an audio recording?', 'How do I edit a video?', 'How do I put a recording into a lesson?']],
  [/^\/(my-files|collab)/, ['How do I upload files?', 'How do I share a folder?', 'How do I create a collaborative document?', 'How do I restore a deleted file?']],
  [/^\/pdf/, ['How do I write on a PDF?', 'How do I make gaps in a PDF?', 'How do I straighten a scanned page?', 'How do I edit the text in a PDF?']],
  [/^\/people/, ['How do I add a colleague?', 'How do I message a learner?', 'How do I start a group chat?', 'How do I share a class with another teacher?']],
];
const EVERYWHERE = ['How do I make a lesson?', 'How do I add learners?', 'How do I teach live?', 'How do I print a lesson?'];
const support = mail('ELT Suite help');

export function HelpAssistant() {
  const { user, profile } = useAuth();
  if (!user || profile?.role !== 'teacher' || isProxyTab()) return null;
  return <HelpChat key={user.uid} />;
}

function HelpChat() {
  const appOn = useAppOn();
  const aiPilot = useAiPilot();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const account = useAccount(user?.uid);
  const phone = useMedia('(max-width: 700px)');
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'ask' | 'topics' | 'tips'>('ask');
  const browse = tab !== 'ask';
  const setBrowse = (on: boolean) => setTab(on ? 'topics' : 'ask');
  const [search, setSearch] = useState('');
  const [category,setCategory]=useState('All topics');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [shareQuestion, setShareQuestion] = useState(false);
  useAiActivity({active:busy,title:'Help',detail:'Looking through the help topics…',retainResult:!open,inWindow:open,onOpen:()=>setOpen(true)});
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const shown = useRef(false);
  shown.current = open;
  useEffect(() => { window.dispatchEvent(new CustomEvent('elt-help-shown', { detail: open })); }, [open]);
  const askNow = useRef<(text: string) => unknown>(() => {});
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {
    // From Search: a topic, or the words that found nothing there.
    const show = (e: Event) => {
      const { topic, ask: words, toggle, tips } = ((e as CustomEvent).detail ?? {}) as HelpAsk;
      if (toggle && shown.current) { close(); return; }
      const found = topic && topics.find(a => a.id === topic);
      setTab(tips ? 'tips' : 'ask'); setOpen(true);
      if (found) setTurns(old => [...old.slice(-19), { id: Date.now(), question: found.title, articleIds: [found.id] }]);
      else if (words) void askNow.current(words);
    };
    const toTips = () => { setTab('tips'); setOpen(true); };
    window.addEventListener('elt-open-help', show);
    window.addEventListener('elt-open-discovery', toTips);
    const before = helpIsReady();
    if (before) show(new CustomEvent('elt-open-help', { detail: before }));
    return () => { helpIsGone(); window.removeEventListener('elt-open-help', show); window.removeEventListener('elt-open-discovery', toTips); };
  }, []);
  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent).detail !== 'help') setOpen(false); };
    window.addEventListener('elt-assistant-panel', other);
    return () => window.removeEventListener('elt-assistant-panel', other);
  }, []);
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('elt-assistant-panel', { detail: 'help' }));
    input.current?.focus();
    const key = (e: KeyboardEvent) => {
      // The category menu handles Escape first; keep the Help panel open until the next Escape.
      if (e.key === 'Escape' && e.target instanceof Element && e.target.closest('.sel-list, .sel.open')) return;
      if (e.key === 'Escape' && !e.defaultPrevented && (phone || panel.current?.contains(e.target as Node))) { e.preventDefault(); e.stopImmediatePropagation(); close(); }
      if (e.key !== 'Tab' || !phone) return;
      const els = [...(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input') ?? [])];
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [open, phone]);
  useEffect(() => {
    const body = scroll.current;
    if (!body) return;
    const last = body.querySelector('.help-turn:last-child');
    if (!browse && last) body.scrollTo({ top: body.scrollTop + last.getBoundingClientRect().top - body.getBoundingClientRect().top });
    else body.scrollTo({ top: 0 });
  }, [turns, busy, open, browse, tab]);
  useEffect(() => { if (open && !busy && !browse) input.current?.focus(); }, [busy]);
  useEffect(() => { if(busy&&phone)setOpen(false); },[busy,phone]);
  function close() { setOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-help-trigger]')?.focus()); }
  function clear() { generation.current++; setTurns([]); setBusy(false); setQuestion(''); setFeedbackNote(''); setShareQuestion(false); input.current?.focus(); }
  askNow.current = ask;
  async function ask(text: string) {
    if (!text.trim() || busy) return;
    const ticket = ++generation.current;
    const id = Date.now();
    const previousArticleIds = turns.at(-1)?.articleIds ?? [];
    setTurns(old => [...old.slice(-19), { id, question: text.trim(), articleIds: [] }]);
    setQuestion(''); setBrowse(false); setBusy(true); setFeedbackNote('');
    try {
      const exact=exactArticles(topics,text);
      const res = exact.length ? {articleIds:exact.map(a=>a.id),version:data.version} : (await call({ question: text.trim(), previousArticleIds })).data;
      if (generation.current !== ticket) return;
      // Ignore references from a different catalogue rather than displaying stale instructions.
      if (res.version !== data.version || !Array.isArray(res.articleIds) || res.articleIds.some(id => !topics.some(a => a.id === id))) throw Error('Help catalogue changed.');
      setTurns(old => old.map(t => t.id === id ? { ...t, articleIds: res.articleIds! } : t));
    } catch {
      if (generation.current !== ticket) return;
      // AI couldn’t be reached: the topics whose words fit the question best, from the library itself.
      const near = searchArticles(topics, text).slice(0, 2).map(a => a.id);
      setTurns(old => old.map(t => t.id === id ? { ...t, unavailable: true, articleIds: near } : t));
    } finally {
      if (generation.current === ticket) { setBusy(false); input.current?.focus(); }
    }
  }
  async function rate(turn: Turn, rating: string) {
    setFeedbackNote('');
    try {
      await call({ action: 'feedback', rating, articleIds: turn.articleIds, shareQuestion, ...(shareQuestion ? { question: turn.question } : {}) });
      setTurns(old => old.map(t => t.id === turn.id ? { ...t, rating } : t));
    } catch { setFeedbackNote('We couldn’t send that just now. Check your connection and try again.'); }
  }
  const categories=[...new Set(topics.map(a=>a.category))];
  const matches = searchArticles(topics.filter(a=>category==='All topics'||a.category===category),search);
  function allowed(a: Article) {
    return (!a.app || appOn(a.app)) && (!a.requiresPilot || aiPilot) && (!a.requiresAi || (account !== null && account.over !== true));
  }
  function suggestions(ids: string[]) {
    if (ids.includes('troubleshooting') || ids.includes('limits')) return null;
    const related = [...new Set(topics.filter(a => ids.includes(a.id)).flatMap(a => a.related))]
      .filter(id => !ids.includes(id)).map(id => topics.find(a => a.id === id)).filter((a): a is Article => !!a && allowed(a)).slice(0, 1);
    return related.map(a => <aside className="help-suggestion" key={a.id} aria-label="A useful alternative"><span className="help-eyebrow">You could also try</span><h4>{a.title}</h4><p>{a.benefit || a.summary}</p><details><summary>Show me how<Chevron /></summary><ol>{a.steps.map(step => <li key={step}>{step}</li>)}</ol><Link className="help-feature" to={a.href} onClick={close}>{a.action}<UiIcon name="next" size={14} /></Link></details></aside>);
  }
  function article(a: Article) {
    return <article className="help-article" key={a.id}><span className="help-eyebrow">{a.category}</span><h3>{a.title}</h3><p>{a.summary}</p><ol>{a.steps.map(step => <li key={step}>{step}</li>)}</ol>{allowed(a) ? <Link className="help-feature" to={a.href} onClick={close}>{a.action}<UiIcon name="next" size={14} /></Link> : <p className="help-privacy">This feature isn’t available to your account just now. Ask your admin, or write to us.</p>}</article>;
  }
  return <>

    {open && <section ref={panel} id="elt-help-panel" className="help-panel" role="dialog" aria-modal={phone || undefined} aria-labelledby="elt-help-title">
      <header className="help-header"><h2 id="elt-help-title">Help</h2>{turns.length > 0 && tab === 'ask' && <button type="button" className="btn small-btn help-reset" onClick={clear}>Start again</button>}<button className="help-icon" onClick={close} aria-label="Close help"><WinCloseIcon /></button></header>
      <nav className="help-nav" aria-label="Help views">{([['ask', 'Ask'], ['topics', 'Topics'], ['tips', 'Feature tips']] as const).map(([k, words]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{words}</button>)}</nav>
      <div className="help-scroll" ref={scroll}>
        {tab === 'tips' ? <FeatureTips onLeave={close} /> : browse ? <><label className="help-search">Find a help topic<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Try images, songs, answer keys or sharing" /></label><label className="help-search">Category<NSelect value={category} onChange={e=>setCategory(e.target.value)}><option>All topics</option>{categories.map(c=><option key={c}>{c}</option>)}</NSelect></label><p className="help-privacy" role="status">{matches.length} {matches.length === 1 ? 'topic' : 'topics'}</p><div className="help-topics">{matches.map(a => <details key={a.id}><summary>{a.title}<Chevron /></summary>{article(a)}</details>)}</div>{!matches.length && <p>Nothing matches that. Try other words, or <a href={support}>write to us</a>.</p>}</> : <>
          {!turns.length && <div className="help-welcome"><h3>What would you like to do?</h3><div className="help-starters">{(STARTERS.find(([at]) => at.test(pathname))?.[1] ?? EVERYWHERE).map(q => <button key={q} onClick={() => void ask(q)}>{q}<UiIcon name="next" size={16} /></button>)}</div></div>}
          <div className="help-transcript" role="log" aria-label="Help conversation" aria-live="polite" aria-relevant="additions text">{turns.map((t, i) => <div className="help-turn" key={t.id}><p className="help-question"><span className="help-sr">You asked: </span>{t.question}</p>{busy && i === turns.length - 1 ? <AiLiveLine className="help-thinking">Looking through the help topics…</AiLiveLine> : <><div className="help-answer">{t.unavailable && t.articleIds.length > 0 && <p className="help-privacy">These topics fit your question best.</p>}{t.articleIds.length ? t.articleIds.map(id => article(topics.find(a => a.id === id)!)) : <div className="help-unknown"><h3>{t.unavailable ? 'We couldn’t look that up just now' : 'We don’t have an answer to that yet'}</h3><p>{t.unavailable ? 'Try again in a moment, or look through the help topics.' : 'Try other words, or write to us.'}</p><button className="help-feature" onClick={() => setBrowse(true)}>See all topics</button><a href={support}>Write to us</a></div>}</div>{t.articleIds.length > 0 && suggestions(t.articleIds)}<div className="help-rating">{t.rating ? <span>Thank you.</span> : <><span>Did this help?</span><button onClick={() => void rate(t, 'yes')} aria-label="Yes, this helped">Yes</button><button onClick={() => void rate(t, t.articleIds.length ? 'no' : 'unresolved')} aria-label="No, I still need help">Not yet</button></>}</div></>}</div>)}</div>
        </>}
      </div>
      {tab !== 'tips' && <footer className="help-footer">{!browse && <form onSubmit={e => { e.preventDefault(); void ask(question); }}><label className="help-sr" htmlFor="help-question">Ask how to use ELT Suite</label><input ref={input} id="help-question" value={question} onChange={e => setQuestion(e.target.value)} maxLength={1000} placeholder="Ask how to use ELT Suite…" disabled={busy} autoComplete="off" /><button type="submit" disabled={busy || !question.trim()} aria-label="Send" data-tip="Send"><UiIcon name="send" size={18} /></button></form>}<details className="help-data"><summary>Privacy<Chevron /></summary><p>Answers come from our help topics. If yours isn’t a question we already have, it goes to our AI provider to find the topics that fit. It doesn’t use your AI allowance. We don’t keep your chat, so please don’t write learners’ details in it. When you tell us if an answer helped, we keep the topic and what you said.</p><label><input type="checkbox" checked={shareQuestion} onChange={e => setShareQuestion(e.target.checked)} /> Send my question too when I say if an answer helped</label><a href={support}>Write to us</a></details><p className="help-feedback-note" role="status">{feedbackNote}</p></footer>}
    </section>}
  </>;
}
