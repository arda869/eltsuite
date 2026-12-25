import { useMemo } from "react";
import { useFilm } from "./film";
import type { VideoAsset } from "./model";

// What is in a clip, drawn along it: the pictures of a video as they come, one picture again and again, or the
// shape of a sound. from: the second of the file at the clip's left edge. pps 0 shows the first picture only.
export function ClipFilm({ asset, from, speed, pps, width }: { asset?: VideoAsset; from: number; speed: number; pps: number; width: number }) {
  const film = useFilm(asset);
  const wave = useMemo(() => {
    if (!film.peaks || !film.seconds) return "";
    const per = film.peaks.length / film.seconds, n = Math.min(2000, Math.floor(width / 3));
    let d = "";
    for (let i = 0; i < n; i++) {
      const t = pps ? from + ((i * 3) / pps) * speed : (i / n) * film.seconds, v = Math.max(0.05, film.peaks[Math.floor(t * per)] ?? 0) * 46;
      d += `M${i * 3 + 1.5} ${(50 - v).toFixed(1)}V${(50 + v).toFixed(1)}`;
    }
    return d;
  }, [film, from, speed, pps, width]);
  if (wave) return <svg className="clip-wave" width={width} viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={wave} /></svg>;
  if (!film.frames?.length) return null;
  const tile = 48 * (film.ratio || 1.6), n = pps ? Math.min(80, Math.ceil(width / tile)) : 1;
  return (
    <span className="clip-film" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const t = pps ? from + (((i + 0.5) * tile) / pps) * speed : 0;
        const f = film.frames!.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
        return <img key={i} src={f.url} alt="" draggable={false} style={{ width: tile }} />;
      })}
    </span>
  );
}
