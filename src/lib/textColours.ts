// The text colours of the whole app: the toolbar's Text colour, table cells, print and downloads.
export const TEXT_COLORS = [
  { key: 'grey', label: 'Grey', c: '#85847f' },
  { key: 'accent', label: 'Class colour', c: 'var(--accent-text)' },
  { key: 'blue', label: 'Blue', c: '#2f5fa8' },
  { key: 'green', label: 'Green', c: '#3f7a4f' },
  { key: 'plum', label: 'Plum', c: '#7a4a86' },
  { key: 'red', label: 'Red', c: '#a4473b' },
  { key: 'black', label: 'Black', c: '#111111' },
  { key: 'white', label: 'White', c: '#ffffff' },
  { key: 'teal', label: 'Teal', c: '#147d82' },
  { key: 'orange', label: 'Orange', c: '#b85c12' },
  { key: 'navy', label: 'Navy', c: '#253a72' },
  { key: 'rose', label: 'Rose', c: '#ac386a' },
];
export const textColor = (k?: string) => k && /^#[0-9a-f]{6}$/i.test(k) ? k : TEXT_COLORS.find((t) => t.key === k)?.c;
