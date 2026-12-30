import './leave-window.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Select } from '../../components/Select';
import { WinActions } from '../../components/Window';
import { PLANS, libName, type Org } from '../../lib/admin';
import { leaveOrg, planLeaving, saidBy, type LeavingClass, type LeavingPlan } from '../../lib/leaveOrg';
import { GB, Sheet, fmtBytes, plural } from './ui';

const FREE_GB = PLANS.find((p) => p.k === 'free')?.gb ?? 1;
/** `from`: the organisation they are in now. */
export type Leaver = { uid: string; name: string; from: Org };

const list = (l: string[]) => (l.length < 3 ? l.join(' and ') : l.length === 3 ? `${l[0]}, ${l[1]} and ${l[2]}` : `${l.slice(0, 2).join(', ')} and ${l.length - 2} others`);
const about = (c: LeavingClass) => [c.level, plural(c.learners, 'learner'), c.status === 'archived' ? 'archived' : c.status === 'deleted' ? 'in the bin' : ''].filter(Boolean).join(' · ');

/** What leaving means, besides the classes. */
function facts(plans: [Leaver, LeavingPlan][], to: Org | null): string[] {
  const one = plans.length === 1, [who, p] = plans[0], name = one ? who.name : 'They';
  const own = plans.reduce((n, [, x]) => n + x.own, 0), over = plans.filter(([, x]) => x.usedBytes >= FREE_GB * GB), admins = plans.filter(([, x]) => x.admin), made = plans.flatMap(([, x]) => x.folders);
  const orgs = [...new Map(plans.map(([l]) => [l.from.id, l.from])).values()];
  return [
    `${one ? who.name : 'They'} ${one ? 'keeps' : 'keep'} their own files${own ? ` and ${plural(own, 'class', 'classes')} outside ${orgs.length === 1 ? orgs[0].name : 'the organisation'}` : ''}.`,
    to ? `${name} ${one ? 'gets' : 'get'} ${to.name}’s plan and space.` : `${name} ${one ? 'goes' : 'go'} on the free plan, with ${FREE_GB} GB${one ? '' : ' each'}.`,
    !to && over.length ? (one ? `${who.name} uses ${fmtBytes(p.usedBytes)}, so ${who.name} can’t add files until there’s room.` : `${list(over.map(([l]) => l.name))} ${over.length === 1 ? 'uses' : 'use'} more than that, and can’t add files until there’s room.`) : '',
    admins.length ? `${list(admins.map(([l]) => l.name))} ${admins.length === 1 ? 'stops being an admin' : 'stop being admins'} of ${list([...new Set(admins.map(([l]) => l.from.name))])}${to ? `, and ${admins.length === 1 ? 'becomes an admin' : 'become admins'} of ${to.name}` : ''}.` : '',
    orgs.length === 1 ? `${name} can’t open ${libName(orgs[0])} any more${made.length ? `, except ${made.length === 1 ? 'the folder' : 'the folders'} ${one ? who.name : 'they'} made there` : ''}. Files added there stay.` : '',
    made.length ? `${made.length === 1 ? 'The folder' : `The ${made.length} folders`} ${one ? who.name : 'they'} made in ${orgs.length === 1 ? libName(orgs[0]) : 'their organisation’s files'} ${made.length === 1 ? 'stays' : 'stay'} in ${one ? `${who.name}’s` : 'their'} own files too: ${list(made)}.` : '',
  ].filter(Boolean);
}

