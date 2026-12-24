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
  columnBreak: 'M4 4h6v16H4zM14 4h6v16h-6M11.5 12h5M14.5 9.5 17 12l-2.5 2.5',
  shape: 'M4 10V5.5A1.5 1.5 0 0 1 5.5 4H13v9H7M12 13.5 7.5 21h9z',
  section: 'M4 7h16M4 17h16M8 12h8',
  tab: 'M3.5 12h12M11.5 8l4 4-4 4M19.5 6v12',
  landscape: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5z',
  pageNumbers: 'M6.5 3.5h11A1.5 1.5 0 0 1 19 5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5zM10.4 14.6l.8-6M12.8 14.6l.8-6M9.2 10.4h5.8M8.9 12.8h5.8',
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
  strike: 'M5 12h14M16.5 7.5C16 5.6 14.3 4.5 12 4.5c-2.8 0-4.5 1.4-4.5 3.4 0 1.5.9 2.5 2.7 3.1M8 16.5c.5 1.9 2.3 3 4.6 3 2.8 0 4.4-1.4 4.4-3.4 0-.6-.1-1.1-.4-1.6',
  superscript: 'M4 8l8 10M12 8l-8 10M16 9.5c0-1 .8-1.8 1.9-1.8 1 0 1.8.7 1.8 1.6 0 1.6-3.7 2.1-3.7 3.7h3.9',
  subscript: 'M4 6l8 10M12 6l-8 10M16 15.5c0-1 .8-1.8 1.9-1.8 1 0 1.8.7 1.8 1.6 0 1.6-3.7 2.1-3.7 3.7h3.9',
  changeCase: 'M3.5 18 7.5 6l4 12M5 14h5M14.5 12.5a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4zM17.2 11v7',
  text: 'M5 6V4.5h14V6M12 4.5v15M9 19.5h6',
  heading: 'M6 5v14M16 5v14M6 12h10M19.5 10.5V19',
  styles: 'M4 5h10M4 9.5h7M4 14h10M4 18.5h7M17.5 4.5v15M15.5 6.5h4M15.5 17.5h4',
  bulletList: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  numberedList: 'M10 6h10M10 12h10M10 18h10M4 5.5h1.5V9M4 9h3M4 14.5a1.5 1.5 0 0 1 3 0c0 1.5-3 2-3 3.5h3',
  lineSpacing: 'M11 6h9M11 12h9M11 18h9M6 4v16M3.5 6.5 6 4l2.5 2.5M3.5 17.5 6 20l2.5-2.5',
  columns: 'M4 5h7v14H4zM13 5h7v14h-7z',
  portrait: 'M7.5 3.5h9A1.5 1.5 0 0 1 18 5v14a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5z',
  align: 'M4 6h16M7 10h10M4 14h16M7 18h10',
  footnote: 'M4 6h11M4 10h11M4 14h7M4 19h9M17.5 4.5 19.5 3v6',
  toc: 'M4 5.5h.01M8 5.5h12M4 10h.01M10.5 10h9.5M4 14.5h.01M10.5 14.5h9.5M4 19h.01M8 19h12',
  watermark: 'M6.5 3.5h11A1.5 1.5 0 0 1 19 5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5zM8.5 15.5l7-7',
  comment: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5zM12 8.5v5M9.5 11h5',
  dictate: 'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5',
  mailMerge: 'M5 3.5h9l4 4V13M14 3.5v4h4M5 3.5v17h6M8 11h6M8 14.5h3M15.5 16.5h5M15.5 20h5',
  thesaurus: 'M4 8h9M4 13h6M4 18h9M16 6.5l3.5 3.5L16 13.5M12.5 10h7',
  equation: 'M3.5 13.5l2-1 3 6.5L13 5h7.5M14 11l5 6M19 11l-5 6',
  readAloud: 'M4 9.5h3l4-3.5v12l-4-3.5H4zM15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11',
  fullscreen: 'M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15',
  ruler: 'M3.5 9h17v6h-17zM7 9v3M10.5 9v2M14 9v3M17.5 9v2',
  outline: 'M4.5 4.5h15v15h-15zM9.5 4.5v15M12 8.5h5M12 12h5M12 15.5h3',
  marks: 'M10 20V4h7M14 4v16M10 4a4 4 0 0 0 0 8',
  pages: 'M7.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5zM14 3.5v4h4.5',
  pageColour: 'M12 4.5c3 3.6 5 6.3 5 8.9a5 5 0 0 1-10 0c0-2.6 2-5.3 5-8.9z',
  code: 'M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.5 5l-3 14',
  review: 'M4 12.5l4 4 8.5-9M14.5 15.5l5 5M19.5 15.5l-5 5',
  compare: 'M4 5h7v14H4zM13 5h7v14h-7zM6 9h3M6 12h3M15 9h3M15 12h3M15 15h3',
  password: 'M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5zM8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3',
  accept: 'M5 12.5l4.5 4.5L19 7.5',
  reject: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  breaks: 'M6 3.5v5h12v-5M6 20.5v-5h12v5M3.5 12h17',
  insert: 'M12 5v14M5 12h14',
  more: 'M6.4 12a.9.9 0 1 1-1.8 0 .9.9 0 0 1 1.8 0M12.9 12a.9.9 0 1 1-1.8 0 .9.9 0 0 1 1.8 0M19.4 12a.9.9 0 1 1-1.8 0 .9.9 0 0 1 1.8 0',
  symbol: 'M6 19h4v-2.5a6 6 0 1 1 4 0V19h4',
  download2: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  building: 'M4 4h16v6H4zM4 13h7v7H4zM14 13h6v7h-6z',
  zoom: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20M8 10.5h5M10.5 8v5',
  info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5.5M12 7.5h.01',
  pdf: 'M7.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5zM9 13h1.5a1.25 1.25 0 0 0 0-2.5H9v5M14 10.5v5',
  word: 'M7.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5zM8.5 11l1.3 5 1.7-4 1.7 4 1.3-5',
  plainText: 'M7.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5zM9 11h6M9 14h6M9 17h4',
  paragraph: 'M10 20V4.5M15 20V4.5M18.5 4.5H9a4.5 4.5 0 0 0 0 9h1',
  accessibility: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.2h.01M7.5 9.5 12 10.5l4.5-1M12 10.5v3.2M12 13.7l-2 3.6M12 13.7l2 3.6',
  lineFocus: 'M4 5h16M4 19h16M3.5 9.5h17v5h-17zM7 12h10',
  newWindow: 'M8.5 8.5V5A1.5 1.5 0 0 1 10 3.5h9A1.5 1.5 0 0 1 20.5 5v7a1.5 1.5 0 0 1-1.5 1.5h-3.5M3.5 11A1.5 1.5 0 0 1 5 9.5h9a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 14 20H5a1.5 1.5 0 0 1-1.5-1.5zM3.5 12.5h12',
  help: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6M12 16.7h.01',
  rowAdd: 'M4 5.5h16v6H4zM12 15v5M9.5 17.5h5',
  colAdd: 'M5.5 4h6v16h-6zM15 12h5M17.5 9.5v5',
  rowDelete: 'M4 5.5h16v6H4zM9.5 17.5h5',
  merge: 'M4 5h16v14H4zM12 5v3M12 16v3M8 12h8M10.5 9.5 8 12l2.5 2.5M13.5 9.5 16 12l-2.5 2.5',
  keyboard: 'M3.5 7A1.5 1.5 0 0 1 5 5.5h14A1.5 1.5 0 0 1 20.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17zM7 9.5h.01M10.5 9.5h.01M14 9.5h.01M17 9.5h.01M7 12.5h.01M17 12.5h.01M8.5 15.5h7',
  // The rest of the one icon set the lesson editor and Collab share (toolbar and menus).
  replace: 'M4 8.5h11.5M12.5 5.5l3 3-3 3M20 15.5H8.5M11.5 12.5l-3 3 3 3',
  moveUp: 'M12 19.5V5M6.5 10.5 12 5l5.5 5.5',
  moveDown: 'M12 4.5V19M6.5 13.5 12 19l5.5-5.5',
  textColour: 'M6.5 16 12 3.5 17.5 16M8.6 11.5h6.8',
  highlight: 'M15.8 3.4 7.9 11.3 12.9 16.3 20.8 8.4zM13.6 5.7 18.5 10.6M7.9 11.3 7.2 13.6 10.6 17.0 12.9 16.3zM7.2 13.6 5.1 15.7 9.2 18.4 10.6 17.0z',
  normalText: 'M5 6V4.5h14V6M12 4.5v15M9 19.5h6',
  refTask: 'M4 7h8.5A1.5 1.5 0 0 1 14 8.5v7a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15.5v-7A1.5 1.5 0 0 1 4 7zM6.6 10.3c.3-.6.9-1 1.6-1 .9 0 1.6.6 1.6 1.4 0 1.4-3.2 1.9-3.2 3.6h3.2M16.5 12h5M19 9.5l2.5 2.5-2.5 2.5',
  questions: 'M6 4.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM11 6.7h9M6 15.1a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM11 17.3h9M5 6.7l.8.8 1.4-1.5',
  ipa: 'M7 3.5 3.5 20.5M20.5 3.5 17 20.5M14.8 13H9.2a2.8 2.8 0 1 0 1-3.6',
  add: 'M12 5v14M5 12h14',
  labels: 'M3.5 12.2V5A1.5 1.5 0 0 1 5 3.5h7.2l8.3 8.3-8.7 8.7zM8 8h.01',
  definition: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13',
  emoji: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM8.5 14s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9.2 9.5h.01M14.8 9.5h.01',
  box: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5zM7.5 8v8M11 9h6M11 12h6M11 15h4',
  fewer: 'M15 6l-6 6 6 6',
  chevron: 'M7 10l5 5 5-5',
  sound: 'M4 9.5h3l4-3.5v12l-4-3.5H4zM15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11',
  mic: 'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5',
  reading: 'M5.5 3.5h13v17h-13zM8.5 7.5h7M8.5 11h7M8.5 14.5h7M8.5 18h4',
  eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z',
  paper: 'M7.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5zM14 3.5v4h4.5',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  play: 'M8 5.5v13l10-6.5z',
  video: 'M4 7h11v10H4zM15 10.5l5-3v9l-5-3',
  group: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19.5a5.5 5.5 0 0 1 11 0M16.5 11a2.5 2.5 0 1 0 0-5M17 14.2a4.6 4.6 0 0 1 3.5 5.3',
  spell: 'M3.5 16 7 6l3.5 10M4.8 12.5h4.4M13 14l3 3 5-6',
  stress: 'M5 18h3M10.5 18h3M16 18h3M12 6v8M9.5 8.5 12 6l2.5 2.5',
  answers: 'M4 12.5l4 4 8.5-9',
  timer: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 9.5v4l2.5 1.5M9.5 2.5h5',
};
// Commands by their label (without “…” and anything in brackets).
const BY_LABEL: Record<string, keyof typeof P> = {
  Undo: 'undo', Redo: 'redo', Cut: 'cut', Copy: 'copy', Paste: 'paste', 'Paste without formatting': 'pastePlain', 'Select all': 'selectAll', 'Find and replace': 'find',
  'Page setup': 'pageSetup', 'Version history': 'history', 'Download Word': 'download', 'Download PDF': 'download', Print: 'print',
  'Page break': 'pageBreak', Tab: 'tab', 'Section break': 'section', 'Landscape section from here': 'landscape', 'Header, footer and page numbers': 'headerFooter',
  'Cite a source': 'cite', 'Everything you can add': 'elements', 'Browse all elements': 'elements', Picture: 'picture', Table: 'table', Link: 'link', Date: 'date', Person: 'person', Bookmark: 'bookmark',
  'Special characters': 'special', 'Horizontal line': 'line', 'Increase indent': 'indentMore', 'Decrease indent': 'indentLess', 'Copy text formatting': 'paintCopy',
  'Apply text formatting': 'paintApply', Bold: 'bold', Italic: 'italic', Underline: 'underline', 'Align left': 'alignLeft', 'Align centre': 'alignCentre', 'Align center': 'alignCentre',
  'Align right': 'alignRight', 'Align justified': 'alignJustify', Justify: 'alignJustify', Checklist: 'checklist', 'Reset paragraph styles': 'resetStyles', 'Clear text formatting': 'clearFormat',
  'Word count': 'wordCount', Contributions: 'contributions', 'Search the menus': 'search', 'Keyboard shortcuts': 'keyboard',
  Replace: 'replace', 'Move up': 'moveUp', 'Move down': 'moveDown', Strikethrough: 'strike', Superscript: 'superscript', Subscript: 'subscript',
  Highlight: 'highlight', 'Text colour': 'textColour', 'Normal text': 'normalText', Heading: 'heading', 'Bulleted list': 'bulletList', 'Numbered list': 'numberedList',
  'Full screen': 'fullscreen', Help: 'help', 'Refer to a task': 'refTask', 'Reference to another task': 'refTask', Definition: 'definition', Emoji: 'emoji',
  'Symbols and grammar labels': 'labels', Grammar: 'labels', Pronunciation: 'ipa', 'Phonemic symbols': 'ipa', 'Word stress': 'stress', Questions: 'questions', Question: 'questions',
};
export const commandKey = (label: string) => label.replace(/…/g, '').replace(/\s*\(.*\)\s*$/, '').trim();

