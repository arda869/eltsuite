import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { liveCallable } from "../ai/live/run";
import { app, db } from "../lib/firebase";
import { loadManifest, soundUrl } from "../lib/archive";
import type { VideoAsset, VideoProject } from "./model";
const assets = collection(db, "videoAssets");
const PART = 450 * 1024;
export const videoPlanCall = liveCallable<Record<string, unknown>, { status: string; plan?: unknown; message?: string }>("videoStudio", { timeout: 310000 });
export const videoCall = async <T = Record<string, unknown>>(
  data: Record<string, unknown>,
): Promise<T> =>
  (
    await httpsCallable<Record<string, unknown>, T>(
      getFunctions(app, "us-central1"),
      "videoStudio",
      { timeout: 310000 },
    )(data)
  ).data;
export function useVideoLibrary(uid: string, org: string) {
  const [items, setItems] = useState<VideoAsset[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!uid) return;
    const groups = new Map<number, VideoAsset[]>();
    const queries = [
      query(assets, where("owner", "==", uid)),
      query(assets, where("readers", "array-contains", uid)),
      ...(org ? [query(assets, where("org", "==", org))] : []),
    ];
    const off = queries.map((q, i) =>
      onSnapshot(
        q,
        (s) => {
          groups.set(
            i,
            s.docs.map((d) => {
              const a=d.data();
              return {...a,id:d.id,name:typeof a.name==='string'?a.name:'Media',ownerName:typeof a.ownerName==='string'?a.ownerName:'Teacher',description:typeof a.description==='string'?a.description:'',voice:typeof a.voice==='string'?a.voice:'',visualStyle:typeof a.visualStyle==='string'?a.visualStyle:'3d-cartoon',duration:Number.isFinite(a.duration)?a.duration:0,createdAt:Number.isFinite(a.createdAt)?a.createdAt:0} as VideoAsset;
            }),
          );
          setItems(
            [
              ...new Map(
                [...groups.values()]
                  .flat()
                  .filter((a) => a.ready===true && ['video','audio','image','character'].includes(a.kind))
                  .map((a) => [a.id, a]),
              ).values(),
            ].sort((a, b) => b.createdAt - a.createdAt),
          );
          setError("");
        },
        () =>
          setError(
            "We couldn’t open the video library. Your project is still here.",
          ),
      ),
    );
    return () => off.forEach((f) => f());
  }, [uid, org]);
  return { items, error };
}
export async function saveAsset(
  blob: Blob,
  meta: Omit<
    VideoAsset,
    "id" | "parts" | "size" | "type" | "ready" | "createdAt"
  >,
  progress?: (n: number) => void,
) {
  if (!blob.size || blob.size > 100 * 1024 * 1024)
    throw Error("Choose a file up to 100 MB.");
  const ref = doc(assets),
    bytes = new Uint8Array(await blob.arrayBuffer()),
    parts = Math.ceil(bytes.length / PART);
  await setDoc(ref, {
    ...meta,
    parts,
    size: blob.size,
    type: blob.type,
    ready: false,
    createdAt: Date.now(),
  });
  try {
    for (let k = 0; k < parts; k++) {
      const chunk = bytes.subarray(k * PART, (k + 1) * PART);
      let data = "";
      for (let j = 0; j < chunk.length; j += 32768)
        data += String.fromCharCode(...chunk.subarray(j, j + 32768));
      await setDoc(doc(ref, "parts", String(k)), {
        data: btoa(data),
        size: chunk.length,
      });
      progress?.((k + 1) / parts);
    }
    await updateDoc(ref, { ready: true });
    return ref.id;
  } catch (e) {
    const cleanup = writeBatch(db);
    for (let i = 0; i < parts; i++)
      cleanup.delete(doc(ref, "parts", String(i)));
    cleanup.delete(ref);
    await cleanup.commit().catch(() => {});
    throw e;
  }
}
// A finished video is used from where it is saved (media:<class or user space>/<media id>), never copied.
export const mediaAsset = (space: string, mediaId: string) => `media:${space}/${mediaId}`;
export async function assetBlob(id: string) {
  if (id.startsWith("media:")) {
    const at = id.lastIndexOf("/"), space = id.slice(6, at), mediaId = id.slice(at + 1);
    const m = await loadManifest(space, mediaId);
    if (!m || m.kind === "link") throw Error("A file in this video was deleted, so it can’t play here.");
    const picture = (m as { data?: string }).data; // a picture is kept whole
    if (picture) return new Blob([Uint8Array.from(atob(picture.slice(picture.indexOf(",") + 1)), (c) => c.charCodeAt(0))], { type: picture.slice(5, picture.indexOf(";")) });
    const r = await fetch(await soundUrl(space, mediaId, m));
    if (!r.ok) throw Error("We couldn’t open this video. Check your connection and try again.");
    return r.blob();
  }
  const ref = doc(assets, id),
    s = await getDoc(ref);
  if (!s.exists() || !s.data().ready)
    throw Error("We couldn’t find this file. It may have been deleted.");
  const a = s.data() as VideoAsset,
    chunks: Uint8Array[] = [];
  if(!Number.isSafeInteger(a.parts)||a.parts<1||a.parts>228)throw Error('This media file is incomplete.');
  for (let i = 0; i < a.parts; i++) {
    const p = await getDoc(doc(ref, "parts", String(i)));
    if (!p.exists()) throw Error("A part of this file is missing.");
    chunks.push(Uint8Array.from(atob(p.data().data), (c) => c.charCodeAt(0)));
  }
  return new Blob(chunks as BlobPart[], { type: a.type });
}
export async function shareAsset(
  asset: VideoAsset,
  org: string,
  readers: string[],
) {
  await videoCall({ action: "share", assetId: asset.id, org, readers });
}
export const saveProject = (uid: string, id: string, project: VideoProject) =>
  setDoc(doc(db, "users", uid, "videoProjects", id), {
    project,
    updatedAt: Date.now(),
  });
