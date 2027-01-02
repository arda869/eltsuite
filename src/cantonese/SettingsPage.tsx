import { useEffect, useRef, useState } from 'react';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { dayAndTime } from '../lib/days';
import { secondOf, setSettings, sheetWork, soundDocOf, sorry, voicesNow, type Book } from './data';
import { Choice } from './parts';
import type { Sheet } from './sheet';
import { NOT_PLAYED, usePlayer, voiceFrom } from './sound';
import './cantonese.css';

// The Cantonese app's settings: the voice, whether new phrases come with their characters, and the owner's Google sheet.

type Voice = { id: string; name: string; service: string; about?: string };
export function SettingsPage({ uid, book, sheet }: { uid: string; book: Book; sheet: Sheet }) {
  const { settings } = book;
  return (
    <div className="cy-settings">
      <Voices uid={uid} book={book} />
      <section>
        <h2>New phrases</h2>
        <Choice label="New phrases" value={settings.learn ? 'yes' : 'no'} onChange={(v) => void setSettings(uid, { learn: v === 'yes' })} options={[{ v: 'no', label: 'Don’t learn the characters' }, { v: 'yes', label: 'Recognise the characters' }]} />
        <p className="cy-note">You can change this for each phrase, or select several in the list.</p>
      </section>
      <SheetPart uid={uid} book={book} sheet={sheet} />
      <p className="cy-note is-small">How characters are read is checked against the Rime Cantonese word list (CC BY 4.0). The voices are made by AI.</p>
    </div>
  );
}

function Voices({ uid, book }: { uid: string; book: Book }) {
  const { settings, phrases } = book, [voices, setVoices] = useState<Voice[] | null>(null), [says, setSays] = useState<string[]>([]), [failed, setFailed] = useState(''), [on, setOn] = useState<{ id: string; waiting: boolean } | null>(null), player = usePlayer(), run = useRef(0);
  const p = phrases.find((x) => x.state === 'ready' && x.jyutping && syllablesOf(x.jyutping).length > 2) ?? phrases.find((x) => x.jyutping);
  const load = () => { setFailed(''); voicesNow({}).then(({ data }) => { setVoices(data.voices); setSays(data.problems ?? []); }, (e) => { console.error(e); setFailed(sorry(e, 'We couldn’t load the voices just now. Check your connection and try again.')); }); };
  useEffect(load, []);
  useEffect(() => { if (!player.playing) setOn((o) => (o?.waiting ? o : null)); }, [player.playing]);
  const play = async (v: Voice) => {
    const mine = ++run.current;
    player.stop(); setFailed('');
    if (!p || on?.id === v.id) return setOn(null);
    setOn({ id: v.id, waiting: true });
    try { const d = await soundDocOf(uid, p, v.id), sound = voiceFrom(`${p.id}|${d.voice}|${d.text}|${d.jyutping}|${d.made}|${d.timed ?? ''}`, d.audio, syllablesOf(d.jyutping), d.spans, d.joined); if (run.current !== mine) return; player.play([{ who: 'voice', sound, from: 0, to: sound.secs }]); setOn({ id: v.id, waiting: false }); }
    catch (e) { if (run.current === mine) { setOn(null); setFailed(sorry(e, 'We couldn’t make the sound just now. Check your connection and try again.')); } }
  };
  return (
    <section>
      <h2>The voice</h2>
      <p className="cy-note">{p ? <>Hear “{p.jyutping}” in each, and keep the one you like best.</> : 'Add a phrase first, to hear it in each voice.'}</p>
      {!voices && !failed && <p className="cy-quiet">One moment…</p>}
      {!failed && player.failed && <p className="cy-says is-off is-left" role="alert">{NOT_PLAYED}</p>}
      {failed && <p className="cy-says is-off is-left" role="alert">{failed} {!voices && <button type="button" className="cy-link" onClick={load}>Try again</button>}</p>}
      <ul className="cy-voices">{voices?.map((v) => { const mine = (settings.voice ?? voices[0].id) === v.id, it = on?.id === v.id ? on : null; return (
        <li key={v.id} className={mine ? 'on' : ''}>
          <button type="button" className={'cy-play' + (it ? (it.waiting ? ' is-waiting' : ' on') : '')} disabled={!p} aria-label={`${it ? 'Stop' : 'Play'} ${v.name}`} onClick={() => void play(v)}><UiIcon name={it && !it.waiting ? 'pause' : 'play'} size={20} /></button>
          <span><b>{v.name}</b><small>{[v.service, v.about].filter(Boolean).join(' · ')}</small></span>
          <button type="button" className={mine ? 'cy-mine' : 'btn'} aria-pressed={mine} aria-label={mine ? `${v.name} is your voice` : `Use ${v.name}`} onClick={() => { if (!mine) void setSettings(uid, { voice: v.id }); }}>{mine ? <><UiIcon name="check" size={18} />Your voice</> : 'Use'}</button>
        </li>); })}</ul>
      {voices && voices.length > 1 && <label className="cy-second"><span>Who answers you</span><select value={voices.some((v) => v.id === secondOf(settings)) ? settings.voice2 : ''} onChange={(e) => void setSettings(uid, { voice2: e.target.value })}>{!voices.some((v) => v.id === secondOf(settings)) && <option value="">We’ll choose one</option>}{voices.filter((v) => v.id !== (settings.voice ?? voices[0].id)).map((v) => <option key={v.id} value={v.id}>{[v.name, v.about ?? v.service].filter(Boolean).join(', ')}</option>)}</select></label>}
      {says.map((x) => <p key={x} className="cy-note">{x}</p>)}
    </section>
  );
}