export const hasCommandIcon = (icon: string) => Object.hasOwn(P, icon);
// Letters are typed, not drawn, in our own faces, in the same 24×24 box so they scale with the icon.
const Typed = ({ size, y, sans, children }: { size: number; y: number; sans?: boolean; children: string }) => (
  <text x="12" y={y} textAnchor="middle" fontFamily={sans ? 'Karla, sans-serif' : 'Fraunces, serif'} fontWeight={sans ? 800 : 600} fontSize={size} fill="currentColor" stroke="none">{children}</text>
);
const Shape = ({ k }: { k: string }) =>
  k === 'ipa' ? <Typed size={30} y={19.6}>ə</Typed>
    : k === 'labels' ? <><Typed sans size={14.5} y={13.5}>Adj</Typed><path d="M2 17.2c0 2.2 1.4 3 3.2 3h13.6c1.8 0 3.2-.8 3.2-3" /></>
      : k === 'wordCount' ? <><Typed sans size={13} y={14}>123</Typed><path d="M3 19h18" /></>
        : <path d={P[k]} />;
export type GlyphName = keyof typeof P;
// One icon from the shared set, at any size: 16 px in menus, 18 px in a toolbar.
// `bar` draws a colour bar under it (text colour, highlight): the colour the button will use.
export function Glyph({ icon, size = 18, className, bar }: { icon: string; size?: number; className?: string; bar?: string }) {
  if (!Object.hasOwn(P, icon)) return null;
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><Shape k={icon} />{bar && <path className="glyph-bar" d="M4 21.5h16" style={{ stroke: bar }} strokeWidth="3" />}</svg>;
}
export function CommandIcon({ label, checked, icon }: { label: string; checked?: boolean; icon?: string }) {
  // A setting: a tick when it's on, nothing when it's off (the label says what it is).
  if (checked !== undefined) return checked ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg> : null;
  const k = icon && Object.hasOwn(P, icon) ? icon : BY_LABEL[commandKey(label)];
  if (!k) return null;
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><Shape k={k} /></svg>;
}
