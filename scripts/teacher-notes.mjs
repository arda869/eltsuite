// Super admins' notes on teachers were once kept on accounts/{uid}, which the teacher can read. This moves each one to
// teacherNotes/{uid}, which only super admins can read: copy, read the copy back, and only then take the old one away.
// Run by space.mjs. It can stop anywhere and run again, and does nothing once no older note is left. It never says a
// name or a word of a note in the log, so errors are counted, not printed.
/** What the new place should say: the newer note first, then the older one, unless it is there already or was emptied. */
export const bothNotes = (newer, older) => (newer === undefined ? older : !newer.trim() || newer.includes(older) ? newer : `${newer}\n\n${older}`);

export async function moveTeacherNotes(db, accounts, FieldValue) {
  const left = accounts.filter((d) => typeof d.data().note === 'string');
  let moved = 0, failed = 0;
  for (const d of left) {
    const older = d.data().note, note = db.doc(`teacherNotes/${d.id}`);
    try {
      if (older.trim()) {
        const want = await db.runTransaction(async (tx) => {
          const now = await tx.get(note), newer = now.exists ? String(now.data().note ?? '') : undefined, text = bothNotes(newer, older);
          if (text !== newer) tx.set(note, { note: text, by: now.data()?.by ?? '', at: FieldValue.serverTimestamp() });
          return text;
        });
        // Changed by a super admin since: the next run looks again.
        if ((await note.get()).data()?.note !== want) { failed++; continue; }
      }
      const gone = await db.runTransaction(async (tx) => {
        if ((await tx.get(d.ref)).data()?.note !== older) return false;
        tx.update(d.ref, { note: FieldValue.delete() });
        return true;
      });
      if (gone) moved++; else failed++;
    } catch { failed++; }
  }
  return { found: left.length, moved, failed };
}
