// Colleagues, learners and chats for the People app: the demo colleagues (test/mock/colleagues.ts)
// and a chat of every kind, so its screens show what a teacher's own would.
export async function seedPeople(p, base) {
  await p.goto(`${base}/dev.html?seed&colleagues&as=teacher`);
  await p.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockcolleagues'), null, { timeout: 120000 });
  return p.evaluate(async () => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    const demo = JSON.parse(localStorage.getItem('mockdemo'));
    const fs = () => JSON.parse(localStorage.getItem('mockfs'));
    const learners = Object.entries(fs()).filter(([k, v]) => k.startsWith(`classes/${demo.classId}/learners/`) && k.split('/').length === 4 && v.displayName).map(([k, v]) => ({ id: k.split('/')[3], name: v.displayName }));
    const mia = learners.find((l) => l.name.startsWith('Mia'));
    const others = learners.filter((l) => l !== mia);
    const me = 'teacher1', M = 60e3, H = 60 * M, now = Date.now();
    const para = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
    const chat = async (id, kind, title, people, classId, seenAgo, lines) => {
      const all = [{ id: me, name: 'Arda', role: 'teacher' }, ...people];
      const msgs = lines.map(([by, text, ago], i) => ({ id: `${id}-${i}`, by, text, at: now - ago }));
      const name = (k) => all.find((x) => x.id === k)?.name ?? '';
      const last = msgs[msgs.length - 1];
      await setDoc(doc({}, 'chats', id), { kind, title, members: all.map((x) => x.id), names: Object.fromEntries(all.map((x) => [x.id, x.name])), roles: Object.fromEntries(all.map((x) => [x.id, x.role])), classId, createdBy: me, at: now - 50 * 24 * H, lastAt: last.at, last: { id: last.id, text: last.text, name: name(last.by), by: last.by, mentions: [] }, seen: Object.fromEntries(all.map((x) => [x.id, x.id === me ? now - seenAgo : now])) });
      for (const m of msgs) await setDoc(doc({}, 'chats', id, 'msgs', m.id), { by: m.by, name: name(m.by), role: all.find((x) => x.id === m.by).role, at: m.at, text: m.text, content: para(m.text), blocks: 0, mentions: [], key: {} });
    };
    const T = (id, name) => ({ id, name, role: 'teacher' });
    const L = (l) => ({ id: l.id, name: l.name, role: 'learner' });
    const dm = (id) => 'dm_' + [me, id].sort().join('_');
    await chat(dm('t-lena'), 'dm', '', [T('t-lena', 'Lena Park')], null, 2 * H, [
      [me, 'The question loop worked with B1 this week. Two of them asked for more.', 26 * H],
      ['t-lena', 'Good! I’m trying it with B2 tomorrow.', 25 * H],
      ['t-lena', 'I changed the speaking club plan so nobody waits more than two turns.', 31 * M],
      ['t-lena', 'Can you look at the second task before Thursday?', 30 * M],
    ]);
    await chat(dm(mia.id), 'dm', '', [L(mia)], demo.classId, 3 * H, [
      [me, 'Your survey questions are clear. Well done.', 28 * H],
      [mia.id, 'Thank you! Is this right? “I have been there last year”', 12 * M],
    ]);
    await chat('g-class', 'group', 'Demo class', others.slice(0, 5).map(L), demo.classId, 0, [[others[0].id, 'What time is the lesson?', 27 * H], [me, 'Six o’clock. Bring your surveys tomorrow.', 26.5 * H]]);
    await chat('g-team', 'group', 'Teachers’ team', [T('t-tomas', 'Tomás Rivera'), T('t-amira', 'Amira Haddad'), T('t-kofi', 'Kofi Mensah')], null, 0, [['t-kofi', 'Rooms for January are up.', 50 * H]]);
    await chat(dm('t-daniel'), 'dm', '', [T('t-daniel', 'Daniel Brooks')], null, 0, [['t-daniel', 'Thanks, my group loved the maze.', 74 * H]]);
    await chat('self_' + me, 'dm', '', [], null, 0, [[me, 'Print the word cards.', 90 * H]]);
    // Mia's work: one lesson handed in, one due this week.
    const miaUid = Object.entries(fs()).find(([k, v]) => k.startsWith('users/') && v.role === 'learner' && String(v.displayName).startsWith('Mia'))?.[0].split('/')[1];
    await setDoc(doc({}, 'classes', demo.classId, 'answers', 'mia-1'), { learnerUid: miaUid, learnerId: mia.id, itemId: demo.itemId, taskId: 't1', responses: { a: 'x' }, checked: true, score: 7, total: 8, submittedAt: now - 28 * H });
    await setDoc(doc({}, 'classes', demo.classId, 'items', demo.itemId), { taskCount: 1 }, { merge: true });
    await setDoc(doc({}, 'classes', demo.classId, 'items', demo.packId), { due: now + 26 * H }, { merge: true });
    return { ...demo, mia: mia.id, lenaChat: dm('t-lena'), miaChat: dm(mia.id) };
  });
}
