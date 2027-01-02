import { Window } from './Window';
import { NSelect } from './Select';
import { UiIcon } from './UiIcon';
import { ask } from '../lib/ask';
import { byTouch } from '../lib/touch';
import { tr } from '../lib/terms';
import { useEffect, useState } from 'react';
import { shortName } from '../lib/shortNames';
import { addGroupSet, autoGroups, averageScores, deleteGroupSet, groupsByScore, hereOr, newGroup, saveGroupSet, sizedName, ROLE_NAMES, type Group, type GroupSet } from '../lib/groups';

type Person = { id: string; name: string };

// Group sets for a class: make them at random, by level or by hand, and drag learners between groups.
// Inside a room, the order gives each learner's role (A, B, C…) for role cards.
// `here`: the learners in the lesson being taught now. New groups are made from them, unless the teacher includes everyone.
// `start`: the set to open first, or 'new' to start making one (from a task's Who works together).
export function GroupsDialog({ classId, roster, here, sets, activeId, onActivate, steady, onClose, start }: { classId: string; roster: Person[]; here?: string[]; sets: GroupSet[]; activeId?: string | null; onActivate?: (id: string | null) => void; /** The task on screen is done in groups: some are always in use. */ steady?: boolean; onClose: () => void; start?: string }) {
  const [sel, setSel] = useState<string | null>((start && start !== 'new' ? start : null) ?? activeId ?? sets[0]?.id ?? null);
  const [making, setMaking] = useState(!sets.length || start === 'new');
  const set = sets.find((s) => s.id === sel);
  // Made by itself for one lesson (lib/teachCopies.ts): in the list only while it is the one in use.
  const shown = sets.filter((s) => !s.auto || !s.name.endsWith('(this lesson)') || s.id === activeId || s.id === sel);
  useEffect(() => {
    if (!sel && sets.length) setSel(sets[0].id);
  }, [sets, sel]);

  return (
    <Window steady title="Groups" label="Groups" sub="Save different ways to split the class. An online lesson starts with the groups you’re using." size="lg" className="groups-dialog" onClose={onClose} contained>
      <div className="gd-body">
          <nav className="gd-sets" aria-label="Saved groups">
            {shown.map((s) => (
              <button key={s.id} type="button" className={'gd-set' + (s.id === sel && !making ? ' on' : '')} onClick={() => (setSel(s.id), setMaking(false))}>
                <span>{s.name}</span>
                <span className="hint gd-who">{s.groups.filter((g) => g.members.length).map((g) => g.members.map((m) => { const name = roster.find((r) => r.id === m)?.name; return name ? shortName(name, roster.map((r) => r.name)) : 'Learner'; }).join(', ')).join(' · ')}</span>
                <span className="hint">
                  {s.groups.length} {s.groups.length === 1 ? 'group' : 'groups'}
                  {s.id === activeId ? ' · in use' : ''}
                </span>
              </button>
            ))}
            <button type="button" className={'btn dashed' + (making ? ' on' : '')} onClick={() => setMaking(true)}>
              <UiIcon name="plus" size={16} /> Make groups
            </button>
          </nav>
          <div className="gd-main">
            {making ? (
              <NewSet
                classId={classId}
                roster={roster}
                here={here}
                count={sets.length}
                onMade={(id) => {
                  setSel(id);
                  setMaking(false);
                }}
              />
            ) : set ? (
              <SetEditor key={set.id} classId={classId} set={set} roster={roster} active={set.id === activeId} steady={steady} onActivate={onActivate} onDeleted={() => setSel(null)} />
            ) : (
              <p className="hint">No groups yet. Press Make groups to split the class.</p>
            )}
          </div>
        </div>
    </Window>
  );
}

