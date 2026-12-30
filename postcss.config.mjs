import { plainSelectors } from './scripts/plain-selectors.mjs';

// What looks the same in every lesson style: communicative activities, and every box but a
// reading text (information box, plain box, exam box, sticky note, email, web page, notebook, message, bubble). The styles' rules are written as if they covered the whole task; here each one
// is told to leave these alone, so a new rule in a style can never change them. Reading texts are not in the
// list: they belong to the style. What a learner answers in a box keeps the style too.
// Their own typeface and colours are set at the end of src/lessons/themeLayers.css. Check: test/same-in-every-style.mjs.
// The boxes have the class one-look (src/editor/TextBox.tsx).
export const SAME = ":not(:where(.ca, .ca *, .one-look, .one-look :is(p, .para, :is(p, li, .para, strong, em) > span:not([class]), svg, svg *, ul, ol, li, h1, h2, h3, h4, b, strong, em, .bubble, [data-node-view-content], [data-node-view-content] > div, .bank-word, .speaker, .time, .box-input, .url, .dots, .dots i, .k, .v, .email-head, [class*='mail-'], [class*='tbox-'], [class*='tbox-'] > span, .ln-wrap, .ln-text, .ln-gutter, .ln-gutter > span)))";
const STYLE = /\[data-lesson-style=(['"]?)(young|exam)\1\]/;
/** The selector with the exception on its last part, before a ::before or the like. A rule for the task card itself stays as it is. */
export const leaveAlone = (selector) => {
  const at = selector.search(STYLE), after = selector.slice(at).replace(STYLE, '');
  if (at < 0 || selector.includes('.one-look') || !/[\s>+~]/.test(after.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, ''))) return selector;
  const end = selector.match(/(::[\w-]+(\([^)]*\))?(:[\w-]+(\([^)]*\))?)*)$/);
  return end ? selector.slice(0, end.index) + SAME + end[0] : selector + SAME;
};
const plugin = { postcssPlugin: 'same-in-every-style', OnceExit: (root) => root.walkRules((rule) => {
  if (STYLE.test(rule.selector) && !/keyframes/.test(rule.parent?.name ?? '')) rule.selectors = rule.selectors.map(leaveAlone);
}) };
export default { plugins: [plugin, plainSelectors] };
