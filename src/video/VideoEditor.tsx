import { saidOr } from '../lib/saidOr';
import { useSoundTurn } from '../lib/useSoundTurn';
import { withoutPlace } from "../lib/picturePrepare";
import { hintOf, pressed, tipOf, useShortcutPlace, type ShortcutId } from "../lib/shortcuts";
import { FileName } from "../components/FileName";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { StudioDivider, useStudioPanels } from "./StudioPanels";
import { SidePaneLayout, usePanels } from "../components/SidePane";
import { VideoDialog } from "./VideoDialog";
import { WinActions } from "../components/Window";
import { openMenu, type MenuItem } from "../components/ContextMenu";
import { type DocumentMenuItem } from "../components/DocumentMenuBar";
import { showToast } from "../components/Window";
import type { From } from "../lib/openFile";
import { useLeaveGuard } from "../lib/leaveGuard";
import { keyLabel } from "../lib/keys";
import { ask, askText } from "../lib/ask";
import { useAuth } from "../lib/auth";
import { useMyOrg } from "../lib/admin";
import { useColleagues } from "../lib/sharing";
import { appAt, setAppFavicon } from "../components/AppGrid";
import { EditorBar, useMediaPlace } from "../media/EditorBar";
import { fitStretch, keepPlace } from "../lib/timelineEdits";
import { useEditorLeft } from "../media/returnFocus";
import { chooseStretch, ClipBox, HEAD_W, Playhead, Ruler, Stretch, TrackHead, short, Transport, zoomWheel } from "../media/Timeline";
import { EditorNote } from "../media/EditorNote";
import { StretchActions } from "../media/PaneRows";
import { KeptTakes, useKeptTakes, type KeptTake } from "../media/keptTakes";
import { NewMedia, type NewKind } from "../media/NewMedia";
import { askDiscard, askGoBack, askLeave, useUnloadWarning } from "../media/unsavedWork";
import { archiveGet, loadManifest, useArchive, type ArchiveItem } from "../lib/archive";
import { blankProject, clipFor, creditsOf, duration, end, id as newId, length, splitClip, time, track, validProject, type VideoAsset, type VideoClip, type VideoProject, type VideoTrack } from "./model";
import { assetBlob, loadProject, mediaAsset, mediaInfo, saveAsset, saveProject, shareAsset, useVideoLibrary } from "./library";
import { addTake, detachAudio, insertPause, rippleDelete, cutStretch, keepStretch } from "./operations";
import { VideoEngine } from "./engine";
import { AddMedia, type MediaFrom } from "./AddMedia";
import { ClipFilm } from "./ClipFilm";
import { VideoStart } from "./VideoStart";
import { FinishWindow, MakingWindow, makingWords, type Making } from "./FinishWindow";
import { ClipSettings, TrackSettings, VideoSettings } from "./Inspector";
import { nextVersion, type FinishChoices } from "./finish";
import { makeVideo } from "./makeVideo";
import { fileTaken, waitingFile } from "./openHere";
import { PhoneVideo, type VideoDesk } from "./phone/PhoneVideo";
import { pauseInRow, putAt, toRow } from "./phone/row";
import { PhoneSheet, SheetRow } from "../components/phone";
import { stepUp } from "../lib/phoneWay";
import { useStaysAwake } from "../lib/stayAwake";
import { usePhone } from "../lib/useMedia";
import "./video.css";

const RecordTogether = lazy(() => import("../pages/StudioSession").then((m) => ({ default: m.RecordTogether })));

type Props = {
  initialFile?: File;
  classId?: string;
  onSaved?: (s: { mediaId: string; archiveId: string; title: string }) => void;
  onBack?: () => void;
};
const plainName = (n: string) => n.replace(/\.(mp4|m4v|mov|webm|mp3|m4a|wav|ogg|png|jpe?g|webp|gif)$/i, "");
// A new video has one track of each kind. More come from Add.
// Our own words are shown as they are. An error from the browser or the network is said in plain ones.
const told = (e: unknown, instead: string) => {
  const x = e as Error & { code?: unknown }, code = String(x?.code ?? "");
  return x?.constructor === Error || (code.startsWith("functions/") && !code.endsWith("internal")) ? x.message : instead;
};
const newVideo = (): VideoProject => ({ ...blankProject(), tracks: [track("caption", "Captions"), track("video", "Video 1"), track("audio", "Sound 1")] });
const KIND_NAMES = { video: "Video", audio: "Sound", caption: "Caption" } as const;

// One video at a time. Its first Save gives it an address of its own without starting it again; opening
// another video, or going back to the saved one, starts afresh.
export function VideoEditor(props: Props) {
  const { id } = useParams();
  const at = useLocation().key;
  const route = props.onSaved ? "" : id ?? "new";
  const same = useRef<Record<string, string>>({});
  const [again, setAgain] = useState(0);
  const key = same.current[route] ?? (route === "new" ? `new ${at}` : route);
  const becomes = (address: string) => { same.current = { [address]: key }; };
  return <Editor key={`${key} ${again}`} {...props} routeId={route || undefined} becomes={becomes} reopen={() => setAgain((n) => n + 1)} />;
}