function NewSet({ classId, roster, here, count, onMade }: { classId: string; roster: Person[]; here?: string[]; count: number; onMade: (id: string) => void }) {
  const [typed, setName] = useState<string | null>(null);
  const [how, setHow] = useState<'size' | 'level' | 'empty'>('size');
  const [size, setSize] = useState(2);
  const [n, setN] = useState(2);
  const [busy, setBusy] = useState(false);
  // Named after what is in it, until the teacher types a name.
  const name = typed ?? (count ? `Groups ${count + 1}` : how === 'size' ? `Groups of ${size === 2 ? 'two' : size}` : how === 'level' ? 'Level groups' : 'Groups');
  const everyone = roster.map((r) => r.id), present = hereOr(here, everyone), some = present.length < everyone.length;
  const [all, setAll] = useState(false);
  const ids = all ? everyone : present;
  async function make() {
    setBusy(true);
    try {
      let groups: Group[];
      if (how === 'size') groups = autoGroups(ids, size);
      else if (how === 'level') groups = groupsByScore(ids, await averageScores(classId).catch(() => ({})), n);
      else groups = [newGroup(1), newGroup(2)];
      const ref = await addGroupSet(classId, { name: name.trim() || 'Groups', groups });
      onMade(ref.id);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="gd-new">
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Tuesday’s groups" />
      </label>
      <div className="gd-how" role="radiogroup" aria-label="How to make the groups">
        {(
          [
            ['size', 'Random groups of', 'If learners are left over, they join one of the groups.'],
            ['level', 'Level groups', 'Learners with similar scores work together.'],
            ['empty', 'I’ll choose the groups', byTouch() ? 'Start with two empty groups and put learners in them.' : 'Start with two empty groups and drag learners into them.'],
          ] as const
        ).map(([k, label, hint]) => (
          <label key={k} className={'gd-opt' + (how === k ? ' on' : '')}>
            <input type="radio" name="how" checked={how === k} onChange={() => setHow(k)} />
            <span>
              <strong>{label}</strong>
              {k === 'size' && (
                <span className="hint">
                  <NSelect aria-label="How many in a group" value={size} onChange={(e) => setSize(Number(e.target.value))} onClick={() => setHow('size')}>
                    {[2, 3, 4, 5, 6].map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </NSelect>
                </span>
              )}
              {k === 'level' && (
                <span className="hint">
                  {' '}
                  <NSelect value={n} onChange={(e) => setN(Number(e.target.value))} onClick={() => setHow('level')}>
                    {[2, 3, 4].map((x) => (
                      <option key={x} value={x}>
                        {x} groups
                      </option>
                    ))}
                  </NSelect>
                </span>
              )}
              {hint && <span className="hint gd-opt-hint">{hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {some && <label className="check-row">
        <input type="checkbox" checked={all} disabled={how === 'empty'} onChange={(e) => setAll(e.target.checked)} />
        <span>{tr('Include learners who aren’t here')}</span>
      </label>}
      {!roster.length && <span className="hint">Add learners to the class first.</span>}
      <button type="button" className="btn primary" disabled={busy || (!roster.length && how !== 'empty')} onClick={make} style={{ alignSelf: 'flex-start' }}>
        Make the groups
      </button>
    </div>
  );
}

function SetEditor({ classId, set, roster, active, steady, onActivate, onDeleted }: { classId: string; set: GroupSet; roster: Person[]; active: boolean; steady?: boolean; onActivate?: (id: string | null) => void; onDeleted: () => void }) {
  const [groups, setGroups] = useState<Group[]>(set.groups);
  const [drag, setDrag] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => setGroups(set.groups), [set.groups]);
  const nameOf = (id: string) => roster.find((r) => r.id === id)?.name ?? 'Learner';
  const placed = new Set(groups.flatMap((g) => g.members));
  const loose = roster.filter((r) => !placed.has(r.id)).map((r) => r.id);
  const save = (next: Group[]) => {
    setGroups(next);
    saveGroupSet(classId, set.id, { groups: next }).catch((e) => console.error(e));
  };
  // Move a learner into a group (or out of all groups), before another learner if given.
  const move = (lid: string, to: string | null, before?: string) => {
    const next = groups.map((g) => ({ ...g, members: g.members.filter((m) => m !== lid) }));
    if (to) {
      const g = next.find((x) => x.id === to)!;
      const at = before ? g.members.indexOf(before) : -1;
      if (at >= 0) g.members.splice(at, 0, lid);
      else g.members.push(lid);
    }
    save(next);
    setPicked(null);
  };
  const chip = (lid: string, gid: string | null, i: number) => (
    <button
      key={lid}
      type="button"
      draggable
      className={'gd-chip' + (picked === lid ? ' picked' : '') + (drag === lid ? ' dragging' : '')}
      onDragStart={(e) => {
        setDrag(lid);
        e.dataTransfer.setData('text/plain', lid);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={() => (setDrag(null), setOver(null))}
      onDragOver={(e) => gid && e.preventDefault()}
      onDrop={(e) => {
        if (!gid) return;
        e.preventDefault();
        e.stopPropagation();
        const id = e.dataTransfer.getData('text/plain');
        if (id && id !== lid) move(id, gid, lid);
        setOver(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        setPicked(picked === lid ? null : lid);
      }}
      aria-pressed={picked === lid}
      title={byTouch() ? undefined : 'Drag to another group, or click and then click a group'}
    >
      {gid && <span className="gd-role">{ROLE_NAMES[i % ROLE_NAMES.length]}</span>}
      {nameOf(lid)}
    </button>
  );
  const zone = (gid: string | null, children: React.ReactNode, cls: string) => (
    <div
      key={gid ?? 'loose'}
      className={cls + (over === (gid ?? 'loose') ? ' over' : '') + (picked ? ' can-drop' : '')}
      onDragOver={(e) => (e.preventDefault(), setOver(gid ?? 'loose'))}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        const id = e.dataTransfer.getData('text/plain');
        if (id) move(id, gid);
        setOver(null);
      }}
      onClick={() => picked && move(picked, gid)}
    >
      {children}
    </div>
  );

  return (
    <div className="gd-edit">
      <div className="gd-edit-head">
        <input className="gd-name" defaultValue={set.name} aria-label="Name of these groups" onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== set.name && saveGroupSet(classId, set.id, { name: e.target.value.trim() })} />
        {onActivate && (
          <button type="button" className={'btn small-btn' + (active ? ' on-accent' : '')} disabled={active && steady} onClick={() => onActivate(active ? null : set.id)}>
            {active ? (steady ? 'In use' : 'In use · stop') : 'Use in this lesson'}
          </button>
        )}
        <button type="button" className="btn small-btn" title="Mix the learners into new random groups of the same sizes" onClick={() => {
          const all = groups.flatMap((g) => g.members).sort(() => Math.random() - 0.5);
          let k = 0;
          save(groups.map((g) => ({ ...g, members: g.members.map(() => all[k++]) })));
        }}>
          Shuffle
        </button>
        <button type="button" className="btn link small" onClick={() => void ask(`Delete the groups “${set.name}”? Learners stay in the class. You can’t undo this.`, { ok: 'Delete groups' }).then((ok) => { if (ok) deleteGroupSet(classId, set.id).then(onDeleted); })}>
          Delete groups
        </button>
      </div>
      <span className="hint" role="status">{!byTouch() ? 'Drag learners between groups.' : picked ? `Now tap the group for ${nameOf(picked)}.` : 'Tap a learner, then tap a group.'} Their order in the group decides their role cards (A, B, C…).</span>
      <div className="gd-groups">
        {groups.map((g) =>
          zone(
            g.id,
            <>
              <span className="gd-group-head">
                <input
                  className="gd-group-name"
                  key={sizedName(g.name, g.members.length)}
                  defaultValue={sizedName(g.name, g.members.length)}
                  aria-label="Group name"
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== sizedName(g.name, g.members.length) && save(groups.map((x) => (x.id === g.id ? { ...x, name: e.target.value.trim() } : x)))}
                />
                <span className="hint">{g.members.length}</span>
                <button type="button" className="icon-btn" aria-label="Remove group" onClick={(e) => (e.stopPropagation(), save(groups.filter((x) => x.id !== g.id)))}>
                  <UiIcon name="close" size={14} />
                </button>
              </span>
              <span className="gd-members">
                {g.members.map((m, i) => chip(m, g.id, i))}
                {!g.members.length && <span className="hint gd-empty">{byTouch() ? 'No learners yet' : 'Drop learners here'}</span>}
              </span>
            </>,
            'gd-group',
          ),
        )}
        <button type="button" className="gd-add" onClick={() => save([...groups, newGroup(groups.length + 1)])}>
          <UiIcon name="plus" size={16} /> Group
        </button>
      </div>
      {zone(
        null,
        <>
          <span className="eyebrow">Not in a group · {loose.length}</span>
          <span className="gd-members">{loose.length ? loose.map((m, i) => chip(m, null, i)) : <span className="hint">Everyone is in a group.</span>}</span>
        </>,
        'gd-loose',
      )}
    </div>
  );
}