export async function loadProject(
  uid: string,
  id: string,
): Promise<VideoProject | null> {
  return (
    (await getDoc(doc(db, "users", uid, "videoProjects", id))).data()
      ?.project ?? null
  );
}
export async function listProjects(uid: string) {
  return (await getDocs(collection(db, "users", uid, "videoProjects"))).docs
    .map((d) => ({
      id: d.id,
      title: d.data().project?.title || "Video",
      updatedAt: d.data().updatedAt || 0,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export type SavedProject = { id: string; project: VideoProject; updatedAt: number };
// The videos being made, kept up to date (Media Editor's list).
export const watchProjects = (uid: string, then: (list: SavedProject[]) => void) =>
  onSnapshot(
    collection(db, "users", uid, "videoProjects"),
    (s) =>
      then(
        s.docs
          .filter((d) => Array.isArray(d.data().project?.tracks))
          .map((d) => ({ id: d.id, project: d.data().project as VideoProject, updatedAt: Number(d.data().updatedAt) || 0 })),
      ),
    () => then([]),
  );
export const removeProject = (uid: string, id: string) => deleteDoc(doc(db, "users", uid, "videoProjects", id));
export async function removeAsset(asset: VideoAsset) {
  const batch = writeBatch(db);
  for (let i = 0; i < asset.parts; i++)
    batch.delete(doc(db, "videoAssets", asset.id, "parts", String(i)));
  batch.delete(doc(db, "videoAssets", asset.id));
  await batch.commit();
}
export async function mediaInfo(
  file: Blob,
): Promise<{ duration: number; kind: "video" | "audio" | "image" }> {
  const kind = file.type.startsWith("video/")
    ? "video"
    : file.type.startsWith("audio/")
      ? "audio"
      : file.type.startsWith("image/")
        ? "image"
        : null;
  if (!kind) throw Error("Choose a video, sound or picture file.");
  if (kind === "image") return { duration: 5, kind };
  const url = URL.createObjectURL(file),
    el = document.createElement(kind);
  try {
    return await new Promise((resolve, reject) => {
      let finished = false;
      const fail = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        reject(
          Error("We couldn’t open this file. Try MP4, WebM, MP3 or WAV."),
        );
      };
      const finish = () => {
        if (finished || !Number.isFinite(el.duration) || el.duration <= 0)
          return;
        finished = true;
        clearTimeout(timer);
        el.duration <= 3600
          ? resolve({ duration: el.duration, kind })
          : reject(Error("Choose a file up to one hour long."));
      };
      const timer = setTimeout(fail, 15000);
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration)) finish();
        else {
          el.ontimeupdate = finish;
          el.ondurationchange = finish;
          try {
            el.currentTime = 1e10;
          } catch {
            fail();
          }
        }
      };
      el.onerror = fail;
      el.src = url;
    });
  } finally {
    el.onloadedmetadata = null;
    el.ondurationchange = null;
    el.ontimeupdate = null;
    el.onerror = null;
    el.removeAttribute("src");
    el.load();
    URL.revokeObjectURL(url);
  }
}

// ------------------------------------------------------------------ MP4 on our servers
// The WebM goes up as a file that never shows in anyone's library (it is never marked ready); our function
// makes the MP4 beside it; the MP4 comes back and both are deleted. The server clears any that were left.
export async function toMp4(webm: Blob, seconds: number, uid: string, progress: (p: number, what: "up" | "convert" | "down") => void): Promise<Blob> {
  const from = doc(assets), parts = Math.ceil(webm.size / PART);
  const drop = async (id: string, n: number) => {
    for (let i = 0; i < n; i += 400) {
      const b = writeBatch(db);
      for (let k = i; k < Math.min(n, i + 400); k++) b.delete(doc(assets, id, "parts", String(k)));
      await b.commit();
    }
    await deleteDoc(doc(assets, id));
  };
  let made: { id: string; parts: number } | null = null;
  try {
    await setDoc(from, { owner: uid, ownerName: "", name: "To convert", kind: "video", duration: seconds, description: "", voice: "", org: "", readers: [], parts, size: webm.size, type: "video/webm", ready: false, temp: true, createdAt: Date.now() });
    const bytes = new Uint8Array(await webm.arrayBuffer());
    for (let k = 0; k < parts; k++) {
      const chunk = bytes.subarray(k * PART, (k + 1) * PART);
      let data = "";
      for (let j = 0; j < chunk.length; j += 32768) data += String.fromCharCode(...chunk.subarray(j, j + 32768));
      await setDoc(doc(from, "parts", String(k)), { data: btoa(data), size: chunk.length });
      progress((k + 1) / parts, "up");
    }
    progress(0, "convert");
    const { data } = await httpsCallable<{ assetId: string; requestId: string }, { assetId: string; parts: number }>(getFunctions(app, "us-central1"), "convertVideo", { timeout: 1_860_000 })({ assetId: from.id, requestId: from.id });
    made = { id: data.assetId, parts: data.parts };
    const out: BlobPart[] = [];
    for (let i = 0; i < data.parts; i++) {
      const p = await getDoc(doc(assets, data.assetId, "parts", String(i)));
      if (!p.exists()) throw Error("missing part");
      out.push(Uint8Array.from(atob(p.data().data), (c) => c.charCodeAt(0)));
      progress((i + 1) / data.parts, "down");
    }
    return new Blob(out, { type: "video/mp4" });
  } finally {
    void drop(from.id, parts).catch(() => {});
    if (made) void drop(made.id, made.parts).catch(() => {});
  }
}
