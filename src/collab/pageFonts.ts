// The fonts a document can be written in (pages.tsx, PageSetup.tsx, word/StyleSection.tsx).
export const PAGE_FONTS = ['Fraunces', 'Georgia', 'Times New Roman', 'Arial', 'Calibri', 'Verdana', 'Trebuchet MS', 'Garamond', 'Courier New', 'Comic Sans MS', 'Helvetica', 'Palatino', 'Book Antiqua', 'Tahoma', 'Cambria', 'Candara', 'Consolas', 'system-ui'];
// Fraunces is ours: few computers have it, so a Word file names Georgia, the closest font every computer with Word has.
export const wordFont = (family: string) => (family === 'Fraunces' ? 'Georgia' : family);