type Look = { id: string; tab: number; title: string; tabTitle: string; tabs: { id: number; title: string }[]; columns: Record<'cantonese' | 'jyutping' | 'english', number | null>; head: string[]; sample: string[][]; rows: number; editor: boolean };
const COLUMNS = [['cantonese', 'Cantonese'], ['jyutping', 'Jyutping'], ['english', 'English']] as const;
function SheetPart({ uid, book, sheet }: { uid: string; book: Book; sheet: Sheet }) {
  const linked = book.settings.sheet, [email, setEmail] = useState(''), [copied, setCopied] = useState(false), [link, setLink] = useState(''), [look, setLook] = useState<Look | null>(null), [busy, setBusy] = useState(''), [problem, setProblem] = useState(''), [came, setCame] = useState<Record<string, number> | null>(null);
  useEffect(() => { if (!linked) sheetWork({ do: 'account' }).then(({ data }) => setEmail(String(data.email ?? '')), (e) => { console.error(e); setProblem(sorry(e, 'We couldn’t get the email to share with. Open this page again in a minute.')); }); }, [!linked]); // eslint-disable-line react-hooks/exhaustive-deps
  const doIt = async (what: string, work: () => Promise<void>) => { setBusy(what); setProblem(''); try { await work(); } catch (e) { console.error(e); setProblem(sorry(e, 'We couldn’t open this sheet. Check that it is shared with the email above, then try again.')); } setBusy(''); };
  const see = (tab?: number) => doIt('look', async () => setLook((await sheetWork({ do: 'look', link, ...(tab === undefined ? {} : { tab }) })).data as Look));
  const join = () => doIt('link', async () => { const { data } = await sheetWork({ do: 'link', link, tab: look!.tab, columns: look!.columns }); setCame(data as Record<string, number>); setLook(null); setLink(''); });
  const part = async () => { if (await ask('Unlink this sheet? Your phrases stay here, and the sheet stays as it is. Nothing new goes between them.', { ok: 'Unlink sheet' })) void doIt('unlink', async () => { await sheetWork({ do: 'unlink' }); setCame(null); }); };
  const news = came ?? sheet.came, newsWords = news ? [news.added && `${news.added} new`, news.changed && `${news.changed} changed`, news.gone && `${news.gone} no longer in the sheet`].filter(Boolean).join(', ') : '', odd = sheet.came?.odd ?? [];
  const wrong = problem || sheet.problem || linked?.problem;
  return (
    <section>
      <h2>Your Google sheet</h2>
      {linked ? <>
        <p className="cy-linked"><UiIcon name="link" size={20} /><span><b>{linked.title}</b><small>{linked.tabTitle}{linked.readAt ? ` · read ${dayAndTime(linked.readAt).replace(/^T/, 't')}` : ''}{linked.wroteAt ? ` · written ${dayAndTime(linked.wroteAt).replace(/^T/, 't')}` : ''}</small></span></p>
        {newsWords && <p className="cy-note" role="status">{newsWords}.</p>}
        {odd.length > 0 && <p className="cy-note">We left out {odd.length === 1 ? `row ${odd[0].n}` : `rows ${odd.slice(0, 6).map((o) => o.n).join(', ')}${odd.length > 6 ? ` and ${odd.length - 6} more` : ''}`}: {odd.every((o) => o.what === 'jyutping') ? 'check the Jyutping' : odd.every((o) => o.what === 'cantonese') ? 'there is no Cantonese' : 'check the Cantonese and the Jyutping'}.</p>}
        <label className="cy-switch"><input type="checkbox" role="switch" checked={linked.progress && linked.editor} disabled={!linked.editor} onChange={(e) => void setSettings(uid, { sheet: { progress: e.target.checked } as never })} /><span><b>Keep my progress in the sheet</b><small>Beside each phrase, in a practice log, and on a page for an AI partner you talk with.</small></span></label>
        <SheetShows />
        <div className="cy-foot"><button type="button" className="btn" disabled={!!sheet.busy} onClick={() => { setCame(null); void sheet.both(); }}>{sheet.busy === 'read' ? 'Reading…' : sheet.busy === 'write' ? 'Writing…' : 'Update now'}</button><button type="button" className="cy-link" onClick={() => void part()}>Unlink</button></div>
      </> : look ? <>
        <p className="cy-note"><b>{look.title}</b>, {look.rows === 1 ? '1 row' : `${look.rows} rows`}. Check the columns.</p>
        {look.tabs.length > 1 && <label className="cy-pickrow"><span>Tab</span><select value={look.tab} onChange={(e) => void see(Number(e.target.value))}>{look.tabs.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
        {COLUMNS.map(([k, name]) => <label key={k} className="cy-pickrow"><span>{name}</span><select value={look.columns[k] ?? ''} onChange={(e) => setLook({ ...look, columns: { ...look.columns, [k]: e.target.value === '' ? null : Number(e.target.value) } })}><option value="">{k === 'cantonese' ? 'Choose a column' : 'Not in the sheet'}</option>{look.head.map((h, i) => h.trim() && <option key={i} value={i}>{h}</option>)}</select><small lang={k === 'cantonese' ? 'yue-Hant-HK' : undefined}>{look.columns[k] === null ? '' : look.sample.slice(0, 2).map((r) => r[look.columns[k]!]).filter(Boolean).join(' · ')}</small></label>)}
        {!look.editor && <p className="cy-note">The sheet is shared with us as Viewer, so we can read it but not keep your progress in it. Share it as Editor for that.</p>}
        <p className="cy-note">What you wrote in the sheet is never changed.</p>
        <div className="cy-foot"><button type="button" className="btn primary" disabled={look.columns.cantonese === null || !!busy} onClick={() => void join()}>{busy === 'link' ? 'Reading…' : 'Link this sheet'}</button><button type="button" className="cy-link" onClick={() => setLook(null)}>Back</button></div>
      </> : <>
        <p className="cy-note">Link the sheet where you keep your phrases. New rows come in by themselves, and what you practise goes back into it, so an AI you talk with can read what you know.</p>
        <ol className="cy-steps">
          <li><span>Share the sheet with this email, as Editor.</span><span className="cy-copy"><code>{email || 'One moment…'}</code><button type="button" className="btn" disabled={!email} onClick={() => void navigator.clipboard.writeText(email).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); })}>{copied ? 'Copied' : 'Copy'}</button></span></li>
          <li><label><span>Paste the sheet’s link here.</span><input value={link} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="https://docs.google.com/spreadsheets/…" onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && link.trim()) void see(); }} /></label></li>
        </ol>
        <div className="cy-foot"><button type="button" className="btn primary" disabled={!link.trim() || !!busy} onClick={() => void see()}>{busy === 'look' ? 'Opening…' : 'Open the sheet'}</button></div>
        <SheetShows />
      </>}
      {wrong && <p className="cy-says is-off is-left" role="alert">{wrong}</p>}
    </section>
  );
}

/** What the sheet looks like once it is linked, with made-up rows. */
function SheetShows() {
  return (
    <details className="cy-shows">
      <summary>What we write in the sheet</summary>
      <p className="cy-note">In your list, after your own columns. An example:</p>
      <div className="cy-sheet"><table><thead><tr><th>Cantonese</th><th>Jyutping</th><th>English</th><th className="is-ours">Saying it</th><th className="is-ours">Following it by ear</th><th className="is-ours">Trouble with</th></tr></thead>
        <tbody><tr><td lang="yue-Hant-HK">唔該</td><td>m4 goi1</td><td>Thank you</td><td className="is-ours">Known</td><td className="is-ours">Well known</td><td className="is-ours" /></tr><tr><td lang="yue-Hant-HK">幾多錢呀？</td><td>gei2 do1 cin2 aa3</td><td>How much is it?</td><td className="is-ours">Learning</td><td className="is-ours">Known</td><td className="is-ours">cin2 tone 2 isn’t clear (2 of 5)</td></tr></tbody></table></div>
      <p className="cy-note">In a tab of its own, a line for each thing you do. In another, a page an AI partner can read: what you can say, what you can follow, what is hard, and how to practise with you.</p>
    </details>
  );
}
