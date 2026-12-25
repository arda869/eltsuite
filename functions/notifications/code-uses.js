// Who used an invitation code is kept by name in inviteCodeUses, for the admins only. The code itself says
// only which accounts used it. Older uses, and any from a page opened before this, are moved there.
export async function keepNamesApart(db) {
  const codes = await db.collection('inviteCodes').get();
  let moved = 0;
  for (const { ref, id, data } of codes.docs.map((d) => ({ ref: d.ref, id: d.id, data: d.data() }))) {
    if (!named(data).length) continue;
    moved += await db.runTransaction(async (tx) => {
      const now = (await tx.get(ref)).data();
      if (!now) return 0;
      const people = named(now).slice(0, 200), change = {};
      for (const [uid, who] of people) {
        const at = Number(who.at) || 0;
        tx.set(db.collection('inviteCodeUses').doc(`${id}_${uid}`), { code: id, org: now.org ?? null, uid, name: String(who.name ?? '').slice(0, 80), email: String(who.email ?? '').toLowerCase(), at });
        change[`usedBy.${uid}`] = { at };
      }
      if (people.length) tx.update(ref, change);
      return people.length;
    });
  }
  return moved;
}
const named = (code) => Object.entries(code.usedBy ?? {}).filter(([, who]) => who && (who.name !== undefined || who.email !== undefined));
