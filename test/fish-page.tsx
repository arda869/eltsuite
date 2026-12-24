import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { useState } from 'react';
import { GoFish } from '../src/communicative/GoFishStage';
import { newCommunicativeActivity } from '../src/communicative/newActivity';
import type { FishState } from '../src/communicative/goFish';
import { configForLearner, initialActivity, stateForLearner, transition, type ActivityAction, type ActivityState } from '../src/communicative/state';
import { configFromNode, type ActivityConfig } from '../src/communicative/model';
import { MiniStyle } from '../src/minigames/together';

// One table of Go fish on a page of its own, for pictures and quick checks. Everybody's moves are made here
// (window.fishDo), and the screen shows what one of them sees.
// ?look=young|adult &people=4 &me=Mia (or teacher) &h=650 &motion=0
const q = new URLSearchParams(location.search), NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lee', 'Ken Ho', 'Ana Silva', 'Tom Baker'];
const node = newCommunicativeActivity('goFish'), config: ActivityConfig = configFromNode(node), people = NAMES.slice(0, Number(q.get('people') ?? 4)).map((name) => ({ id: name.split(' ')[0], name }));
const HANDS: Record<string, string[]> = { Mia: ['sandwich', 'nuts', 'grapes', 'milk', 'toast'], Leo: ['chocolate', 'orange', 'onion', 'water', 'butter'], Sara: ['lemon', 'pears', 'carrots', 'coffee', 'jam'], Ken: ['crisps', 'mushrooms', 'potatoes', 'juice', 'honey'] };
const id = (w: string) => config.items.find((i) => i.title === w)!.id;
function start(): ActivityState {
  let s = initialActivity(config, people); s = transition(config, s, { type: 'start' }, { id: 't', teacher: true }, Date.now());
  if (people.length === 4 && !q.get('shuffle')) { const f = s.fish as FishState; for (const p of people) f.hands[p.id] = HANDS[p.id].map(id); f.turn = f.seats.findIndex((x) => x.id === 'Mia'); if (q.get('wins')) f.wins = { Leo: 2, Mia: 1 }; }
  return s;
}
function Page() {
  const [s, set] = useState(start), me = q.get('me') ?? 'Mia', teacher = me === 'teacher';
  const act = (a: ActivityAction, who: string) => set((was) => transition(config, was, a, { id: who, teacher: who === 'teacher' }, Date.now()));
  Object.assign(window, { fishDo: act, fishId: id, fishState: s, fishItems: Object.fromEntries(config.items.map((i) => [i.id, i.match])) });
  const c = teacher ? config : configForLearner(config, s, me), mine = teacher ? s : stateForLearner(config, s, me);
  return <MiniStyle.Provider value={(q.get('look') as 'young') ?? 'young'}><div className="ca" style={{ height: '100dvh', padding: 0, margin: 0, border: 0, ['--accent' as string]: q.get('accent') ?? '#d98f63', ['--accent-text' as string]: q.get('strong') ?? '#8f4a2c' }}>
    <GoFish c={c} s={mine} selfId={me} teacher={teacher} canAct send={(a) => act(a, me)} classId="" colours={Object.fromEntries(people.map((p, i) => [p.id, i]))} drive={!teacher} /></div></MiniStyle.Provider>;
}
createRoot(document.getElementById('root')!).render(<Page />);
