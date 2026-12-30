import type { ReactNode } from 'react';
import { Lines, Said } from './Coming';
import './next-banner.css';
import './phone-class.css';

/** A class on a phone while its lessons are on their way: its tabs, and the place of what comes under them (Coming.tsx). */
export const ClassComing = ({ tabs }: { tabs: ReactNode }) => <>
  {tabs}
  <Said>Opening the class…</Said>
  <div className="ch-next is-coming" aria-hidden="true" />
  <div className="cw-topic coming-rows" aria-hidden="true">{[0, 1, 2].map((n) => <div key={n} className="coming-row"><Lines n={2} /></div>)}</div>
</>;
