// Learners who only send: a class of thirteen can't be thirteen browsers' pages on one small computer. Each one joins through
// the server's own code, and sends a real sound and a real camera in three sizes, with the app's own settings, on a connection
// of their own. They are sent nothing, and ten of them share one page. What the real pages are sent from them is checked as from anyone else.
//   const light = await lightSenders(ctx, BASE, { classId, names })   { page, mics(on) }
export async function lightSenders(ctx, BASE, { classId, names }) {
  const page = await ctx.newPage(); await page.goto(BASE + '/dev.html'); // the same stand-in databases as the class
  await page.evaluate(async ([classId, names]) => {
    const { adminDb: db, adminRtdb: rtdb } = await import('/test/mock/quiz-admin.ts'), cls = await import('/functions/calls/classCall.js'), { sfuService } = await import('/functions/calls/sfu.js'), P = await import('/src/lib/ownCallPlan.ts');
    const sfu = sfuService({ appId: 'app', token: 'secret', host: localStorage.mocksfu, wait: 90000, fetcher: (u, o) => fetch(u, o) });
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 1280, height: 720 } }), all = (window.light = []);
    for (const n of names) {
      const uid = 'u-' + n, sid = 'light-' + n.toLowerCase(), pass = await cls.joinClassCall({ db, rtdb, sfu, turn: null, uid, data: { call: `class-${classId}` } });
      if (!pass.call) throw Error(`${n} was sent to another room`);
      const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), sound = media.getAudioTracks()[0].clone(), cam = media.getVideoTracks()[0].clone(), sizes = P.classSizes({ talking: false, most: 0, short: 720 });
      const a = pc.addTransceiver(sound, { direction: 'sendonly', sendEncodings: [{ maxBitrate: 40000 }] }), v = pc.addTransceiver(cam, { direction: 'sendonly', sendEncodings: sizes.map((e, i) => ({ rid: ['q', 'h', 'f'][i], ...e })) });
      const here = rtdb.ref(`ownCalls/${pass.call}/here/${uid}`), now = Date.now();
      await here.set({ sid, at: now, beat: now, mic: true, cam: true, screen: false, micAt: now, camAt: now });
      await pc.setLocalDescription(await pc.createOffer());
      if (pc.iceGatheringState !== 'complete') await new Promise((y) => { setTimeout(y, 700); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && y()); });
      const got = await cls.sendTracks({ rtdb, sfu, uid, data: { call: pass.call, sid, fresh: true, offer: pc.localDescription.sdp, tracks: [{ kind: 'audio', mid: a.mid }, { kind: 'video', mid: v.mid }] } });
      await pc.setRemoteDescription({ type: 'answer', sdp: P.quietWhenSilent(got.answer, a.mid) });
      const p = v.sender.getParameters(); p.encodings.forEach((e, i) => Object.assign(e, sizes[i])); await v.sender.setParameters(p); // the browser turns every size on again at the answer
      all.push({ n, pc, sound, here });
    }
    setInterval(() => all.forEach((x) => void x.here.update({ beat: Date.now() })), 8000);
  }, [classId, names]);
  return { page, mics: (on) => page.evaluate((on) => Promise.all(window.light.map((x) => { x.sound.enabled = on; return x.here.update({ mic: on, micAt: Date.now() }); })), on), up: () => page.evaluate(() => window.light.map((x) => `${x.n} ${x.pc.connectionState}`)) };
}
