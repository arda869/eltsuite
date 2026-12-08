// Builds the one lesson editor shell. Only the slots in CTX change between Classes, standalone
// lessons and Resource Hub; everything else is the same markup.
const CTX = {
  classes: { prod: 'Classes', crumb: ['B1 Evening', 'Talk about last weekend'], actions: `<span class="ctl"><i data-i="users"></i>Teach live</span>`, tab: 'Who sees this',
    pane: `<h5>Who sees this</h5><div class="seg" style="align-self:flex-start"><span class="on">Everyone</span><span>Groups</span><span>Learners</span></div><p>Learners in B1 Evening see this task when the lesson is open.</p>` },
  lesson: { prod: 'Lessons', crumb: ['My lessons', 'Talk about last weekend'], actions: `<span class="ctl"><i data-i="users"></i>Teach live</span>`, tab: 'Sharing',
    pane: `<h5>Sharing</h5><div class="ctxbox">Join code <b style="font:800 16px var(--mono);letter-spacing:.08em">K7Q-42M</b><br>Anyone with the code can join while you teach.</div><span class="ctl" style="align-self:flex-start"><i data-i="link"></i>Copy link</span>` },
  hub: { prod: 'Resource Hub', crumb: ['Speaking', 'Talk about last weekend'], actions: `<span class="chip" style="background:#f3ead9;color:#7a5418">Draft</span><span class="ctl">Save draft</span>`, pri: 'Send for review', tab: 'Resource',
    pane: `<h5>Resource</h5><div class="ctxbox"><b>Readiness</b> · 5 of 6 checks done<div style="height:6px;background:#e3e0da;border-radius:3px;margin-top:8px"><i style="display:block;width:83%;height:100%;background:var(--right);border-radius:3px"></i></div></div><p>Level B1 · Speaking · 20 min · Collection: Weekend talk</p>` },
};
const prodTitle = { classes: 'Classes', lesson: 'Lessons', hub: 'Resource Hub' };

