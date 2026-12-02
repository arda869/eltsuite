// The icons beside the commands in a document's menus (File, Edit, View, Insert, Format, Tools), as in
// Google Docs: each command with a well-known symbol gets that symbol; a command without one gets
// nothing rather than a stand-in; settings you switch on and off show a tick instead.
const P: Record<string, string> = {
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  cut: 'M6 6a2.5 2.5 0 1 0 0 .01M6 18a2.5 2.5 0 1 0 0 .01M8.1 7.4 20 17M8.1 16.6 20 7',
  copy: 'M9 9h10a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 21H9a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 9 9zM16.5 9V5A1.5 1.5 0 0 0 15 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h2.5',
  paste: 'M9 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H15M9 3h6v3H9z',
  pastePlain: 'M9 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H15M9 3h6v3H9zM9 11h6M12 11v6',
  selectAll: 'M4 7V5.5A1.5 1.5 0 0 1 5.5 4H7M17 4h1.5A1.5 1.5 0 0 1 20 5.5V7M20 17v1.5a1.5 1.5 0 0 1-1.5 1.5H17M7 20H5.5A1.5 1.5 0 0 1 4 18.5V17M8.5 9h7M8.5 12h7M8.5 15h4',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20',
  print: 'M7 9V4h10v5M7 17H5.5A1.5 1.5 0 0 1 4 15.5v-5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v6H7z',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v4h4M12 8v4.5l3 1.8',
  pageSetup: 'M6.5 3.5h11A1.5 1.5 0 0 1 19 5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5zM8.5 7.5h7v9h-7z',
  pageBreak: 'M6 3.5v5h12v-5M6 20.5v-5h12v5M3.5 12h2M8 12h2M12.5 12h2M17 12h3.5',
  section: 'M4 7h16M4 17h16M8 12h8',
  tab: 'M3.5 12h12M11.5 8l4 4-4 4M19.5 6v12',
  landscape: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5z',
  headerFooter: 'M6.5 3.5h11A1.5 1.5 0 0 1 19 5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5zM8 7h8M8 17h8',
  cite: 'M7 7.5h3.5v4c0 2.5-1.2 4-3.5 5M14 7.5h3.5v4c0 2.5-1.2 4-3.5 5',
  elements: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7',
  picture: 'M4 5.5h16v13H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
  table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  date: 'M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5zM4 9.5h16M8 3v4M16 3v4',
  person: 'M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0',
  bookmark: 'M7 3.5h10v17l-5-3.5-5 3.5z',
  special: 'M6 19h4v-2.5a6 6 0 1 1 4 0V19h4',
  line: 'M4 12h16',
  indentMore: 'M4 5h16M11 10h9M11 14h9M4 19h16M4 9.5l3.5 2.5L4 14.5',
  indentLess: 'M4 5h16M11 10h9M11 14h9M4 19h16M7.5 9.5 4 12l3.5 2.5',
  paintCopy: 'M5 4h12v5H5zM17 6.5h2v5h-7V15M10.5 15h3v5.5h-3z',
  paintApply: 'M5 4h12v5H5zM17 6.5h2v5h-7V15M10.5 15h3v5.5h-3zM4 20l2-2',
  bold: 'M7 4.5h6a3.5 3.5 0 0 1 0 7H7zM7 11.5h7a4 4 0 0 1 0 8H7z',
  italic: 'M10 4.5h8M6 19.5h8M14.5 4.5l-5 15',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  alignLeft: 'M4 6h16M4 10h10M4 14h16M4 18h10',
  alignCentre: 'M4 6h16M7 10h10M4 14h16M7 18h10',
  alignRight: 'M4 6h16M10 10h10M4 14h16M10 18h10',
  alignJustify: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  checklist: 'M4 6.5 5.6 8 8.5 5M11.5 6.5H20M4 13.5 5.6 15 8.5 12M11.5 13.5H20M4.5 19h3M11.5 19.5H20',
  resetStyles: 'M4 7V4h16v3M12 4v16M9 20h6',
  clearFormat: 'M4 7V4h12v3M10 4v8M7 20h6M15 15l5 5M20 15l-5 5',
  wordCount: 'M4 7h3v10M4 17h6M13 7h4.5a2 2 0 0 1 0 4H15a2 2 0 0 0 0 4h5',
  contributions: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19.5a5.5 5.5 0 0 1 11 0M16.5 11a2.5 2.5 0 1 0 0-5M17 14.2a4.6 4.6 0 0 1 3.5 5.3',
  comments: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20',
  keyboard: 'M3.5 7A1.5 1.5 0 0 1 5 5.5h14A1.5 1.5 0 0 1 20.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17zM7 9.5h.01M10.5 9.5h.01M14 9.5h.01M17 9.5h.01M7 13h.01M17 13h.01M9.5 15.5h5',
};
// Commands by their label (without “…” and anything in brackets).
const BY_LABEL: Record<string, keyof typeof P> = {
  Undo: 'undo', Redo: 'redo', Cut: 'cut', Copy: 'copy', Paste: 'paste', 'Paste without formatting': 'pastePlain', 'Select all': 'selectAll', 'Find and replace': 'find',
  'Page setup': 'pageSetup', 'Version history': 'history', 'Download Word': 'download', 'Download PDF': 'download', Print: 'print',
  'Page break': 'pageBreak', Tab: 'tab', 'Section break': 'section', 'Landscape section from here': 'landscape', 'Header, footer and page numbers': 'headerFooter',
  'Cite a source': 'cite', 'Browse all elements': 'elements', Picture: 'picture', Table: 'table', Link: 'link', Date: 'date', Person: 'person', Bookmark: 'bookmark',
  'Special characters': 'special', 'Horizontal line': 'line', 'Increase indent': 'indentMore', 'Decrease indent': 'indentLess', 'Copy text formatting': 'paintCopy',
  'Apply text formatting': 'paintApply', Bold: 'bold', Italic: 'italic', Underline: 'underline', 'Align left': 'alignLeft', 'Align centre': 'alignCentre', 'Align center': 'alignCentre',
  'Align right': 'alignRight', 'Align justified': 'alignJustify', Justify: 'alignJustify', Checklist: 'checklist', 'Reset paragraph styles': 'resetStyles', 'Clear text formatting': 'clearFormat',
  'Word count': 'wordCount', Contributions: 'contributions', 'Search the menus': 'search', 'Keyboard shortcuts': 'keyboard',
};
export const commandKey = (label: string) => label.replace(/…/g, '').replace(/\s*\(.*\)\s*$/, '').trim();

export function CommandIcon({ label, checked }: { label: string; checked?: boolean }) {
  // A setting: a tick when it's on, nothing when it's off (the label says what it is).
  if (checked !== undefined) return checked ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg> : null;
  const k = BY_LABEL[commandKey(label)];
  if (!k) return null;
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k]} /></svg>;
}
