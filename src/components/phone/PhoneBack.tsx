import { Link } from 'react-router-dom';
import './phone.css';

// The thin arrow at the top left of a phone: up one step. `to` is the place it goes to, and `label` its name.
export function PhoneBack({ label, to, state, onClick }: { label: string; to?: string; state?: unknown; onClick?: () => void }) {
  const arrow = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>;
  const name = `Back to ${label}`;
  return to !== undefined ? <Link className="pho-back" to={to} state={state} aria-label={name} onClick={onClick}>{arrow}</Link> : <button type="button" className="pho-back" aria-label={name} onClick={onClick}>{arrow}</button>;
}
