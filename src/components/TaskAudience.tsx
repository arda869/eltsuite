import { NSelect } from './Select';
import { useState } from 'react';
import { familyOf, LEVELS, ROLE_NAMES, type Audience, type Dist, type GroupSet } from '../lib/groups';
import { definedFields } from '../lib/definedFields';
import { setTaskFlags, type Task } from '../lib/tasks';
import { Chevron } from './Chevron';
import { Avatar } from './avatars';
import { useClassAvatars } from '../lib/avatars';

type Person = { id: string; name: string };

// Task settings: the grouping learners work in, who sees the task, its versions, and how the versions
// are given out.
export function TaskAudience({
  classId,
  itemId,
  task,
  tasks,
  sets,
  roster,
  choices,
  onMakeVersion,
  onOpen,
  onOpenGroups,
  file = false,
}: {
  classId: string;
  itemId: string;
  task: Task;
  tasks: Task[];
  sets: GroupSet[];
  roster: Person[];
  choices: Record<string, string>;
  onMakeVersion: (label: string) => void;
  onOpen: (id: string) => void;
  onOpenGroups: (start?: string) => void;
  // A lesson file (My Files): no class list or groups, so everyone sees the task and versions are
  // given out the same way to everyone until the lesson is used in a class.
  file?: boolean;
}) {
  const fam = familyOf(tasks, task);
  const main = fam[0];
  const a: Audience = main.audience ?? { mode: 'all' };
  const d: Dist = main.dist ?? { mode: 'same', sameId: main.id };
  const setA = (next: Audience) => setTaskFlags(classId, itemId, main.id, { audience: definedFields(next) });
  const setD = (next: Partial<Dist>) => setTaskFlags(classId, itemId, main.id, { dist: definedFields({ ...d, ...next }) });
  const levels = fam.some((f) => f.variant && LEVELS.includes(f.variant));
  const [learnerOpen, setLearnerOpen] = useState(false);
  const firstSet = (main.grouping && sets.some((s) => s.id === main.grouping) ? main.grouping : undefined) ?? sets[0]?.id;
  const labelOf = (f: Task) => f.variant || 'A';
  const nextLabel = () => {
    if (levels) return LEVELS.find((l) => !fam.some((f) => f.variant === l)) ?? `Level ${fam.length + 1}`;
    return String.fromCharCode(65 + fam.length);
  };
  const versionPick = (value: string | undefined, onPick: (id: string) => void, label: string) => (
    <NSelect value={value ?? main.id} aria-label={label} onChange={(e) => onPick(e.target.value)}>
      {fam.map((f) => (
        <option key={f.id} value={f.id}>
          {levels || !/^[A-Z]$/.test(labelOf(f)) ? labelOf(f) : `Version ${labelOf(f)}`}
        </option>
      ))}
    </NSelect>
  );
  const setPick = (value: string | undefined, onPick: (id: string) => void) =>
    sets.length ? (
      <NSelect value={value ?? ''} aria-label="Group set" onChange={(e) => onPick(e.target.value)}>
        <option value="" disabled>
          Choose a group set
        </option>
        {sets.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </NSelect>
    ) : (
      <button type="button" className="btn small-btn" onClick={() => onOpenGroups('new')}>
        Make groups first
      </button>
    );
  const set = sets.find((s) => s.id === (a.mode === 'groups' ? a.groupSetId : d.groupSetId));
  const dSet = sets.find((s) => s.id === d.groupSetId);
  const audienceRoster = roster.filter((person) => {
    if (a.mode === 'all') return true;
    if (a.mode === 'learners') return (a.learnerIds ?? []).includes(person.id);
    return (set?.groups ?? []).some((group) => (a.groupIds ?? []).includes(group.id) && group.members.includes(person.id));
  });

  const grouping = main.grouping && sets.some((s) => s.id === main.grouping) ? main.grouping : null;
  // Choosing a grouping also sets the group set that groups and versions use, so one choice does both.
  const pickGrouping = (id: string | null) => setTaskFlags(classId, itemId, main.id, definedFields({
    grouping: id,
    audience: id && a.mode === 'groups' && a.groupSetId !== id ? definedFields({ ...a, groupSetId: id, groupIds: [] }) : undefined,
    dist: id && (d.mode === 'room' || d.mode === 'role') && d.groupSetId !== id ? definedFields({ ...d, groupSetId: id, roomMap: {} }) : undefined,
  }));
  const versionName = (f: Task) => (levels || !/^[A-Z]$/.test(labelOf(f)) ? labelOf(f) : `Version ${labelOf(f)}`);

  return (
    <div className="aud">
      {file ? (
        <div className="grp-cards">
          <GroupingCard on title="Whole class" sub="Everyone who joins" groups={[]} names={{}} />
          <span className="hint">In a class, you can choose a saved grouping, like pairs or groups of three.</span>
        </div>
      ) : (
        <div className="grp-cards" role="radiogroup" aria-label="Groupings">
          <GroupingCard on={!grouping} title="Whole class" sub={`${roster.length} ${roster.length === 1 ? 'learner' : 'learners'}`} groups={[{ id: 'all', name: '', members: roster.map((r) => r.id) }]} names={Object.fromEntries(roster.map((r) => [r.id, r.name]))} onPick={() => void pickGrouping(null)} />
          {sets.map((set) => (
            <GroupingCard key={set.id} on={grouping === set.id} title={set.name} sub={`${set.groups.length} ${set.groups.length === 1 ? 'group' : 'groups'}`} groups={set.groups} names={Object.fromEntries(roster.map((r) => [r.id, r.name]))} onPick={() => void pickGrouping(set.id)} onEdit={() => onOpenGroups(set.id)} />
          ))}
          <button type="button" className="grp-card grp-card--new" onClick={() => onOpenGroups('new')}>
            <span aria-hidden="true">+</span> Make a grouping
          </button>
        </div>
      )}

      <h2>Who sees this</h2>
      {file ? (
        <>
          <span className="seg small-seg" role="radiogroup" aria-label="Who sees this"><button type="button" role="radio" aria-checked="true" className="on">Everyone who joins</button></span>
          <span className="hint">In a class, you can also give tasks to groups or single learners.</span>
        </>
      ) : <>
      <span className="seg small-seg" role="radiogroup" aria-label="Who sees this">
        {(
          [
            ['all', 'Everyone'],
            ['groups', 'Groups'],
            ['learners', 'Learners'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={a.mode === k} className={a.mode === k ? 'on' : ''} onClick={() => setA(k === 'groups' ? { mode: k, groupSetId: a.groupSetId ?? firstSet, groupIds: a.groupIds ?? [] } : k === 'learners' ? { mode: k, learnerIds: a.learnerIds ?? [] } : { mode: 'all' })}>
            {label}
          </button>
        ))}
      </span>
      {a.mode === 'groups' && (
        <div className="aud-pick">
          {setPick(a.groupSetId, (id) => setA({ ...a, groupSetId: id, groupIds: [] }))}
          {set?.groups.map((g) => (
            <label key={g.id} className="pop-check">
              <input type="checkbox" checked={(a.groupIds ?? []).includes(g.id)} onChange={() => setA({ ...a, groupIds: (a.groupIds ?? []).includes(g.id) ? (a.groupIds ?? []).filter((x) => x !== g.id) : [...(a.groupIds ?? []), g.id] })} />
              {g.name} <span className="hint">{g.members.length}</span>
            </label>
          ))}
        </div>
      )}
      {a.mode === 'learners' && (
        <div className="aud-pick">
          <button type="button" className="btn link small" onClick={() => setLearnerOpen((v) => !v)}>
            {(a.learnerIds ?? []).length} of {roster.length} learners <Chevron open={learnerOpen} />
          </button>
          {learnerOpen &&
            roster.map((r) => (
              <label key={r.id} className="pop-check">
                <input type="checkbox" checked={(a.learnerIds ?? []).includes(r.id)} onChange={() => setA({ ...a, learnerIds: (a.learnerIds ?? []).includes(r.id) ? (a.learnerIds ?? []).filter((x) => x !== r.id) : [...(a.learnerIds ?? []), r.id] })} />
                {r.name}
              </label>
            ))}
        </div>
      )}
      {a.mode !== 'all' && <span className="hint">Other learners don’t see this task at all.</span>}
      </>}

      <h2>Versions</h2>
      {fam.length > 1 ? (
        <div className="aud-versions">
          {fam.map((f) => (
            <span key={f.id} className={'aud-version' + (f.id === task.id ? ' on' : '')}>
              <button type="button" className="aud-v-open" onClick={() => onOpen(f.id)} title="Open this version">
                {levels || !/^[A-Z]$/.test(labelOf(f)) ? labelOf(f) : `Version ${labelOf(f)}`}
              </button>
            </span>
          ))}
          <button type="button" className="btn dashed small-btn" onClick={() => onMakeVersion(nextLabel())}>
            + Another version
          </button>
          <label className="aud-rename">
            <span className="hint">Name of the open version</span>
            <input key={task.id} className="aud-v-label" defaultValue={labelOf(task)} aria-label="Version name" onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== labelOf(task) && setTaskFlags(classId, itemId, task.id, { variant: e.target.value.trim() })} />
          </label>
        </div>
      ) : (
        <div className="aud-versions">
          <span className="hint">Learners always see one task here, with the same title.</span>
          <button type="button" className="btn small-btn" onClick={() => onMakeVersion('B')}>
            Make version B
          </button>
          <button type="button" className="btn small-btn" onClick={() => onMakeVersion('Challenge')} title="Makes this task Standard and adds a Challenge version. Add Easier next.">
            Differentiate the activity
          </button>
        </div>
      )}

      {fam.length > 1 && file && (
        <>
          <h2>Give out versions</h2>
          <div className="aud-pick">Everyone gets {versionPick(d.sameId, (id) => setD({ sameId: id }), 'Version for everyone')}</div>
          <span className="hint">In a class, you can also give versions out per room, as role cards, or let learners choose.</span>
        </>
      )}
      {fam.length > 1 && !file && (
        <>
          <h2>Give out versions</h2>
          <NSelect className="aud-mode" value={d.mode} aria-label="How versions are given out" onChange={(e) => setD({ mode: e.target.value as Dist['mode'], groupSetId: d.groupSetId ?? firstSet, roleMap: d.roleMap?.length ? d.roleMap : fam.map((f) => f.id) })}>
            <option value="same">Same for everyone</option>
            <option value="room">Per room</option>
            <option value="role">Per person in each room (role cards)</option>
            <option value="choose">Learners choose{levels ? ' their level' : ''}</option>
            <option value="random">At random</option>
          </NSelect>
          {d.mode === 'random' && (
            <span className="aud-random">
              {fam.length === 2 ? `Half the class, chosen at random, gets ${versionName(fam[1]).replace(/^Version /, 'version ')}.` : `The class is split at random between the ${fam.length} versions.`}
            </span>
          )}
          {d.mode === 'same' && <div className="aud-pick">Everyone gets {versionPick(d.sameId, (id) => setD({ sameId: id }), 'Version for everyone')}</div>}
          {(d.mode === 'room' || d.mode === 'role') && <div className="aud-pick">{setPick(d.groupSetId, (id) => setD({ groupSetId: id, roomMap: {} }))}</div>}
          {d.mode === 'room' && dSet && (
            <div className="aud-map">
              {dSet.groups.map((g) => (
                <label key={g.id} className="aud-map-row">
                  <span>{g.name}</span>
                  {versionPick(d.roomMap?.[g.id], (id) => setD({ roomMap: { ...(d.roomMap ?? {}), [g.id]: id } }), g.name)}
                </label>
              ))}
            </div>
          )}
          {d.mode === 'role' && dSet && (
            <div className="aud-map">
              {(d.roleMap?.length ? d.roleMap : fam.map((f) => f.id)).map((tid, i, arr) => (
                <label key={i} className="aud-map-row">
                  <span>Learner {ROLE_NAMES[i]}</span>
                  {versionPick(tid, (id) => setD({ roleMap: arr.map((x, k) => (k === i ? id : x)) }), `Learner ${ROLE_NAMES[i]}`)}
                </label>
              ))}
              <span className="aud-roles">
                <button type="button" className="btn link small" disabled={(d.roleMap?.length ?? fam.length) >= ROLE_NAMES.length} onClick={() => setD({ roleMap: [...(d.roleMap?.length ? d.roleMap : fam.map((f) => f.id)), main.id] })}>
                  + Role
                </button>
                <button type="button" className="btn link small" disabled={(d.roleMap?.length ?? fam.length) <= 2} onClick={() => setD({ roleMap: (d.roleMap?.length ? d.roleMap : fam.map((f) => f.id)).slice(0, -1) })}>
                  − Role
                </button>
              </span>
              <span className="hint">Roles go in turn in each room. In a room with an extra learner, they get role A too. Change roles by dragging learners in Groups.</span>
            </div>
          )}
          {d.mode === 'choose' && (
            <>
              <label className="pop-check">
                <input type="checkbox" checked={d.canChange !== false} onChange={() => setD({ canChange: d.canChange === false })} />
                Learners can change after they start
              </label>
              {audienceRoster.length > 0 && (
                <div className="aud-map" aria-label="Learner version choices">
                  <span className="hint">Learner choices</span>
                  {audienceRoster.map((person) => {
                    const picked = fam.find((version) => version.id === choices[person.id]);
                    return (
                      <div className="aud-map-row" key={person.id}>
                        <span>{person.name}</span>
                        <span>{picked ? (levels || !/^[A-Z]$/.test(labelOf(picked)) ? labelOf(picked) : `Version ${labelOf(picked)}`) : 'Not chosen yet'}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
          {(d.mode === 'room' || d.mode === 'role') && <span className="hint">Learners who aren’t in a group get {levels ? labelOf(main) : `Version ${labelOf(main)}`}.</span>}
        </>
      )}
    </div>
  );
}

// One saved grouping as a card: its name, how many groups, and each group's learners as pictures.
function GroupingCard({ on, title, sub, groups, names, onPick, onEdit }: { on: boolean; title: string; sub: string; groups: { id: string; name: string; members: string[] }[]; names: Record<string, string>; onPick?: () => void; onEdit?: () => void }) {
  const { byLearner } = useClassAvatars();
  const shown = groups.slice(0, 4);
  return (
    <div className={'grp-card' + (on ? ' on' : '')}>
      {/* Without a choice to make (a lesson file), the card only says who does the task. */}
      {(() => { const Pick = onPick ? 'button' : 'div'; return (
      <Pick {...(onPick ? { type: 'button' as const, role: 'radio', 'aria-checked': on, onClick: onPick } : {})} className="grp-card__pick">
        <span className="grp-card__head"><b>{title}</b><span className="hint">{sub}</span></span>
        {shown.map((g) => (
          <span key={g.id} className="grp-card__group">
            {g.name && <span className="grp-card__name">{g.name}</span>}
            <span className="grp-card__faces">
              {g.members.slice(0, g.name ? 4 : 8).map((m) => <span key={m} className="grp-card__face" title={names[m] ?? ''}><Avatar k={byLearner[m]} name={names[m] ?? '?'} size={22} /></span>)}
              {g.members.length > (g.name ? 4 : 8) && <span className="grp-card__more">+{g.members.length - (g.name ? 4 : 8)}</span>}
              {!g.members.length && <span className="hint">{g.name ? 'No one yet' : 'No learners yet'}</span>}
            </span>
          </span>
        ))}
        {groups.length > shown.length && <span className="hint">and {groups.length - shown.length} more {groups.length - shown.length === 1 ? 'group' : 'groups'}</span>}
      </Pick>); })()}
      {onEdit && <button type="button" className="btn link small grp-card__edit" aria-label={`Edit ${title}`} onClick={onEdit}>Edit</button>}
    </div>
  );
}
