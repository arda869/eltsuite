export type InviteRow = { name: string; email: string; title: string; admin: boolean };

const EMAIL = /[^\s<>()[\],;"'“”:]+@[^\s<>()[\],;"'“”]*[^\s<>()[\],;"'“”.]/g;
const words = (text: string) =>
  text
    .split(/[\t,;<>()[\]]/)
    .map((x) => x.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim())
    .filter((x) => x && !/^(mailto:|[-–·.:]+)$/i.test(x));

/** Teachers pasted from a spreadsheet, a document or an email program: “name, email, job title”, “Name email”
 *  or “Name <email>”, one a line, or several people on one line. */
export function fromText(text: string, admin: boolean): InviteRow[] {
  return text.split(/\r?\n/).flatMap((line): InviteRow[] => {
    if (!line.trim()) return [];
    const found = [...line.matchAll(EMAIL)];
    if (found.length < 2) {
      const email = found[0]?.[0] ?? '';
      const [name = '', title = ''] = words(email ? line.replace(email, ',') : line);
      // The first line of a spreadsheet: “Name, Email, Job title”.
      return !email && /^(e-?mail( address)?|name|teacher)$/i.test(name) ? [] : [{ name, title, email: email.toLowerCase(), admin }];
    }
    // Several people on a line, as in an email's To: each name is before its email, or after it.
    const ends = found.map((m) => m.index + m[0].length);
    const before = !!words(line.slice(0, found[0].index)).length;
    return found.map((m, i) => ({ email: m[0].toLowerCase(), name: (before ? words(line.slice(i ? ends[i - 1] : 0, m.index)) : words(line.slice(ends[i], found[i + 1]?.index)))[0] ?? '', title: '', admin }));
  });
}
