// How far you've got with a set, as a ring.
export function Ring({ known: k, learning: l, total, size = 64 }: { known: number; learning: number; total: number; size?: number }) {
  const r = (size - 8) / 2, c = 2 * Math.PI * r, t = Math.max(1, total);
  const kLen = (k / t) * c, lLen = (l / t) * c;
  const pct = Math.round((k / t) * 100);
  return (
    <span className="st-ring" style={{ width: size, height: size }} role="img" aria-label={`${k} of ${total} known`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="st-ring-track" />
        {l > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="st-ring-l" strokeDasharray={`${lLen} ${c}`} strokeDashoffset={-kLen} />}
        {k > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="st-ring-k" strokeDasharray={`${kLen} ${c}`} />}
      </svg>
      <b>{pct}%</b>
    </span>
  );
}
