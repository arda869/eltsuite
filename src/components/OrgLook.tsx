import { useMyOrg } from '../lib/admin';

// An organisation's logo in the top bar of every page. It has no colour of its own: each app has its
// colour, and classes keep theirs.
export function OrgLogo() {
  const org = useMyOrg();
  const src = org?.brand?.wide || org?.brand?.logo;
  if (!org || !src) return null;
  return (
    <span className={'org-logo' + (org.brand?.wide ? ' wide' : '')}>
      <img src={src} alt={org.name} title={org.name} />
    </span>
  );
}
