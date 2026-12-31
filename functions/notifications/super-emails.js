// Emails to the people who look after ELT Suite and its organisations: reports, errors, invitation requests and classes
// without a teacher. Pure builders: no mail is sent here. `own` is the template from Super Admin → Emails, or null.
import { box, button, esc, facts, frame, h1, p, pad, small, SITE } from './email-layout.js';
import { fromTemplate } from '../emails/render.js';
import { EMAIL } from '../emails/catalogue.js';

/** Somebody sent a report (functions/safety/reports.js says what is in `m`). */
export const reportMessage = (m, own = null) => fromTemplate(EMAIL[m.values.late ? 'report-late' : 'report-new'], own, { values: { thing: m.values.thing, className: m.values.className, orgName: m.values.orgName }, links: { report: m.link } }, {
  subject: m.subject, text: [...m.said, m.link].join('\n\n'),
  html: frame({ title: m.title, preview: m.said[0], body: pad(h1(m.title) + m.said.map((x) => p(esc(x))).join('') + button(m.link, 'Open the report')) }),
});

/** What broke on ELT Suite (faultEmail in functions/errors/keep.js says what is in `m`). */
export function faultMessage(m, own = null) {
  const list = m.errors.map((e) => box(e.title, facts(e.facts))).join('');
  return fromTemplate(EMAIL.errors, own, { values: { what: m.title, which: m.errors.length === 1 ? m.errors[0].title : '', names: m.errors.map((e) => e.title).join('. '), more: m.more }, links: { errors: m.link }, parts: { errors: { html: list, text: m.said.slice(0, m.errors.length).join('\n\n') } } }, {
    subject: m.subject, text: [...m.said, m.link].join('\n\n'),
    html: frame({ title: m.title, preview: m.errors.map((e) => e.title).join('. '), body: pad(h1(m.title) + list + (m.more ? small(esc(m.more)) : '') + button(m.link, m.act)), footer: 'You get this because you’re a super admin of ELT Suite.' }),
  });
}

/** Teachers who asked for an invitation on the public homepage. */
export function requestsMessage(asked, own = null) {
  const e = (s) => esc(s).replace(/&quot;/g, '"');
  const rows = asked.map((d) => `<p style="margin:0 0 12px"><b>${e(d.name)}</b> · ${e(d.email)}${d.place ? ` · ${e(d.place)}` : ''}${d.teaches ? ` · ${e(d.teaches)}` : ''}${d.note ? `<br>“${e(d.note)}”` : ''}</p>`).join('');
  const title = asked.length === 1 ? 'A teacher asked for an invitation' : `${asked.length} teachers asked for an invitation`, link = `${SITE}/admin?tab=codes`, names = asked.map((d) => `${d.name} <${d.email}>`).join('\n');
  return fromTemplate(EMAIL.requests, own, { values: { what: title }, links: { codes: link }, parts: { teachers: { html: rows, text: names } } }, {
    subject: title, text: `${names}\n\nAnswer them in Super Admin → Invitation codes: ${link}`,
    html: frame({ title, body: pad(h1(title) + rows + `<p style="margin:16px 0 0">Answer them in <a href="${link}">Super Admin → Invitation codes</a>.</p>`), footer: 'You get this because you look after ELT Suite invitations.' }),
  });
}

/** A teacher left an organisation, and some of its classes have no teacher. */
export function noTeacherMessage({ name, org, orgId, classes }, own = null) {
  const one = classes.length === 1, title = `${name} has left ${org}`, at = `${SITE}/org-admin?org=${orgId}&tab=classes&f=noteacher`;
  const have = one ? 'One class has' : `${classes.length} classes have`, need = one ? 'a class needs' : `${classes.length} classes need`;
  const say = `${have} no teacher now. Choose who takes over. The lessons and learners’ work are all still there.`;
  const list = `<ul style="margin:0 0 16px;padding-left:20px">${classes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
  return fromTemplate(EMAIL['no-teacher'], own, { values: { teacher: name, orgName: org, have, need }, links: { choose: at }, parts: { classes: { html: list, text: classes.join('\n') } } }, {
    subject: `${title}: ${need} a teacher`, text: `${title}.\n\n${say}\n\n${classes.join('\n')}\n\nChoose a teacher: ${at}`,
    html: frame({ title, body: pad(h1(title) + `<p style="margin:0 0 12px">${esc(say)}</p>${list}<p style="margin:0"><a href="${at}">Choose a teacher</a></p>`), footer: `You get this because you’re an admin of ${esc(org)}.` }),
  });
}
