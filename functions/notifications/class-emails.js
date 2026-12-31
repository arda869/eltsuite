// Emails about messages: a class announcement, a teacher's answer, and the short list of messages that wait. Pure
// builders: no mail is sent here. `own` is the template from Super Admin → Emails, or null.
import { chatBox, esc, frame, h1, p, pad, SITE } from './email-layout.js';
import { block, notesText } from './rich-text.js';
import { inWords } from '../emoji/teaching.js';
import { fromTemplate } from '../emails/render.js';
import { EMAIL } from '../emails/catalogue.js';

const first = (name) => String(name ?? '').trim().split(/\s+/)[0] ?? '';
const page = (title, inner, footer) => frame({ title, body: pad((title ? h1(title) : '') + inner), footer });

/** chats: { title, said: [who, words][], more?, href }[] */
export function unreadMessage({ chats, count, learner = false, name = '', site = SITE }, own = null) {
  const list = chats.map(chatBox).join(''), unread = `${count} unread ${count === 1 ? 'message' : 'messages'}`;
  const text = chats.map((c) => [c.title, ...c.said.map(([who, words]) => `${who}: ${words}`), c.more, c.href].filter(Boolean).join('\n')).join('\n\n');
  return fromTemplate(EMAIL.unread, own, { values: { firstName: first(name), unread }, facts: { learner }, links: { settings: `${site}/settings`, site }, parts: { chats: { html: list, text } } }, {
    subject: `${unread} on ELT Suite`,
    html: frame({ title: 'Messages waiting for you', body: pad(h1('Messages waiting for you') + p('You have unread messages.') + list), footer: `Change or turn off these emails in <a href="${site}/settings">Settings</a>.` }),
  });
}

/** The code at the end of the subject brings a reply back to the right chat (scripts/mail-replies.mjs). It is never part of a template. */
const withCode = (mail, token) => ({ ...mail, subject: `${mail.subject} [#${token}]` });

export function announcementMessage({ subject, content, teacher, className, name = '', replies, site, token }, own = null) {
  const words = block(content ?? { type: 'doc' });
  return withCode(fromTemplate(EMAIL.announcement, own, { values: { firstName: first(name), subject, teacher, className }, facts: { replies }, links: { site }, parts: { words: { html: words, text: notesText(content) || '' } } }, {
    subject: inWords(subject),
    html: page(subject, words, `From ${esc(teacher)} · ${esc(className || 'your class')}. ${replies ? 'Reply to this email and your teacher gets it in ELT Suite.' : `Open <a href="${site}" style="color:#975f40">ELT Suite</a> to reply.`}`),
  }), token);
}

/** messages: what the teacher wrote, as it is in the chat. */
export function answerMessage({ teacher, messages, name = '', replies, chat, token }, own = null) {
  const by = String(teacher || 'Your teacher').split(' ')[0], words = messages.map((m) => (m.content ? block(m.content) : `<p style="margin:0 0 12px">${esc(m.text)}</p>`)).join('');
  return withCode(fromTemplate(EMAIL.answer, own, { values: { firstName: first(name), teacherFirst: by }, facts: { replies }, links: { chat }, parts: { words: { html: words, text: messages.map((m) => (m.content ? notesText(m.content) : inWords(m.text ?? ''))).join('\n\n') } } }, {
    subject: `${by} replied to you`,
    html: page(`${by} replied to you`, words, `${replies ? 'Reply to this email to answer, or open' : 'Open'} <a href="${chat}" style="color:#975f40">the chat in ELT Suite</a>.`),
  }), token);
}
