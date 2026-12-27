// Who an organisation lets its document links open for: its own teachers, or anyone signed in.
export const documentLinkPolicy = org => org?.policy?.docLinks === 'org' || (!org?.policy?.docLinks && org?.outside === 'org') ? 'org' : 'anyone';
