import { useEffect, useState } from 'react';
import { ShareOut } from '../components/ShareOut';
import { ask } from '../lib/ask';
import { drawCode } from '../lib/drawCode';
import { miniName, type MiniKind } from './model';
import { clearScores, linkOff, linkOn, miniAddress, miniPaperBlock, miniTime, mostMissed, useMiniLink, type MiniPlace } from './share';

// The Link part of a minigame's settings: its link and QR code, and what its players scored.

/** The page to print: the game's name and its QR code, as on any worksheet. */
export async function miniSheet(url: string, title: string, game: string) {
  const [code, { worksheetHtml }] = await Promise.all([drawCode(url), import('../lib/worksheetHtml')]);
  return worksheetHtml(title || game, [{ kind: 'task', task: { title: '', instructions: 'Scan the code with a phone to play. You don’t need an account.', blocks: [miniPaperBlock('game', title || game)], answers: [], marks: 0 } }],
    { header: true, key: false, qr: false, paper: 'A4', columns: 1, accent: '#5856a8', origin: location.origin, sounds: { game: { ...code, title, video: false, script: [] } } });
}

const why = (e: unknown, plain: string) => (/(permission-denied|failed-precondition)/.test(String((e as { code?: string })?.code)) ? (e as Error).message : plain);

export function MiniLink({ place, uid, title, game, needs, sure, before }: { place: MiniPlace; uid: string; title: string; game: MiniKind; needs: string; /** Asked before anyone gets the game: it may still have sample words. */ sure?: () => Promise<boolean>; /** Anything still to be kept goes first, so players have it. */ before: () => Promise<unknown> }) {
  const { share, scores, error, retry } = useMiniLink(place, uid);
  const [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [copied, setCopied] = useState(false), [svg, setSvg] = useState('');
  const code = share?.code ?? '', url = code && miniAddress(code);
  useEffect(() => {
    let off = false; setSvg(''); setCopied(false);
    if (url) void drawCode(url).then((c) => !off && setSvg(c.svg));
    return () => void (off = true);
  }, [url]);
  const run = async (work: () => Promise<unknown>, plain: string) => {
    setBusy(true); setSaid('');
    try { await work(); } catch (e) { setSaid(why(e, plain)); }
    setBusy(false);
  };
  const on = async () => { if (!(await (sure?.() ?? true))) return; await run(async () => { await before(); await linkOn(place); }, 'We couldn’t turn the link on. Check your connection and try again.'); };
  const off = async () => {
    if (await ask('Turn off this link? The link and any printed QR codes will stop working straight away. If you turn it on again, you’ll get a new link. The scores stay here. You can’t undo this.', { ok: 'Turn off the link', danger: true })) await run(() => linkOff(place), 'We couldn’t turn the link off. Check your connection and try again.');
  };
  const clear = async () => {
    if (await ask('Delete all the scores? Every nickname, score and missed word will be deleted. The link will still work. You can’t undo this.', { ok: 'Delete the scores', danger: true })) await run(() => clearScores(place), 'We couldn’t delete the scores. Check your connection and try again.');
  };
  const copy = async () => { setSaid(''); try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setSaid('We couldn’t copy the link. Select it and copy it yourself.'); } };
  const print = async () => {
    setSaid('');
    // The window opens in the press itself, then it is filled.
    const w = window.open('', '_blank');
    if (!w) return setSaid('Your browser blocked the print window. Allow pop-ups for this site.');
    const html = await miniSheet(url, title, miniName(game));
    (w as unknown as { __autoPrint: boolean }).__autoPrint = true;
    w.document.write(html); w.document.close(); w.focus();
  };
  if (error) return <div className="mini-link"><p className="hint" role="alert">We couldn’t read this game’s link. Check your connection and try again.</p><button type="button" className="btn" onClick={retry}>Try again</button></div>;
  if (share === undefined) return <div className="mini-link"><p className="hint" role="status">One moment…</p></div>;
  const missed = mostMissed(scores).slice(0, 8);
  return (
    <div className="mini-link">
      {code ? (
        <>
          <p className="hint">Anyone with this link can play without an account. They just type a nickname.</p>
          <input className="mini-url" aria-label="Link to play" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
          <div className="mini-code">
            <span role="img" aria-label="QR code of the link" dangerouslySetInnerHTML={{ __html: svg }} />
            <div>
              <button type="button" className="btn primary" onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy link'}</button>
              <ShareOut link={url} title={title || miniName(game)} onSaid={setSaid} />
              <button type="button" className="btn" onClick={() => void print()}>Print the QR code</button>
              <button type="button" className="btn" disabled={busy} onClick={() => void off()}>Turn off the link</button>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="hint">Turn on a link to let anyone play without an account. Players type a nickname and see their score. You see the scores here.</p>
          {needs && <p className="hint">{needs}</p>}
          <button type="button" className="btn primary" disabled={busy || !!needs} onClick={() => void on()}>Turn on the link</button>
        </>
      )}
      <p className="mini-link-said" role="status">{said}</p>
      {(code || !!scores.length) && (
        <section aria-label="Scores">
          <h3>Scores</h3>
          {!scores.length ? <p className="hint">No scores yet. Share the link and you’ll see scores here when people finish.</p> : (
            <>
              <p className="mini-times">Played <b>{scores.length}</b> {scores.length === 1 ? 'time' : 'times'}</p>
              {!!missed.length && <><h4>Words people missed most</h4><ul className="mini-missed">{missed.map(([w, n]) => <li key={w}><span>{w}</span><b aria-label={`missed ${n} ${n === 1 ? 'time' : 'times'}`}>{n}</b></li>)}</ul></>}
              <table><thead><tr><th scope="col">Nickname</th><th scope="col">Score</th><th scope="col">Time</th></tr></thead>
                <tbody>{scores.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.score}<small>{s.right} of {s.total}</small></td><td>{miniTime(s.seconds)}</td></tr>)}</tbody></table>
              <button type="button" className="btn small-btn" disabled={busy} onClick={() => void clear()}>Delete the scores</button>
            </>
          )}
          <p className="hint">Each score is deleted after 30 days. These scores don’t count as marks.</p>
        </section>
      )}
    </div>
  );
}
