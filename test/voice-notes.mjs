// Voice notes in chats, with a made-up microphone (voice-mic.mjs) and a stand-in for the server's words (mock/voice.ts).
import { seedPeople } from './people-seed.mjs';
import { speakingMic } from './voice-mic.mjs';

export const voiceJourneys = ({ session, BASE, axe, FOUND }) => {
  const want = (ok, say) => { if (!ok) throw Error(say); };
  const quiet = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); return s; };
  const by = (p) => (name) => p.getByRole('button', { name, exact: true });
  const says = (p, words, how = '') => p.evaluate(([w, h]) => { sessionStorage.setItem('mockVoiceSays', w); sessionStorage.setItem('mockVoice', h); }, [words, how]);
  const start = async (b) => { const s = await session(b); await s.p.addInitScript(speakingMic); const d = await seedPeople(s.p, BASE); await s.p.goto(`${BASE}/people?c=${d.miaChat}`); await by(s.p)('Record a voice note').waitFor(); return { s, p: s.p, d, btn: by(s.p) }; };
  const store = (p, f, arg) => p.evaluate(([f, arg]) => new Function('all', 'arg', `return (${f})(all, arg)`)(JSON.parse(localStorage.getItem('mockfs')), arg), [String(f), arg]);
  const notes = (p) => store(p, (all) => Object.entries(all).filter(([k, v]) => /^chats\/[^/]+\/msgs\//.test(k) && v.voice).map(([k, v]) => ({ k, ...v })));
  const micOff = async (p, when) => want(await p.evaluate(() => window.__micOpen) === 0, `The microphone is still on ${when}.`);
  const note = async (p, btn, ms = 2500) => { await btn('Record a voice note').click(); await btn('Pause').waitFor(); await p.waitForTimeout(ms); await btn('Send').click(); await btn('Record a voice note').waitFor(); };

  return {
    'Voice notes: record, pause, listen, carry on and send, and each word lights as it is said': async (b) => {
      const { s, p, d, btn } = await start(b), box = p.locator('.pp-main .chat-editor .ProseMirror');
      // The microphone is there only while there is nothing to send.
      await box.click(); await p.keyboard.type('Hi'); await btn('Send').waitFor(); want(!await btn('Record a voice note').count(), 'The microphone stands beside Send.');
      await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await btn('Record a voice note').waitFor();
      const words = 'Well done with your survey. The questions are clear, and you asked every one of them politely. One small thing: we say I went there last year, because last year is finished. Can you change that sentence, read it aloud twice, and then send it back to me tomorrow morning before our lesson?';
      await says(p, words, '1500');
      await btn('Record a voice note').click(); await btn('Pause').waitFor(); await p.waitForTimeout(3000);
      await btn('Pause').click(); await btn('Listen').waitFor(); await micOff(p, 'while paused');
      if (axe) await axe(p, 'A voice note, paused', FOUND);
      await btn('Listen').click(); await p.waitForFunction(() => Number(document.querySelector('.vn-bar [role=slider]').getAttribute('aria-valuenow')) >= 1);
      await btn('Carry on recording').click(); await btn('Pause').waitFor(); await p.waitForTimeout(3000);
      await btn('Send').click();
      // It is there and plays before its words are.
      await p.locator('.vn').waitFor(); await p.getByText('Writing the words…').waitFor(); await micOff(p, 'after sending');
      const [m] = await notes(p); want(m.voice.secs > 5 && m.voice.secs < 9, `Both parts are in it: ${m.voice.secs} seconds.`); want(m.voice.levels.length === 64 && new Set(m.voice.levels).size > 5, 'The line is not the sound’s own.');
      const secs = `0:0${Math.round(m.voice.secs)}`; want(m.text === `Voice note · ${secs}`, 'In lists it says: ' + m.text);
      await p.locator('.pp-row', { hasText: `You: Voice note · ${secs}` }).waitFor();
      const text = p.locator('.vn-words'); await text.waitFor(); want((await text.innerText()).trim() === words, 'The words are not all there.');
      want(await text.evaluate((e) => e.clientHeight < e.scrollHeight), 'A long note is not folded.');
      if (axe) await axe(p, 'A voice note in a chat', FOUND);
      // The lit word is the one its time says, all the way through, and stays in sight in the folded lines.
      await btn('Play').click(); await btn('Pause').waitFor();
      const seen = await p.evaluate(async () => {
        const box = document.querySelector('.vn-words'), spans = [...box.children], out = [];
        for (let k = 0; k < 200; k++) { await new Promise((r) => setTimeout(r, 60)); const i = spans.findIndex((e) => e.classList.contains('on')); if (i >= 0 && out.at(-1)?.i !== i) { const r = spans[i].getBoundingClientRect(), b = box.getBoundingClientRect(); out.push({ i, inside: r.top >= b.top - 3 && r.bottom <= b.bottom + 3, many: box.querySelectorAll('.on').length }); } if (out.length > 5 && document.querySelector('.vn-play').getAttribute('aria-label') === 'Play') break; }
        return { out, all: spans.length };
      });
      want(seen.out.length > 25 && seen.out.every((x, k) => !k || x.i > seen.out[k - 1].i), 'The words don’t light one after the other: ' + seen.out.map((x) => x.i).join());
      want(seen.out.at(-1).i >= seen.all - 2 && seen.out.every((x) => x.inside && x.many === 1), 'A lit word is out of sight, or two are lit.');
      want(!await p.locator('.vn-words .on').count(), 'A word stays lit after the end.'); await p.waitForFunction(() => { const b = document.querySelector('.vn-words'); return !b.classList.contains('vn-going') && b.scrollTop < 2; });
      // Press a word to play from there; the speed changes and stays.
      await btn('Show all').click(); await btn('Show less').waitFor(); await btn('Speed: 1. Change it').click(); await btn('Speed: 1.5. Change it').waitFor();
      const from = Number(await p.locator('.vn [role=slider]').getAttribute('aria-valuenow')); want(from === 0, 'After the end it is back at the start.');
      await text.locator('span', { hasText: /^tomorrow$/ }).click(); await btn('Pause').waitFor(); want(Number(await p.locator('.vn [role=slider]').getAttribute('aria-valuenow')) >= 4, 'It did not play from the word pressed.');
      await btn('Pause').click(); want(await text.evaluate((b) => { const s = [...b.children], n = s.findIndex((e) => e.classList.contains('on')); return n > 0 && s.every((e, i) => e.classList.contains('vn-said') === i <= n); }), 'What was said and what is to come don’t meet at the lit word.'); await p.locator('.vn [role=slider]').focus(); await p.keyboard.press('ArrowLeft'); want(Number(await p.locator('.vn [role=slider]').getAttribute('aria-valuenow')) <= 2, 'The keyboard doesn’t move in the sound.');
      // Its menu has no Edit, and it is found by what was said.
      await p.locator('.bub', { has: p.locator('.vn') }).hover(); await btn('More').last().click(); await p.getByRole('menuitem', { name: 'Forward…' }).waitFor(); want(!await p.getByRole('menuitem', { name: 'Edit' }).count(), 'A voice note can be edited.'); await p.keyboard.press('Escape');
      // A teacher keeps a copy: a recording in My Files like any other, with the words as its script.
      await p.locator('.bub', { has: p.locator('.vn') }).hover(); await btn('More').last().click(); await p.getByRole('menuitem', { name: 'Save to My Files' }).click(); await p.getByText('The voice note is in My Files').waitFor();
      const kept = await store(p, (all) => Object.entries(all).filter(([k, v]) => /^users\/[^/]+\/archive\//.test(k) && /^Voice note from/.test(v.name ?? '')).map(([, v]) => ({ ...v, sound: all[`users/${v.home.classId.slice(5)}/media/${v.home.mediaId}`] })));
      want(kept.length === 1 && /^Voice note from me, \d+ [A-Z][a-z]+$/.test(kept[0].name) && kept[0].kind === 'audio' && kept[0].duration === m.voice.secs, 'The copy in My Files: ' + JSON.stringify(kept).slice(0, 300));
      want(kept[0].script.map((l) => l.text).join(' ') === words && kept[0].script.length === 4, 'The words are not its script.');
      // Older words are written again from the same menu, once, and stay when that fails.
      const again = async () => { await p.locator('.bub', { has: p.locator('.vn') }).hover(); await btn('More').last().click(); await p.getByRole('menuitem', { name: 'Forward…' }).waitFor(); const n = await p.getByRole('menuitem', { name: 'Write the words again' }).count(); if (n) await p.getByRole('menuitem', { name: 'Write the words again' }).click(); else await p.keyboard.press('Escape'); return n; };
      want(!await again(), 'New words can be written again.');
      await p.evaluate(async (k) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, ...k.replace('/msgs/', '/voice/').split('/')), { made: 1, tries: 1 }); }, m.k);
      await p.waitForTimeout(300); await says(p, words.replace('politely', 'very politely'), 'failed'); want(await again(), 'Older words can’t be written again.'); const why = p.getByRole('alertdialog').or(p.getByRole('dialog')); await why.filter({ hasText: 'The older words are still here.' }).waitFor(); await why.getByRole('button').last().click(); want((await text.innerText()).trim() === words, 'The older words went.');
      await says(p, words.replace('politely', 'very politely'), '300'); await again(); await p.locator('.vn-words', { hasText: 'very politely' }).waitFor(); want(!await again(), 'They are offered a third time.');
      await p.getByRole('searchbox').first().fill('politely'); await p.locator('.pp-side').getByText(/politely/).first().waitFor(); await p.getByRole('searchbox').first().fill('');
      await p.goto(`${BASE}/people?c=${d.miaChat}&tab=shared`); await p.locator('.pp-thing', { hasText: `Voice note · ${secs}` }).waitFor();
      return quiet(s);
    },
    'Voice notes: a misheard word is put right in a teacher’s note and only suggested in a learner’s': async (b) => {
      const { s, p, d, btn } = await start(b), word = (t) => p.locator('.vn-words span', { hasText: new RegExp('^' + t + '$') }).last(), at = () => p.locator('.vn [role=slider]').last().getAttribute('aria-valuenow').then(Number);
      const unsure = (x = p) => x.evaluate(() => { sessionStorage.setItem('mockVoiceUnsure', '["whether","walk"]'); sessionStorage.setItem('mockVoiceCheck', '{"whether":"weather","walk":"walked"}'); });
      await says(p, 'Yesterday I walk to work and the whether was very cold'); await unsure(); await note(p, btn, 3000);
      await p.locator('.vn-fixed', { hasText: 'weather' }).waitFor(); want((await word('walk').getAttribute('class')).includes('vn-unsure'), 'A learner’s kind of mistake lost its mark.');
      // Pressing the word plays from there, and says what was heard first.
      await word('weather').click(); await btn('Pause').waitFor(); want(await at() >= 1, 'It did not play from the word.'); await p.getByText('First heard: whether').waitFor(); await btn('Pause').click();
      if (axe) await axe(p, 'A word put right in a voice note', FOUND);
      await word('walk').click(); await p.getByText('First heard: whether').waitFor({ state: 'detached' }); await btn('Pause').click();
      await word('weather').focus(); await p.keyboard.press('Enter'); await p.getByText('First heard: whether').waitFor(); await btn('Pause').click();
      await p.getByRole('searchbox').first().fill('weather'); await p.locator('.pp-side').getByText(/weather/).first().waitFor(); await p.getByRole('searchbox').first().fill('');
      await p.getByRole('button', { name: 'Put “whether” back in place of “weather”' }).click(); await word('whether').waitFor(); want(!await p.locator('.vn-fixed').count() && !await p.getByText('First heard').count(), 'The mark stays after the word was put back.');
      // Mia's own note, on her phone: her words stay as she said them.
      await quiet(s); const state = await p.evaluate(() => JSON.stringify({ ...localStorage })), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), q = await ctx.newPage(), qb = by(q), errors = [];
      try {
        q.on('pageerror', (e) => errors.push(e.message)); await ctx.addInitScript(speakingMic); await ctx.addInitScript((x) => { if (!localStorage.getItem('mockfs')) for (const [k, v] of Object.entries(JSON.parse(x))) localStorage.setItem(k, v); }, state);
        await q.goto(`${BASE}/dev.html?as=Mia`); await q.waitForFunction(() => window.__mockDone); await q.goto(`${BASE}/people?c=${d.miaChat}`); await qb('Record a voice note').waitFor();
        await says(q, 'He go out because the whether is nice'); await unsure(q); await qb('Record a voice note').tap(); await qb('Pause').waitFor(); await q.waitForTimeout(2600); await qb('Send').tap();
        const mine = q.locator('.vn-words').last(); await mine.filter({ hasText: 'whether' }).waitFor(); await mine.locator('.vn-unsure[role=button]').waitFor(); want((await mine.innerText()).trim() === 'He go out because the whether is nice', 'A learner’s words were changed.');
        await mine.locator('.vn-unsure').tap(); await q.getByText('Perhaps: weather').waitFor(); await qb('Pause').waitFor(); await qb('Pause').tap(); want(!await q.getByText(/^Put/).count(), 'There is a button to change a learner’s word.');
        if (axe) await axe(q, 'A word that may be wrong, on a phone', FOUND);
        want(!errors.length, errors.join('; '));
      } finally { await ctx.close(); }
      return s;
    },
    'Voice notes: thrown away, left half made or refused, nothing said is lost': async (b) => {
      const { s, p, btn } = await start(b), bar = p.locator('.vn-bar'), kept = p.locator('.vn-kept');
      // Escape throws it away, and Undo brings it back.
      await btn('Record a voice note').focus(); await p.keyboard.press('Enter'); await btn('Pause').waitFor(); await p.waitForTimeout(2600); await p.keyboard.press('Escape');
      await btn('Record a voice note').waitFor(); await micOff(p, 'after Escape'); await btn('Undo').click(); await kept.waitFor();
      await kept.getByRole('button', { name: 'Open' }).click(); await btn('Listen').waitFor(); await btn('Delete this voice note').click(); await bar.waitFor({ state: 'detached' }); want(!await kept.count(), 'What was deleted is offered again.');
      // Another chat opened in the middle: the microphone goes off, and it is offered where it was made only.
      await btn('Record a voice note').click(); await btn('Pause').waitFor(); await p.waitForTimeout(2600);
      await p.getByRole('option', { name: /Lena Park/ }).first().click(); await p.locator('.chat-head', { hasText: 'Lena' }).waitFor(); await p.waitForTimeout(500); await micOff(p, 'in another chat'); want(!await kept.count(), 'It is offered in another chat.');
      await p.getByRole('option', { name: /Mia Chan/ }).first().click(); await kept.waitFor(); if (axe) await axe(p, 'A voice note not sent yet', FOUND);
      // The page closes while recording.
      await kept.getByRole('button', { name: 'Open' }).click(); await btn('Carry on recording').click(); await btn('Pause').waitFor(); await p.waitForTimeout(3200);
      await p.reload(); await kept.getByRole('button', { name: 'Open' }).click(); await btn('Listen').waitFor();
      want(/0:0[4-7]/.test(await bar.locator('.vn-time').innerText()), 'After a reload it holds only ' + await bar.locator('.vn-time').innerText());
      // The save is refused: it is still here, and goes the second time.
      const before = (await notes(p)).length;
      await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: '', count: 1, code: 'permission-denied' }])));
      await btn('Send').click(); await p.locator('.chat-compose [role=alert]', { hasText: 'You can’t write to Mia just now. Your voice note is still here.' }).waitFor(); want(!await p.locator('.ask-scrim').count(), 'A window is over the note.'); want((await notes(p)).length === before, 'A refused note is in the chat.');
      await btn('Send').click(); await p.locator('.vn').waitFor(); await btn('Record a voice note').waitFor();
      // Sent, so nothing is offered after a reload.
      await p.reload(); await p.locator('.vn').waitFor(); await btn('Record a voice note').waitFor(); await p.waitForTimeout(700); want(!await kept.count(), 'A sent note is offered as unsent.');
      s.errors = s.errors.filter((e) => !/permission-denied/.test(e)); return quiet(s);
    },
    'Voice notes: a phone’s finger holds to talk, slides to cancel and up to lock, and a tap does the same': async (b) => {
      const { s: first, p: tp, d, btn: tb } = await start(b);
      await says(tp, 'Can you read this to me?'); await note(tp, tb); await tp.locator('.vn-words', { hasText: 'Can you read' }).waitFor(); await says(tp, 'And this one too.'); await note(tp, tb); await tp.locator('.vn-words', { hasText: 'And this one' }).waitFor();
      const state = await tp.evaluate(() => JSON.stringify({ ...localStorage }));
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await ctx.newPage(), btn = by(p), errors = [];
      try {
        p.on('pageerror', (e) => errors.push(e.message));
        await ctx.addInitScript(speakingMic); await ctx.addInitScript((x) => { if (!localStorage.getItem('mockfs')) for (const [k, v] of Object.entries(JSON.parse(x))) localStorage.setItem(k, v); }, state);
        await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => window.__mockDone); await p.goto(`${BASE}/people?c=${d.miaChat}`); await btn('Record a voice note').waitFor(); await btn('Play').first().waitFor();
        if (axe) await axe(p, 'Voice notes on a phone, as a learner', FOUND);
        // Not played yet: a dot. One ends, and the next one follows by itself.
        want(await p.locator('.vn-new').count() === 2, 'Two new notes, and dots: ' + await p.locator('.vn-new').count());
        await btn('Play').first().tap(); await p.waitForFunction(() => document.querySelectorAll('.vn-play')[1].getAttribute('aria-label') === 'Pause', null, { timeout: 12000 }); await p.waitForFunction(() => !document.querySelector('.vn-new'));
        want(await p.locator('.vn-play[aria-label=Pause]').count() === 1, 'Two notes play at once.');
        const cdp = await ctx.newCDPSession(p), at = async () => { const m = await btn('Record a voice note').boundingBox(); return { x: m.x + m.width / 2, y: m.y + m.height / 2 }; };
        const T = (type, o) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [o] });
        // A finger on a word, on the gap after it or just above its line plays from there; only holding opens what can be done with the note.
        if (await btn('Pause').count()) await btn('Pause').first().tap();
        const line = p.locator('.vn-words').first(), spot = (k, dx, dy) => line.evaluate((e, [k, dx, dy]) => { const r = e.children[k].getBoundingClientRect(); return { x: dx < 0 ? r.right - dx : r.left + r.width / 2, y: r.top + dy }; }, [k, dx, dy]);
        for (const [what, k, dx, dy] of [['a word', 3, 0, 8], ['the gap after a word', 3, -1, 8], ['just above a word', 3, 0, -1]]) {
          await line.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); const o = await spot(k, dx, dy); await T('touchStart', o); await p.waitForTimeout(90); await T('touchEnd');
          await p.locator('.vn-play').first().and(btn('Pause')).waitFor({ timeout: 4000 }).catch(() => { throw Error(`A tap on ${what} did not play the note.`); });
          want(!await p.getByRole('dialog').count(), `A tap on ${what} opened the message’s menu.`); want(await line.evaluate((e, k) => e.children[k].classList.contains('vn-said'), k - 1), `A tap on ${what} did not play from there.`);
          await btn('Pause').first().tap(); await p.waitForTimeout(400);
        }
        const hold = await spot(3, 0, 8); await T('touchStart', hold); await p.waitForTimeout(800); await T('touchEnd'); await p.getByRole('button', { name: 'Forward…' }).waitFor(); want(!await p.getByRole('button', { name: 'Save to My Files' }).count(), 'A learner is offered My Files.');
        await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Forward…' }).waitFor({ state: 'detached' });
        const count = () => notes(p).then((l) => l.length), had = await count(), sent = async (n) => p.waitForFunction((n) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /^chats\/[^/]+\/msgs\//.test(k) && v.voice).length === n, n, { timeout: 10000 });
        // Hold and let go: it goes after five seconds, and Undo brings it back to the bar until then. What was playing stops.
        let o = await at(); await T('touchStart', o); await p.locator('.vn-slide').waitFor(); await p.locator('.vn-bar .vn-time', { hasText: '0:01' }).waitFor(); want(!await p.locator('.vn-play[aria-label=Pause]').count(), 'A note plays on while recording.'); await T('touchEnd');
        const said = p.getByRole('status').filter({ hasText: 'Voice note sent.' }); await said.waitFor(); await micOff(p, 'after letting go'); await p.waitForTimeout(1500); want(await count() === had, 'It went before Undo was over.');
        await btn('Undo').tap(); await said.waitFor({ state: 'detached' }); await btn('Listen').waitFor(); await p.waitForTimeout(5000); want(await count() === had, 'Undo, and it went anyway.'); await btn('Delete this voice note').tap();
        await btn('Record a voice note').waitFor(); o = await at(); await T('touchStart', o); await p.locator('.vn-slide').waitFor(); await p.locator('.vn-bar .vn-time', { hasText: '0:01' }).waitFor(); await T('touchEnd'); await said.waitFor(); await sent(had + 1); await said.waitFor({ state: 'detached' }); await btn('Record a voice note').waitFor(); want(!await p.locator('.vn-kept').count(), 'A sent note is offered as unsent.');
        await p.locator('.vn-words').nth(2).waitFor(); await p.waitForTimeout(200); want(await p.locator('.chat-body').evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight < 40), 'The words push the end of the chat out of sight.');
        // Slide left: nothing is sent.
        o = await at(); await T('touchStart', o); await p.locator('.vn-slide').waitFor(); await p.waitForTimeout(1200); for (const dx of [30, 60, 100, 130]) await T('touchMove', { x: o.x - dx, y: o.y }); await T('touchEnd'); await btn('Record a voice note').waitFor(); await p.waitForTimeout(600); want(await count() === had + 1, 'Sliding away sent it.'); await micOff(p, 'after sliding away');
        // Slide up: it goes on by itself.
        o = await at(); await T('touchStart', o); await p.locator('.vn-slide').waitFor(); await p.waitForTimeout(600); for (const dy of [30, 60, 90]) await T('touchMove', { x: o.x, y: o.y - dy }); await T('touchEnd'); await btn('Pause').first().waitFor(); await p.locator('.vn-bar .vn-time', { hasText: '0:01' }).waitFor(); await p.waitForTimeout(800); want(await count() === had + 1, 'Locking sent it.'); await btn('Send').tap(); await sent(had + 2);
        // A tap: the same as a press.
        await btn('Record a voice note').waitFor(); await btn('Record a voice note').tap(); await btn('Pause').waitFor(); await p.waitForTimeout(1200); want(await p.locator('.vn-bar').count() === 1 && await count() === had + 2, 'A tap sent it or stopped.'); await btn('Delete this voice note').tap(); await btn('Record a voice note').waitFor(); await micOff(p, 'after the bin');
        want(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The page scrolls sideways.');
        if (errors.length) throw Error(errors.join('; '));
      } catch (e) { if (process.env.VOICE_SHOT) { await p.screenshot({ path: process.env.VOICE_SHOT }); } throw e; } finally { await ctx.close(); }
      return quiet(first);
    },
    'Voice notes: a blocked microphone, words that failed, forwarding, deleting and the organisation’s switch': async (b) => {
      const { s, p, d, btn } = await start(b), alert = p.locator('.chat-compose [role=alert]');
      for (const [how, say] of [['blocked', /The microphone is blocked/], ['missing', /couldn’t find a microphone/], ['busy', /Something else is using the microphone/]]) { await p.evaluate((x) => { window.__mic = x; }, how); await btn('Record a voice note').click(); await alert.filter({ hasText: say }).waitFor(); want(!await p.locator('.vn-bar').count(), 'The bar stays without a microphone.'); }
      await p.evaluate(() => { window.__mic = ''; });
      await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'orgs', 'o1'), { adminEmails: ['teacher@example.com', 'lena@harbour.example'] }, { merge: true }); });
      // Too short to be anything.
      await btn('Record a voice note').click(); await btn('Pause').waitFor(); await btn('Send').click(); await alert.filter({ hasText: 'too short' }).waitFor(); want(!(await notes(p)).length, 'An empty note was sent.');
      // The words failed: it plays, and trying again brings them.
      await says(p, 'See you on Friday.', 'failed'); await note(p, btn); await p.getByText('We couldn’t write the words down. You can still listen.').waitFor(); want(!await alert.count(), 'The old error stays.');
      await btn('Play').click(); await btn('Pause').waitFor(); await btn('Pause').click(); await says(p, 'See you on Friday.'); await btn('Try again').click(); await p.locator('.vn-words', { hasText: 'See you on Friday.' }).waitFor();
      // Forwarded: a copy of its own there, with where it came from.
      const more = async (item) => { await p.locator('.bub', { has: p.locator('.vn') }).hover(); await p.locator('.bub', { has: p.locator('.vn') }).getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: item }).click(); };
      await more('Forward…'); const w = p.getByRole('dialog', { name: 'Forward' }); await w.getByText('Lena Park').first().click(); await w.getByRole('button', { name: /^Forward|^Send/ }).click(); await w.waitFor({ state: 'detached' });
      const two = await notes(p), copy = two.find((x) => x.k.includes(d.lenaChat)), first = two.find((x) => x.k.includes(d.miaChat)); want(copy?.fwd && copy.voice.from.msg === first.k.split('/')[3] && copy.voice.media !== first.voice.media, 'The forwarded note is not a copy of its own.');
      // Deleted, and back with Undo, playing.
      await more('Delete'); await p.locator('.bub-del').waitFor(); await btn('Undo').click(); await p.locator('.vn-words', { hasText: 'See you on Friday.' }).waitFor();
      // The organisation turns voice notes off: the microphone goes, the note still plays.
      await p.goto(`${BASE}/org-admin?tab=rules`); const sw = (name) => p.getByRole('switch', { name }).or(p.getByRole('checkbox', { name })).first();
      if (await sw('Voice notes in Messages').waitFor({ timeout: 15000 }).then(() => true, () => false)) {
        await sw('Write down what is said').waitFor(); if (axe) await axe(p, 'Rules with voice notes', FOUND);
        await sw('Voice notes in Messages').click(); await sw('Write down what is said').waitFor({ state: 'detached' });
        want(await store(p, (all) => Object.entries(all).some(([k, v]) => /^orgs\/[^/]+\/shown\/messages$/.test(k) && v.voiceNotes === false)), 'Learners’ pages aren’t told.');
        await p.goto(`${BASE}/people?c=${d.miaChat}`); await btn('Play').waitFor(); await p.waitForTimeout(600); want(!await btn('Record a voice note').count(), 'The microphone is still offered.'); await btn('Send').waitFor();
      } else throw Error('No switch at ' + p.url() + ': ' + (await p.locator('body').innerText()).slice(0, 300));
      return quiet(s);
    },
  };
};
