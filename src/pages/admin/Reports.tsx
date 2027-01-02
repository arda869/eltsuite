import { useState, type ReactNode } from 'react';
import { UiIcon } from '../../components/UiIcon';
import { PageHead } from './ui';
import { ReportList } from './ReportList';
import type { Org } from '../../lib/admin';

// The Reports page in Organisation admin and Super Admin. The list itself is ReportList.tsx, which teachers have too.
export function Reports({ org, orgs, wordsToo }: { org?: { id: string; name: string }; orgs?: Org[]; wordsToo?: (count: (n: number) => void) => ReactNode }) {
  const [words, setWords] = useState<number | null>(null);
  return (
    <div className="hq-page">
      <PageHead title="Reports" lede={org ? 'What teachers and learners have reported. The person who is reported isn’t told who sent the report.' : 'Reports with no organisation, about an admin or somebody from outside, and reports nobody answered in 24 hours.'} />
      {words === 0 && <p className="rq-empty-list" role="status"><UiIcon name="info" size={16} /> <span>The list of words we don’t allow is empty, so no message is stopped yet. Add words at the bottom of this page.</span></p>}
      <ReportList org={org} orgs={orgs} />
      <p className="hint rq-info"><UiIcon name="info" size={15} /> <span>{org ? 'The class’s teachers read reports about their learners too. New reports also come by email. If nobody answers in 24 hours, the report comes to the ELT Suite team. Closed reports are deleted after 90 days, unless somebody keeps them.' : 'New reports also come to super admins by email. Closed reports are deleted after 90 days, unless somebody keeps them.'}</span></p>
      {wordsToo?.(setWords)}
    </div>
  );
}