function Editor({ initialFile, classId, onSaved, onBack, routeId, becomes, reopen }: Props & { routeId?: string; becomes: (address: string) => void; reopen: () => void }) {
  useEffect(() => {
    const previous = document.title;
    document.title = "Media Editor · ELT Suite";
    setAppFavicon(appAt("/media"));
    return () => {
      document.title = previous;
      setAppFavicon(null);
    };
  }, []);
  const { user, profile } = useAuth(),
    uid = user?.uid || "",
    org = useMyOrg(),
    colleagues = useColleagues(uid);
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: From } | null)?.from;
  const place = useMediaPlace(classId ?? ""), phone = usePhone();
  // A finished video opens the project it was made from (file-<its id>). One with no project opens as one clip.
  const [given] = useState(() => initialFile ?? (routeId === "new" ? waitingFile() : null));
  useEffect(fileTaken, []);
  const fromFile = given ? null : routeId?.startsWith("file-") ? routeId.slice(5) : search.get("archive");
  const [projectId, setProjectId] = useState(() => (fromFile ? `file-${fromFile}` : routeId && routeId !== "new" ? routeId : newId()));
  const [kept, setKept] = useState(false); // there is a saved project to go back to

  const [p, setP] = useState<VideoProject>(newVideo),
    [ready, setReady] = useState(false),
    [dirty, setDirty] = useState(false),
    [saving, setSaving] = useState(false),
    [busy, setBusy] = useState(""),
    [message, setMessage] = useState(""),
    [done, setDone] = useState(""),
    [head, setHead] = useState(0),
    [playing, setPlaying] = useState(false),
    [meter, setMeter] = useState(0),
    [loop, setLoop] = useState(false),
    [selected, pickClip] = useState(""),
    [sel, setSel] = useState<{ a: number; b: number } | null>(null), // the stretch chosen on the ruler
    [selectedTrack, setSelectedTrack] = useState(""),
    [trackOpen, setTrackOpen] = useState(false), // the track's own settings are in the inspector
    [paneTab, setPaneTab] = useState<"video" | "picked">("video"),
    [adding, setAdding] = useState<MediaFrom | "">(""), // the add window, and where it opens
    [begun, setBegun] = useState(() => !!given || (!!routeId && routeId !== "new") || !!fromFile), // until the first clip there is only the start
    [asking, setAsking] = useState(false),
    [together, setTogether] = useState(false),
    [finishing, setFinishing] = useState(false),
    [making, setMaking] = useState<Making | null>(null),
    [away, setAway] = useState(false), // carrying on while the MP4 is made
    [takeAt, setTakeAt] = useState<number | null>(null),
    [sharing, setSharing] = useState<VideoAsset | null>(null),
    [shareOrg, setShareOrg] = useState(false),
    [readers, setReaders] = useState<string[]>([]);
  useShortcutPlace(["media"]);
  const sizes = useStudioPanels(true), panels = usePanels("ll.video", 900);
  const { items: library, error: libraryError } = useVideoLibrary(uid, org?.id || "");
  const archive = useArchive(uid);
  // What is in My Files is used from where it is saved, without a second copy.
  const filed = useMemo<VideoAsset[]>(
    () =>
      (archive ?? [])
        .filter((a) => a.home && !a.link && !a.deletedAt && ["video", "audio", "image"].includes(a.kind))
        .map((a) => ({ id: mediaAsset(a.home!.classId, a.home!.mediaId), owner: "", ownerName: "", name: a.name, kind: a.kind as VideoAsset["kind"], type: "", size: a.size, parts: 1, duration: a.duration ?? 0, description: "", voice: "", org: "", readers: [], createdAt: 0, ready: true, credit: a.credit || a.credits?.join("\n") })),
    [archive],
  );
  const assets = useMemo(() => [...library, ...filed], [library, filed]);
  // Before, finishing also made a copy here: the finished video itself stands for the two.
  const names = new Set(filed.filter((a) => a.kind === "video").map((a) => a.name));
  const media = library.filter((a) => a.kind !== "character" && a.description !== "Freeze frame" && !(a.description === "Edited video" && a.owner === uid && names.has(a.name)));
  // The finished video this project already made.
  const before = (archive ?? []).find((a) => !a.deletedAt && !!a.home && (a.videoProject === projectId || `file-${a.id}` === projectId)) ?? null;

  const sourceInput = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    scroller = useRef<HTMLDivElement>(null),
    engine = useRef<VideoEngine>(),
    past = useRef<VideoProject[]>([]),
    future = useRef<VideoProject[]>([]),
    group = useRef({ name: "", at: 0 }),
    projectRef = useRef(p),
    dirtyRef = useRef(dirty),
    readyRef = useRef(ready),
    clipboard = useRef<{ clip: VideoClip; kind: VideoTrack["kind"] } | null>(null),
    alive = useRef(true);
  projectRef.current = p;
  dirtyRef.current = dirty;
  readyRef.current = ready;
  const recording = takeAt !== null; // a voice-over: the video plays, and nothing else changes until it stops
  const locked = !!busy || making?.stage === "record" || recording;
  const long = duration(p);
  useEffect(() => { if (long) setBegun(true); }, [long]);
  const say = (s: string) => { setDone(""); setMessage(s); };
  const ownerName = profile?.displayName || "Teacher";
  const fileMeta = { owner: uid, ownerName, description: "", voice: "", org: "", readers: [] as string[] };
  useEditorLeft();
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  // ---- Opening
  const oneClip = (name: string, asset: VideoAsset) =>
    setP((cur) => ({ ...cur, title: name, tracks: cur.tracks.map((t) => (t.id === cur.tracks.find((x) => x.kind === "video")?.id ? { ...t, clips: [clipFor(asset, 0)] } : t)) }));
  useEffect(() => {
    if (!uid) return;
    let gone = false;
    void (async () => {
      try {
        const saved = !given && routeId && (routeId !== "new" || fromFile) ? await loadProject(uid, projectId) : null;
        if (gone) return;
        if (saved) {
          if (!validProject(saved)) return say("We couldn’t open this video. Go back to Media Editor and choose another one.");
          setP(saved);
          setKept(true);
        } else if (fromFile) {
          setBusy("Opening your video…");
          const item = await archiveGet(uid, fromFile).catch(() => null);
          // Not in this teacher's files: a lesson says where the video is.
          const space = item?.home?.classId ?? search.get("class"), mediaId = item?.home?.mediaId ?? search.get("media");
          if (item?.link || (item && item.kind !== "video") || !space || !mediaId) throw Error("This video can’t be opened here. Upload the original video file to edit it.");
          const m = await loadManifest(space, mediaId);
          if (!m || m.kind === "link") throw Error("This video isn’t available any more.");
          const made = item?.videoProject ?? m.videoProject;
          if (made && (await loadProject(uid, made).catch(() => null))) {
            if (!gone) navigate(`/media/video/${made}`, { replace: true, state: from ? { from } : undefined });
            return;
          }
          const id = mediaAsset(space, mediaId), name = item?.name || m.title || "Video";
          const long = item?.duration || m.duration || (await mediaInfo(await assetBlob(id))).duration;
          if (gone) return;
          oneClip(name, { id, duration: long } as VideoAsset);
          say("We couldn’t find this video’s project, so it opens as one clip.");
        } else if (!given && routeId && routeId !== "new") return say("We couldn’t find this video. It may have been deleted. Go back to Media Editor and choose another one.");
        if (gone) return;
        setBusy("");
        setReady(true);
      } catch (e) {
        if (gone) return;
        setBusy("");
        say(told(e, "We couldn’t open this video. Check your connection and try again."));
        setReady(true);
      }
    })();
    return () => void (gone = true);
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready || !begun || !canvas.current) return;
    const e = new VideoEngine(canvas.current, projectRef.current, assetBlob, setHead, () => setPlaying(false), say);
    engine.current = e;
    return () => {
      // A video being made goes on: it is put together from the file it already has.
      e.dispose();
      engine.current = undefined;
    };
  }, [ready, begun, phone]);
  useEffect(() => engine.current?.update(p), [p]);
  useEffect(() => {
    if (!playing) return setMeter(0);
    const t = window.setInterval(() => setMeter(engine.current?.level() ?? 0), 80);
    return () => window.clearInterval(t);
  }, [playing]);

  // ---- Changing it
  const remember = (was: VideoProject) => {
    past.current = [...past.current, was].slice(-60);
    future.current = [];
  };
  // together: a run of small changes to one thing (typing, a slider) is one step to undo.
  const edit = (next: VideoProject, together = ""): boolean => {
    if (making?.stage === "record" || recording) return false;
    engine.current?.pause();
    if (!validProject(next)) return say("A video can be up to one hour, with up to 30 tracks. Check the clip’s times."), false;
    const now = Date.now();
    if (!together || group.current.name !== together || now - group.current.at > 1200) remember(projectRef.current);
    group.current = { name: together, at: now };
    setP(next);
    setDirty(true);
    return true;
  };
  const step = (a: typeof past, b: typeof past) => {
    const to = a.current.pop();
    if (!to) return;
    b.current.push(p);
    group.current.name = "";
    engine.current?.pause();
    setP(to);
    setDirty(true);
  };
  const undo = () => step(past, future), redo = () => step(future, past);
  const picked = p.tracks.flatMap((t) => t.clips).find((c) => c.id === selected),
    pickedTrack = p.tracks.find((t) => t.clips.some((c) => c.id === selected)),
    pickedAsset = assets.find((a) => a.id === picked?.asset);
  // One thing at a time: a clip or a track takes the place of the chosen stretch.
  const setSelected = (id: string) => { pickClip(id); setSel(null); };
  const chooseTrack = (id: string, open = false) => { setSelectedTrack(id); setTrackOpen(open); };
  const setTracks = (f: (t: VideoTrack) => VideoTrack, together = "") => edit({ ...p, tracks: p.tracks.map(f) }, together);
  const setTrack = (id: string, patch: Partial<VideoTrack>, together = "") => setTracks((t) => (t.id === id ? { ...t, ...patch } : t), together);
  const addClip = (trackId: string, c: VideoClip) => {
    setTracks((t) => (t.id === trackId ? { ...t, clips: [...t.clips, c] } : t));
    setSelected(c.id);
    chooseTrack(trackId);
  };
  const setClip = (patch: Partial<VideoClip>, together = "") => {
    if (patch.out !== undefined && pickedAsset && ["video", "audio"].includes(pickedAsset.kind) && pickedAsset.duration && patch.out > pickedAsset.duration + 0.01)
      return say("The clip can’t be longer than its file.");
    setTracks((t) => ({ ...t, clips: t.clips.map((c) => (c.id === selected ? { ...c, ...patch } : c)) }), together);
  };
  const trackFor = (kind: VideoTrack["kind"]) => p.tracks.find((t) => t.id === selectedTrack && t.kind === kind) || p.tracks.find((t) => t.kind === kind);
  // One after another, after what is on the track already.
  const addAssets = (list: VideoAsset[]) => {
    if (phone) return addToRow(list);
    let next = projectRef.current;
    const added: { clip: VideoClip; track: string }[] = [];
    for (const a of list) {
      const kind = a.kind === "audio" ? "audio" : "video";
      if (!next.tracks.some((t) => t.kind === kind)) next = { ...next, tracks: [...next.tracks, track(kind, `${KIND_NAMES[kind]} 1`)] };
      const to = next.tracks.find((t) => t.id === selectedTrack && t.kind === kind) ?? next.tracks.find((t) => t.kind === kind)!;
      const c = clipFor(a, Math.max(0, ...to.clips.map(end)));
      added.push({ clip: c, track: to.id });
      next = { ...next, tracks: next.tracks.map((t) => (t.id === to.id ? { ...t, clips: [...t.clips, c] } : t)) };
    }
    const last = added[added.length - 1];
    if (!last) return;
    edit(next);
    setSelected(last.clip.id);
    chooseTrack(last.track);
  };
  // On a phone pictures and videos go at the end of the row, and a sound starts where the line is.
  const addToRow = (list: VideoAsset[]) => {
    const sounds = list.filter((a) => a.kind === "audio"), seen = list.filter((a) => a.kind !== "audio"), was = projectRef.current, long = duration(was), at = Math.min(head, long);
    let next = toRow(was, seen.map((a) => clipFor(a, 0)));
    for (const a of sounds) next = putAt(next, "audio", clipFor(a, at));
    if (!list.length) return;
    if (!long && was.title === blankProject().title) next = { ...next, title: plainName(list[0].name).slice(0, 160) || was.title };
    if (!edit(next)) return;
    say(sounds.length ? `“${plainName(sounds[0].name)}” starts at ${time(at)}.` : list.length > 1 ? `${list.length} clips are in the video.` : `“${plainName(list[0].name)}” is in the video.`);
    if (seen.length && long) window.setTimeout(() => engine.current?.seek(long + 0.01), 60);
  };
  // From My Files. An older recording doesn’t know how long it is until it is opened.
  const addItems = async (items: ArchiveItem[]) => {
    setBusy("Adding…");
    try {
      const list: VideoAsset[] = [];
      for (const i of items) {
        const a = filed.find((x) => x.id === (i.home ? mediaAsset(i.home.classId, i.home.mediaId) : ""));
        if (!a) throw Error(`“${i.name}” is a link, so you can’t add it to a video.`);
        list.push(a.duration ? a : { ...a, duration: (await mediaInfo(await assetBlob(a.id))).duration });
      }
      if (!alive.current) return;
      addAssets(list);
      setAdding("");
    } catch (e) {
      say(told(e, "We couldn’t add the file. Check your connection and try again. Your video is still here."));
    } finally {
      setBusy("");
    }
  };
  // to: "video" opens the file as this video; "take" puts a voice-over on the timeline, where it was recorded.
  // True once everything is in.
  const upload = async (files: File[], to?: "video" | "take", at = 0): Promise<boolean> => {
    engine.current?.pause();
    setBusy("Uploading…");
    say("");
    try {
      const list: VideoAsset[] = [];
      for (const given of files) {
        const f = await withoutPlace(given, 2560);
        const info = await mediaInfo(f);
        const id = await saveAsset(f, { ...fileMeta, name: f.name, kind: info.kind, duration: info.duration }, (n) => setBusy(`Uploading ${f.name} · ${Math.round(n * 100)}%`));
        if (!alive.current) return false;
        const asset = { id, name: f.name, kind: info.kind, duration: info.duration } as VideoAsset;
        if (to === "video") {
          oneClip(plainName(f.name), asset);
          setDirty(true);
          return true;
        }
        const take = clipFor(asset, at), taken = to === "take" && addTake(projectRef.current, take);
        if (taken && validProject(taken)) {
          edit(taken);
          setSelected(take.id);
          chooseTrack(taken.tracks.find((t) => t.clips.includes(take))!.id);
          if (phone) say("Your voice is in the video.");
          requestAnimationFrame(() => scroller.current?.querySelector(".sx-clip.picked")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
        } else list.push(asset);
      }
      addAssets(list);
      setAdding("");
      return true;
    } catch (e) {
      say(to === "take" ? phone ? "We couldn’t add your voice. It’s saved on this phone." : "We couldn’t add your voice-over. We’ve kept it in this browser." : told(e, "We couldn’t add the file. Check your connection and try again. Your video is still here."));
      return false;
    } finally {
      setBusy("");
    }
  };
  // A voice-over, from the moment it stops until it is on the timeline: kept in this browser first, and added from
  // there. A video that was never saved has no place of its own yet, so its voice-overs wait under “new”.
  const voicePlace = (saved: boolean) => `video:${saved || (routeId && routeId !== "new") ? projectId : "new"}`;
  const voices = useKeptTakes(uid || undefined, voicePlace(kept));
  const [addingTake, setAddingTake] = useState("");
  const addVoice = async (t: KeptTake) => {
    setAddingTake(t.id);
    if (await upload([new File([t.blob], t.name, { type: t.blob.type })], "take", t.from ?? 0)) await voices.drop(t);
    if (alive.current) setAddingTake("");
  };
  const began = useRef(false);
  useEffect(() => {
    if (!ready || !given || began.current) return;
    began.current = true;
    void upload([given], "video");
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = () => {
    if (!picked) return;
    setTracks((t) => ({ ...t, clips: t.clips.filter((c) => c.id !== selected) }));
    setSelected("");
  };
  const ripple = () => {
    if (!picked) return;
    edit(rippleDelete(p, selected));
    setSelected("");
  };
  // The stretch, cut out of every track, or the only thing kept.
  const cutPart = () => {
    if (!sel || locked) return;
    edit(cutStretch(p, sel.a, sel.b));
    engine.current?.seek(sel.a);
    say(`Cut ${short(sel.a)} – ${short(sel.b)} from every track. Press ${keyLabel("Mod+Z")} to undo the cut.`);
    setSel(null);
  };
  const keepPart = () => {
    if (!sel || locked) return;
    edit(keepStretch(p, sel.a, sel.b));
    engine.current?.seek(0);
    setSel(null);
  };
  const canSplitAt = (at: number) => !!picked && at > picked.at + 0.02 && at < end(picked) - 0.02, canSplit = canSplitAt(head);
  const split = (at = head) => canSplitAt(at) && setTracks((t) => ({ ...t, clips: t.clips.flatMap((c) => (c.id === selected ? splitClip(c, at) : [c])) }));
  const detach = () => edit(detachAudio(p, selected));
  const duplicate = () => picked && pickedTrack && addClip(pickedTrack.id, { ...picked, id: newId(), at: end(picked) });
  const copy = () => { if (picked && pickedTrack) clipboard.current = { clip: structuredClone(picked), kind: pickedTrack.kind }; };
  const cut = () => { copy(); remove(); };
  const paste = () => {
    const c = clipboard.current, target = c && trackFor(c.kind);
    if (c && target) addClip(target.id, { ...c.clip, id: newId(), at: head });
  };
  const canDetach = pickedTrack?.kind === "video" && !!picked?.asset && pickedAsset?.kind === "video";
  // New words are selected in the pane, so typing replaces them and works none of the editor's keys.
  const root = useRef<HTMLDivElement>(null);
  const typeWords = () => {
    if (!panels.right) panels.toggleRight();
    window.setTimeout(() => {
      const box = root.current?.querySelector<HTMLTextAreaElement>(".sx-pane textarea");
      box?.focus();
      box?.select();
    }, 30);
  };
  const addCaption = () => {
    const target = trackFor("caption");
    if (target) {
      addClip(target.id, { ...clipFor({ id: "", duration: 4 } as VideoAsset, head), text: "Your caption", y: 0.85 });
      typeWords();
    }
    else say("There’s no caption track. Choose Add, then Caption track.");
  };
  const addTrack = (kind: VideoTrack["kind"]) => edit({ ...p, tracks: [...p.tracks, track(kind, `${KIND_NAMES[kind]} ${p.tracks.filter((t) => t.kind === kind).length + 1}`)] });
  const moveTrack = (id: string, by: -1 | 1) => {
    const tracks = [...p.tracks], i = tracks.findIndex((t) => t.id === id);
    if (!tracks[i + by]) return;
    [tracks[i], tracks[i + by]] = [tracks[i + by], tracks[i]];
    edit({ ...p, tracks });
  };
  const rename = async (t: VideoTrack) => {
    const name = (await askText("Track name", t.name, { ok: "Rename" }))?.trim();
    if (name) edit({ ...projectRef.current, tracks: projectRef.current.tracks.map((x) => (x.id === t.id ? { ...x, name: name.slice(0, 80) } : x)) });
  };

  // ---- The timeline
  const [vw, setVw] = useState(800), [scroll, setScroll] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null); // pixels a second; null shows it all
  const [held, setHeld] = useState<number | null>(null); // while a clip is dragged, the scale stays put
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const o = new ResizeObserver(() => setVw(Math.max(100, el.clientWidth - HEAD_W)));
    o.observe(el);
    return () => o.disconnect();
  }, [begun]);
  const fit = vw / Math.max(20, long * 1.08), pps = held ?? (zoom === null ? fit : Math.max(fit, zoom));
  const view = (next: number, to: number) => {
    const el = scroller.current;
    setZoom(next <= fit * 1.01 ? null : next);
    requestAnimationFrame(() => el && (el.scrollLeft = to));
  };
  // Around the pointer (at), or keeping the playhead where it is, as in the Recording editor.
  const zoomTo = (by: number, at?: number) => {
    const next = Math.max(fit, Math.min(160, pps * by));
    view(next, at === undefined ? keepPlace({ head, scroll, width: vw, pps, next }) : Math.max(0, ((at - HEAD_W + scroll) / pps) * next - (at - HEAD_W)));
  };
  const stretch = sel ?? (picked ? { a: picked.at, b: end(picked) } : null);
  const zoomFit = () => {
    if (!stretch) return;
    const f = fitStretch(stretch.a, stretch.b, vw, { min: fit, max: 160 });
    view(f.pps, f.scroll);
  };
  const wheel = (e: WheelEvent) => {
    const by = zoomWheel(e);
    if (!by) return;
    e.preventDefault();
    zoomTo(by, e.clientX - scroller.current!.getBoundingClientRect().left);
  };
  // While it plays, the timeline follows.
  useEffect(() => {
    const el = scroller.current;
    if (playing && el && (head * pps < el.scrollLeft || head * pps > el.scrollLeft + vw - 24)) el.scrollLeft = Math.max(0, head * pps - 24);
  }, [head]); // eslint-disable-line react-hooks/exhaustive-deps
  const width = Math.max(vw, (long + (zoom === null ? 0 : 10)) * pps);
  const seek = (t: number) => {
    if (making?.stage === "record" || recording) return;
    engine.current?.seek(t);
    if (playing) void engine.current?.play(Math.max(0, Math.min(long, t)));
  };
  // The picture follows the pointer. A drag chooses a stretch, as in a recording.
  const scrub = (e: ReactPointerEvent) => {
    if (e.button !== 0 || recording) return;
    const at = (x: number) => (x - scroller.current!.getBoundingClientRect().left - HEAD_W + scroller.current!.scrollLeft) / pps;
    if (e.clientX < scroller.current!.getBoundingClientRect().left + HEAD_W) return;
    engine.current?.pause();
    engine.current?.seek(at(e.clientX));
    chooseStretch(e, at, {
      onStretch: (a, b, to) => {
        engine.current?.seek(to);
        a = Math.max(0, a), b = Math.min(long, b);
        if (b - a < 0.05) return setSel(null);
        pickClip("");
        setTrackOpen(false);
        setSel({ a, b });
      },
      onEnd: (t) => engine.current?.seek(t),
      onClick: () => setSel(null),
    });
  };
  useEffect(() => {
    if (engine.current) engine.current.range = !loop || recording ? null : stretch ?? { a: 0, b: long };
  });
  useSoundTurn(playing, () => { engine.current?.pause(); setPlaying(false); });
  const play = () => {
    if (playing) {
      engine.current?.pause();
      setPlaying(false);
      return;
    }
    if (!ready || !long) return;
    const part = engine.current?.range;
    const at = part && (head < part.a || head >= part.b - 0.05) ? part.a : head >= long - 0.01 ? 0 : head;
    setPlaying(true);
    void engine.current?.play(at).catch((e) => {
      setPlaying(false);
      say(saidOr(e));
    });
  };
  const playFrom = (at: number, until?: number) => {
    engine.current?.pause();
    engine.current?.seek(at);
    setPlaying(true);
    void engine.current?.play(at, false, loop ? undefined : until).catch((e) => {
      setPlaying(false);
      say(saidOr(e));
    });
  };
  // Right-click on a clip: it is chosen first, so the rows run the same work as the keys and the panel do for it.
  const now = useRef({ duplicate, cut, copy, remove, ripple, split, detach });
  now.current = { duplicate, cut, copy, remove, ripple, split, detach };
  const clipMenu = (c: VideoClip, t: VideoTrack) => (e: ReactMouseEvent) => {
    const at = Math.max(0, (e.clientX - scroller.current!.getBoundingClientRect().left - HEAD_W + scroller.current!.scrollLeft) / pps);
    const inside = at > c.at + 0.02 && at < end(c) - 0.02;
    setSelected(c.id);
    chooseTrack(t.id);
    openMenu(e, [
      { label: "Play from here", icon: "present", disabled: !ready || recording, onClick: () => playFrom(at) },
      "sep",
      { label: "Split here", icon: "videoSplit", hint: hintOf("split"), disabled: locked || !inside, onClick: () => { seek(at); now.current.split(at); } },
      { label: "Duplicate", icon: "duplicate", hint: hintOf("duplicate"), disabled: locked, onClick: () => now.current.duplicate() },
      { label: "Cut", icon: "cut", hint: hintOf("cut"), disabled: locked, onClick: () => now.current.cut() },
      { label: "Copy", icon: "copyall", hint: hintOf("copyClip"), onClick: () => now.current.copy() },
      ...(t.kind === "video" && assets.find((a) => a.id === c.asset)?.kind === "video" ? ["sep" as const, { label: "Detach the sound", icon: "videoDetach", disabled: locked, onClick: () => now.current.detach() } as MenuItem] : []),
      "sep",
      { label: "Delete", icon: "trash", hint: hintOf("remove"), danger: true, disabled: locked, onClick: () => now.current.remove() },
      { label: "Delete and close the gap", icon: "videoRipple", hint: hintOf("closeGap"), danger: true, disabled: locked, onClick: () => now.current.ripple() },
    ]);
  };
  const drag = (
    e: ReactPointerEvent,
    c: VideoClip,
    tr: VideoTrack,
    side: "move" | "l" | "r",
  ) => {
    if (locked || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).closest<HTMLElement>("button")?.focus();
    setSelected(c.id);
    chooseTrack(tr.id);
    engine.current?.pause();
    const mode = side === "l" ? "in" : side === "r" ? "out" : "move";
    const start = e.clientX,
      per = pps,
      original = projectRef.current;
    const source = assets.find((a) => a.id === c.asset);
    const speed = c.speed || 1;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dt = (ev.clientX - start) / per;
      let next = { ...c };
      let to = tr.id;
      if (mode === "move") {
        next.at = Math.max(0, Math.round((c.at + dt) * 10) / 10);
        const over = (
          document.elementFromPoint(
            ev.clientX,
            ev.clientY,
          ) as HTMLElement | null
        )?.closest<HTMLElement>("[data-vtrack]")?.dataset.vtrack;
        if (original.tracks.find((t) => t.id === over && t.kind === tr.kind))
          to = over!;
      }
      if (mode === "in") {
        const shift = Math.max(
          -Math.min(c.in / speed, c.at),
          Math.min(length(c) - 0.05, dt),
        );
        next = { ...c, in: c.in + shift * speed, at: c.at + shift };
      }
      if (mode === "out")
        next.out = Math.max(
          c.in + 0.05,
          Math.min(source?.duration || 3600, c.out + dt * speed),
        );
      next.fadeIn = Math.min(next.fadeIn, length(next));
      next.fadeOut = Math.min(next.fadeOut, length(next));
      const project = {
        ...original,
        tracks: original.tracks.map((t) => ({
          ...t,
          clips: [
            ...t.clips.filter((x) => x.id !== c.id),
            ...(t.id === to ? [next] : []),
          ],
        })),
      };
      if (validProject(project)) {
        if (!moved) {
          if (Math.abs(ev.clientX - start) < 3) return;
          moved = true;
          remember(original);
          setHeld(per);
        }
        setP(project);
        setDirty(true);
      }
    };
    const up = () => {
      setHeld(null);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  };
  // Its words, for a phone to open: a computer shows them in the pane.
  const freezeFrame = async (): Promise<string | undefined> => {
    engine.current?.pause();
    if (!canvas.current) return undefined;
    setBusy("Holding the picture…");
    let asked = false;
    try {
      const at = head,
        snapshot = projectRef.current;
      // The picture without its captions: the question goes over it.
      engine.current?.update({ ...snapshot, tracks: snapshot.tracks.filter((t) => t.kind !== "caption") });
      await new Promise((ok) => setTimeout(ok, 120));
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.current!.toBlob(
          (b) =>
            b ? resolve(b) : reject(Error("We couldn’t take that picture. Move the playhead and try again.")),
          "image/png",
        ),
      ).finally(() => engine.current?.update(projectRef.current));
      const asset = await saveAsset(blob, {
        owner: uid,
        ownerName,
        name: "Pause frame",
        kind: "image",
        duration: 3,
        description: "Freeze frame",
        voice: "",
        org: "",
        readers: [],
      });
      if (projectRef.current !== snapshot)
        throw Error("The video changed while we did that. Try again.");
      if (phone) {
        const { project, id } = pauseInRow(snapshot, at, asset);
        return edit(project) ? id : undefined;
      }
      const paused = insertPause(snapshot, at, asset), question = paused.tracks[0];
      edit(paused);
      setSelected(question.clips[0].id);
      chooseTrack(question.id);
      asked = true;
    } catch (e) {
      say(told(e, "We couldn’t add the question. Try again. Your video is still here."));
    } finally {
      setBusy("");
      if (asked) typeWords(); // its words can be changed once nothing is busy
    }
    return undefined;
  };

  // ---- Recording a voice-over
  // The video plays from the playhead without its sound, and the take goes on the timeline where it started.
  const recorder = useRef<MediaRecorder>(), opening = useRef(false);
  const record = async () => {
    if (recorder.current?.state === "recording") return recorder.current.stop();
    if (locked || opening.current) return;
    engine.current?.pause();
    opening.current = true;
    const from = long && head >= long - 0.01 ? 0 : head; // from the start when it is at the end, as Play does
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream), chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = undefined;
        if (!alive.current) return;
        engine.current?.pause();
        setTakeAt(null);
        const n = library.filter((a) => a.owner === uid && a.name.startsWith("Voice-over")).length + 1;
        const take: KeptTake = { id: newId(), uid, where: voicePlace(kept), at: Date.now(), name: `Voice-over ${n}`, blob: new Blob(chunks, { type: r.mimeType }), from };
        setAddingTake(take.id);
        void voices.keep(take).then(() => addVoice(take));
      };
      say("");
      setBegun(true);
      if (long && alive.current) {
        setPlaying(true);
        await engine.current?.play(from, true).catch((e) => { setPlaying(false); say(saidOr(e)); });
      }
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      r.start();
      recorder.current = r;
      setTakeAt(Date.now());
    } catch {
      say("We couldn’t use your microphone. Allow it in your browser’s settings for this site, then try again.");
    } finally {
      opening.current = false;
    }
  };
  const [, tick] = useState(0);
  useEffect(() => {
    if (takeAt === null) return;
    const t = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, [takeAt]);
  useEffect(
    () => () => {
      const r = recorder.current;
      if (r?.state !== "recording") return;
      r.onstop = null;
      r.stop();
      r.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  // ---- Saving
  // address: whether this page takes the video's own address (not when it is about to close).
  const busySaving = useRef(false), saveAgain = useRef<() => void>();
  const save = async (address = true, as: { id: string; project: VideoProject } = { id: projectId, project: projectRef.current }, quiet = false) => {
    if (!ready || !uid) return false;
    busySaving.current = true;
    const now = projectRef.current;
    if (!quiet) say("");
    setSaving(true);
    try {
      await saveProject(uid, as.id, as.project);
      if (projectRef.current === now) setDirty(false);
      setKept(true);
      if (!kept) void voices.move(`video:${as.id}`);
      if (address && !onSaved && routeId !== as.id) {
        becomes(as.id);
        navigate(`/media/video/${as.id}`, { replace: true, state: from ? { from } : undefined });
      }
      return true;
    } catch {
      say("We couldn’t save your video. Check your connection and try again. Your work is still here.");
      return false;
    } finally {
      setSaving(false);
      busySaving.current = false;
    }
  };
  // On a phone the video keeps itself, a moment after each change. When it can't, it tries again a little later.
  const [missed, setMissed] = useState(0);
  useEffect(() => {
    if (!phone || !dirty || saving || locked || !ready || !long) return;
    // The address waits for an open sheet to close: the phone's Back closes that.
    const t = window.setTimeout(() => void save(!document.querySelector(".pho-over, .wn-back"), undefined, true).then((ok) => alive.current && setMissed((n) => (ok ? 0 : n + 1))), missed ? 10000 : 1200);
    return () => window.clearTimeout(t);
  }, [phone, p, dirty, saving, locked, ready, long, missed]); // eslint-disable-line react-hooks/exhaustive-deps
  // The first Save asks what to call it, unless it has a name already.
  const pressSave = async () => {
    if (kept || projectRef.current.title.trim() !== blankProject().title) return save();
    const title = (await askText("Name of the video", "", { ok: "Save" }))?.trim().slice(0, 160);
    if (!title || !alive.current) return false;
    const project = { ...projectRef.current, title };
    projectRef.current = project;
    setP(project);
    return save(true, { id: projectId, project });
  };
  // Ctrl S while the last Save is still going, or while the video is still opening: saved straight after.
  saveAgain.current = () => void pressSave();
  const saveKey = async () => {
    for (let i = 0; (busySaving.current || !readyRef.current) && alive.current && i < 300; i++) await new Promise((ok) => setTimeout(ok, 100));
    if (alive.current && dirtyRef.current) saveAgain.current?.();
  };
  const saveAsNew = async () => {
    const title = (await askText("Name of the new video", nextVersion(p.title), { ok: "Save" }))?.trim().slice(0, 160);
    if (!title) return;
    const id = newId(), project = { ...p, title };
    if (!(await save(true, { id, project }))) return;
    setProjectId(id);
    setP(project);
    setDirty(false);
  };
  const discard = async () => {
    if (!kept) {
      if (dirty && !(await askDiscard("video"))) return;
      free();
      return exit();
    }
    if (dirty && (await askGoBack())) reopen();
  };
  const exit = () => (onBack ? onBack() : phone && stepUp(from?.to ?? "/media") ? undefined : navigate(from?.to ?? "/media", { state: from?.state }));
  const free = useUnloadWarning(dirty || !!making || recording || !!addingTake);
  const leave = async (go: () => void) => {
    if (making?.stage === "record") return;
    if (recording && !(await ask("Leave while you’re recording? Your voice-over so far will be lost. You can’t undo this.", { ok: "Leave", danger: true }))) return;
    if (addingTake && !(await ask("Leave while your voice-over is being added? It’s saved in this browser. Open this video here again to add it.", { ok: "Leave", danger: false }))) return;
    if (dirty && !(phone && long && (await save(false, undefined, true)))) {
      const a = await askLeave("video");
      if (a === "stay" || (a === "save" && !(await save(false)))) return;
    }
    go();
  };
  useLeaveGuard(dirty || recording || !!addingTake, (go) => void leave(go));
  const goTo = (to: string) => void leave(() => navigate(to));
  const newMedia = (k: NewKind) => {
    setAsking(false);
    if (k === "together") return setTogether(true);
    goTo(k === "video" ? "/media/video/new" : "/media/recording/new");
  };

  // ---- Finishing
  const openFinish = () => {
    if (!ready || locked || !long) return;
    if (making) return say("Your last video isn’t ready yet. You can make another when it is.");
    engine.current?.pause();
    setFinishing(true);
  };
  const finish = async (choices: FinishChoices) => {
    setFinishing(false);
    if (!engine.current) return;
    let project = p;
    const credits = creditsOf(p, assets); // before a clip below takes a new name
    say("");
    setAway(false);
    setMaking({ stage: "record", p: 0, seconds: long });
    try {
      if (choices.library) {
        // Taking the place of a video this project plays: the project keeps the one it has, in its own media.
        if (choices.replace && before?.home) {
          const was = mediaAsset(before.home.classId, before.home.mediaId);
          if (project.tracks.some((t) => t.clips.some((c) => c.asset === was))) {
            const id = await saveAsset(await assetBlob(was), { ...fileMeta, name: before.name, kind: "video", duration: before.duration ?? 0, ...(before.credits?.length ? { credit: before.credits.join("\n") } : {}) });
            const swap = (x: VideoProject) => ({ ...x, tracks: x.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (c.asset === was ? { ...c, asset: id } : c)) })) });
            project = swap(project);
            past.current = past.current.map(swap);
            future.current = future.current.map(swap);
            setP(project);
            projectRef.current = project;
            engine.current.update(project);
          }
        }
        // The finished video opens this project again, so it is saved first.
        await saveProject(uid, projectId, project);
        setKept(true);
        if (projectRef.current === project) setDirty(false);
      }
      const made = await makeVideo({ engine: engine.current, project, projectId, credits, choices, uid, space: classId || `user:${uid}`, before, progress: (m) => alive.current && setMaking(m) });
      if (!alive.current) showToast(made.said);
      else {
        setMessage("");
        setDone(made.said + (made.archiveId ? "|" + project.title : ""));
        if (!onSaved && made.archiveId && routeId !== projectId) {
          becomes(projectId);
          navigate(`/media/video/${projectId}`, { replace: true, state: from ? { from } : undefined });
        }
      }
      if (made.mediaId && made.archiveId) onSaved?.({ mediaId: made.mediaId, archiveId: made.archiveId, title: project.title });
    } catch (e) {
      const why = told(e, "We couldn’t finish the video. Try again. Your video is still here.");
      if (alive.current) say(why);
      else showToast(why);
    } finally {
      if (alive.current) setMaking(null);
    }
  };

  useStaysAwake(phone && (recording || making?.stage === "record"));

  // ---- Keys
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || phone) return;
      const on = e.target as HTMLElement;
      if (sharing || adding || asking || together || finishing || (making && !away) || (on.closest("[role=dialog]") && !on.closest(".sx-full")) || on.closest("[role=menu]") || document.querySelector(".ask-scrim")) return;
      const field = on.closest("input:not([type=range]),textarea,select,[contenteditable=true]"), is = (id: ShortcutId) => pressed(e, id, root.current);
      if (is("save")) {
        e.preventDefault();
        if (locked || e.repeat) return;
        if (busySaving.current || !ready) void saveKey();
        else void pressSave();
        return;
      }
      if (field && e.key === "Escape" && on.closest(".sx-pane")) return e.preventDefault(), e.stopPropagation(), on.blur(); // the words stay, and the keys are the editor's again
      if (field) return;
      if (e.key === "Escape") return setSel(null);
      // An open list, the menus, a slider and the edges of the panels have their own arrows, Home and End.
      if (on.closest("[role=listbox], [aria-haspopup=listbox][aria-expanded=true]")) return;
      if (/^(Arrow|Home$|End$)/.test(e.key) && on.closest("input, [role=separator], [role=menubar]")) return;
      if (is("record") || (recording && is("play") && !on.closest("button, a"))) {
        e.preventDefault(), e.stopPropagation();
        if (!e.repeat) void record();
        return;
      }
      if (locked) return;
      let handled = true;
      if (is("undo")) undo();
      else if (is("redo")) redo();
      else if (is("split")) split();
      else if (is("duplicate")) e.repeat || duplicate();
      else if (is("copyClip")) copy();
      else if (is("cut")) cut();
      else if (is("paste")) paste();
      else if (is("wholePart")) long && setSel({ a: 0, b: long });
      else if (is("partStart")) setSel((x) => ({ a: head, b: Math.max(head + 0.05, x?.b ?? long) }));
      else if (is("partEnd")) setSel((x) => ({ a: Math.max(0, Math.min(x?.a ?? 0, head - 0.05)), b: head }));
      else if (is("play") || is("playPart")) {
        const button = on.closest("button, a, summary, input");
        if (button && !button.classList.contains("sx-clip")) return;
        if (e.shiftKey && sel) playFrom(sel.a, sel.b);
        else play();
      } else if (is("toStart")) seek(0);
      else if (is("toEnd")) seek(long);
      else if (is("back")) seek(head - 1);
      else if (is("on")) seek(head + 1);
      else if (is("backMore")) seek(head - 5);
      else if (is("onMore")) seek(head + 5);
      else if (is("backTenth")) seek(head - 0.1);
      else if (is("onTenth")) seek(head + 0.1);
      else if (is("closeGap")) sel ? cutPart() : ripple();
      else if (is("remove")) sel ? cutPart() : remove();
      else if (is("zoomIn")) zoomTo(1.6);
      else if (is("zoomOut")) zoomTo(1 / 1.6);
      else if (is("zoomAll")) zoomTo(0);
      else handled = false;
      if (handled) e.preventDefault(), e.stopPropagation();
    };
    // Before the app's own keys (? and two-letter ones), as in the Recording editor.
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  const setVideo = (patch: Partial<Pick<VideoProject, "width" | "height" | "background">>, together = "") => edit({ ...p, ...patch }, together);
  // The pane at the right: the video, or what is picked.
  const openTrack = trackOpen && !picked ? p.tracks.find((t) => t.id === selectedTrack) : undefined;
  const thing = picked ? (picked.text !== undefined ? "Caption" : pickedAsset?.kind === "image" ? "Picture" : pickedTrack?.kind === "audio" ? "Sound" : "Clip") : openTrack ? "Track" : sel ? "Selection" : "";
  const thingId = picked?.id ?? openTrack?.id ?? (sel ? "stretch" : "");
  useEffect(() => setPaneTab(thingId ? "picked" : "video"), [thingId]);
  const showSize = () => {
    setPaneTab("video");
    if (!panels.right) panels.toggleRight();
  };
  const recordOff = locked && !recording;
  const recordTool = { label: recording ? "Stop recording" : "Record a voice-over", hint: hintOf("record"), icon: recording ? "videoStop" : "mic", disabled: recordOff, run: () => void record() };
  const menus: { label: string; items: DocumentMenuItem[] }[] = [
    { label: "File", items: [
      ...(onSaved ? [] : [
        { label: "New…", icon: "plus", run: () => setAsking(true) },
        { label: "Open from the list…", icon: "folder", run: () => goTo("/media?show=videos") },
        "sep" as const,
      ]),
      { label: "Save", icon: "check", hint: hintOf("save"), disabled: !ready || locked || saving || !begun, run: () => void pressSave() },
      { label: "Save as a new video…", icon: "copyall", disabled: !ready || locked || saving || !begun, run: () => void saveAsNew() },
      { label: "Video size and background…", icon: "landscape", disabled: locked || !begun, run: showSize },
      { label: "Finish the video…", icon: "export", disabled: !ready || locked || !long, run: openFinish },
      "sep",
      { label: "Discard changes", icon: "trash", danger: true, disabled: locked || (kept && !dirty), run: () => void discard() },
    ] },
    { label: "Edit", items: [
      { label: "Undo", icon: "undo", hint: hintOf("undo"), disabled: locked || !past.current.length, run: undo },
      { label: "Redo", icon: "redo", hint: hintOf("redo"), disabled: locked || !future.current.length, run: redo },
      "sep",
      { label: "Cut", icon: "cut", hint: hintOf("cut"), disabled: locked || !picked, run: cut },
      { label: "Copy", icon: "copy", hint: hintOf("copyClip"), disabled: !picked, run: copy },
      { label: "Paste", icon: "paste", hint: hintOf("paste"), disabled: locked || !clipboard.current, run: paste },
      { label: "Duplicate", icon: "duplicate", hint: hintOf("duplicate"), disabled: locked || !picked, run: duplicate },
      { label: "Split at the playhead", icon: "videoSplit", hint: hintOf("split"), disabled: locked || !canSplit, run: () => split() },
      { label: "Detach the sound", icon: "videoDetach", disabled: locked || !canDetach, run: detach },
      "sep",
      { label: "Keep only the selection", icon: "pick", disabled: locked || !sel, run: keepPart },
      { label: "Delete", icon: "trash", hint: hintOf("remove"), disabled: locked || !(picked || sel), run: () => (sel ? cutPart() : remove()) },
      { label: "Delete and close the gap", icon: "videoRipple", hint: hintOf("closeGap"), keys: ["ripple delete", "remove"], disabled: locked || !picked, run: ripple },
    ] },
    { label: "Add", items: [
      { label: "Video, picture or sound…", icon: "picture", keys: ["upload", "media", "my files"], disabled: !ready || locked, run: () => setAdding("files") },
      recordTool,
      { label: "Caption", icon: "videoCaptions", disabled: locked || !ready, run: addCaption },
      { label: "Pause for a question", icon: "videoPause", disabled: locked || !long || p.tracks.length > 28, run: () => void freezeFrame() },
      "sep",
      ...(["video", "audio", "caption"] as const).map((kind) => ({ label: `${KIND_NAMES[kind]} track`, icon: kind === "video" ? "video" : kind === "audio" ? "music" : "videoCaptions", disabled: locked || !begun || p.tracks.length >= 30, run: () => addTrack(kind) })),
    ] },
  ];
  const soloed = p.tracks.some((t) => t.solo);
  const [doneText, doneTitle] = done.split("|");
  const showDone = () => goTo(`/my-files?show=files&q=${encodeURIComponent(doneTitle)}`);
  const dos = [
    { label: "Split at the playhead", icon: "videoSplit", off: locked || !canSplit, run: () => split() },
    { label: "Duplicate", icon: "duplicate", off: locked, run: duplicate },
    ...(canDetach ? [{ label: "Detach the sound", icon: "videoDetach", off: locked, run: detach }] : []),
    { label: "Delete and close the gap", icon: "videoRipple", off: locked, run: ripple },
    { label: "Delete", icon: "trash", off: locked, danger: true, run: remove },
  ];
  const pane = (
    <div className="sx-pane">
      {paneTab === "picked" && picked ? (
        <ClipSettings
          key={picked.id} p={p} clip={picked} clipTrack={pickedTrack} name={plainName(pickedAsset?.name ?? "")} asset={pickedAsset} locked={locked} setClip={setClip} dos={dos}
          moveTo={(id) => {
            setTracks((t) => ({ ...t, clips: [...t.clips.filter((c) => c.id !== selected), ...(t.id === id ? [picked] : [])] }));
            chooseTrack(id);
          }}
        />
      ) : paneTab === "picked" && openTrack ? <TrackSettings p={p} track={openTrack} locked={locked} setTrack={setTrack} moveTrack={moveTrack} />
        : paneTab === "picked" && sel ? <StretchActions a={sel.a} b={sel.b} off={locked} onPlay={() => playFrom(sel.a, sel.b)} onKeep={keepPart} onCut={cutPart} />
        : <VideoSettings p={p} locked={locked} setVideo={setVideo} />}
    </div>
  );
  const foot = making && away ? `${makingWords(making)}…` : busy || message || doneText || libraryError || "";
  const windows = (
    <>
      {adding && <AddMedia uid={uid} from={adding} library={media} busy={busy || message} onFiles={(f) => void upload(f)} onItems={(i) => void addItems(i)} onAsset={(a) => { addAssets([a]); setAdding(""); }} onStock={(a) => { if (!alive.current) return; addAssets([a as VideoAsset]); setAdding(""); }} onShare={(a) => { setSharing(a); setShareOrg(!!a.org); setReaders(a.readers); }} onClose={() => { setAdding(""); say(""); }} />}
      {asking && <NewMedia onPick={newMedia} onClose={() => setAsking(false)} />}
      {together && <Suspense fallback={null}><RecordTogether onClose={() => setTogether(false)} /></Suspense>}
      {finishing && <FinishWindow project={p} before={before} onMake={(c) => void finish(c)} onClose={() => setFinishing(false)} />}
      {making && !away && <MakingWindow m={making} onStop={() => engine.current?.cancelExport()} onHide={() => setAway(true)} />}
      {sharing && (
        <VideoDialog
          name={`Share ${sharing.name}`}
          onClose={() => setSharing(null)}
        >
          {org && (
            <label>
              <input
                type="checkbox"
                checked={shareOrg}
                onChange={(e) => setShareOrg(e.target.checked)}
              />
              Share with {org.name}
            </label>
          )}
          <fieldset>
            <legend>Colleagues</legend>
            {(colleagues || []).map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={readers.includes(c.id)}
                  onChange={(e) =>
                    setReaders((r) =>
                      e.target.checked
                        ? [...r, c.id]
                        : r.filter((x) => x !== c.id),
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </fieldset>
          <WinActions>
          <button type="button" className="btn" onClick={() => setSharing(null)}>Cancel</button>
          <button type="button" className="btn primary"
            disabled={!!busy}
            onClick={async () => {
              setBusy("Saving sharing…");
              try {
                await shareAsset(
                  sharing,
                  shareOrg && org ? org.id : "",
                  readers,
                );
                setSharing(null);
              } catch (e) {
                say(saidOr(e));
              } finally {
                setBusy("");
              }
            }}
          >
            Save sharing
          </button>
          </WinActions>
        </VideoDialog>
      )}
    </>
  );
  if (phone) {
    const desk: VideoDesk = {
      canvas, project: p, assets, ready, begun, head, long, playing, locked, busy: making && away ? `${makingWords(making)}…` : busy, message: message || (doneTitle === undefined ? doneText : "") || libraryError || "", saved: saving ? "Saving…" : "",
      take: recording ? (Date.now() - takeAt) / 1000 : null, canUndo: past.current.length > 0, back: onBack ? "Lesson" : "Media Editor", others: media.length > 0,
      taken: !recording && ready ? <KeptTakes list={voices.list.filter((t) => t.id !== addingTake)} say={() => "Your voice isn’t in the video yet, but it’s saved on this phone."} again={locked ? undefined : (t) => void addVoice(t)} againLabel="Add it" drop={(t) => void voices.drop(t)} /> : null,
      edit, say, undo, seek, play, playPart: playFrom, pause: () => { engine.current?.pause(); setPlaying(false); }, upload: (f) => void upload(f), add: setAdding, voice: () => void record(), question: freezeFrame,
      finish: openFinish, asNew: () => void saveAsNew(), leave: () => void leave(exit),
    };
    return (
      <PhoneVideo v={desk}>
        {windows}
        {doneTitle !== undefined && <PhoneSheet title="Your video is ready" sub={doneText.replace(/^Your video is ready\. /, "")} onClose={() => say("")}><SheetRow icon="folder" label="Open in My Files" onClick={showDone} /><SheetRow icon="rename" label="Carry on with the video" onClick={() => say("")} /></PhoneSheet>}
      </PhoneVideo>
    );
  }
  return (
    <div ref={root} className="daw sx vx side-pane-shell" role="region" aria-label="Media Editor: video" data-own-keys="" style={sizes.style}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); if (ready && !locked) void upload(Array.from(e.dataTransfer.files)); } }}>
      <EditorBar
        mark={{
          kind: "video",
          where: onBack ? place : "My Files",
          back: {
            to: from?.to ?? "/media",
            state: from?.state,
            label: `Back to ${onBack ? "where you were" : from?.label ?? "Media Editor"}`,
            onClick: (e) => {
              e.preventDefault();
              void leave(exit);
            },
          },
        }}
        name={<FileName className="sx-name" label="Video name" least={8} value={p.title} disabled={locked} onType={(title) => edit({ ...p, title }, "title")} />}
        menus={menus} menusLabel="Video menus"
        save={{ disabled: !ready || locked || saving || !dirty, tip: tipOf("Save", "save"), onClick: () => void pressSave() }}
        main={{ label: "Finish", icon: "export", tip: "Finish the video", disabled: !ready || locked || !long, onClick: openFinish }}
      />
      <input ref={sourceInput} type="file" multiple accept="video/*,audio/*,image/*" hidden onChange={(e) => { void upload(Array.from(e.target.files || [])); e.target.value = ""; }} />
      {!recording && ready && <KeptTakes list={voices.list.filter((t) => t.id !== addingTake)} say={() => "Your voice-over isn’t in the video yet, but it’s saved in this browser."} again={locked ? undefined : (t) => void addVoice(t)} againLabel="Add it" drop={(t) => void voices.drop(t)} />}
      {!begun ? <VideoStart busy={busy} error={message} onUpload={() => sourceInput.current?.click()} onFiles={() => setAdding("files")} onVoice={() => void record()} /> : (
      <SidePaneLayout panels={panels} label="Settings" tabs={[["video", "Video"], ...(thing ? [["picked", thing] as ["picked", string]] : [])]} tab={paneTab} onTab={setPaneTab} pane={pane}>
      <main className="vx-centre">
        <div className="vx-preview">
          <canvas ref={canvas} role="img" aria-label="Video preview" style={{ aspectRatio: `${p.width}/${p.height}` }} />
          {ready && !long && !busy && <button type="button" className="btn vx-first" onClick={() => setAdding("files")}>Add a video, picture or sound</button>}
        </div>
      </main>
      <StudioDivider label="Resize timeline" orientation="horizontal" value={sizes.sizes.timeline} min={150} max={sizes.limits.timeline} direction={-1} onChange={(n) => sizes.change("timeline", n)} onReset={() => sizes.change("timeline", Math.round(window.innerHeight * 0.32))} />
      <Transport
        head={head} total={long} playing={playing} stopWord="Pause" disabled={!ready || locked || !long} meter={meter}
        onStart={() => seek(0)} onNudge={(s) => seek(head + s)} onPlay={play}
        record={{ on: recording, busy: !ready || recordOff, label: recording ? "Stop recording" : "Record a voice-over", tip: tipOf(recording ? "Stop recording" : "Record a voice-over", "record"), note: recording ? `Recording ${time((Date.now() - takeAt) / 1000)}` : undefined, onClick: () => void record() }}
        loop={{ on: loop, label: sel ? "Loop the selection" : picked ? "Loop the clip" : "Loop the video", onClick: () => setLoop((v) => !v) }}
        split={{ disabled: locked || !canSplit, onClick: split }}
        undo={{ disabled: locked || !past.current.length, onClick: undo }}
        redo={{ disabled: locked || !future.current.length, onClick: redo }}
        zoom={{ label: pps <= fit * 1.01 ? "All" : `${Math.round((pps / fit) * 10) / 10}×`, canOut: pps > fit * 1.01, onOut: () => zoomTo(1 / 1.6), onAll: () => setZoom(null), onIn: () => zoomTo(1.6), fit: { off: !stretch, tip: "Select a clip or part of the timeline first", onClick: zoomFit } }}
      />
      <div className="sx-tl" ref={scroller} role="region" aria-label="Video timeline" onScroll={(e) => setScroll(e.currentTarget.scrollLeft)} onWheel={wheel}>
        <div className="sx-inner" style={{ width: width + HEAD_W }}>
          <Ruler label="Tracks" add={menus[2].items} pps={pps} scroll={scroll} width={vw} onPointerDown={scrub} />
          {p.tracks.map((t) => (
            <div key={t.id} className={`sx-row is-${t.kind}` + (t.hidden || (t.kind !== "caption" && (t.mute || (soloed && !t.solo && t.kind === "audio"))) ? " muted" : "") + (selectedTrack === t.id ? " picked" : "")} data-vtrack={t.id}>
              <TrackHead
                name={t.name} tip="Double-click to rename"
                onPick={() => { setSelected(""); chooseTrack(t.id, true); }} onRename={() => void rename(t)}
                eye={t.kind === "audio" ? undefined : { on: t.hidden, onClick: () => setTrack(t.id, { hidden: !t.hidden }) }}
                mute={t.kind === "caption" ? undefined : { on: t.mute, onClick: () => setTrack(t.id, { mute: !t.mute }) }}
                solo={t.kind === "caption" ? undefined : { on: !!t.solo, onClick: () => setTrack(t.id, { solo: !t.solo }) }}
                gain={t.kind === "caption" ? undefined : { value: t.gain ?? 1, onChange: (gain) => setTrack(t.id, { gain }, "tg" + t.id) }}
              />
              <span
                className="sx-lane" tabIndex={0} role="group" aria-label={`${t.name} clips`}
                onFocus={(e) => { if (e.target === e.currentTarget) chooseTrack(t.id); }}
                onPointerDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  setSelected("");
                  chooseTrack(t.id);
                  scrub(e);
                }}
              >
                {t.clips.map((c) => {
                  const name = c.text ?? plainName(assets.find((a) => a.id === c.asset)?.name ?? "Media"), w = Math.max(10, length(c) * pps);
                  return (
                    <ClipBox
                      key={c.id} kind={t.kind === "caption" ? "words" : t.kind === "audio" ? "sound" : "picture"} state={c.id === selected ? " picked" : ""}
                      style={{ left: c.at * pps, width: w }} onDown={(side) => (e) => drag(e, c, t, side)} onMenu={clipMenu(c, t)}
                      button={{ label: `${name || "Caption"} at ${time(c.at)}`, picked: c.id === selected, onClick: () => { setSelected(c.id); chooseTrack(t.id); } }}
                    >
                      {t.kind !== "caption" && w > 16 && <ClipFilm asset={assets.find((a) => a.id === c.asset)} from={c.in} speed={c.speed || 1} pps={pps} width={w} />}
                      {w > 30 && <span className="sx-clip-name"><span>{name || "Caption"}</span>{w > (t.kind === "caption" ? 180 : 90) && <small>{time(length(c))}</small>}{(c.speed || 1) !== 1 && <em>{c.speed}×</em>}</span>}
                    </ClipBox>
                  );
                })}
              </span>
            </div>
          ))}
          {sel && <Stretch a={sel.a} b={sel.b} pps={pps} />}
          <Playhead at={head * pps} />
        </div>
      </div>
      </SidePaneLayout>
      )}
      {begun && !adding && <EditorNote text={foot} busy={!!busy || (!!making && away)} act={doneTitle !== undefined && foot === doneText ? { label: "Open in My Files", go: showDone } : null} onClose={busy || (making && away) ? undefined : () => say("")} />}
      <span className="sr" role="status">{foot}</span>
      {windows}
    </div>
  );
}
