import type { ReactNode, Ref } from 'react';
import { usePhone } from '../../lib/useMedia';
import { PhoneSheet } from './PhoneSheet';

/** What your picture at the top opens, a teacher's and a learner's: a menu under it on a computer, the usual sheet on a phone. */
export function AccountPanel({ box, className = '', onClose, children }: { box: Ref<HTMLDivElement>; className?: string; onClose: () => void; children: ReactNode }) {
  const phone = usePhone(), menu = <div ref={phone ? undefined : box} className={('menu ' + className).trim()} role="menu" aria-label={phone ? 'Account' : undefined}>{children}</div>;
  return phone ? <PhoneSheet title="Account" className="account-sheet" onClose={onClose}>{menu}</PhoneSheet> : menu;
}
