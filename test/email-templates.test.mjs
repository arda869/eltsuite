// Super Admin → Emails: today's words as templates say what our senders say, a template can only ever hold words, chips
// and blocks, and a broken one never stops an email. No mail is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMAIL, EMAILS, GROUPS } from '../functions/emails/catalogue.js';
import { cantPublish, cleanTemplate, renderEmail, runsOf, safeLink, shown, TemplateError } from '../functions/emails/render.js';
import { authEmailMessage } from '../functions/accounts/auth-email-logic.js';
import { codeInvitation, organisationInvitation } from '../functions/notifications/invitation-emails.js';
import { materialEmail } from '../functions/notifications/material-email-logic.js';
import { sessionEmail } from '../functions/notifications/session-invitations-logic.js';
import { announcementMessage, answerMessage, unreadMessage } from '../functions/notifications/class-emails.js';
import { faultMessage, noTeacherMessage, reportMessage, requestsMessage } from '../functions/notifications/super-emails.js';
import { reportEmail } from '../functions/safety/reports.js';
import { faultEmail } from '../functions/errors/keep.js';

const body = (html) => html.slice(html.indexOf('<body>')).replace(/<div style="display:none.*?<\/div>/s, '').replace(/<img [^>]*alt="([^"]*)"[^>]*>/g, ' [$1] ').replace(/<\/?(b|i|a|span)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const inbox = (html) => html.split('opacity:0">')[1].split('&#8199;')[0];
const links = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'No lesson on Friday <b>&' }] }] };
const now = Date.UTC(2027, 0, 11, 9, 30);
const f = { title: 'B1 & B2', start: now + 864e5, mins: 60, tz: 'Europe/London', repeat: 'weekly', weeks: 4, skip: [], online: true, place: '', url: 'https://eltsuite.com/call/abcd-efgh-jkmn-pqrs', notes: doc, lesson: true, outside: false };
const invite = { orgName: 'Harbour English', byName: 'Tom Reed', email: 'maya@example.com', name: 'Maya Lee' };
const mat = { by: 'Maya Lee', reply: 'maya@example.com', subject: 'Notes & more', message: 'Hi <Sam>,\nhere they are.', title: 'Notes', what: 'document', link: 'https://eltsuite.com/doc/x?share=a&b=c', files: [], to: { key: 'k', name: 'Sam Hill' } };
const fault = (n) => faultEmail(Array.from({ length: n }, () => ({ kind: 'code', name: 'TypeError', words: 'x is not a function', lines: ['A.js:1:2'], build: now, places: ['class'], who: ['teacher'], browsers: ['Chrome 142 on Windows'], count: 2, people: 1, first: now, last: now })));
// What each sender says, with and without a template: [email, (own) => message].
const SENT = [
  ['reset', (o) => authEmailMessage('reset', 'https://eltsuite.com/a?b=1&c=2', new Date(now), { name: 'Maya Lee', email: 'maya@example.com' }, o)],
  ['sign-in', (o) => authEmailMessage('link', 'https://eltsuite.com/a?b=1&c=2', new Date(now), {}, o)],
  ...[invite, { ...invite, admin: true }, { email: 'x@example.com' }].flatMap((d) => [['invite-new', (o) => organisationInvitation(d, 'i 1', false, o)], ['invite-join', (o) => organisationInvitation(d, 'i 1', true, o)]]),
  ...[invite, { ...invite, expires: now }, { email: 'x@example.com' }].map((d) => ['invite-code', (o) => codeInvitation(d, 'K7Q-4M2', o)]),
  ...[1, 3].map((count) => ['unread', (o) => unreadMessage({ chats: [{ title: 'B1 <x>', said: [['Mia', 'Is it 5 > 3?']], more: 'And 2 earlier messages.', href: 'https://eltsuite.com/messages?c=1' }], count, name: 'Maya Lee' }, o)]),
  ...[true, false].flatMap((replies) => [
    ['announcement', (o) => announcementMessage({ subject: 'No lesson & news', content: doc, teacher: 'Maya Lee', className: replies ? 'B1' : undefined, name: 'Leo', replies, site: 'https://learn.eltsuite.com', token: 'ab12' }, o)],
    ['answer', (o) => answerMessage({ teacher: 'Maya Lee', messages: [{ content: doc }, { text: 'Yes' }], name: 'Leo', replies, chat: 'https://learn.eltsuite.com/messages?c=1', token: 'ab12' }, o)],
  ]),
  ...[mat, { ...mat, to: { address: 'x' } }, { ...mat, message: '', link: '', files: [1], what: 'PDF' }, { ...mat, link: '', files: [1, 2] }].map((m) => ['material', (o) => materialEmail(m, o)]),
  ...['new', 'changed', 'cancelled', 'removed'].flatMap((kind) => [f, { ...f, online: false, url: '', place: 'Room 4', lesson: false, repeat: null, notes: null }, { ...f, url: 'https://meet.example.com/a', outside: true }].map((x) => [`session-${kind}`, (o) => sessionEmail({ f: x, kind, by: 'Maya Lee', id: 's1', seq: 1, to: 'sam@example.com', address: 'hello@eltsuite.com', now }, o)])),
  ...[['B1'], ['B1', 'A2 & B1']].map((classes) => ['no-teacher', (o) => noTeacherMessage({ name: 'Maya', org: 'Harbour & Co', orgId: 'o1', classes }, o)]),
  ...[['message', 'B1'], ['person', '']].map(([kind, className]) => ['report-new', (o) => reportMessage(reportEmail({ kind, className, org: 'o1' }, 'org'), o)]),
  ...['Harbour', ''].map((orgName) => ['report-late', (o) => reportMessage(reportEmail({ kind: 'message', orgName, late: true }, 'suite'), o)]),
  ...[1, 3, 25].map((n) => ['errors', (o) => faultMessage(fault(n), o)]),
  ...[1, 2].map((n) => ['requests', (o) => requestsMessage(Array.from({ length: n }, () => ({ name: 'Maya', email: 'maya@example.com', place: 'Lisbon', note: 'Hi "there"' })), o)]),
];

