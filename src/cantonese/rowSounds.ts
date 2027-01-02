import { useEffect, useRef, useState } from 'react';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import { lessMotion } from '../lib/motion';
import { keptSound, soundDocOf, sorry, speak as speakNow, type Phrase, type Words } from './data';
import { useStudies, type Doing } from './log';
import { NOT_PLAYED, usePlayer, voiceFrom, type Sound } from './sound';
import { levelOf } from '../../functions/cantonese/levels.js';

// Hearing a phrase from the list, without opening it. The sounds of the rows on the screen are fetched ahead, one at a
// time, so that a press starts at once. While one plays, the tone marks of its row fill one after the other with the voice.

const have = new Map<string, Promise<Sound>>();
export function soundOf(uid: string, p: Words, voice?: string) {
  const key = [uid, p.id, voice ?? '', p.second ? 2 : 1, p.number ? 'n' : '', p.text, p.jyutping].join('|'), was = have.get(key);
  if (was) return was;
  const made = soundDocOf(uid, p, voice).then((d) => voiceFrom(`${p.id}|${d.voice}|${d.text}|${d.jyutping}|${d.made}|${d.timed ?? ''}`, d.audio, syllablesOf(d.jyutping), d.spans, d.joined));
  have.set(key, made);
  made.catch(() => have.delete(key));
  if (have.size > 60) have.delete(have.keys().next().value!);
  return made;
}

export function useRowSounds(uid: string, phrases: Phrase[], voice: string | undefined, /** In an exercise, hearing is a part of it and no line of its own. */ quiet = false) {
  const player = usePlayer(), { log, hear } = useStudies(), [on, setOn] = useState<{ id: string; waiting: boolean } | null>(null), [problem, setProblem] = useState(''), rows = useRef(new Map<string, HTMLElement>()), seen = useRef(new Set<string>()), asked = useRef(0), line = useRef<{ id: string; doing: Doing } | null>(null);
  const all = useRef({ phrases, voice }); all.current = { phrases, voice };
  // Ahead: only what is on the screen now, and nothing while the service asks us to wait.
  const busy = useRef(false), until = useRef(0), eye = useRef<IntersectionObserver | null>(null);
  const ahead = async () => {
    if (busy.current) return;
    busy.current = true;
    const tried = new Set<string>(), { voice } = all.current;
    while (Date.now() >= until.current) {
      const some = all.current.phrases.filter((x) => seen.current.has(x.id) && !tried.has(x.id) && x.jyutping && x.state !== 'waiting').slice(0, 12);
      if (!some.length) break;
      some.forEach((p) => tried.add(p.id));
      try {
        // What is kept costs nothing. Only what isn't there yet is made, together.
        const none = (await Promise.all(some.map(async (p) => ((await keptSound(uid, p, voice)) ? '' : p.id)))).filter(Boolean);
        const failed = none.length ? (await speakNow({ phrases: none, ...(voice ? { voice } : {}) })).data.failed ?? [] : [];
        for (const p of some) { if (!seen.current.has(p.id) || failed.includes(p.id)) continue; await soundOf(uid, p, voice); await new Promise((r) => setTimeout(r, 30)); }
      } catch { until.current = Date.now() + 60_000; }
    }
    busy.current = false;
  };
  useEffect(() => {
    const e = new IntersectionObserver((list) => { for (const x of list) { const id = (x.target as HTMLElement).dataset.row!; if (x.isIntersecting) seen.current.add(id); else seen.current.delete(id); } window.setTimeout(() => void ahead(), 250); }, { rootMargin: '80px' });
    eye.current = e; rows.current.forEach((el) => e.observe(el));
    return () => e.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => line.current?.doing.end(), []);

  const press = async (p: Phrase) => {
    const mine = ++asked.current;
    if (on?.id === p.id) { player.stop(); setOn(null); return; }
    player.stop(); setProblem(''); setOn({ id: p.id, waiting: true });
    try {
      const sound = await soundOf(uid, p, all.current.voice);
      if (asked.current !== mine) return;
      setOn({ id: p.id, waiting: false });
      player.play([{ who: 'voice', sound, from: 0, to: sound.secs }]);
      playing.current = sound;
      if (quiet) return;
      const level = levelOf(hear.progress[p.id]);
      if (line.current && line.current.id === p.id && !line.current.doing.ended) line.current.doing.again();
      else { line.current?.doing.end(); line.current = { id: p.id, doing: log.begin(p, 'listened', { from: 'list', level, side: 'hear' }) }; }
    } catch (e) { if (asked.current === mine) { setOn(null); setProblem(sorry(e, 'We couldn’t play that just now. Check your connection and try again.')); } }
  };
  const playing = useRef<Sound | null>(null), was = useRef(false);
  useEffect(() => { if (was.current && !player.playing) { setOn((o) => (o?.waiting ? o : null)); line.current?.doing.pause(); } was.current = !!player.playing; }, [player.playing]);
  // The marks fill from the sound's own clock.
  useEffect(() => {
    const row = on && !on.waiting ? rows.current.get(on.id) : null, sound = playing.current;
    if (!row || !sound || !player.playing) return;
    const marks = [...row.querySelectorAll<SVGPathElement>('.cy-tone-line:not(.is-ghost)')], still = lessMotion(row);
    let frame = 0;
    const paint = () => {
      const t = player.now()?.t ?? 0;
      marks.forEach((m, i) => { const s = sound.spans[i]; if (!s) return; const f = Math.max(0, Math.min(1, (t - s.start) / Math.max(0.05, s.end - s.start))), full = still ? (t >= s.start ? 1 : 0) : f; m.style.strokeDasharray = full >= 1 ? '' : `${full} 2`; m.style.opacity = full > 0 ? '' : '0'; });
      frame = requestAnimationFrame(paint);
    };
    row.setAttribute('data-plays', ''); paint();
    return () => { cancelAnimationFrame(frame); row.removeAttribute('data-plays'); marks.forEach((m) => { m.style.strokeDasharray = ''; m.style.opacity = ''; }); };
  }, [on, player.playing, player]);
  const row = (id: string) => (el: HTMLElement | null) => { const old = rows.current.get(id); if (old && old !== el) eye.current?.unobserve(old); if (el) { rows.current.set(id, el); eye.current?.observe(el); } else { rows.current.delete(id); seen.current.delete(id); } };
  return { row, press, on, problem: problem || (player.failed ? NOT_PLAYED : '') };
}
