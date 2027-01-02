// Generated from the learner renderer scoring implementation. Run node scripts/sync-learning-core.mjs.
// src/lib/shortForms.ts
var HOLE = "\uFFFC";
var set = (s) => new Set(s.split(" "));
var PRONOUN = set("i you he she it we they that there here this who what where when why how everyone everybody someone somebody anyone anybody no-one nobody everything something anything nothing one");
var SMALL = set("not just already never ever always also still only really now recently finally probably so very too often usually");
var PERFECT = set("just already never ever always recently finally");
var VERY = set("so very too");
var PARTICIPLE = set("been got had gone done seen made taken given known said told thought bought brought caught taught found lost left kept felt met paid sent spent built heard held read written spoken broken chosen driven eaten fallen forgotten flown frozen grown hidden ridden risen shown stolen swum sung sunk drunk begun rung run come become won worn torn born drawn thrown blown put cut set hit let hurt shut cost quit spread slept swept wept dreamt learnt burnt spelt spilt understood stood sat sold shaken woken beaten bitten led fed fought forgiven laid lain lent lit proven shot stuck struck sworn swung bent bet bound dealt dug hung");
var EITHER = set("put cut set hit let hurt shut cost quit spread read come become run bet");
var NOT_ED = set("need feed speed succeed proceed exceed bleed breed seed weed red bed");
var MAIN = set("a an the to no some any my your his her its our their this that these those");
var participle = (w) => PARTICIPLE.has(w) || /..ed$/.test(w) && !NOT_ED.has(w);
var SUFFIX = /^(.*[^'])?'(m|re|ve|ll|d|s)$/i;
var LONE = /^('(m|re|ve|ll|d|s)|n't)$/i;
var NOT = { ca: "can", wo: "will", sha: "shall", ai: "" };
var hasForms = (answers) => answers.some((a) => /[’'‘`]|\b(am|is|are|have|has|had|will|shall|would|not|cannot|us)\b/i.test(a));
function ways(text, typed) {
  const tokens = [];
  for (const t of text.split(/\s+/).filter(Boolean)) if (LONE.test(t.replace(/[.,!?;:]+$/, "")) && tokens.length && tokens.at(-1) !== HOLE) tokens[tokens.length - 1] += t;
  else tokens.push(t);
  const each = tokens.map((token, i) => {
    const [, word, stop] = /^(.*?)([.,!?;:]*)$/.exec(token), low = word.toLowerCase(), out = (list) => [token, ...list.map((x) => x + stop)];
    if (low === "cannot") return out([word.slice(0, 3) + " not"]);
    const no = /^(.+)n't$/i.exec(word);
    if (no) {
      const was = no[1].toLowerCase(), to = NOT[was] ?? no[1];
      return to ? out([(no[1][0] === was[0] ? to : to[0].toUpperCase() + to.slice(1)) + " not"]) : [token];
    }
    const m = SUFFIX.exec(word);
    if (!m?.[1]) return [token];
    const stem = m[1], is = stem.toLowerCase(), kind = m[2].toLowerCase(), as = (...w) => out(w.map((x) => `${stem} ${x}`));
    if (kind === "s" && is === "let") return out([`${stem} us`]);
    if (stop || i === tokens.length - 1) return [token];
    let next = "", perfect = false, very = false;
    for (let j = i + 1; j < tokens.length; j++) {
      const w = tokens[j].toLowerCase(), bare = w.replace(/[.,!?;:]+$/, "");
      if (w === HOLE) {
        next = null;
        break;
      }
      if (!SMALL.has(bare)) {
        next = bare;
        break;
      }
      perfect ||= PERFECT.has(bare);
      very ||= VERY.has(bare);
      if (bare !== w) break;
    }
    const sure = next !== null && next !== "";
    if (kind === "m") return is === "i" ? as("am") : [token];
    if (kind === "re") return as("are");
    if (kind === "ll") return typed && (is === "i" || is === "we") ? as("will", "shall") : as("will");
    if (kind === "ve") return !sure || participle(next) ? as("have") : [token];
    if (kind === "s") {
      if (!typed && !PRONOUN.has(is)) return [token];
      if (!sure) return typed ? as("is", "has") : [token];
      if (next === "been" || next === "got" || next === "had") return as("has");
      if (!very && participle(next)) return perfect ? as("has") : typed ? as("is", "has") : [token];
      return as("is");
    }
    if (!sure) return typed ? as("had", "would") : [token];
    if (next === "better") return as("had");
    if (EITHER.has(next)) return typed ? as("had", "would") : [token];
    return participle(next) ? as("had") : MAIN.has(next) ? [token] : as("would");
  });
  let all = [""];
  for (const list of each) {
    all = all.flatMap((a) => list.map((w) => a ? `${a} ${w}` : w));
    if (all.length > 400) return /* @__PURE__ */ new Set();
  }
  return new Set(all);
}
function sameForms(answer, typed, { b, a }) {
  if (!answer || !typed) return false;
  const whole = (x) => `${b} ${x} ${a}`.trim(), mine = ways(whole(typed), true);
  return [...ways(whole(answer), false)].some((x) => mine.has(x));
}

// src/lib/plainI.ts
var plainI = (s) => s.replace(/ı/g, "i").replace(/İ/g, "I").replace(/([iI])\u0307/g, "$1");

// src/lib/pack.ts
var norm = (s) => {
  const t = plainI(String(s ?? "").normalize("NFKC")).replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').replace(/[‐-―]/g, "-").toLowerCase().replace(/\s+/g, " ").trim();
  return t.replace(/[.!?,;:]+$/, "").trim() || t;
};
var words = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean);
function diffWords(expected, typed) {
  const e = words(expected).map(norm);
  const t = words(typed).map(norm);
  const dp = Array.from({ length: e.length + 1 }, () => Array(t.length + 1).fill(0));
  for (let i2 = e.length - 1; i2 >= 0; i2--) for (let j2 = t.length - 1; j2 >= 0; j2--) dp[i2][j2] = e[i2] === t[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
  const okE = /* @__PURE__ */ new Set();
  const okT = /* @__PURE__ */ new Set();
  let i = 0;
  let j = 0;
  while (i < e.length && j < t.length) {
    if (e[i] === t[j]) okE.add(i), okT.add(j), i++, j++;
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return { expected: words(expected).map((w, k) => ({ w, ok: okE.has(k) })), typed: words(typed).map((w, k) => ({ w, ok: okT.has(k) })), got: okE.size, max: e.length };
}
function highlightGroups(value) {
  return Array.isArray(value) ? value.map((g) => Array.isArray(g) ? g : Array.isArray(g?.tokens) ? g.tokens : []).filter((g) => g.length) : [];
}
var sameWords = (list) => {
  const words2 = list.map((x) => String(x ?? "").trim().replace(/\s+/g, " "));
  return new Set(words2).size === words2.length ? {} : { same: words2.map((x) => words2.indexOf(x)) };
};
function packWant(e, r) {
  const map = (e.t === "sentences" ? e.k.order : e.k.map) ?? [], same = e.k.same, a = arr(r);
  if (!same) return map;
  if (e.t !== "categorise") return map.map((m, i) => m >= 0 && a[i] >= 0 && same[a[i]] === same[m] ? a[i] : m);
  const want = [...map];
  for (const g of new Set(same)) {
    const copies = map.map((_, i) => i).filter((i) => same[i] === g), left = copies.map((i) => map[i]), later = [];
    for (const i of copies) {
      const at = left.indexOf(a[i]);
      if (at >= 0) want[i] = left.splice(at, 1)[0];
      else later.push(i);
    }
    for (const i of later) want[i] = left.shift();
  }
  return want;
}
function wordSearchLines(r) {
  const out = /* @__PURE__ */ new Set();
  for (const x of Array.isArray(r) ? r : []) {
    const [row, col, dr, dc, len] = String(x).split(",").map(Number);
    out.add(dr < 0 || dr === 0 && dc < 0 ? (len ? [row + dr * (len - 1), col + dc * (len - 1), -dr || 0, -dc || 0, len] : [row, col, dr, dc]).join(",") : [row, col, dr, dc, ...len ? [len] : []].join(","));
  }
  return [...out];
}
function wordSearchFound(placed, r) {
  const lines = wordSearchLines(r), right = /* @__PURE__ */ new Set(), missed = [];
  for (const p of placed) {
    const len = String(p.word).length, at = [`${p.row},${p.col},${p.dir}`, ...p.also ?? []];
    const spots = /* @__PURE__ */ new Set([...wordSearchLines(at.map((x) => `${x},${len}`)), ...at]);
    const hit = lines.find((l) => spots.has(l) && !right.has(l));
    if (hit) right.add(hit);
    else missed.push(p);
  }
  return { right, missed };
}
var arr = (r) => Array.isArray(r) ? r : [];
var NO_SOUND = -2;
var unheard = (r) => !!r && typeof r === "object" && r.noSound === true;
function scorePack(e, r) {
  const k = e.k;
  switch (e.t) {
    case "fix": {
      const pick = arr(r?.pick);
      const found = k.range.length > 0 && pick.length === k.range.length && pick.every((i) => k.range.includes(i));
      const fixed = found && (k.fixes ?? []).some((f) => norm(f) === norm(r?.fix ?? ""));
      return { got: (found ? 1 : 0) + (fixed ? 1 : 0), max: 2 };
    }
    case "categorise":
    case "label":
    case "gapped":
    case "matching": {
      const a = arr(r);
      return { got: packWant(e, r).filter((m, i) => a[i] === m && m >= 0).length, max: k.map.filter((m) => m >= 0).length };
    }
    case "transform": {
      if (!(k.answers ?? []).some((answer) => answer.trim())) return { got: 0, max: 0 };
      const v = norm(r ?? "");
      return { got: v && (k.answers ?? []).some((a) => norm(a) === v) ? 1 : 0, max: 1 };
    }
    case "highlight": {
      const pick = new Set(arr(r));
      const groups = highlightGroups(k.groups);
      const found = groups.filter((g) => g.every((i) => pick.has(i))).length;
      const inAny = new Set(groups.flat());
      const wrong = [...pick].filter((i) => !inAny.has(i)).length;
      return { got: Math.max(0, found - (e.k.penalty === false ? 0 : wrong)), max: groups.length };
    }
    case "sentences": {
      const a = Array.isArray(r) && r.length ? arr(r) : (k.order ?? []).map((_, i) => i);
      return { got: packWant(e, a).filter((o, i) => a[i] === o).length, max: (k.order ?? []).length };
    }
    case "odd":
      if (!(k.odd >= 0)) return { got: 0, max: 0 };
      return { got: r && typeof r === "object" && r.pick === k.odd ? 1 : 0, max: 1 };
    case "speaking":
      return { got: 0, max: 0 };
    case "dictation": {
      if (!String(k.sentence ?? "").trim() || unheard(r)) return { got: 0, max: 0 };
      const d = diffWords(k.sentence ?? "", typeof r === "string" ? r : "");
      return { got: d.got, max: d.max };
    }
    case "pairs": {
      const a = arr(r);
      return { got: (k.map ?? []).filter((m, i) => a[i] === m && m >= 0).length, max: (k.map ?? []).filter((m, i) => m >= 0 && a[i] !== NO_SOUND).length };
    }
    case "crossword": {
      const cells = r && typeof r === "object" && !Array.isArray(r) ? r : {};
      let got = 0;
      const lay = k.layout ?? [];
      lay.forEach((p) => {
        let ok = p.word.length > 0;
        for (let i = 0; i < p.word.length && ok; i++) {
          const rr = p.dir === "across" ? p.row : p.row + i;
          const cc = p.dir === "across" ? p.col + i : p.col;
          if (norm(cells[rr + "," + cc] ?? "") !== norm(p.word[i])) ok = false;
        }
        if (ok) got++;
      });
      return { got, max: lay.length || (k.words ?? []).length };
    }
    case "wordsearch": {
      const pl = k.placed ?? [];
      return { got: wordSearchFound(pl, r).right.size, max: pl.length };
    }
    case "snake": {
      const rings = new Set(Array.isArray(r) ? r.map(String) : []);
      const pl = k.placed ?? [];
      return { got: pl.filter((p) => rings.has(`${p.start},${String(p.word).length}`)).length, max: pl.length };
    }
  }
}

// src/lib/calendar.ts
var calResponse = (r) => {
  const v = r && typeof r === "object" && !Array.isArray(r) ? r.cal : void 0;
  return { s: v?.s && typeof v.s === "object" ? v.s : {}, e: Array.isArray(v?.e) ? v.e : [], ...typeof v?.a === "string" && v.a ? { a: v.a } : {} };
};
var calAnswered = (r) => {
  const v = calResponse(r);
  return Object.values(v.s).some((x) => String(x ?? "").trim()) || v.e.some((e) => e.text.trim()) || !!v.a;
};
function scoreCalendar(k, r) {
  if (k.review) return { got: 0, max: 0 };
  const v = calResponse(r);
  if (k.pair) return { got: v.a ? 1 : 0, max: 1 };
  let got = 0, max = 0;
  const off = new Set(k.off ?? []);
  for (const [id, answers] of Object.entries(k.slots)) {
    if (off.has(id)) continue;
    const valid = answers.filter((x) => x.trim());
    if (!valid.length) continue;
    max++;
    const given = normalise(String(v.s[id] ?? ""));
    if (given && valid.some((x) => normalise(x) === given)) got++;
  }
  for (const ex of k.expect) {
    if (!ex.at.length || off.has(ex.id)) continue;
    max++;
    const hit = v.e.some((e) => ex.at.some((at) => at.day === e.day && at.time === e.time) && (!ex.answers.some((x) => x.trim()) || ex.answers.some((x) => normalise(x) === normalise(e.text))));
    if (hit) got++;
  }
  return { got, max };
}

// src/minigames/saved.ts
function playFrom(r) {
  const m = r && typeof r === "object" && !Array.isArray(r) ? r.mini : null;
  return m && typeof m === "object" && m.a && typeof m.a === "object" ? { ...m, k: String(m.k ?? ""), go: Number(m.go) || 1, s: Number(m.s) || 0, e: Number(m.e) || 0 } : null;
}
var hasPlayed = (r) => {
  const p = playFrom(r);
  return !!p && (!!p.b || !!p.d || p.bs !== void 0 || Object.values(p.a).some((m) => !m.c && (m.r || m.x || m.n || m.h || m.p)));
};

// src/lib/clock.ts
var DAY = 720;
function parseTime(value) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(value ?? ""));
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 24 || min > 59) return null;
  return { h: h % 12, m: min };
}
var toMinutes = (t) => ((t.h % 12 * 60 + t.m) % DAY + DAY) % DAY;
function scoreClock(k, r) {
  const want = parseTime(k.answer);
  if (!want) return { got: 0, max: 0 };
  const given = parseTime(r);
  return { got: given && toMinutes(given) === toMinutes(want) ? 1 : 0, max: 1 };
}

// functions/ai/guides.js
var c = (name, max, looks, marks, teacher = false, task = false) => ({ name, max, looks, marks, ...teacher ? { teacher: true } : {}, ...task ? { task: true } : {} });
var READY_GUIDES = [
  { id: "ielts-writing", kind: "write", name: "IELTS essay", about: "Bands 0 to 9", scale: "bands", criteria: [
    c("Task response", 9, "Is every part of the question answered, with a clear opinion and reasons?", [[8, "every part answered fully, with ideas that are explained and backed up"], [7, "every part answered and a clear opinion; an idea or two could go further"], [6, "the question is answered, but some ideas are thin or not clearly linked to it"], [5, "only part of the question is answered, or there is little to back the ideas up"], [4, "the answer is very short, or mostly about something else"]], false, true),
    c("Coherence and cohesion", 9, "Can you follow it easily? Paragraphs, order and linking words.", [[8, "you never have to read a sentence twice; the links do their job quietly"], [7, "a sensible order, one point to a paragraph, with a small slip in linking here and there"], [6, "you can see the plan; some links are missing, or the same few are used again and again"], [5, "some order, but ideas jump or paragraphs are unclear"], [4, "hard to see how the ideas fit together"]]),
    c("Vocabulary", 9, "Is there enough range, and are the words the right ones?", [[8, "exact words, well chosen, and hardly ever a wrong one"], [7, "some well-chosen, less usual words, with the odd one that doesn\u2019t fit"], [6, "says what is needed; more ambitious words are sometimes wrong but you still understand"], [5, "the same words come back, and wrong ones stand out"], [4, "basic words only, and mistakes make some parts hard to understand"]]),
    c("Grammar", 9, "Are there different kinds of sentence, and how many are correct?", [[8, "sentences are varied, and you have to look for a mistake"], [7, "short and long sentences, with more right than wrong"], [6, "short sentences are safe and longer ones are tried; the mistakes don\u2019t hide the meaning"], [5, "the same sentence shape most of the time, with mistakes that sometimes make you stop"], [4, "mostly short simple sentences, with mistakes in most of them"]])
  ] },
  { id: "b2-writing", kind: "write", name: "B2 First essay", about: "Out of 20", scale: "points", criteria: [
    c("Content", 5, "Is everything the task asks for there?", [[5, "all the points in the task are there, each with something said about it"], [3, "most of it is there; something small is missing or off the point"], [1, "a lot is missing or about something else"]], false, true),
    c("Communicative achievement", 5, "Is it right for its reader and its kind of text?", [[5, "you want to keep reading, and it sounds right for its reader from start to finish"], [3, "it mostly sounds right for its reader, and the main ideas arrive"], [1, "the style often doesn\u2019t fit the task"]]),
    c("Organisation", 5, "Is it well ordered and well linked?", [[5, "well ordered, with a variety of linking"], [3, "generally well ordered, with common linking words"], [1, "simple linking only, and the order is not always clear"]]),
    c("Language", 5, "Range and accuracy of words and grammar.", [[5, "varied words and sentences; a slip doesn\u2019t slow you down"], [3, "safe, common language used well; you understand it even where it goes wrong"], [1, "basic language, and mistakes sometimes hide the meaning"]])
  ] },
  { id: "ielts-speaking", kind: "talk", name: "IELTS speaking", about: "Bands 0 to 9", scale: "bands", criteria: [
    c("Fluency", 9, "Can they keep going, and do their answers hang together? You hear this, so you mark it.", [[8, "talks easily and builds on each idea; any pause is for thinking, not for English"], [7, "gives long answers comfortably, going back now and then to fix something"], [6, "tries to say more than the minimum, and now and then the point gets lost"], [5, "gets there, but with many stops, repeats and new starts"], [4, "one-line answers, joined with \u201Cand\u201D or not joined"]], true),
    c("Vocabulary", 9, "Is there enough range to say what they mean?", [[8, "a word for almost everything, and an easy way round when there isn\u2019t"], [7, "some well-chosen, less usual words, with the odd one that doesn\u2019t fit"], [6, "can explain most things, even without the exact word"], [5, "fine for daily life; stuck when the topic changes"], [4, "common words only, with gaps where a word is missing"]]),
    c("Grammar", 9, "Are there different kinds of sentence, and how many are correct?", [[8, "sentences are varied, and mistakes are rare"], [7, "longer sentences come easily, and more are right than wrong"], [6, "tries longer sentences too; the slips in them seldom confuse"], [5, "short sentences are mostly right; longer ones usually go wrong"], [4, "mostly simple sentences, with frequent mistakes"]]),
    c("Pronunciation", 9, "Is it easy to understand them? You hear this, so you mark it.", [], true)
  ] },
  { id: "b2-speaking", kind: "talk", name: "B2 First speaking", about: "Out of 20", scale: "points", criteria: [
    c("Grammar and vocabulary", 5, "Range and control of words and grammar.", [[5, "short sentences are right and many longer ones too, with words for more than daily life"], [3, "short sentences are right, with words for daily life"], [1, "some short sentences are right, with words for a few well-known subjects"]]),
    c("Longer answers", 5, "Do answers go further, stay on the point and hang together?", [[5, "gives full answers that stay with the question, one idea leading to the next"], [3, "says more than a phrase, and mostly about the question"], [1, "answers are short, with a lot of repeating"]]),
    c("Pronunciation", 5, "Is it easy to understand them? You hear this, so you mark it.", [], true),
    c("Working together", 5, "Do they start, answer and keep the conversation moving?", [[5, "asks as well as answers, and takes the talk somewhere new"], [3, "answers what is asked, and seldom needs a push"], [1, "waits to be asked, and needs help to go on"]])
  ] }
];

// src/training/developmentForms.ts
var OBSERVE_CRITERIA = [
  { g: "Planning", items: [{ id: "p1", t: "Clear, achievable aims" }, { id: "p2", t: "Stages that build towards the aim" }, { id: "p3", t: "Realistic timing" }] },
  { g: "Language", items: [{ id: "l1", t: "Accurate analysis of the target language" }, { id: "l2", t: "Meaning checked clearly (concept questions, timelines)" }, { id: "l3", t: "Pronunciation modelled and drilled" }] },
  { g: "Teaching", items: [{ id: "t1", t: "Clear instructions, checked" }, { id: "t2", t: "Monitoring and support during tasks" }, { id: "t3", t: "Useful feedback and error correction" }] },
  { g: "Learners", items: [{ id: "s1", t: "Participation and teacher input serve the lesson aims" }, { id: "s2", t: "Interaction patterns fit the task and include everyone" }, { id: "s3", t: "Rapport, and every learner included" }] }
];
var DEVELOPMENT_FORMS = {
  rehearsal: { id: "rehearsal", name: "Microteaching rehearsal", fields: [
    { id: "focus", label: "Teaching technique, and what learners should be able to do", kind: "long" },
    { id: "script", label: "Your instructions, model and checking questions", kind: "long" },
    { id: "criteria", label: "What should your observer notice?", kind: "long" },
    { id: "evidence", label: "What happened? Write down words or actions", kind: "long" },
    { id: "feedback", label: "Peer feedback: evidence and its effect", kind: "long" },
    { id: "retry", label: "What will you change in the second rehearsal?", kind: "long" }
  ] },
  exam: { id: "exam", name: "Exam practice debrief", fields: [
    { id: "demand", label: "What did the task require?", kind: "long" },
    { id: "timing", label: "Time planned, time used and pacing decision", kind: "short" },
    { id: "evidence", label: "Evidence supporting your answer", kind: "long" },
    { id: "review", label: "Compare with the key or criteria. What explains the difference?", kind: "long" },
    { id: "strategy", label: "Separate a knowledge gap from an exam-technique issue", kind: "long" },
    { id: "next", label: "Your next focused practice task", kind: "long" }
  ] },
  reflection: { id: "reflection", name: "Reflective inquiry", fields: [
    { id: "question", label: "A focused question about your practice", kind: "long" },
    { id: "evidence", label: "What you saw, including anything that doesn\u2019t fit", kind: "long" },
    { id: "interpretation", label: "Possible explanations, and any doubts", kind: "long" },
    { id: "change", label: "One small change, and your reason", kind: "long" },
    { id: "check", label: "How and when will you check if it worked?", kind: "long" },
    { id: "followup", label: "New evidence and your next decision", kind: "long" }
  ] }
};

// src/training/whoFills.ts
var CRITERION_IDS = OBSERVE_CRITERIA.flatMap((g) => g.items.map((c2) => c2.id));
var OWN = {
  analysis: ["target", "context", "meaning", "form", "pron", "appropriacy", "ccqs", "problems"],
  plan: ["aim", "subaims", "level", "assume", "stages"],
  observe: ["who", "by", "when", ...CRITERION_IDS, "strengths", "actions"]
};
var OBSERVER_FILLS = ["by", ...CRITERION_IDS, "strengths", "actions"];
var formQuestions = (a) => {
  const kind = a.kind ?? "analysis";
  return kind === "custom" ? (a.def?.fields ?? []).map((f) => f.id) : OWN[kind] ?? (DEVELOPMENT_FORMS[kind]?.fields ?? []).map((f) => f.id);
};
function trainerQuestions(a) {
  const theirs = Array.isArray(a.trainer) ? a.trainer : [];
  return a.mode === "complete" && theirs.length ? formQuestions(a).filter((id) => theirs.includes(id)) : [];
}
var asksTrainee = (a) => {
  const mine = trainerQuestions(a).length;
  return !mine || mine < formQuestions(a).length;
};
function trainerForms(content) {
  const out = [];
  const walk = (n) => {
    if (n.type === "tt" && n.attrs?.id && trainerQuestions(n.attrs).length) out.push(String(n.attrs.id));
    n.content?.forEach(walk);
  };
  if (content) walk(content);
  return out;
}

// src/lib/keptPlaces.ts
var PACK = {
  categorise: { how: "map", rows: "items", cols: "cats" },
  label: { how: "map", rows: "points", cols: "labels" },
  gapped: { how: "map", cols: "options" },
  matching: { how: "map", rows: "statements", cols: "options" },
  sentences: { how: "order", rows: "items" },
  odd: { how: "odd", rows: "words" },
  pairs: { how: "each", rows: "items" },
  highlight: { how: "words" },
  fix: { how: "fix" }
};
var howOfNode = (n) => n.type === "choice" || n.type === "mcq" ? "one" : n.type === "match" ? "map" : n.type === "randomPick" ? "cards" : n.type === "reflect" ? "items" : n.type === "pq" ? PACK[String(n.attrs?.kind)]?.how : void 0;
var howOfEntry = (e) => e.kind === "mcq" || e.kind === "multi" ? "one" : e.kind === "match" ? "map" : e.kind === "pack" ? PACK[String(e.t)]?.how : void 0;
var places = (p, list) => p?.at ?? list.map((_, i) => i);
var inOrder = (p, list) => p ? p.at.map((s) => list[s]) : list;
var spread = (p, list, empty) => {
  if (!p) return list;
  const out = Array.from({ length: p.n }, () => empty);
  p.at.forEach((s, i) => {
    out[s] = list[i] ?? empty;
  });
  return out;
};
var toShown = (p, s) => typeof s !== "number" ? -1 : p ? p.at.indexOf(s) : s;
var toStored = (p, i) => typeof i !== "number" ? -1 : p ? p.at[i] ?? -1 : i;
var samePlaces = (p, same, to) => !p ? same : to === "shown" ? p.at.map((s) => p.at.indexOf(same[s])) : spread(p, same.map((g) => p.at[g]), -1).map((g, i) => g < 0 ? i : g);
var CARD = { type: "pickCard", attrs: { title: "" }, content: [{ type: "paragraph" }] };
var gapsAt = (text, to) => text.replace(/\{\{(\d+)\}\}/g, (all, d) => {
  const g = to(Number(d) - 1);
  return g >= 0 ? `{{${g + 1}}}` : all;
});
var richAt = (rich, list, to) => !rich ? rich : Object.fromEntries(Object.entries(rich).flatMap(([k, v]) => {
  const m = new RegExp(`^${list}\\.(\\d+)$`).exec(k);
  if (!m) return [[k, v]];
  const i = to(Number(m[1]));
  return i >= 0 ? [[`${list}.${i}`, v]] : [];
}));
function lists(n, k, to) {
  const a = { ...n.attrs }, move = (p, list, empty) => to === "shown" ? inOrder(p, list ?? []) : spread(p, list ?? [], empty);
  const index = (p) => (i) => to === "shown" ? toShown(p, i) : toStored(p, i);
  delete a.kept;
  if (to === "stored") a.kept = k;
  if (n.type === "randomPick") return { ...n, attrs: a, content: move(k.rows, n.content, CARD) };
  if (n.type === "match") return { ...n, attrs: { ...a, left: move(k.rows, a.left, ""), right: move(k.cols, a.right, "") } };
  if (n.type !== "pq") return { ...n, attrs: { ...a, options: move(k.cols, a.options, ""), ...a.richWords ? { richWords: richAt(a.richWords, "options", index(k.cols)) } : {} } };
  const d = { ...a.data }, about = PACK[String(a.kind)];
  if (about?.cols) d[about.cols] = move(k.cols, d[about.cols], "");
  if (a.kind === "pairs") {
    if (to === "shown") d.items = inOrder(k.rows, d.items ?? []).map((x, i) => ({ ...x, options: inOrder(k.each?.[i], x?.options ?? []) }));
    else d.items = spread(k.rows, (d.items ?? []).map((x, i) => ({ ...x, options: spread(k.each?.[i], x.options ?? [], "") })), { say: "", options: [] });
  } else if (a.kind === "gapped") {
    d.text = gapsAt(String(d.text ?? ""), index(k.rows));
    d.gaps = k.rows ? to === "shown" ? k.rows.at.length : k.rows.n : d.gaps;
  } else if (about?.rows) d[about.rows] = move(k.rows, d[about.rows], a.kind === "label" ? { x: -50, y: -50 } : "");
  if (a.kind === "matching") {
    d.names = move(k.cols, d.names, "");
    if (a.richWords) a.richWords = richAt(a.richWords, "names", index(k.cols));
  }
  return { ...n, attrs: { ...a, data: d } };
}
function keyLists(e, k, to) {
  const how = howOfEntry(e), out = { ...e };
  delete out.kept;
  if (to === "stored") out.kept = k;
  const col = (i) => i < 0 ? i : to === "shown" ? toShown(k.cols, i) : toStored(k.cols, i), row = (i) => i < 0 ? i : to === "shown" ? toShown(k.rows, i) : toStored(k.rows, i);
  const rows = (list) => to === "shown" ? inOrder(k.rows, list) : spread(k.rows, list, -1);
  if (how === "one") {
    out.correct = Array.isArray(e.correct) ? e.correct.map(col).filter((i) => i >= 0) : col(e.correct);
    if (e.optFb) out.optFb = to === "shown" ? inOrder(k.cols, e.optFb).map((x) => x ?? "") : spread(k.cols, e.optFb, "");
    if (e.richWords) out.richWords = richAt(e.richWords, "feedback", (i) => col(i));
  } else if (e.kind === "match") {
    out.map = rows((e.map ?? []).map(col));
    if (e.same) out.same = samePlaces(k.cols, e.same, to);
  } else if (e.kind === "pack") {
    const x = { ...e.k };
    if (how === "map") {
      x.map = rows((x.map ?? []).map(col));
      if (x.same) x.same = samePlaces(e.t === "categorise" ? k.rows : k.cols, x.same, to);
    } else if (how === "order") {
      x.order = (x.order ?? []).map(row);
      if (x.same) x.same = samePlaces(k.rows, x.same, to);
    } else if (how === "odd") x.odd = row(x.odd);
    else if (how === "each") {
      const each = (i, v) => v < 0 ? v : to === "shown" ? toShown(k.each?.[i], v) : toStored(k.each?.[i], v);
      x.map = to === "shown" ? inOrder(k.rows, x.map ?? []).map((v, i) => each(i, v)) : rows((x.map ?? []).map((v, i) => each(i, v)));
    }
    out.k = x;
  }
  return out;
}
var some = (list) => list.filter((i) => i >= 0);
function turn(how, k, r, to) {
  const col = (v) => to === "shown" ? toShown(k.cols, v) : toStored(k.cols, v), row = (v) => to === "shown" ? toShown(k.rows, v) : toStored(k.rows, v);
  if (r === void 0 || r === null || r === "") return r;
  switch (how) {
    case "one": {
      if (Array.isArray(r)) return some(r.map(col));
      const i = col(typeof r === "string" && /^\d+$/.test(r) ? Number(r) : r);
      return i < 0 ? "" : i;
    }
    case "map":
    case "each": {
      if (!Array.isArray(r)) return r;
      const pick = how === "map" ? (v) => col(v) : (v, i) => v === NO_SOUND ? NO_SOUND : to === "shown" ? toShown(k.each?.[i], v) : toStored(k.each?.[i], v);
      return to === "shown" ? inOrder(k.rows, r).map((v, i) => pick(v, i)) : spread(k.rows, r.map((v, i) => pick(v, i)), -1);
    }
    case "order": {
      if (!Array.isArray(r) || !r.length) return r;
      const list = some(r.map(row));
      return to === "shown" && k.rows ? [...list, ...k.rows.at.map((_, i) => i).filter((i) => !list.includes(i))] : list;
    }
    case "odd":
      if (typeof r !== "object" || typeof r.pick !== "number") return r;
      return { ...r, pick: row(r.pick) < 0 ? null : row(r.pick) };
    case "words":
      return Array.isArray(r) ? some(r.map(row)) : r;
    case "fix":
      return Array.isArray(r?.pick) ? { ...r, pick: some(r.pick.map(row)) } : r;
    case "cards":
      if (Array.isArray(r)) return some(r.map(row));
      return typeof r === "object" ? { ...r, ...Array.isArray(r.h) ? { h: some(r.h.map(row)) } : {}, ...Array.isArray(r.b) ? { b: some(r.b.map(row)) } : {} } : r;
    default:
      return r;
  }
}
function withGone(how, k, r, before) {
  const left = (p, list, now) => Array.isArray(list) && p ? [...now, ...list.filter((s) => typeof s === "number" && s >= 0 && !p.at.includes(s) && !now.includes(s))] : now;
  if (how === "one" && Array.isArray(r)) return left(k.cols, before, r);
  if (how === "words" && Array.isArray(r)) return left(k.rows, before, r);
  if (how === "fix" && Array.isArray(r?.pick)) return { ...r, pick: left(k.rows, before?.pick, r.pick) };
  if (how === "order" && Array.isArray(r) && Array.isArray(before)) {
    const out = [...r];
    before.forEach((s, i) => {
      if (typeof s === "number" && toShown(k.rows, s) < 0 && !out.includes(s)) out.splice(i ? out.indexOf(before[i - 1]) + 1 : 0, 0, s);
    });
    return out;
  }
  if (how !== "map" && how !== "each" || !Array.isArray(r) || !Array.isArray(before)) return r;
  const was = turn(how, k, before, "shown"), rows = places(k.rows, r);
  return r.map((v, s) => {
    const i = rows.indexOf(s);
    return v === -1 && typeof before[s] === "number" && (i < 0 || was[i] === -1) ? before[s] : v;
  });
}
var shownItem = (q) => {
  if (!q.kept) return q;
  const { kept, ...rest } = q;
  return { ...rest, options: inOrder(kept, q.options ?? []), ...q.points ? { points: inOrder(kept, q.points) } : {} };
};
var itemAnswer = (q, v, to) => {
  if (!q.kept || v === void 0 || v === null) return v;
  const move = (x) => to === "shown" ? toShown(q.kept, x) : toStored(q.kept, x);
  if (Array.isArray(v)) return some(v.map(move));
  if (typeof v !== "number" || v < 0) return v;
  const i = move(v);
  return i < 0 ? null : i;
};
var eachNode = (n, see) => {
  see(n);
  n.content?.forEach((c2) => eachNode(c2, see));
};
var holdsKept = (n) => !!n.attrs?.kept || n.type === "survey" && !!n.attrs?.questions?.some((q) => q.kept) || n.type === "reflect" && !!n.attrs?.items?.some((q) => q.kept) || !!n.content?.some(holdsKept);
function shownContent(content, { key, surveys = true } = {}) {
  if (!content || !holdsKept(content)) return content;
  const walk = (n) => {
    const out = n.content ? { ...n, content: n.content.map(walk) } : n, a = n.attrs;
    if (n.type === "survey") return surveys && a?.questions ? { ...out, attrs: { ...a, questions: a.questions.map(shownItem) } } : out;
    if (n.type === "reflect") return a?.items ? { ...out, attrs: { ...a, items: a.items.map(shownItem) } } : out;
    if (!a?.kept || key && n.type !== "randomPick" && !key[String(a.id)]) return out;
    return lists(out, a.kept, "shown");
  };
  return walk(content);
}
function gapForms(content, key) {
  const out = {};
  if (!content || Object.values(key).some((e) => e?.exact) || !Object.values(key).some((e) => e?.kind === "gap" && hasForms(e.answers ?? []))) return out;
  eachNode(content, (n) => {
    n.content?.forEach((g, i, all) => {
      const id = String(g.attrs?.id ?? ""), e = g.type === "gap" && id ? key[id] : void 0;
      if (e?.kind !== "gap" || !hasForms(e.answers ?? [])) return;
      const isWords = (x) => x.type === "text" || x.type === "hardBreak", hole = all.findIndex((x, k) => k > i && !isWords(x)), last = all.slice(0, i).map(isWords).lastIndexOf(false);
      const plain = (list) => list.map((x) => x.text ?? " ").join("").replace(/[‘’‛′`´ʼ]/g, "'").toLowerCase().split(/\s+/).filter(Boolean), b = plain(all.slice(last + 1, i)), a = plain(all.slice(i + 1, hole < 0 ? void 0 : hole));
      const end = a.findIndex((w) => /^[.,!?;:]/.test(w)), rest = end >= 0 ? a.slice(0, end) : a;
      out[id] = { b: b.slice(-3).join(" "), a: [...rest.slice(0, 5), ...hole >= 0 && end < 0 && rest.length < 5 ? [HOLE] : []].join(" ") };
    });
  });
  return out;
}
var keyForWork = (key, work) => !work?.checked || work.bothForms ? key : Object.fromEntries(Object.entries(key).map(([id, e]) => [id, e?.around ? { ...e, around: null } : e]));
function keyWithSame(content, key) {
  let out = key;
  const forms = gapForms(content, key);
  if (content) eachNode(content, (n) => {
    const id = String(n.attrs?.id ?? ""), e = id ? key[id] : void 0, d = n.attrs?.data;
    if (forms[id] && e.around === void 0) out = { ...out, [id]: { ...e, around: forms[id] } };
    const had = e?.kind === "match" ? e.same : e?.k?.same;
    if (!e || had) return;
    const words2 = e.kind === "match" && n.type === "match" ? n.attrs?.right : e.kind === "pack" && n.type === "pq" ? { gapped: d?.options, label: d?.labels, sentences: d?.items, categorise: d?.items }[e.t] : null;
    const add = Array.isArray(words2) ? sameWords(words2) : {};
    if (add.same) out = { ...out, [id]: e.kind === "match" ? { ...e, ...add } : { ...e, k: { ...e.k, ...add } } };
  });
  return out;
}
var shownEntry = (e) => e.kept ? keyLists(e, e.kept, "shown") : e;
var shownByEntry = (e, r) => e.kept ? turn(howOfEntry(e), e.kept, r, "shown") : r;
function turner(content) {
  if (!content || !holdsKept(content)) return null;
  const by = /* @__PURE__ */ new Map();
  eachNode(content, (n) => {
    if (n.attrs?.id && (n.attrs.kept || n.type === "reflect")) by.set(String(n.attrs.id), n);
  });
  return (id, r, to, before) => {
    const n = by.get(id);
    if (!n || r === void 0 || r === null) return r;
    if (n.type !== "reflect") {
      const how = howOfNode(n), k = n.attrs.kept, v = turn(how, k, r, to);
      return to === "stored" ? withGone(how, k, v, before) : v;
    }
    if (!r.ratings) return r;
    const items = n.attrs.items ?? [];
    return { ...r, ratings: Object.fromEntries(Object.entries(r.ratings).map(([k, v]) => {
      const q = items.find((x) => x.id === k);
      return [k, q ? itemAnswer(q, v, to) : v];
    })) };
  };
}
var turnAll = (content, responses, change) => {
  const t = turner(content);
  return !t || !responses ? responses : Object.fromEntries(Object.entries(responses).map(([id, r]) => [id, change(t, id, r)]));
};
var standing = (content, responses) => turnAll(content, responses, (t, id, r) => t(id, t(id, r, "shown"), "stored"));

// src/lib/questions.ts
var QUESTION_TYPES = ["gap", "mcq", "choice", "match", "dropgap", "order", "writing", "reflect", "upload", "pronunciation", "pq", "tt", "calendar", "clock", "miniGame"];
var isQuestion = (n) => !!n.attrs?.id && !n.attrs?.example && QUESTION_TYPES.includes(n.type ?? "") && !(n.type === "pq" && n.attrs?.kind === "speaking") && !(n.type === "tt" && (n.attrs?.mode !== "complete" || !asksTrainee(n.attrs))) && !(n.type === "calendar" && (n.attrs?.mode ?? "read") === "read") && !(n.type === "clock" && n.attrs?.mode === "show") && !(n.type === "miniGame" && !(n.attrs?.mini?.items ?? []).some((i) => i?.w?.trim()));
function pickState(r) {
  if (Array.isArray(r)) return { h: r.filter((x) => typeof x === "number"), b: [] };
  if (r && typeof r === "object" && Array.isArray(r.h)) return { h: r.h, b: r.b ?? [] };
  return { h: [], b: [] };
}
function drawnCards(r) {
  const out = [];
  for (const x of pickState(r).h) if (!out.includes(x)) out.push(x);
  return out;
}
function questionIds(content, responses) {
  const out = [];
  const walk = (n) => {
    if (isQuestion(n)) out.push({ id: n.attrs.id, type: n.type === "pq" ? "pq:" + n.attrs.kind : n.type, rows: n.type === "match" ? (n.attrs?.kept?.rows?.at ?? n.attrs?.left ?? []).length || 1 : 1 });
    if (n.type === "randomPick" && responses) {
      for (const i of drawnCards(responses[n.attrs?.id])) if (n.content?.[i]) walk(n.content[i]);
      return;
    }
    n.content?.forEach(walk);
  };
  if (content) walk(content);
  return out;
}
var noEndStop = (s) => s.replace(/[.!?,;:]+$/, "").trim() || s;
function normalise(s) {
  return noEndStop(plainI(s.normalize("NFKC")).replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').replace(/[‐-―]/g, "-").toLowerCase().replace(/\s+/g, " ").trim());
}
function normaliseKeepCase(s) {
  return noEndStop(plainI(s.normalize("NFKC")).replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim());
}
function textOf(r) {
  if (r && typeof r === "object" && !Array.isArray(r) && "fields" in r) return Object.values(r.fields ?? {}).filter((x) => typeof x === "string" && x.trim()).join(" \xB7 ");
  if (r && typeof r === "object" && !Array.isArray(r)) {
    const parts = [];
    const walk = (n) => {
      if (n.text) parts.push(n.text);
      n.content?.forEach((c2) => {
        walk(c2);
        if (c2.type === "paragraph" || c2.type === "listItem") parts.push(" ");
      });
    };
    walk(r);
    return parts.join("").trim();
  }
  return r === void 0 || r === null ? "" : String(r);
}
var reflectAnswered = (r) => {
  const v = r;
  return !!v.ratings && Object.values(v.ratings).some((x) => typeof x === "number" ? x > 0 || x === 0 : Array.isArray(x) ? x.length > 0 : typeof x === "string" && !!x.trim());
};
var isHandedIn = (q) => isMarkedByHand(q) || q.type === "reflect" || q.type === "tt";
var isMarkedByHand = (q) => q.type === "writing" || q.type === "upload" || q.type === "pronunciation";
var isLetters = (r) => !!r && typeof r === "object" && !Array.isArray(r) && Object.keys(r).some((k) => /^\d+,\d+$/.test(k));
var isAnswered = (r) => unheard(r) ? true : !!r && typeof r === "object" && !Array.isArray(r) && "files" in r ? (r.files?.length ?? 0) > 0 : !!r && typeof r === "object" && !Array.isArray(r) && "pick" in r ? Array.isArray(r.pick) ? r.pick.length > 0 : typeof r.pick === "number" : !!r && typeof r === "object" && !Array.isArray(r) && "mini" in r ? hasPlayed(r) : !!r && typeof r === "object" && !Array.isArray(r) && "cal" in r ? calAnswered(r) : isLetters(r) ? Object.values(r).some((x) => String(x ?? "").trim()) : !!r && typeof r === "object" && !Array.isArray(r) && "ratings" in r ? reflectAnswered(r) : !!(r !== void 0 && !(r && typeof r === "object" && !Array.isArray(r) && !textOf(r)) && r !== void 0 && r !== null && r !== "" && !(Array.isArray(r) && (r.length === 0 || r.every((x) => x === -1 || x === null))));
var isGame = (q) => q.type === "miniGame";
var matchWant = (entry, r) => {
  const { map, same } = entry, a = Array.isArray(r) ? r : [];
  return same ? map.map((m, i) => m >= 0 && a[i] >= 0 && same[a[i]] === same[m] ? a[i] : m) : map;
};
function scoreQuestion(entry, r) {
  if (!entry || entry.ungraded) return { got: 0, max: 0 };
  if (entry.kept) return scoreQuestion(shownEntry(entry), shownByEntry(entry, r));
  switch (entry.kind) {
    case "activity":
    case "brief":
      return { got: 0, max: 0 };
    case "gap":
      if (!entry.answers.some((a) => a.trim())) return { got: 0, max: 0 };
      return { got: isAnswered(r) && entry.answers.some((a) => {
        const plain = entry.cs ? normaliseKeepCase : normalise, right = plain(a), said = plain(String(r));
        return right === said || !!entry.around && sameForms(right, said, entry.around);
      }) ? 1 : 0, max: 1 };
    case "mcq":
      if (entry.correct < 0) return { got: 0, max: 0 };
      return { got: isAnswered(r) && Number(r) === entry.correct ? 1 : 0, max: 1 };
    case "multi": {
      const picked = Array.isArray(r) ? r : [];
      if (!entry.correct.length) return { got: 0, max: 0 };
      const right = picked.filter((x) => entry.correct.includes(x)).length;
      const wrong = picked.length - right;
      return { got: Math.max(0, Math.round((right - wrong) / entry.correct.length * 100) / 100), max: 1 };
    }
    case "match": {
      const arr2 = Array.isArray(r) ? r : [];
      return { got: matchWant(entry, r).filter((m, i) => m >= 0 && arr2[i] === m).length, max: entry.map.filter((m) => m >= 0).length };
    }
    case "drop":
      if (!entry.answer.trim()) return { got: 0, max: 0 };
      return { got: isAnswered(r) && normalise(String(r)) === normalise(entry.answer) ? 1 : 0, max: 1 };
    case "order":
      if (!entry.answer.trim()) return { got: 0, max: 0 };
      return { got: isAnswered(r) && normalise(String(r)) === normalise(entry.answer) ? 1 : 0, max: 1 };
    case "writing":
      return { got: 0, max: 0 };
    case "pack":
      return scorePack(entry, r);
    case "calendar":
      return scoreCalendar(entry, r);
    case "clock":
      return scoreClock(entry, r);
  }
}
function toMarkIds(qs, key, responses) {
  return qs.filter((q) => isMarkedByHand(q) && (!key[q.id]?.ungraded || !!key[q.id]?.practise) && isAnswered(responses[q.id])).map((q) => q.id);
}
export {
  isAnswered,
  isGame,
  isHandedIn,
  isMarkedByHand,
  keyForWork,
  keyWithSame,
  questionIds,
  scoreQuestion,
  shownContent,
  standing,
  textOf,
  toMarkIds,
  trainerForms
};