test('every email is in the list, with the same words, links and inbox line from its template as from its sender', () => {
  assert.deepEqual([...new Set(SENT.map(([k]) => k))].sort(), EMAILS.map((e) => e.key).sort());
  for (const [key, make] of SENT) {
    const was = make(null), is = make(EMAIL[key].original);
    assert.equal(is.subject, was.subject, key); assert.equal(body(is.html), body(was.html), key); assert.equal(inbox(is.html), inbox(was.html), key + ': the line in the inbox');
    for (const l of links(was.html)) { assert.ok(links(is.html).includes(l), `${key}: ${l}`); if (l !== 'https://eltsuite.com') assert.ok(is.text.includes(l), `${key}, plain words: ${l}`); }
    const ics = (m) => m.icalEvent?.content.replace(/DTSTAMP:.*/, ''); assert.equal(ics(is), ics(was), key); // DTSTAMP is the second it was made
  }
});
test('the template is what goes: a changed word is in the email', () => {
  for (const [key, make] of SENT) {
    const own = structuredClone(EMAIL[key].original); own.blocks.unshift({ id: 'mine', type: 'text', runs: runsOf('Words of our own') });
    const mail = make(own); assert.match(mail.html, /Words of our own/, key); assert.match(mail.text, /Words of our own/, key);
  }
});
test('every email can be published as it stands, and nothing it needs can be left out', () => {
  const groups = new Set(GROUPS.map((g) => g.k));
  for (const e of EMAILS) {
    assert.ok(groups.has(e.group)); assert.equal(cantPublish(e, e.original), '', e.key); assert.deepEqual(cleanTemplate(e, e.original), e.original, e.key);
    for (const m of e.must) {
      const key = m.l ?? m.k ?? m.c ?? m.s, t = structuredClone(e.original), without = (runs) => runs.filter((r) => ![r.c, r.a, r.l].includes(key));
      t.blocks = t.blocks.filter((b) => b.l !== key && b.k !== key).map((b) => (b.runs ? { ...b, runs: without(b.runs) } : b));
      if (m.s) t.subject = [{ s: 'Hello' }];
      assert.match(cantPublish(e, t), /can’t work without/, `${e.key} without ${key}`);
    }
    // Behind a condition that isn't true it goes missing too.
    const hidden = structuredClone(e.original); hidden.blocks.forEach((b) => { if (b.type !== 'heading') b.when = { rules: [{ k: e.chips[0].k, op: 'is', v: 'Nobody' }] }; });
    assert.match(cantPublish(e, hidden), /can’t work without/, e.key);
  }
});
test('a broken or missing template never stops an email: the original words go', (t) => {
  t.mock.method(console, 'error', () => {});
  const link = 'https://eltsuite.com/a', at = new Date(now), was = authEmailMessage('reset', link, at);
  for (const bad of [null, undefined, {}, 7, { subject: [], blocks: [] }, { subject: [{ s: 'x' }], blocks: [{ type: 'script' }] }, { subject: [{ s: 'x' }], blocks: [{ type: 'text', runs: [{ s: 'no link' }] }] }, { subject: [{ s: 'x' }], blocks: [{ type: 'button', l: 'nowhere', runs: [{ s: 'Go' }] }] }, { subject: [{ s: 'x' }], blocks: 'x' }])
    assert.deepEqual(authEmailMessage('reset', link, at, {}, bad), was);
  // Shown in every example, but not for this person: it is noticed as the email goes.
  const own = structuredClone(EMAIL.reset.original); own.blocks.forEach((b) => { b.when = { rules: [{ k: 'email', op: 'not', v: 'leo@example.com' }] }; });
  assert.equal(cantPublish(EMAIL.reset, own), ''); assert.deepEqual(authEmailMessage('reset', link, at, { email: 'leo@example.com' }, own), was);
});
test('a template is data: nothing in it becomes code, and a link is https and whole', () => {
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(1)>', only = (blocks) => ({ subject: [], blocks });
  const t = { subject: [{ s: `A\r\nBcc: x@example.com ${evil}` }], preview: [{ s: evil }], blocks: [{ id: evil, type: 'text', runs: [{ s: evil }, { c: 'firstName', e: evil }] }, { type: 'heading', runs: [{ s: evil }] }, { type: 'picture', src: 'https://example.com/a.png', alt: evil }, { type: 'button', runs: [{ s: evil }], l: 'action' }] };
  const mail = renderEmail(cleanTemplate(EMAIL.reset, t), { values: { firstName: evil }, links: { action: 'https://eltsuite.com/a' } }, { mark: true });
  assert.ok(!/<script|<img src=x/.test(mail.html)); assert.ok(!/[\r\n]/.test(mail.subject));
  for (const u of ['javascript:alert(1)', 'http://example.com', 'https://a.com/"onclick="x', 'https://a.com/{firstName}', 'https://user:pass@a.com', 'data:text/html,x', ' https://a.com', 'https://a.com\n', '//a.com', 7]) {
    assert.equal(safeLink(u), '', String(u));
    for (const b of [{ type: 'button', runs: [{ s: 'Go' }], u }, { type: 'text', runs: [{ s: 'Go', u }] }, { type: 'picture', src: u }]) assert.throws(() => cleanTemplate(EMAIL.reset, only([b])), TemplateError, String(u));
  }
  assert.throws(() => cleanTemplate(EMAIL.reset, only([{ type: 'text', runs: [{ c: 'code' }] }])), /chip/);
  assert.deepEqual(cleanTemplate(EMAIL.reset, { subject: [{ s: 'x', onclick: 1 }], preview: 5, html: evil, blocks: [{ id: 'a', type: 'line', html: evil }] }), { subject: [{ s: 'x' }], preview: [], blocks: [{ id: 'a', type: 'line' }] });
  assert.ok(!renderEmail(cleanTemplate(EMAIL.reset, t), { links: { action: 'javascript:alert(1)' } }).html.includes('javascript'), 'a value that isn’t a link leaves the button out');
});
test('chips: words for when one is empty, and the space before it goes', () => {
  const say = (words, values) => renderEmail({ subject: runsOf(words), preview: [], blocks: [] }, { values }).subject;
  assert.equal(say('Hello {firstName},', {}), 'Hello,'); assert.equal(say('Hello {firstName},', { firstName: 'Ann' }), 'Hello Ann,'); assert.equal(say('Hello {firstName|there},', {}), 'Hello there,'); assert.equal(say('{firstName} hello', {}), 'hello');
});
test('“Show this only if”: all of the conditions, any of them, and each kind', () => {
  const ctx = { values: { orgName: 'Harbour English', firstName: '' }, facts: { admin: true } }, r = (k, op, v) => ({ k, op, v });
  const yes = [r('admin', 'yes'), r('orgName', 'filled'), r('firstName', 'empty'), r('orgName', 'is', 'harbour english'), r('orgName', 'has', 'harbour'), r('orgName', 'not', 'x')], no = [r('admin', 'no'), r('orgName', 'empty'), r('firstName', 'filled'), r('orgName', 'is', 'x'), r('orgName', 'has', 'x'), r('nothing', 'other')];
  for (const x of yes) assert.ok(shown({ rules: [x] }, ctx), JSON.stringify(x)); for (const x of no) assert.ok(!shown({ rules: [x] }, ctx), JSON.stringify(x));
  assert.ok(!shown({ rules: [yes[0], no[0]] }, ctx)); assert.ok(shown({ any: true, rules: [no[0], yes[0]] }, ctx)); assert.ok(shown(undefined, ctx));
});
