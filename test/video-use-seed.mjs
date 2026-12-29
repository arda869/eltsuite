// Made-up teachers and calls for Super Admin → Use of video: the journey in smoke.mjs and pictures of the page.
// Everything goes in the stand-in Firestore. `now` is a time in the month to show.
export function videoUseSeed(fs, now) {
  const H = 3600e3, DAY = 24 * H, month = new Date(now).toISOString().slice(0, 7), first = Date.parse(`${month}-01T00:00:00Z`);
  // Name, learners in a call, calls a week, hours each.
  const PEOPLE = [['Maya Lindqvist', 6, 7, 1], ['Oliver Brandt', 12, 2, 1.5], ['Priya Raman', 1, 18, 1], ['Tomás Herrera', 4, 4, 1], ['Ewa Nowicka', 1, 9, 0.75], ['Daniel Okafor', 8, 1, 1.5], ['Sofia Marchetti', 2, 3, 1], ['Hannah Whitlock', 1, 2, 0.5]];
  PEOPLE.forEach(([name, learners, week, long], i) => {
    const uid = `video-t${i}`;
    fs[`users/${uid}`] = { role: 'teacher', displayName: name, email: `${name.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}@example.com` };
    for (let n = 0; ; n++) {
      const at = now - 2 * H - Math.floor((n * 7 * DAY) / week) - i * 600e3, end = at + long * H;
      if (at < first) break;
      const people = { [uid]: { name, role: 'teacher', spans: [{ in: at, out: end }] } };
      for (let l = 0; l < learners; l++) people[`learner-${i}-${l}`] = { name: 'Learner Secret', role: 'learner', spans: [{ in: at + l * 20e3, out: end }] };
      fs[`callLogs/video-${i}-${n}`] = { kind: 'class', title: 'A class', room: `c-${i}`, startedBy: uid, startedByName: name, startedAt: at, endedAt: end, savedAt: end, recorder: uid, readers: [uid], media: false, people };
    }
  });
  // Two teachers and no learner; and a group's room, counted on the server without names.
  fs['callLogs/video-staff'] = { kind: 'chat', title: 'A chat', room: 'r-staff', startedAt: now - 5 * H, endedAt: now - 4 * H, savedAt: now - 4 * H, readers: [], people: { 'video-t0': { name: 'x', role: 'teacher', spans: [{ in: now - 5 * H, out: now - 4 * H }] }, 'video-t1': { name: 'y', role: 'teacher', spans: [{ in: now - 5 * H, out: now - 4 * H }] } } };
  fs[`videoRoomUse/${month}`] = { rooms: { 'r-g_1': { room: 'r-g', by: 'video-t3', at: now - 9 * H, to: now - 8.5 * H, minutes: 60 } } };
  return fs;
}
