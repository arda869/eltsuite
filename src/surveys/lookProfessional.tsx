import type { DashProps, LookParts, PageProps } from './look';
import './look-professional.css';

// Professional, the look every survey starts with: fine type on warm paper, and one band of the survey's colour along the top
// that is full when the person has finished.

const Page = ({ at, i, n }: PageProps) => <div className="lkp-band" aria-hidden="true"><i style={{ width: at === 'end' ? '100%' : `${at === 'cover' ? 0 : ((i + 1) / (n + 1)) * 100}%` }} /></div>;
const Dash = ({ title }: DashProps) => <div className="lkp-dash" aria-hidden="true"><b>{title}</b></div>;
export const LOOK_PARTS: LookParts = { Page, Dash };
