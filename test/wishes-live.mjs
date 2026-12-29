import assert from 'node:assert/strict';

export async function deleteHubResource(page) {
  const results = await page.evaluate(async () => {
    const { deleteResource } = await import('/src/resourceHub/hubEditorData.ts');
    const { doc, setDoc, getDoc } = await import('/test/mock/firestore.ts');
    const results = [];
    for (const [number, claimant] of [['014', 'test-resource-014'], ['015', 'other-resource']]) {
      const id = 'test-resource-' + number;
      const draft = doc({}, 'resourceHubDrafts', id);
      const published = doc({}, 'resourceHubPublished', id);
      const edition = doc({}, 'resourceHubPublished', id, 'editions', '1');
      const claim = doc({}, 'resourceHubNumberClaims', 'otp-' + number);
      const resource = {collectionId:'otp', number, resourceType:'activity'};
      await Promise.all([setDoc(draft, resource), setDoc(published, resource), setDoc(edition, {edition:1}), setDoc(claim, {resourceId:claimant})]);
      await deleteResource(id);
      await deleteResource(id);
      const docs = await Promise.all([draft, published, edition, claim].map(ref => getDoc(ref)));
      results.push(docs.map(snapshot => snapshot.data() ?? null));
    }
    return results;
  });
  assert.deepEqual(results, [[null,null,{edition:1},null],[null,null,{edition:1},{resourceId:'other-resource'}]]);
}

export async function liveAnswerMemory(session, base) {
  const {p, ctx} = session;
  const data = await p.evaluate(async () => (await import('/test/landing-seed.ts')).seedLanding());
  await p.goto(base + '/class/' + data.classId + '/lesson/' + data.itemId);
  await p.locator('.mode-btn').click();
  await p.getByRole('menuitemradio', {name:/Teaching/}).click();
  await p.getByRole('dialog', {name:'Start teaching'}).getByRole('button', {name:'Start without video'}).click(); // an online lesson asks first
  await p.evaluate(async data => {
    const {addGroupSet} = await import('/src/lib/groups.ts');
    const {setLive} = await import('/src/lib/live.ts');
    const result = await addGroupSet(data.classId,{name:'Partners',groups:[{id:'group-a',name:'Group A',members:data.learners.map(l => l.id)}]});
    await setLive(data.classId,{teaching:true,itemId:data.itemId,taskId:data.firstTask,groupSetId:result.id});
  }, data);
  async function popOut() {
    const [win] = await Promise.all([ctx.waitForEvent('page'),p.getByRole('button',{name:'Open in a separate window'}).click()]);
    await win.setViewportSize({width:800,height:420});
    await win.evaluate(() => document.fonts.ready);
    return win;
  }
  const win = await popOut();
  await win.getByRole('tab',{name:'Group A',exact:true}).click();
  await win.locator('.lp-stat.s-answered').click();
  await win.locator('.lg-q').first().click();
  // The window has the styles of parts that came after it opened, not the browser's own buttons.
  await win.waitForFunction(() => getComputedStyle(document.querySelector('.lp-stat')).display === 'flex', null, { timeout: 15000 });
  await win.locator('button.lg-cell').first().click();
  const answer = win.locator('.lp-response');
  const name = await answer.getAttribute('aria-label');
  const next = answer.getByRole('button',{name:'Next question'});
  if (await next.isEnabled()) {
    await next.click();
    assert.notEqual(await answer.getAttribute('aria-label'),name);
    await answer.getByRole('button',{name:'Previous question'}).click();
    assert.equal(await answer.getAttribute('aria-label'),name);
  }
  const panel = win.locator('aside.live-panel');
  const saved = await panel.evaluate(async el => {
    el.scrollTop = Math.min(el.scrollHeight - el.clientHeight, 90);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return el.scrollTop;
  });
  assert.ok(saved>0, 'The response list must scroll in the short window');
  await p.getByRole('button',{name:'Put it back in the lesson',exact:true}).click();
  await p.locator('.lp-response').waitFor();
  const reopened = await popOut();
  await reopened.locator('.lp-response').waitFor();
  assert.equal(await reopened.getByRole('tab',{name:'Group A',exact:true}).getAttribute('aria-selected'),'true');
  assert.equal(await reopened.locator('.lp-stat.s-answered').getAttribute('aria-pressed'),'true');
  assert.equal(await reopened.locator('.lg-q.on').count(),1);
  assert.equal(await reopened.locator('.lp-response').getAttribute('aria-label'),name);
  await reopened.waitForFunction(expected => {
    const panel = document.querySelector('aside.live-panel');
    return panel && Math.abs(panel.scrollTop - expected) <= 2;
  }, saved, { timeout: 5000 });
  await p.getByRole('button',{name:'Put it back in the lesson',exact:true}).click();
}
