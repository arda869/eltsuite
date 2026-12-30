import { CantOpen } from '../components/CantOpen';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Wordmark } from '../components/Wordmark';
import { askThrough } from '../lib/aiVoice';
import { miniNeeds } from '../minigames/needs';
import { MiniPlayer } from '../minigames/MiniPlayer';
import { lookOf, MINI_SETTINGS, miniName, type MiniGame, type MiniResult } from '../minigames/model';
import { checkNickname, guestSounds, openGuest, sendResult } from '../minigames/share';
import { pictureOf } from '../minigames/worlds';
import { onGamePhone } from '../minigames/phone/phone';
import type { MiniPlay } from '../minigames/rules';
import '../minigames/mini-file.css';
import './minigame-page.css';

// What a minigame's link opens, for anyone, without an account: a nickname, then the game on the whole screen.
// One player at one device. The nickname is only in this page: nothing is kept in the browser.

const codeOf = (e: unknown) => String((e as { code?: string })?.code ?? '');
const GONE = 'We couldn’t find this game. Ask your teacher for a new link.';

export function MinigamePage() {
  const { code = '' } = useParams();
  const [game, setGame] = useState<MiniGame | null>(null), [problem, setProblem] = useState(''), [again, setAgain] = useState(false), [attempt, setAttempt] = useState(0);
  const [typed, setTyped] = useState(''), [name, setName] = useState(''), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    askThrough(code); // the server gives a player this game's words, and no others
    setProblem(''); setGame(null); setName('');
    openGuest(code).then((g) => {
      if (off) return;
      const whole = { ...g, settings: { ...MINI_SETTINGS, ...g.settings } } as MiniGame;
      if (miniNeeds(whole)) { setAgain(true); return setProblem('This game isn’t ready yet. Ask your teacher.'); }
      setGame(whole); document.title = g.title || miniName(g.game);
    }, (e) => {
      if (off) return;
      const c = codeOf(e);
      setAgain(!c.includes('not-found'));
      setProblem(c.includes('not-found') ? GONE : /failed-precondition|resource-exhausted/.test(c) ? (e as Error).message : 'We couldn’t open this game. Check your connection and try again.');
    });
    return () => { off = true; askThrough(''); };
  }, [code, attempt]);

  const enter = async (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return setWrong('Type a nickname.');
    setBusy(true); setWrong(''); from.current = door.current?.getBoundingClientRect() ?? null;
    try { setName(await checkNickname(typed)); } catch (x) { setWrong(codeOf(x).includes('invalid-argument') ? (x as Error).message : 'We couldn’t start. Check your connection and try again.'); }
    setBusy(false);
  };

  // On a phone the game grows out of this door and goes back to it. A game left half way carries on.
  const [phone] = useState(onGamePhone), door = useRef<HTMLDivElement>(null), from = useRef<DOMRect | null>(null), [play, setPlay] = useState<MiniPlay | null>(null);
  const onPhone = phone ? { saved: play, onPlay: setPlay, opened: { from: from.current, leave: () => { if (play?.d) setPlay(null); setName(''); } } } : {};

  // ---- the score goes to the teacher once for each game, and again if it couldn't
  const [sent, setSent] = useState<'' | 'sending' | 'yes' | 'full' | 'closed' | 'no'>('');
  const last = useRef<{ id: string; r: MiniResult } | null>(null);
  const send = useCallback(async () => {
    const it = last.current;
    if (!it) return;
    setSent('sending');
    let how: typeof sent;
    try { how = (await sendResult(code, name, it.id, it.r)).kept ? 'yes' : 'full'; } catch (e) { how = /not-found|failed-precondition/.test(codeOf(e)) ? 'closed' : 'no'; }
    if (last.current === it) setSent(how);
  }, [code, name]);
  const done = (r: MiniResult) => { last.current = { id: crypto.randomUUID(), r }; void send(); };
  const load = useMemo(() => {
    const ask = guestSounds(code), had = new Map<string, Promise<string>>();
    return (id: string) => { const p = had.get(id) ?? ask(id); had.set(id, p); p.catch(() => had.delete(id)); return p; };
  }, [code]);

  if (game && name) {
    const said = { '': '', sending: 'Sending your score…', yes: 'Your teacher can see your score.', full: 'This game’s score list is full, so your teacher won’t see this score.', closed: 'Your teacher has closed this game, so your score wasn’t sent.', no: 'We couldn’t send your score. Check your connection and try again.' }[sent];
    return (
      <main className="mini-guest is-playing">
        <h1 className="sr-only">{game.title || miniName(game.game)}</h1>
        <div className="mini-room"><div className="mini-stage">
          <MiniPlayer {...onPhone} game={game} fill learner load={load} onDone={done} aside={<div className="mini-sent" role="status">{said}{sent === 'no' && <button type="button" className="btn small-btn" onClick={() => void send()}>Try again</button>}</div>} />
        </div></div>
      </main>
    );
  }
  if (problem) return <CantOpen title={problem.split('. ')[0].replace(/\.$/, '')} actions={again && <button type="button" className="btn primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}>{problem.split('. ').slice(1).join('. ')}</CantOpen>;
  return (
    <main className={'mini-guest' + (game ? '' : ' no-game')}>
      {game && <img className="mini-behind" src={pictureOf(game.game, lookOf(game))} alt="" />}
      <div ref={door} className="mini-door">
        <Wordmark />
        {!game ? <p role="status">One moment…</p> : (
          <form onSubmit={(e) => void enter(e)} noValidate>
            {game.title && <p className="mini-kind">{miniName(game.game)}</p>}
            <h1>{game.title || miniName(game.game)}</h1>
            <label htmlFor="mini-nick">Nickname</label>
            <input id="mini-nick" value={typed} maxLength={20} autoComplete="off" autoCapitalize="words" spellCheck={false} aria-describedby="mini-about mini-wrong" aria-invalid={!!wrong} onChange={(e) => { setTyped(e.target.value); setWrong(''); }} />
            <p id="mini-about">Please don’t use your full name. Your teacher sees your nickname and your score.</p>
            <p id="mini-wrong" role="alert">{wrong}</p>
            <button type="submit" className="btn primary" disabled={busy}>Go to the game</button>
          </form>
        )}
      </div>
    </main>
  );
}
