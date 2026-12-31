// Invitation copy approved from the user's Drive document. Pure builders: no mail is sent here.
import { frame, pad, h1, h2, hero, p, small, button, list, rule, code as codeBlock, esc, SITE } from './email-layout.js';
import { readFileSync } from 'node:fs';
import { fromTemplate } from '../emails/render.js';
import { EMAIL } from '../emails/catalogue.js';
const copy = JSON.parse(readFileSync(new URL('./invitation-copy.json', import.meta.url), 'utf8'));
const intro = copy.intro;
const lesson = hero(`${SITE}/email/lesson.jpg`, 'One lesson as a game on a big screen, on a learner’s phone and as a printed worksheet');
const benefits = (full = true) => copy.benefits.map(s => full ? s : s.replace(', and you see their answers as they come in', '').replace(', with a recap for learners afterwards', ''));
const greeting = (name) => name?.trim() ? `Hello ${name.trim().split(/\s+/)[0]},` : 'Hello,';
const firstOf = (name) => String(name ?? '').trim().split(/\s+/)[0];
const possessive = (name) => `${name}${/[sS]$/.test(name.trim()) ? '’' : '’s'}`;
const about = (org) => `Your lessons, files and messages stay yours. ${possessive(org)} admins see your name, email, job title and your class lists, and they can choose some settings for you, such as which apps you have and how much space. The teachers at ${org} become your colleagues.`;
const subject = (s) => String(s).replace(/[\r\n]+/g, ' ');
/** own: the template from Super Admin → Emails, or null. */
export function organisationInvitation(d, id, existing, own = null) {
  const org = d.orgName || 'your organisation';
  const title = existing ? `Join your colleagues at ${org}` : copy.title;
  const preview = existing ? 'Share lessons and folders with your colleagues there. Your own work stays yours.' : `Plan, teach live and follow every learner, in one place. ${d.byName ? d.byName.split(' ')[0] : 'An admin'} has set it up for you.`;
  const sentence = `${d.byName || 'An admin'} ${existing ? 'would like you to join' : 'has made you a place at'} ${org} in ELT Suite${d.admin ? ', as one of its admins' : ''}.`;
  const features = existing ? [
    `The teachers at ${org} become your colleagues, so sharing lessons and folders with them takes one step.`,
    `You get ${org}’s shared folders and its look on your worksheets.`,
  ] : benefits();
  const link = `${SITE}/invite/${encodeURIComponent(id)}`;
  const label = existing ? 'See the invitation' : 'Create my account';
  const note = existing ? 'You can say yes or no there.' : `It takes a minute: choose a password, or use Google with ${d.email}.`;
  const foot = `You get this because an admin of ${org} added ${d.email}. Not expecting it? Ignore this email.`;
  return fromTemplate(EMAIL[existing ? 'invite-join' : 'invite-new'], own, { values: { firstName: firstOf(d.name), email: d.email, orgName: d.orgName, orgOwn: possessive(org), byName: d.byName, byFirst: firstOf(d.byName) }, facts: { admin: !!d.admin }, links: { invitation: link } }, {
    subject: subject(existing ? `${org} would like you to join them in ELT Suite` : `Your whole job in one account: your place at ${org} is ready`),
    html: frame({ title, preview, body: pad(h1(title) + p(esc(greeting(d.name))) + p(esc(sentence)) + (existing ? '' : p(esc(intro)) + lesson) + list(features.map(esc)) + button(link, label) + small(esc(note)) + rule() + h2(`About ${org}`) + small(esc(about(org)))), footer: esc(foot) }),
    text: [title, greeting(d.name), sentence, ...(!existing ? [intro] : []), ...features, `${label}: ${link}`, note, `About ${org}`, about(org), foot].join('\n\n'),
  });
}
export function codeInvitation(d, code, own = null) {
  const title = copy.title;
  const by = d.byName || 'The ELT Suite team';
  const sentence = `${by} has invited you to ELT Suite${d.orgName ? ` at ${d.orgName}` : ''}.`;
  const until = d.expires ? `${new Date(d.expires).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Hong_Kong' }).replace(' at ', ', ')} (Hong Kong time)` : '';
  const expires = until ? ` The code works until ${until}.` : '';
  const note = `ELT Suite is by invitation for now. Your code is ${code}. The button fills it in for you. Use ${d.email}, with a password or Google.${expires}`;
  const foot = `You get this because ${by} invited ${d.email}. Not expecting it? Ignore this email.`;
  const link = `${SITE}/?code=${encodeURIComponent(code)}`;
  return fromTemplate(EMAIL['invite-code'], own, { values: { firstName: firstOf(d.name), email: d.email, orgName: d.orgName, byName: d.byName, code, until }, links: { invitation: link } }, {
    subject: subject(`${title}: your invitation to ELT Suite${d.orgName ? ` at ${d.orgName}` : ''}`),
    html: frame({ title, preview: 'Plan, teach live and follow every learner, in one place. Your code is inside.', body: pad(h1(title) + p(esc(greeting(d.name))) + p(esc(sentence)) + p(esc(intro)) + lesson + list(benefits(false).map(esc)) + button(link, 'Create my account') + codeBlock(code) + small(esc(note))), footer: esc(foot) }),
    text: [title, greeting(d.name), sentence, intro, ...benefits(false), `Create my account: ${link}`, note, foot].join('\n\n'),
  });
}
