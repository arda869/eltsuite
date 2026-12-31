// The look of every ELT Suite email. One frame, and small pieces to build an email from.
// Emails can't run scripts, so "interactive" here means links, buttons and a few touches that only
// some apps show (hover, a reveal, a gentle pulse). Every email still reads well without them.
import { inWords } from '../emoji/teaching.js';
export const SITE = 'https://eltsuite.com';
const ASSETS = `${SITE}/email`;

export const esc = (s) => inWords(String(s ?? '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The website's own look: a white page, a serif heading, dark buttons and one warm panel. People look at it on every kind
// of email app, so each colour, size and space is on the piece itself, and the few extras are in <style>.
const C = { ink: '#262420', muted: '#66615b', hair: '#e3e0db', paper: '#ffffff', soft: '#fafaf8', tint: '#f8e6da', accent: '#d98f63', accentText: '#975f40' };
export const SERIF = "'Fraunces',Georgia,'Times New Roman',serif";
export const SANS = "'Karla','Segoe UI',Arial,sans-serif";

// brand: { logo, name } for an organisation's own logo. Leave it out for ELT Suite's.
export function frame({ title, preview = '', body, footer = '', brand = {} }) {
  const logo = brand.logo
    ? `<img src="${esc(brand.logo)}" alt="${esc(brand.name)}" height="32" style="height:32px;width:auto;border:0;display:block">`
    : `<img src="${ASSETS}/logo.png" alt="ELT Suite" width="136" height="32" style="width:136px;height:32px;border:0;display:block">`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<style>
  @font-face{font-family:'Fraunces';font-weight:600;src:url(${ASSETS}/fraunces-600.woff2) format('woff2')}
  @font-face{font-family:'Fraunces';font-weight:400;src:url(${ASSETS}/fraunces-400.woff2) format('woff2')}
  @font-face{font-family:'Karla';font-weight:200 800;src:url(${ASSETS}/karla.woff2) format('woff2')}
  body{margin:0;padding:0;background:${C.paper}}
  a.btn:hover{background:#1f1d1b!important}
  a.chip:hover{background:${C.tint}!important}
  details summary{cursor:pointer;list-style:none}
  @media (max-width:620px){.outer>tbody>tr>td{padding:0!important}.pad,.head,.foot{padding-left:20px!important;padding-right:20px!important}.pad{padding-top:32px!important}.big{font-size:28px!important}.two td.cell{display:block!important;width:auto!important}}
  @media (prefers-color-scheme:dark){
    body,.outer{background:#191816!important}.card{background:#22211e!important;border-color:#3a3733!important}.line{border-color:#3a3733!important}
    .ink{color:#ece7df!important}.muted,.muted a{color:#b1aba2!important}.soft{background:#22211e!important}.tint{background:#3a2c23!important}.link{color:#e6b08d!important}
    td.btn-cell{background:#ece7df!important}a.btn{color:${C.ink}!important}a.btn:hover{background:#ffffff!important}
  }
</style></head>
<body>
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" class="outer" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:16px 12px 32px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
    <tr><td class="head line" style="padding:16px 32px;border-bottom:1px solid ${C.hair}"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:8px;padding:4px 8px 4px 0">${logo}</td></tr></table></td></tr>
    <tr><td class="ink" style="font:16px/1.6 ${SANS};color:${C.ink}">
      ${body}
    </td></tr>
    <tr><td class="muted foot line" style="padding:24px 32px 0;border-top:1px solid ${C.hair};font:13px/1.6 ${SANS};color:${C.muted}">
      ${footer ? `${footer.replace(/<a href=/g, `<a style="color:${C.muted}" href=`)}<br>` : ''}<a href="${SITE}" style="color:${C.muted}">ELT Suite</a> · tools for English language teachers
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

// The pieces. Each returns HTML for inside frame().
export const pad = (html) => `<div class="pad" style="padding:40px 32px">${html}</div>`;
export const kicker = (t) => `<p class="link" style="margin:0 0 12px;font:800 12px/1.3 ${SANS};letter-spacing:.1em;text-transform:uppercase;color:${C.accentText}">${esc(t)}</p>`;
export const h1 = (t) => `<h1 class="ink big" style="margin:0 0 16px;font:600 32px/1.2 ${SERIF};letter-spacing:-.01em;color:${C.ink}">${esc(t)}</h1>`;
export const h2 = (t) => `<h2 class="ink" style="margin:24px 0 8px;font:600 20px/1.3 ${SERIF};color:${C.ink}">${esc(t)}</h2>`;
export const p = (html) => `<p class="ink" style="margin:0 0 16px;font:16px/1.6 ${SANS};color:${C.ink}">${html}</p>`;
export const small = (html) => `<p class="muted" style="margin:0 0 12px;font:14px/1.6 ${SANS};color:${C.muted};overflow-wrap:anywhere">${html}</p>`;
/** A picture on the warm panel, as on the website. */
export const hero = (src, alt) => `<img src="${esc(src)}" alt="${esc(alt)}" width="536" style="width:100%;max-width:536px;height:auto;display:block;border:0;border-radius:16px;margin:8px 0 24px">`;
export const button = (href, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td class="btn-cell" bgcolor="${C.ink}" style="border-radius:10px;background:${C.ink}"><a class="btn" href="${esc(href)}" style="display:inline-block;padding:14px 24px;font:700 16px/1.2 ${SANS};color:#ffffff;text-decoration:none;border-radius:10px">${esc(label)}</a></td></tr></table>`;
export const textLink = (href, label) => `<a class="link" href="${esc(href)}" style="color:${C.accentText};font:700 15px ${SANS};text-decoration:underline">${esc(label)}</a>`;
export const callout = (html) =>
  `<div class="tint ink" style="margin:16px 0 24px;padding:20px 24px;background:${C.tint};border-radius:16px;font:16px/1.7 ${SANS};color:${C.ink}">${html}</div>`;
export const code = (c) =>
  `<div class="tint" style="margin:24px 0;padding:24px;background:${C.tint};border-radius:16px;text-align:center"><span class="ink" style="font:800 30px/1.2 ${SANS};letter-spacing:.16em;color:${C.ink}">${esc(c)}</span></div>`;
export const list = (items) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px">${items
    .map((t, i) => `<tr><td valign="top" style="padding:6px 12px 6px 0"><span class="tint link" style="display:inline-block;width:24px;height:24px;border-radius:12px;background:${C.tint};color:${C.accentText};font:800 13px/24px ${SANS};text-align:center">${i + 1}</span></td><td class="ink" style="padding:6px 0;font:16px/1.5 ${SANS};color:${C.ink}">${t}</td></tr>`)
    .join('')}</table>`;
export const chips = (opts) =>
  `<div style="margin:8px 0 16px">${opts.map(([label, href]) => `<a class="chip ink line" href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:9px 16px;border:1px solid #d6d3cd;border-radius:10px;font:700 14px ${SANS};color:${C.ink};text-decoration:none">${esc(label)}</a>`).join('')}</div>`;
/** A box with a thin line round it: a chat, an error. */
export const box = (title, html) =>
  `<div class="card" style="margin:0 0 16px;padding:20px 24px;border:1px solid ${C.hair};border-radius:16px;background:${C.paper}"><p class="ink" style="margin:0 0 8px;font:600 18px/1.3 ${SERIF};color:${C.ink}">${esc(title)}</p>${html}</div>`;
/** What a chat has waiting: who said what, and a way to open it. */
export const chatBox = ({ title, said, more = '', href }) =>
  box(title, said.map(([who, words]) => `<p class="ink" style="margin:0 0 6px;font:15px/1.5 ${SANS};color:${C.ink};overflow-wrap:anywhere"><b>${esc(who)}:</b> ${esc(words)}</p>`).join('') + (more ? small(esc(more)) : '') + `<p style="margin:12px 0 0">${textLink(href, 'Open the chat')}</p>`);
/** Names and what they are, in two columns; under each other on a phone. */
export const facts = (rows) =>
  `<table role="presentation" class="two" width="100%" cellpadding="0" cellspacing="0">${rows.map(([k, v]) => `<tr><td class="muted cell" valign="top" width="104" style="width:104px;padding:4px 12px 0 0;font:700 14px/1.5 ${SANS};color:${C.muted}">${esc(k)}</td><td class="ink cell" valign="top" style="padding:4px 0;font:14px/1.5 ${SANS};color:${C.ink};overflow-wrap:anywhere;word-break:break-word">${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`;
export const card = ({ img, title, meta, href }) =>
  `<table role="presentation" class="two card line" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border:1px solid ${C.hair};border-radius:16px;overflow:hidden"><tr>
    <td class="cell" width="170" style="width:170px"><img src="${esc(img)}" alt="" width="170" style="width:100%;height:auto;display:block;border:0"></td>
    <td class="cell" style="padding:16px 20px"><p class="ink" style="margin:0 0 4px;font:600 18px/1.3 ${SERIF};color:${C.ink}">${esc(title)}</p><p class="muted" style="margin:0 0 12px;font:14px/1.5 ${SANS};color:${C.muted}">${esc(meta)}</p>${textLink(href, 'Open the class')}</td>
  </tr></table>`;
export const reveal = (q, a) =>
  `<details class="line" style="margin:16px 0;padding:16px 20px;border:1px solid ${C.hair};border-radius:12px"><summary class="ink" style="font:700 15px ${SANS};color:${C.ink}">${esc(q)} <span class="link" style="color:${C.accentText}">Show the answer</span></summary><p class="ink" style="margin:12px 0 0;font:16px/1.6 ${SANS};color:${C.ink}">${a}</p></details>`;
export const rule = () => `<div class="line" style="border-top:1px solid ${C.hair};height:0;margin:32px 0"></div>`;
