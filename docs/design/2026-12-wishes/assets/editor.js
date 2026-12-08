// The shared lesson editor, drawn on the structure the three editors already share
// (LessonEditor in Classes, LessonFile for standalone lessons, HubLessonEditor in Resource Hub):
// top bar with breadcrumbs, the lesson's tasks on the left, the task card with Activity type, title,
// instruction, toolbar and content, Notes under it, and the settings column on the right.
// <div class="le-mount" data-ctx="classes|standalone|hub" data-view="digital|paper|learner" data-save="ok|busy|err" data-ver="A|B" data-edit="1"></div>
(() => {
  const I = (n, c = 's') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
  const MARK = c => `<svg width="30" height="30" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${c}"/><rect x="14" y="12" width="5.5" height="24" rx="2.75" fill="#fff"/><rect x="14" y="12" width="21" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="21.25" width="15" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="30.5" width="21" height="5.5" rx="2.75" fill="#fff"/></svg>`;
  const CTX = {
    classes: { app: 'Classes', col: '#d98f63', crumb: ['Classes', 'B1 Evening'], extra: '', main: `<span class="btn sm">${I('users')}Start teaching live</span>`, primary: '', saved: 'Saved', last: 'Class', lastTxt: 'Learners in B1 Evening see it when you open the lesson to them or teach it live.' },
    standalone: { app: 'My Files', col: '#d98f63', crumb: ['My Files'], extra: '', main: `<span class="btn sm">${I('users')}Start teaching live</span>`, primary: `<span class="btn sm">Comments</span><span class="btn sm primary">${I('lock')}Share</span>`, saved: 'Saved', last: 'Who joins', lastTxt: 'Everyone who joins with the lesson code.' },
    hub: { app: 'Resource Hub', col: '#6f6a2e', crumb: ['Resource Hub', 'Editor'], extra: `<span class="seg-mini big"><span>Details</span><span>History</span></span>`, main: '', primary: `<span class="btn sm">Save draft</span><span class="btn sm primary">${I('send')}Send for review</span>`, saved: 'Draft saved', last: 'Hub details', lastTxt: 'Face-to-face and online · Past simple questions · B1' },
  };
  const cover = `<svg class="cover" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#ecebe7"/><path d="M0 120 C100 90 200 150 300 120 S500 90 600 120 V200 H0z" fill="#dedbd5"/><path d="M0 150 C120 125 220 175 330 148 S520 125 600 150 V200 H0z" fill="#ecc6ad"/><path d="M0 175 C110 160 240 195 360 172 S530 160 600 178 V200 H0z" fill="#d98f63"/></svg>`;
  const sheet = (ver, kick) => `<div class="sheet" style="--mm:1.55px"><div class="band"><div class="band-l"><div class="namebox">Name</div><h4>Talk about last weekend</h4></div><div class="band-r">${cover}<div class="brand"><span class="logo">${MARK('#d98f63').replace('width="30" height="30"', '')}ELT Suite</span><span class="kick">${kick}</span></div></div></div>
    <div class="sbody">
    <div class="ex"><span class="no">1</span><div><div class="ins">Tell your partner three things you did last weekend.</div></div></div>
    <div class="ex"><span class="no">2</span><div><div class="ins">Complete the questions. Then ask your partner.</div>${(ver === 'B' ? ['What ___ you watch?', 'Where ___ you stay?', 'When ___ you get up?'] : ['Where ___ you go?', 'Who ___ you meet?', 'What ___ you eat?']).map((q, i) => `<div style="font-size:calc(3.4*var(--mm));margin:calc(1.6*var(--mm)) 0"><b style="font-family:var(--sans)">${i + 1}</b> ${q.replace('___', '<span style="display:inline-block;width:calc(14*var(--mm));border-bottom:1px solid #a9a49d"></span>')}</div>`).join('')}</div></div>
    <div class="ex"><span class="no">3</span><div><div class="ins">Find someone who…</div>${[0, 1, 2].map(() => '<div class="wl"></div>').join('')}</div></div></div>
    <div class="foot"><span>B1 Evening · Talk about last weekend</span><span class="pn">1</span></div></div>`;
  window.drawEditors = () => document.querySelectorAll('.le-mount').forEach(m => {
    const c = CTX[m.dataset.ctx || 'classes'], save = m.dataset.save || 'ok', ver = m.dataset.ver || 'A', edit = m.dataset.edit === '1', view = m.dataset.view || 'paper';
    const saveTxt = save === 'busy' ? 'Saving…' : save === 'err' ? 'Not saved yet' : c.saved;
    const qs = ver === 'B' ? [['What', 'watch'], ['Where', 'stay'], ['When', 'get up']] : [['Where', 'go'], ['Who', 'meet'], ['What', 'eat']];
    const taskCard = `<div class="task">
      <div class="task-h"><div style="flex:1;min-width:0"><span class="act-type">${I('plus')}Gap fill</span><div style="display:flex;align-items:center;gap:8px;margin-top:8px"><span class="vsign ${ver === 'B' ? 'b' : 'a'}">${ver}</span><h4>Past simple questions</h4></div><div class="ins">Complete the questions. Then ask your partner.</div></div><span class="btn icon sm ghost">${I('dots')}</span></div>
      <div class="tbar"><span class="t">B</span><span class="t"><i>I</i></span><span class="t"><u>U</u></span><span class="t" style="color:var(--accent-text)">A</span><span class="t">${I('edit')}</span><span class="sep"></span><span class="t">H</span><span class="t">${I('outline')}</span><span class="t">${I('link')}</span><span class="sep"></span><span class="t">${I('help')}</span><span class="t">${I('image')}</span><span class="t on">${I('plus')}</span><span class="grow"></span><span class="t" title="SuiteScript">${I('at')}</span></div>
      <div class="tbody">
        <div class="el ${edit ? 'editing' : ''}">${edit ? `<div class="elbar"><span>${I('edit')}</span><span>${I('copy')}</span><span>${I('trash')}</span></div>` : ''}
          ${qs.map(([w, v], i) => `<div style="margin:6px 0"><b style="font-family:var(--sans);margin-right:8px">${i + 1}</b>${w} ${edit ? '<span class="gap-edit">did</span>' : '<span class="gap-line">did</span>'} you ${v}?</div>`).join('')}
          ${edit ? '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><span class="chip accent">Answer: did</span><span class="chip">Also accept: “did you”</span></div>' : ''}
        </div></div>
      <div class="notes-p"><div style="display:flex;align-items:center;gap:8px"><span class="k">Notes</span><span class="muted" style="font-size:12px">Only you see these</span><span style="flex:1"></span>${I('chevd')}</div><div class="np-body">Model one question first. Stronger pairs can add a follow-up question.</div></div>
    </div>`;
    const paper = `<div class="paper"><div class="paper-h"><span class="seg-mini"><span class="on">Page</span><span>Learner</span></span><span class="seg-mini"><span class="${ver === 'A' ? 'on' : ''}">A</span><span class="${ver === 'B' ? 'on' : ''}">B</span><span>Key</span></span><span class="grow"></span><span style="font:700 12px var(--sans);color:var(--muted)">1 / 2</span><span class="btn icon sm ghost">${I('zoom')}</span></div><div class="paper-b">${sheet(ver, c.app === 'Resource Hub' ? 'Resource Hub · B1' : 'B1 Evening · B1')}</div></div>`;
    m.innerHTML = `<div class="le" style="--ctx:${c.col}">
    <div class="appbar"><span class="app-id">${MARK(c.col)}<span><small>ELT SUITE</small><b style="color:${c.col === '#6f6a2e' ? '#5c5a27' : '#975f40'}">${c.app}</b></span></span>
      <span class="crumb">${c.crumb.map(x => `<span>${x}</span><span class="sl">/</span>`).join('')}<b>Talk about last weekend</b></span>
      <span class="save ${save}"><i></i>${saveTxt}</span><span class="grow"></span>
      ${c.main}<span class="btn sm">${I('sparkle')}AI tools ${I('chevd')}</span><span class="btn sm">${I('at')}SuiteScript ${I('chevd')}</span><span class="btn icon sm">${I('dots')}</span>
      <span class="seg-mini big" title="Digital, Paper, Learner preview"><span class="${view === 'digital' ? 'on' : ''}">${I('preview')}</span><span class="${view === 'paper' ? 'on' : ''}">${I('pdf')}</span><span class="${view === 'learner' ? 'on' : ''}">${I('person')}</span></span>${c.extra}
      <span class="btn sm">${I('edit')}Editing ${I('chevd')}</span>${c.primary}<span class="btn icon sm ghost">${I('search')}</span><span class="av a2" style="width:28px;height:28px">A</span></div>
    <div class="body">
      <div class="rail"><h3 class="serif">Talk about last weekend</h3>
        <div class="ti lock">${I('lock')}Teacher notes</div>
        <div class="sec-h">WARM-UP</div>
        <div class="ti"><span class="no">1</span>Talk about it</div>
        <div class="sec-h">GRAMMAR</div>
        <div class="ti parent"><span class="no">2</span>Past simple questions</div>
        <div class="ti sub ${ver === 'A' ? 'on' : ''}"><span class="vsign a">A</span>Learner A</div>
        <div class="ti sub ${ver === 'B' ? 'on' : ''}"><span class="vsign b">B</span>Learner B</div>
        <div class="sec-h">SPEAKING</div>
        <div class="ti"><span class="no">3</span>Find someone who</div>
        <div class="ti"><span class="no">4</span>Report back</div>
        <div class="ti lock">${I('lock')}Answer key</div>
        <div class="ti add">${I('plus')}Add a task</div></div>
      ${view === 'paper' ? `<div class="work">${paper}<div class="handle" title="Drag to change the paper and task sizes"><i></i></div>${taskCard}</div>` : `<div class="work single">${taskCard}</div>`}
      <div class="insp"><div class="insp-tabs"><span class="on">Task</span><span>Layout</span><span>On paper</span><span>Readiness${m.dataset.ctx === 'hub' ? ' <em class="badge-n">2</em>' : ''}</span></div>
        <div class="insp-b">
          <div class="grp"><b>Who sees this</b><span class="seg" style="display:flex"><span class="on" style="flex:1;text-align:center">Everyone</span><span style="flex:1;text-align:center">Groups</span><span style="flex:1;text-align:center">Learners</span></span></div>
          <div class="grp"><b>Versions</b><div style="display:grid;gap:6px;font-size:13px"><span><span class="vsign a">A</span>&nbsp; Where, who, what</span><span><span class="vsign b">B</span>&nbsp; What, where, when</span></div><span style="display:flex;gap:6px;margin-top:9px"><span class="btn sm" style="height:28px">Make level versions</span></span></div>
          <div class="grp"><b>Timing</b><div class="field" style="color:var(--ink);height:36px">${I('timer')}8 minutes</div></div>
          <div class="grp"><b>${c.last}</b><div class="muted" style="font-size:12.5px">${c.lastTxt}</div></div>
        </div></div>
    </div>
    ${save === 'err' ? `<div class="err-toast"><span class="ic">${I('warn')}</span><span>We couldn't save that just now. Check your connection and try again. Your work is still here.</span><span class="btn sm">Try again</span></div>` : ''}
    </div>`;
  });
  document.addEventListener('DOMContentLoaded', () => window.drawEditors());
})();
