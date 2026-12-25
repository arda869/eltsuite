import { useEffect, useState } from "react";
import { decodeSound, toMono } from "../lib/sound";
import { assetBlob } from "./library";

// What a clip shows on the timeline: small pictures from along a video, a picture itself, or the shape of a sound.
// Each file is read once for as long as the page is open.
export type Film = { frames?: { t: number; url: string }[]; ratio?: number; peaks?: number[]; seconds?: number };
const kept = new Map<string, Promise<Film>>();
const H = 72, MOST = 10;

const drawn = (from: CanvasImageSource, w: number, h: number) => {
  const c = document.createElement("canvas");
  c.height = H;
  c.width = Math.max(1, Math.round((w / Math.max(1, h)) * H));
  c.getContext("2d")!.drawImage(from, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
};
async function ofVideo(blob: Blob, seconds: number): Promise<Film> {
  const v = document.createElement("video"), url = URL.createObjectURL(blob);
  const once = (what: string) => new Promise<void>((ok, no) => { v.addEventListener(what, () => ok(), { once: true }); v.addEventListener("error", () => no(Error("unreadable")), { once: true }); });
  try {
    v.muted = true;
    v.preload = "auto";
    const open = once("loadeddata");
    v.src = url;
    await open;
    const n = Math.max(1, Math.min(MOST, Math.ceil(seconds / 1.5))), frames: Film["frames"] = [];
    for (let i = 0; i < n; i++) {
      const t = (seconds * (i + 0.5)) / n, there = once("seeked");
      v.currentTime = t;
      await there;
      frames.push({ t, url: drawn(v, v.videoWidth, v.videoHeight) });
    }
    return { frames, ratio: v.videoWidth / Math.max(1, v.videoHeight) };
  } finally { URL.revokeObjectURL(url); }
}
async function ofPicture(blob: Blob): Promise<Film> {
  const b = await createImageBitmap(blob);
  return { frames: [{ t: 0, url: drawn(b, b.width, b.height) }], ratio: b.width / Math.max(1, b.height) };
}
async function ofSound(blob: Blob): Promise<Film> {
  const b = await decodeSound(blob), y = toMono(b), n = Math.min(4000, Math.max(200, Math.round(b.duration * 40))), step = y.length / n;
  const peaks = Array.from({ length: n }, (_, i) => { let m = 0; for (let k = Math.floor(i * step); k < (i + 1) * step; k += 8) m = Math.max(m, Math.abs(y[k] ?? 0)); return m; });
  const top = Math.max(0.2, ...peaks);
  return { peaks: peaks.map((v) => v / top), seconds: b.duration };
}
export function useFilm(asset?: { id: string; kind: string; duration: number }): Film {
  const [film, setFilm] = useState<Film>({});
  const id = asset?.id, kind = asset?.kind, seconds = asset?.duration ?? 0;
  useEffect(() => {
    if (!id || !kind) return;
    let on = true;
    if (!kept.has(id)) kept.set(id, assetBlob(id).then((b) => (kind === "video" ? ofVideo(b, seconds) : kind === "audio" ? ofSound(b) : ofPicture(b))).catch(() => ({})));
    void kept.get(id)!.then((f) => on && setFilm(f));
    return () => void (on = false);
  }, [id, kind, seconds]);
  return film;
}