function toolbar() {
  return `<div class="tbar">
    <span class="tb"><i data-i="undo"></i></span><span class="tb"><i data-i="redo"></i></span><span class="tsep"></span>
    <span class="tb" style="font:800 15px var(--serif)">B</span><span class="tb" style="font:italic 600 16px var(--serif)">I</span><span class="tb" style="text-decoration:underline;font:600 15px var(--serif)">U</span><span class="tb"><i data-i="format"></i></span><span class="tb"><i data-i="task"></i></span><span class="tsep"></span>
    <span class="tb w"><i data-i="plus"></i>Add</span><span class="tb w"><i data-i="board"></i>Question</span><span class="tb"><i data-i="image"></i></span><span class="tb"><i data-i="music"></i></span><span class="tb"><i data-i="link"></i></span><span class="tsep"></span>
    <span class="tb w"><span data-ssmark="18"></span>SuiteScript</span><span class="tb w"><i data-i="ai"></i>AI</span>
    <span style="flex:1"></span><span class="tb"><i data-i="more"></i></span></div>`;
}
function taskBody(o) {
  const ans = o.editing ? `<span class="gap edit">went</span>` : `<span class="gap">went</span>`;
  return `<div class="tbody">Walk around the class. Ask your classmates. Write a name for each one.
    <div class="inline-el" style="${o.editing ? 'border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)' : ''}"><div class="ih"><span>Find someone who · ${o.editing ? 'editing' : 'as learners see it'}</span><span>${o.editing ? 'Done' : 'Answers shown'}</span></div>
    <div style="display:grid;grid-template-columns:1fr 160px;border-top:1px solid #d6d3cd">
      ${['… ' + ans + ' to the cinema', '… cooked something new', '… met an old friend'].map(t => `<div style="padding:7px 0;border-bottom:1px solid #d6d3cd">${t}</div><div style="border-bottom:1px solid #d6d3cd;border-left:1px solid #d6d3cd"></div>`).join('')}
    </div></div></div>`;
}
function shell(o = {}) {
  const c = CTX[o.ctx || 'classes'], v = o.version || 'A';
  const save = o.save === 'ing' ? `<span class="save ing"><span class="d"></span>Saving…</span>` : o.save === 'err' ? `<span class="save err"><span class="d"></span>Not saved</span>` : `<span class="save"><span class="d"></span>Saved</span>`;
  const centre = o.split
    ? `<div class="split"><div class="tcard">${head()}${toolbar()}${taskBody(o)}</div><div class="handle"><i></i></div><div class="paperbox"><div class="pbar"><span class="label">Paper</span><span class="seg" style="margin-left:auto"><span>Task</span><span class="on">50 : 50</span><span>Paper</span></span><span class="ctl ic" style="height:30px;width:30px"><i data-i="minus"></i></span><span>86%</span></div><div class="mini-page"><div class="mini-band"><div class="l"><i></i><b>Talk about last weekend</b></div><div class="r"></div></div><div style="padding:12px 18px 0;font:700 9px var(--sans)"><span style="color:var(--accent)">2</span>&nbsp; Find someone who</div>${Array.from({ length: 14 }, (_, i) => `<span class="wrapline" style="width:${[80, 70, 88, 60, 84, 76, 90, 50, 82, 74, 66, 88, 70, 40][i]}%"></span>`).join('')}</div></div></div>`
    : `<div class="tcard">${head()}${toolbar()}${taskBody(o)}</div><div class="notes-p"><b>NOTES</b> Only you see these · Click to add notes</div>`;
  function head() { return `<div class="thead"><span class="atype"><i data-i="users"></i>Find someone who<i data-i="chevd"></i></span><div class="ttitle">Find someone who</div><div class="tinstr">Walk around the class.</div></div>`; }
  const insp = o.hideInsp ? '' : `<div class="insp"><div class="tabs"><span class="${o.tab === 'ctx' ? '' : 'on'}">Versions</span><span>Layout</span><span>Checking</span><span class="${o.tab === 'ctx' ? 'on' : ''}">${c.tab}</span></div>
    <div class="ipane">${o.tab === 'ctx' ? c.pane : `<h5>Learner versions</h5><p>Each learner sees one version, with the same title.</p>
      <div class="vcard ${v === 'A' ? 'on' : ''}"><span class="ab">A</span>Learner A<span style="margin-left:auto;font-size:12px;color:var(--muted)">${v === 'A' ? 'Editing' : '6 learners'}</span></div>
      <div class="vcard b ${v === 'B' ? 'on' : ''}"><span class="ab">B</span>Learner B<span style="margin-left:auto;font-size:12px;color:var(--muted)">${v === 'B' ? 'Editing' : '6 learners'}</span></div>
      <span class="ctl" style="align-self:flex-start"><i data-i="plus"></i>Add a version</span>
      <div class="ctxbox"><i data-i="lock" data-s="13"></i> Notes and the answer key are for teachers only. They never reach learners.</div>`}</div></div>`;
  return `<div class="ed ${o.narrow ? 'narrow' : ''}" ${o.shot ? `data-shot="${o.shot}"` : ''}>
    <div class="ed-top"><span class="prod"><span data-eltmark="30"></span><span><small>ELT SUITE</small><b>${c.prod}</b></span></span>
      <span class="crumb">${c.crumb.slice(0, -1).join(' <i data-i="chevr"></i> ')} <i data-i="chevr"></i> <b>${c.crumb.at(-1)}</b></span>
      <span class="sp"></span>${save}
      <span class="segc"><span class="${o.split ? '' : 'on'}"><i data-i="screen"></i></span><span class="${o.split ? 'on' : ''}"><i data-i="paper"></i></span></span>
      <span class="ctl"><i data-i="eye"></i>Preview as <span class="v ${v === 'B' ? 'b' : ''}">${v}</span><i data-i="chevd"></i></span>
      ${c.actions}${c.pri ? `<span class="ctl pri">${c.pri}</span>` : ''}<span class="ctl ic"><i data-i="more"></i></span></div>
    <div class="ed-body" style="${o.hideInsp ? 'grid-template-columns:236px 1fr' : ''}">
      <div class="outline"><h4>Talk about last weekend</h4>
        <div class="ot"><span class="n">1</span>Warm up</div><div class="ot on"><span class="n">2</span>Find someone who<span class="ab">A · B</span></div><div class="ot"><span class="n">3</span>Past simple</div><div class="ot"><span class="n">4</span>Report back</div><div class="ot add"><i data-i="plus"></i>Add a task</div></div>
      <div class="centre">${o.banner || ''}${centre}</div>${insp}</div>${o.extra || ''}</div>`;
}