/** Before a teacher, or several, leave an organisation or move to another one (`to`): what goes, and who takes over each class. */
export function LeaveWindow({ who, to = null, byName, onClose, onDone }: { who: Leaver[]; to?: Org | null; byName: string; onClose: () => void; onDone: (m: string) => void }) {
  const [plans, setPlans] = useState<Record<string, LeavingPlan>>({});
  const [failed, setFailed] = useState(false);
  const [give, setGive] = useState<Record<string, string>>({});
  const [gone, setGone] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const left = useMemo(() => who.filter((l) => !gone.includes(l.uid)), [who, gone]);
  const besides = useCallback((l: Leaver) => who.filter((x) => x.from.id === l.from.id && x.uid !== l.uid).map((x) => x.uid), [who]);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const all = Object.fromEntries(await Promise.all(left.map(async (l) => [l.uid, await planLeaving(l.from.id, l.uid, besides(l))] as const)));
      setPlans(all);
      // A co-teacher is the likely one, so they stand there already. Somebody chosen who has gone since is taken off again.
      setGive((now) => Object.fromEntries(Object.values(all).flatMap((p) => p.classes.filter((c) => c.owns).map((c) => [c.id, p.others.some((o) => o.uid === now[c.id]) ? now[c.id] : c.helpers[0]?.uid ?? '']))));
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
  }, [left, besides]);
  useEffect(() => void load(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = left.filter((l) => plans[l.uid]).map((l) => [l, plans[l.uid]] as [Leaver, LeavingPlan]);
  const known = !!left.length && ready.length === left.length;
  const one = who.length === 1, name = one ? who[0].name : plural(who.length, 'teacher');
  const orgs = [...new Map(who.map((l) => [l.from.id, l.from])).values()], place = orgs.length === 1 ? orgs[0].name : 'their organisations';
  const all = [...new Map(ready.flatMap(([, p]) => p.classes).map((c) => [c.id, c])).values()];
  const over = ready.flatMap(([l, p]) => p.classes.filter((c) => c.owns).map((c) => ({ c, l, p })));
  const choose = over.filter((x) => !x.p.alone), nobody = over.filter((x) => x.p.alone);
  const goOn = all.filter((c) => !over.some((x) => x.c.id === c.id));
  const missing = choose.filter((x) => !give[x.c.id]).length;
  const options = (p: LeavingPlan, c?: LeavingClass) => p.others.map((o) => ({ v: o.uid, label: o.name, hint: c?.helpers.some((h) => h.uid === o.uid) ? 'Co-teacher of this class' : o.title }));
  const go = async () => {
    setError('');
    const needs: string[] = [];
    let done = true;
    for (const l of left) {
      setBusy(l.name);
      try {
        const r = await leaveOrg({ org: l.from.id, uid: l.uid, also: besides(l), ...(to ? { to: to.id } : {}), give, byName });
        needs.push(...r.needs);
        done = done && r.done;
        setGone((g) => [...g, l.uid]);
      } catch (e) {
        console.error(e);
        setBusy('');
        setError(`${left.length > 1 ? `${l.name} hasn’t left yet. ` : ''}${saidBy(e) || `We couldn’t ${to ? 'move' : 'remove'} ${l.name}. Check your connection and try again.`}`);
        await load();
        return;
      }
    }
    onDone([to ? `${name} ${one ? 'is' : 'are'} in ${to.name} now.` : `${name} ${one ? 'has' : 'have'} left ${place}.`, needs.length ? `${plural(needs.length, 'class has', 'classes have')} no teacher now.` : '', done ? '' : 'The last steps finish by themselves in a few minutes.'].filter(Boolean).join(' '));
  };
  return (
    <Sheet title={to ? `Move ${name} to ${to.name}?` : `Remove ${name} from ${place}?`} onClose={() => !busy && onClose()} wide steady>
      {failed ? (
        <p className="error" role="alert">We couldn’t check the classes. Nothing has changed. Check your connection and try again.</p>
      ) : !known ? (
        <p className="hint" role="status">Checking the classes…</p>
      ) : (
        <div className="lv">
          <p className="lv-say">
            {all.length
              ? `${one ? name : 'They'} ${one ? 'leaves' : 'leave'} ${plural(all.length, 'class', 'classes')} of ${place} and can’t open ${all.length === 1 ? 'that class' : 'those classes'} any more. If ${one ? `${name} is` : 'one of them is'} teaching a lesson there now, the lesson ends. The classes, lessons and learners’ work stay.`
              : `${one ? `${name} isn’t` : 'None of them is'} in a class of ${place}.`}{' '}
            You can’t undo this.
          </p>
          {choose.length > 0 && (
            <section aria-label="New teachers for the classes">
              <div className="lv-h">
                <h3>{choose.length === 1 ? 'Who takes over the class?' : 'Who takes over each class?'}</h3>
                {choose.length > 2 && orgs.length === 1 && <Select value="" placeholder="One teacher for all" options={options(choose[0].p)} onChange={(v) => setGive((g) => ({ ...g, ...Object.fromEntries(choose.map((x) => [x.c.id, v])) }))} label="One teacher for all the classes" />}
              </div>
              <ul className="lv-list">
                {choose.map(({ c, l, p }) => (
                  <li key={c.id}>
                    <span className="lv-c">
                      <b>{c.name}</b>
                      <span>{about(c)}{one ? '' : ` · ${l.name}`}</span>
                    </span>
                    <Select value={give[c.id] ?? ''} placeholder="Choose a teacher" options={options(p, c)} onChange={(v) => setGive((g) => ({ ...g, [c.id]: v }))} label={`New teacher for ${c.name}`} disabled={!!busy} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {goOn.length > 0 && <p className="hint">{list(goOn.map((c) => c.name))} already {goOn.length === 1 ? 'has' : 'have'} another teacher.</p>}
          {nobody.length > 0 && (
            <section className="lv-none" aria-label="Classes that will have no teacher">
              <h3>{nobody.length === 1 ? 'This class will have no teacher' : 'These classes will have no teacher'}</h3>
              <p>
                Nobody else is a teacher in {list([...new Set(nobody.map((x) => x.l.from.name))])}. The learners can still open their work. Admins see {nobody.length === 1 ? 'the class' : 'the classes'} in Classes, under Without a teacher, and can choose a teacher there later.
              </p>
              <ul className="lv-list">
                {nobody.map(({ c }) => (
                  <li key={c.id}>
                    <span className="lv-c">
                      <b>{c.name}</b>
                      <span>{about(c)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-label="What else changes">
            <h3>What else changes</h3>
            <ul className="lv-facts">{facts(ready, to).map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <WinActions note={known && missing ? <span role="status">Choose a teacher for {missing === 1 ? 'one more class' : `${missing} more classes`}.</span> : undefined}>
        <button type="button" className="btn" disabled={!!busy} onClick={onClose}>
          Cancel
        </button>
        {failed ? (
          <button type="button" className="btn primary" onClick={() => void load()}>
            Try again
          </button>
        ) : (
          <button type="button" className={'btn ' + (to ? 'primary' : 'danger')} disabled={!known || !!missing || !!busy} onClick={() => void go()}>
            {busy ? `${to ? 'Moving' : 'Removing'} ${busy}…` : to ? 'Move' : 'Remove'}
          </button>
        )}
      </WinActions>
    </Sheet>
  );
}
