import type { ReactNode } from 'react';
import { PhoneBack } from './PhoneBack';
import './phone.css';

// The one top row of something open on a phone: the way back, a small line above its name, and what is at the right.
// `middle` takes the place of the names, and `start` of the arrow.
export function PhoneHead({ back, start, small, title, middle, children }: { back?: { label: string; to?: string; onClick?: () => void }; start?: ReactNode; small?: ReactNode; title?: ReactNode; middle?: ReactNode; children?: ReactNode }) {
  return (
    <header className={'pho-head' + (middle ? ' has-middle' : '')}>
      {start ?? (back && <PhoneBack {...back} />)}
      {middle ?? <span className="pho-names">{small && <small>{small}</small>}<h2>{title}</h2></span>}
      {children && <span className="pho-head-end">{children}</span>}
    </header>
  );
}
