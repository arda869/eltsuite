import { safeUrl } from '../editor/linkUrl';

/** The address as it is opened, or '' when it can't be: a teacher often leaves out https. */
export const linkUrl = (typed: string) => {
  const u = typed.trim(), full = /^[a-z][a-z\d+.-]*:/i.test(u) ? u : u ? `https://${u}` : '';
  if (!safeUrl(full)) return '';
  try { const x = new URL(full); return x.hostname.includes('.') && !x.username ? x.href : ''; } catch { return ''; }
};
