import { useState } from 'react';
import { LIMITS, orgLimit, orgUsed, saveOrgLimits, type LimitKey, type Org, type OrgClass, type OrgLimits } from '../../lib/admin';
import { AskEltSuite } from './AskEltSuite';
import { Meter, Panel, useNote } from './ui';

// An organisation's limits, set by a super admin: teachers, classes, learners, call minutes a
// month (space is on its own below them). Its admins see them here with what is used; the app and the database rules stop
// anyone going past them (see firestore.rules, orgHasRoom and countedIn).
export function OrgLimitsPanel({ org, classes, owner, note }: { org: Org; /** Its classes, as they are now. */ classes: OrgClass[]; owner: boolean; note: (what: string, detail?: string) => void }) {
  const today = { classes: classes.length, learners: classes.reduce((n, c) => n + (c.learnerCount ?? 0), 0) };
  const [edit, setEdit] = useState(false);
  const saved = () => Object.fromEntries(LIMITS.map(({ k }) => [k, orgLimit(org, k)?.toString() ?? ''])) as Record<LimitKey, string>;
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [toast, say] = useNote();
  const bad = LIMITS.some(({ k }) => draft[k].trim() !== '' && !(Number(draft[k]) >= 0 && Number.isInteger(Number(draft[k]))));
  const save = async () => {
    if (bad || busy) return;
    setBusy(true);
    const next: OrgLimits = {};
    for (const { k } of LIMITS) if (draft[k].trim() !== '') next[k] = Number(draft[k]);
    try {
      await saveOrgLimits(org, next, today);
      note('Changed the organisation’s limits', LIMITS.map(({ k, label }) => `${label}: ${next[k] ?? 'no limit'}`).join(', '));
      setEdit(false);
    } catch {
      say('We couldn’t save the limits. Check your connection and try again.');
    }
    setBusy(false);
  };
  const month = new Date().toLocaleDateString('en-GB', { month: 'long' });
  return (
    <Panel
      title="Limits"
      action={
        owner && !edit ? (
          <button type="button" className="btn small-btn" onClick={() => { setDraft(saved()); setEdit(true); }}>
            Change limits
          </button>
        ) : !owner ? (
          <AskEltSuite org={org.name} subject="raise a limit" about={`Tell us which limit to raise for ${org.name}, and the new number. We’ve started the email for you.`} say={[`Please raise a limit for ${org.name}.`, '', 'Which limit: ', 'What we need: ']} />
        ) : undefined
      }
    >
      <p className="hint lim-lede">{owner ? `Limits for ${org.name}. Leave one empty for no limit. Its admins can see them but can’t change them.` : `Limits for ${org.name}. ELT Suite sets them.`}</p>
      <ul className="lim-list">
        {LIMITS.map(({ k, label, unit, about }) => {
          const limit = orgLimit(org, k);
          // With a limit, the count it is held to. Without one nothing is counted as it is added, only every 15 minutes
          // (scripts/space.mjs), so the figure comes from the classes themselves.
          const used = limit === null && k === 'classes' ? today.classes : limit === null && k === 'learners' ? today.learners : orgUsed(org, k);
          return (
            <li key={k} className="lim-row">
              <span className="lim-t">
                <b>{label}</b>
                <span>{k === 'callMinutes' ? `${about} This month: ${month}${org.usage?.recordedMinutes ? `, with ${org.usage.recordedMinutes} recorded` : ''}.` : about}</span>
              </span>
              {edit ? (
                <input className="hq-in lim-in" type="number" min={0} inputMode="numeric" placeholder="No limit" aria-label={`${label}: limit`} value={draft[k]} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} />
              ) : (
                <span className="lim-v">
                  {limit === null ? (
                    <span className="lim-n">
                      {used} {used !== 1 ? unit : k === 'classes' ? 'class' : unit.slice(0, -1)} <span className="lim-of">· no limit</span>
                    </span>
                  ) : (
                    <>
                      <Meter used={used} of={Math.max(limit, 0.0001)} small />
                      <span className={'lim-n' + (used >= limit ? ' full' : '')}>
                        {used} of {limit}
                        {used >= limit ? ' · full' : ''}
                      </span>
                    </>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {edit && (
        <div className="lim-acts">
          {bad && <span className="hint">Use whole numbers, or leave one empty.</span>}
          <button type="button" className="btn" onClick={() => setEdit(false)}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={bad || busy} onClick={() => void save()}>
            {busy ? 'One moment…' : 'Save limits'}
          </button>
        </div>
      )}
      {toast}
    </Panel>
  );
}
