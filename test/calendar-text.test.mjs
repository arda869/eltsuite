// Notes from the calendar as an email and as plain text, the calendar file, and the server's copy of the repeating rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { block, notesDoc, notesText } from '../functions/notifications/rich-text.js';
import { ics } from '../functions/notifications/ics.js';

const t = (text, ...marks) => ({ type: 'text', text, marks }), p = (...c) => ({ type: 'paragraph', content: c });
const li = (...c) => ({ type: 'listItem', content: [p(...c)] });
const doc = { type: 'doc', content: [p(t('Read '), t('this', { type: 'link', attrs: { href: 'https://example.com/a?b=1&c="x"' } }), t(' and '), t('that', { type: 'link', attrs: { href: 'javascript:alert(1)' } })), { type: 'bulletList', content: [li(t('One <script>')), li(t('Two', { type: 'bold' }))] }] };

test('Notes in an email are safe', () => {
  const html = block(doc);
  assert.ok(!/<script|javascript:/i.test(html));
  assert.match(html, /One &lt;script&gt;/);
  assert.ok(!html.includes('c="x"'));
  assert.match(html, /<li[^>]*>.*Two/);
});
test('Notes as plain text keep lines, bullets and links', () => {
  const text = notesText({ ...doc, content: [p(t('Read '), t('this', { type: 'link', attrs: { href: 'https://example.com/a' } })), doc.content[1]] });
  assert.match(text, /^Read this \(https:\/\/example\.com\/a\)/);
  assert.match(text, /\n• One <script>\n• Two$/);
});
test('Plain notes from before open as they were', () => {
  assert.equal(notesText(notesDoc({ notes: 'One\nTwo' })), 'One\nTwo');
  assert.ok(!notesDoc({ notes: '' }));
});
test('A calendar file escapes its text and never lets a name add a line', () => {
  const file = ics({ uid: 'a@b', seq: 0, method: 'PUBLISH', title: 'A; B, C', description: 'One\nTwo', location: '', url: 'https://eltsuite.com', start: Date.UTC(2027, 0, 4, 9), mins: 60, tz: 'Europe/London', organizer: { name: 'Ann"\r\nATTENDEE:x', email: 'hello@eltsuite.com' } });
  assert.match(file, /SUMMARY:A\\; B\\, C/);
  assert.match(file, /DESCRIPTION:One\\nTwo/);
  assert.ok(!/^ATTENDEE/m.test(file));
  assert.ok(file.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});
test('The server’s repeating rules are the app’s', () => { execFileSync('node', ['scripts/sync-repeat.mjs', '--check'], { cwd: new URL('..', import.meta.url) }); });
