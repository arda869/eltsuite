import { inWords } from '../emoji/teaching.js';
import { SANS, SERIF } from './email-layout.js';

// Rich text from our editors, for emails and calendar files: an announcement, a teacher's answer, a session's notes.
// Every word is escaped, a link is http or https only, and a colour is a plain colour.
const esc = (s) => inWords(String(s ?? '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colour = (c) => (typeof c === 'string' && /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%]{5,40}\))$/i.test(c.trim()) ? c.trim() : '');

function inline(nodes = []) {
  return nodes
    .map((n) => {
      if (n.type === 'text') {
        let t = esc(n.text);
        for (const m of n.marks ?? []) {
          if (m.type === 'bold') t = `<b>${t}</b>`;
          else if (m.type === 'italic') t = `<i>${t}</i>`;
          else if (m.type === 'underline') t = `<u>${t}</u>`;
          else if (m.type === 'strike') t = `<s>${t}</s>`;
          else if (m.type === 'highlight') t = `<span style="background:${colour(m.attrs?.color) || '#fff3a8'}">${t}</span>`;
          else if (m.type === 'textStyle' && colour(m.attrs?.color)) t = `<span style="color:${colour(m.attrs.color)}">${t}</span>`;
          else if (m.type === 'link' && /^https?:/.test(m.attrs?.href ?? '')) t = `<a href="${esc(m.attrs.href)}" style="color:#975f40">${t}</a>`;
          // Pronunciation marks, as near as email allows.
          else if (m.type === 'sstress') t = m.attrs?.l === 'weak' ? `<span style="font-size:.85em;opacity:.7">${t}</span>` : m.attrs?.l === 'main' ? `<b style="font-size:1.25em;text-transform:uppercase;color:#975f40">${t}</b>` : `<b style="text-transform:uppercase">${t}</b>`;
          else if (m.type === 'inton') t = `${t}<sup style="color:#975f40">${{ rise: '↗', fall: '↘', fallrise: '↘↗', risefall: '↗↘', level: '→' }[m.attrs?.t] ?? ''}</sup>`;
          else if (m.type === 'speechSound') t = m.attrs?.k === 'drop' ? `<s style="opacity:.6">${t}</s>` : m.attrs?.k === 'schwa' ? `${t}<sup style="color:#975f40">ə</sup>` : `<s>${t}</s><sup style="color:#975f40">/${esc(m.attrs?.to ?? '')}/</sup>`;
          else if (m.type === 'glabel') t = `<span style="background:#f6ece5;border-radius:3px;padding:0 2px">${t}</span><sup style="color:#975f40;font-weight:700"> ${esc(m.attrs?.text ?? '')}</sup>`;
        }
        return t;
      }
      const a = n.attrs ?? {};
      if (n.type === 'hardBreak') return '<br>';
      if (n.type === 'ipa') return `<span style="font-family:'Doulos SIL','Charis SIL','Lucida Sans Unicode',Arial,sans-serif;color:#6b5a4e">${a.showAccent ? `<small>${a.accent === 'GA' ? 'US' : 'UK'}</small> ` : ''}/${esc(a.text)}/</span>`;
      if (n.type === 'stress') {
        const syl = Array.isArray(a.syllables) ? a.syllables : [];
        return syl
          .map((s, i) => (i === Number(a.stressed) ? (a.style === 'bold' ? `<b>${esc(s)}</b>` : a.style === 'big' ? `<b style="font-size:1.2em">${esc(s.toUpperCase())}</b>` : `<span style="border:1.5px solid #262420;border-radius:3px;padding:0 2px">${esc(s)}</span>`) : esc(s)))
          .join(a.style === 'box' ? '' : '·');
      }
      if (n.type === 'phonChart') return '<i style="color:#8a847d">[the phonemic chart, in ELT Suite]</i>';
      if (n.type === 'phonCard') return '<i style="color:#8a847d">[a sound card, in ELT Suite]</i>';
      if (n.type === 'plink') return `<span style="color:#975f40">${a.k === 'pause' ? ' | ' : a.k === 'stop' ? ' || ' : ['j', 'w', 'r'].includes(a.k) ? `‿/${a.k}/‿` : '‿'}</span>`;
      if (n.type === 'subst') return `<span style="display:inline-block;vertical-align:middle;border-left:2px solid #975f40;border-right:2px solid #975f40;padding:0 8px;line-height:1.3">${(a.options ?? []).map(esc).join('<br>')}</span>`;
      if (n.type === 'mention') return `<b>@${esc(a.label ?? a.id ?? '')}</b>`;
      if (n.type === 'icon' || n.type === 'sym') return esc(a.text ?? '');
      return inline(n.content);
    })
    .join('');
}
export function block(n) {
  const kids = (n.content ?? []).map(block).join('');
  switch (n.type) {
    case 'doc':
      return kids;
    case 'boxLine':
    case 'paragraph':
      return `<p style="margin:0 0 12px;font:16px/1.6 ${SERIF};color:#262420">${inline(n.content) || '&nbsp;'}</p>`;
    case 'heading':
      return `<h3 style="margin:18px 0 8px;font:600 20px/1.3 ${SERIF};color:#262420">${inline(n.content)}</h3>`;
    case 'bulletList':
      return `<ul style="margin:0 0 12px;padding-left:22px">${kids}</ul>`;
    case 'orderedList':
      return `<ol style="margin:0 0 12px;padding-left:22px">${kids}</ol>`;
    case 'listItem':
      return `<li style="font:16px/1.6 ${SERIF};color:#262420">${(n.content ?? []).map((c) => (c.type === 'paragraph' ? inline(c.content) : block(c))).join('')}</li>`;
    case 'blockquote':
      return `<blockquote style="margin:0 0 12px;padding:2px 14px;border-left:3px solid #d9b59f;color:#5d5852">${kids}</blockquote>`;
    case 'textBox':
      return `<div style="margin:0 0 12px;padding:12px 16px;border-radius:10px;background:#f4efe9">${kids}</div>`;
    case 'table':
      return `<table style="border-collapse:collapse;margin:0 0 12px">${kids}</table>`;
    case 'tableRow':
      return `<tr>${kids}</tr>`;
    case 'tableCell':
    case 'tableHeader':
      return `<td style="border:1px solid #ddd5cc;padding:6px 10px;font:14px ${SANS}">${(n.content ?? []).map((c) => (c.type === 'paragraph' ? inline(c.content) : block(c))).join('')}</td>`;
    case 'dialogue':
      return `<div style="margin:0 0 12px">${kids}</div>`;
    case 'dialogueLine':
      return `<p style="margin:0 0 6px;font:16px/1.6 ${SERIF}"><b style="font-family:${SANS}">${esc(n.attrs?.who ?? '')}</b> ${inline(n.content)}</p>`;
    case 'horizontalRule':
      return '<hr style="border:0;border-top:1px solid #e5ded6;margin:16px 0">';
    default:
      return kids;
  }
}

// ------------------------------------------------------------------ a session's notes

const NODES = ['doc', 'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'hardBreak', 'horizontalRule', 'text'];
const MARKS = ['bold', 'italic', 'underline', 'strike', 'highlight', 'textStyle', 'link'];
const isLink = (href) => typeof href === 'string' && href.length < 2000 && /^(https?:\/\/|mailto:)[^\s"<>]+$/i.test(href);
const MOST = 20000; // characters of notes that leave ELT Suite

/** Only what the notes editor can write, with nothing else in it: what a visitor's page is given. */
export function cleanNotes(doc) {
  let left = MOST;
  const clean = (n, deep) => {
    if (!n || typeof n !== 'object' || !NODES.includes(n.type) || deep > 12 || left <= 0) return null;
    if (n.type === 'text') {
      if (typeof n.text !== 'string' || !n.text) return null;
      const text = n.text.slice(0, left);
      left -= text.length;
      const marks = (Array.isArray(n.marks) ? n.marks : []).filter((m) => MARKS.includes(m?.type)).flatMap((m) => {
        if (m.type === 'link') return isLink(m.attrs?.href) ? [{ type: 'link', attrs: { href: m.attrs.href, target: '_blank', rel: 'noopener noreferrer nofollow' } }] : [];
        if (m.type === 'highlight' || m.type === 'textStyle') return colour(m.attrs?.color) ? [{ type: m.type, attrs: { color: colour(m.attrs.color) } }] : [];
        return [{ type: m.type }];
      });
      return { type: 'text', text, ...(marks.length ? { marks } : {}) };
    }
    left -= 1;
    const content = (Array.isArray(n.content) ? n.content : []).map((c) => clean(c, deep + 1)).filter(Boolean);
    return { type: n.type, ...(n.type === 'heading' ? { attrs: { level: n.attrs?.level === 4 ? 4 : 3 } } : {}), ...(n.type === 'orderedList' && Number.isInteger(n.attrs?.start) ? { attrs: { start: n.attrs.start } } : {}), ...(content.length ? { content } : {}) };
  };
  const out = clean(doc, 0);
  return out?.type === 'doc' && notesText(out) ? out : null;
}

/** The notes as plain text: lists with their signs, and a link with its address after it. */
export function notesText(doc) {
  const words = (nodes = []) => nodes.map((n) => {
    if (n.type === 'hardBreak') return '\n';
    if (n.type !== 'text') return words(n.content);
    const href = (n.marks ?? []).find((m) => m.type === 'link')?.attrs?.href, text = inWords(n.text ?? '');
    return isLink(href) && href !== n.text ? `${text} (${href.replace(/^mailto:/, '')})` : text;
  }).join('');
  const lines = (n, indent = '') => {
    if (n.type === 'bulletList' || n.type === 'orderedList') return (n.content ?? []).flatMap((li, i) => {
      const sign = n.type === 'bulletList' ? '• ' : `${(n.attrs?.start ?? 1) + i}. `;
      return (li.content ?? []).flatMap((c, k) => (c.type === 'paragraph' ? [(k ? indent + '  ' : indent + sign) + words(c.content)] : lines(c, indent + '  ')));
    });
    if (n.type === 'paragraph' || n.type === 'heading') return [indent + words(n.content)];
    if (n.type === 'horizontalRule') return [''];
    return (n.content ?? []).flatMap((c) => lines(c, indent));
  };
  return doc ? lines(doc).join('\n').trim() : '';
}
/** A session's notes for a visitor: its rich text, or older plain notes as paragraphs. Null when there are none. */
export const notesDoc = (s) => cleanNotes(s?.notesDoc ?? { type: 'doc', content: String(s?.notes ?? '').trim().split('\n').map((l) => (l ? { type: 'paragraph', content: [{ type: 'text', text: l }] } : { type: 'paragraph' })) });
