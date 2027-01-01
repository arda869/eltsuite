// Generated from src/lib/repeat.ts. Run node scripts/sync-repeat.mjs.
// src/lib/tz.ts
var fmts = /* @__PURE__ */ new Map();
var fmt = (tz) => {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    fmts.set(tz, f);
  }
  return f;
};
function wallOf(t, tz) {
  const p = {};
  for (const x of fmt(tz).formatToParts(new Date(t))) if (x.type !== "literal") p[x.type] = Number(x.value);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour % 24, mi: p.minute };
}
var offsetAt = (t, tz) => {
  const w = wallOf(t, tz);
  return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi) - Math.floor(t / 6e4) * 6e4;
};
function fromWall(w, tz) {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  const o1 = offsetAt(guess - offsetAt(guess, tz), tz);
  const t = guess - o1;
  const o2 = offsetAt(t, tz);
  return o2 === o1 ? t : guess - Math.min(o1, o2);
}

// src/lib/repeat.ts
var MAX_TIMES = 730;
var DAY = 864e5;
var NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var NTH = ["first", "second", "third", "fourth", "fifth"];
function repeatOf(s) {
  if (s.repeat) return s.repeat;
  const n = Math.max(1, s.weeks ?? 1);
  return n > 1 ? { freq: "week", every: 1, end: "count", count: n } : null;
}
var isSeries = (s) => !!repeatOf(s);
var dayNo = (x) => Math.floor(Date.UTC(x.y, x.mo - 1, x.d) / DAY);
var fromNo = (n) => {
  const t = new Date(n * DAY);
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
var weekday = (x) => new Date(Date.UTC(x.y, x.mo - 1, x.d)).getUTCDay();
var daysIn = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
var keyOf = (x) => x.y * 1e4 + x.mo * 100 + x.d;
var untilKey = (s) => Number(s.replace(/-/g, "")) || 0;
function nthDay(y, mo, wd, n) {
  const dim = daysIn(y, mo);
  if (n < 0) {
    const last = weekday({ y, mo, d: dim });
    return dim - (last - wd + 7) % 7;
  }
  const first = weekday({ y, mo, d: 1 });
  const d = 1 + (wd - first + 7) % 7 + (n - 1) * 7;
  return d <= dim ? d : 0;
}
var nthOf = (x) => ({ n: Math.ceil(x.d / 7), last: x.d + 7 > daysIn(x.y, x.mo) });
function eachTime(s, tz, f, from = -Infinity) {
  const r = repeatOf(s);
  if (!r) return void f(0, s.start);
  const w = wallOf(s.start, tz);
  const d0 = { y: w.y, mo: w.mo, d: w.d };
  const n0 = dayNo(d0);
  const wd0 = weekday(d0);
  const every = Math.max(1, Math.floor(r.every) || 1);
  const limit = r.end === "count" ? Math.max(1, Math.min(MAX_TIMES, r.count ?? 1)) : MAX_TIMES;
  const until = r.end === "until" && r.until ? untilKey(r.until) : Infinity;
  let i = 0;
  const early = Math.floor(from / DAY) - 2;
  const emit = (x) => {
    if (keyOf(x) > until) return false;
    if (dayNo(x) < early) return ++i < limit;
    const t = i === 0 && dayNo(x) === n0 ? s.start : fromWall({ ...x, h: w.h, mi: w.mi }, tz);
    if (f(i, t) === false) return false;
    return ++i < limit;
  };
  const STEPS = MAX_TIMES * 8;
  if (r.freq === "day") {
    for (let k = 0, n = n0; k < STEPS; k++, n += r.weekdays ? 1 : every) {
      const x = fromNo(n);
      if (r.weekdays && (weekday(x) === 0 || weekday(x) === 6)) continue;
      if (!emit(x)) return;
    }
  } else if (r.freq === "week") {
    const days = (r.days?.length ? [...new Set(r.days)] : [wd0]).filter((x) => x >= 0 && x <= 6).sort((a, b) => a - b);
    const sunday = n0 - wd0;
    for (let k = 0; k < STEPS; k++)
      for (const wd of days) {
        const n = sunday + k * 7 * every + wd;
        if (n < n0) continue;
        if (!emit(fromNo(n))) return;
      }
  } else {
    const step = r.freq === "year" ? 12 * every : every;
    const { n: nth } = nthOf(d0);
    for (let k = 0; k < STEPS; k++) {
      const m = d0.mo - 1 + k * step;
      const y = d0.y + Math.floor(m / 12);
      const mo = m % 12 + 1;
      const d = r.by === "nth" ? nthDay(y, mo, wd0, nth) : r.by === "last" ? nthDay(y, mo, wd0, -1) : d0.d <= daysIn(y, mo) ? d0.d : 0;
      if (!d) continue;
      const x = { y, mo, d };
      if (dayNo(x) < n0) continue;
      if (!emit(x)) return;
    }
  }
}
function timeAt(s, tz, i) {
  let out = null;
  eachTime(s, tz, (k, t) => k === i ? (out = t, false) : k < i);
  return out;
}
function lastStart(s, tz) {
  const r = repeatOf(s);
  if (r?.end === "never") return null;
  let last = s.start;
  eachTime(s, tz, (_i, t) => void (last = t));
  return last;
}
function asItHappens(s, tz) {
  if (!s.off?.length) return s;
  const { until: _u, ...r } = repeatOf(s) ?? { freq: "week", every: 1, end: "count" };
  let last = -1, all = -1;
  eachTime(s, tz, (i) => {
    all = i;
    if (!s.skip?.includes(i)) last = i;
  });
  return last < 0 ? null : last === all ? s : { ...s, repeat: { ...r, end: "count", count: last + 1 }, skip: (s.skip ?? []).filter((i) => i <= last) };
}
function repeatText(s, tz, withEnd = true) {
  const r = repeatOf(s);
  if (!r) return "Once";
  const w = wallOf(s.start, tz);
  const d0 = { y: w.y, mo: w.mo, d: w.d };
  const wd0 = weekday(d0);
  const n = Math.max(1, r.every || 1);
  const unit = { day: "day", week: "week", month: "month", year: "year" }[r.freq];
  const head = n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
  const and = (xs) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
  let what = head;
  if (r.freq === "day" && r.weekdays) what = "Every weekday";
  else if (r.freq === "week") {
    const days = r.days?.length ? [...r.days].sort((a, b) => a - b) : [wd0];
    what = `${head} on ${days.length === 5 && days.join() === "1,2,3,4,5" ? "weekdays" : and(days.map((x) => NAMES[x]))}`;
  } else if (r.freq === "month" || r.freq === "year") {
    const inMonth = r.freq === "year" ? ` of ${MONTHS[d0.mo - 1]}` : "";
    if (r.by === "nth") what = `${head} on the ${NTH[nthOf(d0).n - 1]} ${NAMES[wd0]}${inMonth}`;
    else if (r.by === "last") what = `${head} on the last ${NAMES[wd0]}${inMonth}`;
    else what = r.freq === "year" ? `${head} on ${d0.d} ${MONTHS[d0.mo - 1]}` : `${head} on day ${d0.d}`;
  }
  if (!withEnd) return what;
  if (r.end === "count") return `${what}, ${r.count ?? 1} ${(r.count ?? 1) === 1 ? "time" : "times"}`;
  if (r.end === "until" && r.until) {
    const [y, m, d] = r.until.split("-").map(Number);
    return `${what}, until ${d} ${MONTHS[(m || 1) - 1]}${y !== w.y ? " " + y : ""}`;
  }
  return what;
}
var BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
function rrule(s, tz) {
  const r = repeatOf(s);
  if (!r) return "";
  const w = wallOf(s.start, tz);
  const d0 = { y: w.y, mo: w.mo, d: w.d };
  const wd0 = weekday(d0);
  const parts = [];
  if (r.freq === "day" && r.weekdays) parts.push("FREQ=WEEKLY", "BYDAY=MO,TU,WE,TH,FR");
  else {
    parts.push("FREQ=" + { day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" }[r.freq]);
    if ((r.every || 1) > 1) parts.push("INTERVAL=" + r.every);
    if (r.freq === "week") parts.push("BYDAY=" + (r.days?.length ? [...r.days].sort((a, b) => a - b) : [wd0]).map((x) => BYDAY[x]).join(","), "WKST=SU");
    if (r.freq === "month" || r.freq === "year") {
      if (r.freq === "year") parts.push("BYMONTH=" + d0.mo);
      if (r.by === "nth") parts.push(`BYDAY=${nthOf(d0).n}${BYDAY[wd0]}`);
      else if (r.by === "last") parts.push(`BYDAY=-1${BYDAY[wd0]}`);
      else parts.push("BYMONTHDAY=" + d0.d);
    }
  }
  if (r.end === "count") parts.push("COUNT=" + Math.max(1, r.count ?? 1));
  else if (r.end === "until" && r.until) {
    const [y, m, d] = r.until.split("-").map(Number);
    const t = fromWall({ y, mo: m, d, h: 23, mi: 59 }, tz);
    parts.push("UNTIL=" + new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""));
  }
  return "RRULE:" + parts.join(";");
}
export {
  asItHappens,
  eachTime,
  isSeries,
  lastStart,
  repeatText,
  rrule,
  timeAt
};
