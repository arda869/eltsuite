import { NSelect } from '../components/Select';
import { AiButton } from '../components/AiMark';
import { useAiActivity } from '../components/AiActivity';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { UiIcon } from '../components/UiIcon';
import data from '../../functions/help/library.json';
import {exactArticles, searchArticles} from '../../functions/help/search.js';
import './help.css';

type Article = typeof data.articles[number];
type Turn = { id: number; question: string; articleIds: string[]; unavailable?: boolean; rating?: string };
const call = httpsCallable<Record<string, unknown>, { articleIds?: string[]; version?: string }>(getFunctions(app, 'us-central1'), 'helpAssistant', { timeout: 210000 });
const topics = data.articles;
const support = 'mailto:arda@eltsuite.com?subject=ELT%20Suite%20help';

export function HelpAssistant() {
  const { user, profile } = useAuth();
  if (!user || profile?.role !== 'teacher' || isProxyTab()) return null;
  return <HelpChat key={user.uid} />;
}

function HelpChat() {
  const appOn = useAppOn();
  const aiPilot = useAiPilot();
  const { user } = useAuth();
  const account = useAccount(user?.uid);
  const phone = useMedia('(max-width: 700px)');
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [search, setSearch] = useState('');
  const [category,setCategory]=useState('All topics');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [shareQuestion, setShareQuestion] = useState(false);
  useAiActivity({active:busy,title:'ELT Suite help',detail:'Looking through the help topics…',retainResult:!open,inWindow:open,onOpen:()=>setOpen(true)});
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const askNow = useRef<(text: string) => unknown>(() => {});
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {
    // From Search: a topic, or the words that found nothing there.
    const show = (e: Event) => {
      const { topic, ask: words } = ((e as CustomEvent).detail ?? {}) as { topic?: string; ask?: string };
      const found = topic && topics.find(a => a.id === topic);
      setBrowse(false); setOpen(true);
      if (found) setTurns(old => [...old.slice(-19), { id: Date.now(), question: found.title, articleIds: [found.id] }]);
      else if (words) void askNow.current(words);
    };
    window.addEventListener('elt-open-help', show);
    return () => window.removeEventListener('elt-open-help', show);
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
  }, [turns, busy, open, browse]);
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
    setFeedbackNote('Saving feedback…');
    try {
      await call({ action: 'feedback', rating, articleIds: turn.articleIds, shareQuestion, ...(shareQuestion ? { question: turn.question } : {}) });
      setTurns(old => old.map(t => t.id === turn.id ? { ...t, rating } : t));
      setFeedbackNote('Thank you. Your feedback helps us improve Help.');
    } catch { setFeedbackNote('We couldn’t save feedback. Try again, or email support.'); }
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
    return related.map(a => <aside className="help-suggestion" key={a.id} aria-label="A useful alternative"><span className="help-eyebrow">You could also try</span><h4>{a.title}</h4><p>{a.benefit || a.summary}</p><details><summary>Show me how<Chevron /></summary><ol>{a.steps.map(step => <li key={step}>{step}</li>)}</ol><Link className="help-feature" to={a.href} onClick={close}>{a.action} →</Link></details></aside>);
  }
  function article(a: Article) {
    return <article className="help-article" key={a.id}><span className="help-eyebrow">{a.category} · ELT Suite help</span><h3>{a.title}</h3><p>{a.summary}</p><ol>{a.steps.map(step => <li key={step}>{step}</li>)}</ol><p className="help-privacy">Updated · {a.reviewedAt}</p>{allowed(a) ? <Link className="help-feature" to={a.href} onClick={close}>{a.action}<span aria-hidden="true"> →</span></Link> : <p className="help-privacy">This feature isn’t available to your account just now. Ask your admin or contact support.</p>}</article>;
  }
  return <>

    {open && <aside ref={panel} id="elt-help-panel" className="help-panel" role="dialog" aria-modal={phone || undefined} aria-labelledby="elt-help-title">
      <header className="help-header"><span className="help-mark"><UiIcon name="help" size={23} /></span><div><span className="help-eyebrow">A little help, right here</span><h2 id="elt-help-title">ELT Suite assistant</h2></div><button className="help-icon" onClick={close} aria-label="Close help"><span aria-hidden="true">×</span></button></header>
      <nav className="help-nav" aria-label="Help views"><button aria-pressed={!browse} onClick={() => setBrowse(false)}>Ask a question</button><button aria-pressed={browse} onClick={() => setBrowse(true)}>Browse topics</button><button className="help-reset" onClick={clear} disabled={!turns.length}>Clear chat</button></nav>
      <div className="help-scroll" ref={scroll}>
        {browse ? <><label className="help-search">Find a help topic<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Try images, songs, answer keys or sharing" /></label><label className="help-search">Category<NSelect value={category} onChange={e=>setCategory(e.target.value)}><option>All topics</option>{categories.map(c=><option key={c}>{c}</option>)}</NSelect></label><p className="help-privacy" role="status">{matches.length} of {topics.length} topics · Search questions, instructions and troubleshooting.</p><div className="help-topics">{matches.map(a => <details key={a.id}><summary>{a.title}<Chevron /></summary>{article(a)}</details>)}</div>{!matches.length && <p>No matching topics. Try another word, or <a href={support}>contact support</a>.</p>}</> : <>
          {!turns.length && <div className="help-welcome"><h3>How can I help?</h3><p>Find your next step in ELT Suite.</p><div className="help-starters">{['How do I generate images?', 'How do I make a lesson?', 'Why does my video not move?', 'How do I make a song?', 'How do I record a lesson?'].map(q => <button key={q} onClick={() => void ask(q)}>{q}<span aria-hidden="true">↗</span></button>)}</div></div>}
          <div className="help-transcript" role="log" aria-label="Help conversation" aria-live="polite" aria-relevant="additions text">{turns.map((t, i) => <div className="help-turn" key={t.id}><p className="help-question"><span className="help-sr">You asked: </span>{t.question}</p>{busy && i === turns.length - 1 ? <AiLiveLine className="help-thinking">Looking through the help topics…</AiLiveLine> : <><div className="help-answer">{t.unavailable && t.articleIds.length > 0 && <p className="help-privacy">These topics fit your question best.</p>}{t.articleIds.length ? t.articleIds.map(id => article(topics.find(a => a.id === id)!)) : <div className="help-unknown"><h3>{t.unavailable ? 'Let’s find another way' : 'I don’t have verified steps for that yet'}</h3><p>{t.unavailable ? 'AI help isn’t available just now. The help library is still here.' : 'Try a more specific question, browse the help topics or ask support. I can explain features, but I can’t change your work.'}</p><button className="help-feature" onClick={() => setBrowse(true)}>Browse help topics →</button><a href={support}>Email support →</a></div>}</div>{t.articleIds.length > 0 && suggestions(t.articleIds)}<div className="help-rating">{t.rating ? <span>Feedback saved</span> : <><span>Did this help?</span><button onClick={() => void rate(t, 'yes')} aria-label="Yes, this helped">Yes</button><button onClick={() => void rate(t, t.articleIds.length ? 'no' : 'unresolved')} aria-label="No, I still need help">Not yet</button></>}</div></>}</div>)}</div>
        </>}
      </div>
      <footer className="help-footer">{!browse && <form onSubmit={e => { e.preventDefault(); void ask(question); }}><label className="help-sr" htmlFor="help-question">Ask how to use ELT Suite</label><input ref={input} id="help-question" value={question} onChange={e => setQuestion(e.target.value)} maxLength={1000} placeholder="Ask how to use ELT Suite…" disabled={busy} autoComplete="off" /><AiButton type="submit" disabled={busy || !question.trim()} aria-label="Send help question"><span aria-hidden="true">↑</span></AiButton></form>}<p className="help-privacy">Answers come from our help knowledge base. AI finds relevant topics when needed.<br />Help is separate from your lesson AI allowance.</p><details className="help-data"><summary>Privacy and feedback<Chevron /></summary><p>Exact documented questions are answered from our help topics. Other questions are sent to our AI provider to find relevant help. We don’t save your chat. Don’t include learner details or private material. Feedback stores the topic and rating for review; clearing the chat removes it from this window.</p><label><input type="checkbox" checked={shareQuestion} onChange={e => setShareQuestion(e.target.checked)} /> Include my question when I send feedback</label><a href={support}>Contact support</a></details><p className="help-feedback-note" role="status">{feedbackNote}</p></footer>
    </aside>}
  </>;
}
