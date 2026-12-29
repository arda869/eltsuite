import { AiLiveLine } from "../ai/live/AiLive";
import { useWeekOn } from "../ai/week";
import { NSelect } from '../components/Select';

import { useAiActivity } from '../components/AiActivity';
import { VideoBrief, type ReadyScene } from "./VideoBrief";
import { VideoButton } from "./VideoButton";
import { VIDEO_STYLES } from "../../functions/video/styles.js";
import { useEffect, useRef, useState } from "react";
import { mediaInfo, saveAsset, videoCall } from "./library";
import { encodeMp3 } from "../lib/audioEncode";
import { createSpeech, recordingVoiceOptions } from "../lib/speech";
import { spokenText } from "../lib/performanceText";
import type { VideoAsset } from "./model";
import { AssetPreview } from "./CharacterLibrary";
type Scene = {
  background: string;
  visualStyle: string;
  id: string;
  prompt: string;
  dialogue: string;
  duration: number;
  references: string[];
  image: string;
  job: string;
  asset: string;
  status: string;
};
const scene = (): Scene => ({
  background: "",
  visualStyle: "3d-cartoon",
  id: crypto.randomUUID(),
  prompt: "",
  dialogue: "",
  duration: 5,
  references: [],
  image: "",
  job: "",
  asset: "",
  status: "",
});
export function AIVideo({
  uid,
  ownerName,
  assets,
  onAdd,
  onError,
  enabled,
  plannerEnabled,
  startingImage,
  onStartingImageUsed,
  onAssemble,
  visible = true,
  onOpen,
}: {
  uid: string;
  ownerName: string;
  assets: VideoAsset[];
  onAdd: (a: VideoAsset) => void;
  onError: (s: string) => void;
  enabled: boolean;
  plannerEnabled:boolean;
  startingImage?: VideoAsset | null;
  onStartingImageUsed?: () => void;
  onAssemble:(scenes:ReadyScene[],title:string)=>void;
  visible?:boolean;
  onOpen?:()=>void;
}) {
  const storageKey = `ll.videoScenes.${uid}`;
  const weekOn = useWeekOn();
  const [mode, setMode] = useState("brief"),
    [draft, setDraft] = useState(""),
    [scenes, setScenes] = useState<Scene[]>(() => {
      try {
        return (
          JSON.parse(localStorage.getItem(storageKey) || "null") || [scene()]
        );
      } catch {
        return [scene()];
      }
    }),
    [busy, setBusy] = useState(""),
    [recording, setRecording] = useState(false);
  const [failure,setFailure]=useState('');
  useAiActivity({active:!!busy||scenes.some(s=>s.status==='working'),error:failure,title:'Video scene',detail:busy?'Preparing your scene…':'Creating video…',retainResult:!visible||mode==='brief',inWindow:visible&&mode!=='brief',onOpen:()=>{setMode('prompt');onOpen?.();}});
  const timer = useRef(0);
  const startingUsed = useRef<VideoAsset | null>(null);
  useEffect(() => {
    if (!startingImage) {startingUsed.current=null;return;}
    if (startingUsed.current === startingImage) return;
    startingUsed.current = startingImage;
    setScenes(all => [{...scene(), background:startingImage.id, visualStyle:startingImage.visualStyle || "3d-cartoon"}, ...all]);
    setMode("prompt");
    onStartingImageUsed?.();
  }, [startingImage]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (id: string, p: Partial<Scene>) =>
    setScenes((all) => all.map((s) => (s.id === id ? { ...s, ...(['prompt','visualStyle','background','references','duration'].some(k=>k in p)?{asset:'',job:'',status:''}:{}), ...p } : s)));
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(scenes));
  }, [storageKey, scenes]);
  useEffect(() => {
    const pending = scenes.filter((s) => s.job && s.status === "working");
    if (!pending.length) return;
    timer.current = window.setTimeout(() => {
      void Promise.all(
        pending.map(async (s) => {
          try {
            const r = await videoCall<{
              status: string;
              assetId?: string;
              message?: string;
            }>({ action: "poll", jobId: s.job });
            patch(s.id, {
              status: r.status === "starting" ? "working" : r.status,
              asset: r.assetId || s.asset,
            });
            if (r.message) onError(r.message);
          } catch (e) {
            setFailure((e as Error).message);onError((e as Error).message);
          }
        }),
      );
    }, 5000);
    return () => clearTimeout(timer.current);
  }, [scenes]); // eslint-disable-line react-hooks/exhaustive-deps
  const perform = async (s: Scene, action: "scene" | "generate") => {
    setFailure('');setBusy(s.id);setRecording(false);
    try {
      if (action === "scene") {
        const r = await videoCall<{ assetId: string }>({
          action,
          requestId: crypto.randomUUID(),
          name: `Scene reference`,
          prompt: `Create exactly one full-frame camera view, not a storyboard, collage, comic strip, split screen or sequence of panels. ${s.prompt}`,
          visualStyle: s.visualStyle,
          references: [
            ...s.references,
            ...(s.background ? [s.background] : []),
          ],
        });
        patch(s.id, { image: r.assetId });
      } else {
        const job = crypto.randomUUID();
        patch(s.id, { job, status: "working" });
        const r = await videoCall<{ status: string; assetId?: string }>({
          action,
          requestId: job,
          name: "AI scene",
          prompt: s.prompt,
          visualStyle: s.visualStyle,
          duration: s.duration,
          references: s.image
            ? [s.image]
            : [...s.references, ...(s.background ? [s.background] : [])],
        });
        patch(s.id, { job, status: r.status, asset: r.assetId || "" });
      }
    } catch (e) {
      patch(s.id, { status: "failed" });
      setFailure((e as Error).message);onError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const voice = async (s: Scene) => {
    setFailure('');setBusy(s.id);setRecording(true);
    try {
      const options = await recordingVoiceOptions();
      const narrator = options.voices.find(v => v.id === 'marin') ?? options.voices[0];
      const take = await createSpeech({
        text: options.supportsDirections ? s.dialogue : spokenText(s.dialogue),
        voice: narrator.id,
        accent: options.supportsAccent ? "British English" : "",
        direction: options.supportsDirections ? "Speak clearly at a comfortable pace for young learners." : "",
        expectedModel: options.model,
      });
      const blob = await encodeMp3(take.samples, take.rate, "standard");
      const { duration } = await mediaInfo(blob);
      const id = await saveAsset(blob, {
        owner: uid,
        ownerName,
        name: "Scene voice-over",
        kind: "audio",
        duration,
        description: s.dialogue,
        voice: narrator.id,
        org: "",
        readers: [],
      });
      onAdd({
        id,
        owner: uid,
        ownerName,
        name: "Scene voice-over",
        kind: "audio",
        duration,
        type: blob.type,
        size: blob.size,
        parts: 1,
        description: s.dialogue,
        voice: narrator.id,
        org: "",
        readers: [],
        createdAt: Date.now(),
        ready: true,
      });
    } catch (e) {
      setFailure((e as Error).message);onError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="vx-ai">
      <div className="vx-tabs" role="tablist" aria-label="AI creation method">
        {["brief", "prompt", "script"].map((m) => (
          <VideoButton
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
          >
            {m === "brief" ? "Brief → video" : m === "prompt" ? "Single scene" : "Manual scenes"}
          </VideoButton>
        ))}
      </div>
      <div hidden={mode!=='brief'}><VideoBrief visible={visible&&mode==='brief'} onOpen={()=>{setMode('brief');onOpen?.();}} uid={uid} ownerName={ownerName} assets={assets} enabled={enabled} plannerEnabled={plannerEnabled} onError={onError} onAssemble={onAssemble}/></div>{mode!=='brief'&&<>
      {!enabled && (
        <p role="status" className="vx-notice">
          AI video isn’t set up yet. You can still upload media, build scenes and edit your timeline.
        </p>
      )}
      {mode === "script" && (
        <div className="vx-fields">
          <label>
            Script
            <textarea
              rows={5}
              value={draft}
              maxLength={12000}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write one paragraph for each scene. Say what happens, then edit the descriptions and dialogue below."
            />
          </label>
          <VideoButton
            disabled={
              !draft.trim() || scenes.some((s) => s.status === "working")
            }
            onClick={() => {
              setScenes(
                draft
                  .split(/\n\s*\n/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .slice(0, 20)
                  .map((p) => ({ ...scene(), prompt: p, dialogue: p })),
              );
            }}
          >
            Use script as scenes
          </VideoButton>
        </div>
      )}
      {scenes.map((s, i) => {
        const image = assets.find((a) => a.id === s.image),
          video = assets.find((a) => a.id === s.asset);
        return (
          <section key={s.id} className="vx-scene">
            <h3>Scene {i + 1}</h3>
            <div className="vx-fields">
              <label>
                Visual style
                <NSelect
                  aria-label={`Visual style for scene ${i + 1}`}
                  value={s.visualStyle || "3d-cartoon"}
                  disabled={s.status === "working"}
                  onChange={(e) =>
                    patch(s.id, { visualStyle: e.target.value, image: "" })
                  }
                >
                  {VIDEO_STYLES.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.label}
                    </option>
                  ))}
                </NSelect>
              </label>
              <label>
                What happens
                <textarea
                  aria-label="What happens"
                  value={s.prompt}
                  rows={3}
                  maxLength={2800}
                  disabled={s.status === "working"}
                  onChange={(e) =>
                    patch(s.id, { prompt: e.target.value, image: "" })
                  }
                />
              </label>
              <label>
                Length
                <NSelect
                  value={s.duration}
                  disabled={s.status === "working"}
                  onChange={(e) =>
                    patch(s.id, { duration: Number(e.target.value) })
                  }
                >
                  <option value={5}>5 seconds</option>
                  <option value={10}>10 seconds</option>
                </NSelect>
              </label>
            </div>
            <fieldset disabled={s.status === "working"}>
              <legend>Saved characters</legend>
              {assets
                .filter((a) => a.kind === "character")
                .map((a) => (
                  <label className="vx-ref" key={a.id}>
                    <input
                      type="checkbox"
                      checked={s.references.includes(a.id)}
                      onChange={(e) =>
                        patch(s.id, {
                          references: e.target.checked
                            ? [...s.references, a.id].slice(0, 12)
                            : s.references.filter((id) => id !== a.id),
                          image: "",
                          ...(e.target.checked && a.visualStyle
                            ? { visualStyle: a.visualStyle }
                            : {}),
                        })
                      }
                    />
                    {a.name}
                  </label>
                ))}
            </fieldset>
            <label className="vx-fields">
              Starting picture / background
              <NSelect
                value={s.background || ""}
                disabled={s.status === "working"}
                onChange={(e) =>
                  patch(s.id, { background: e.target.value, image: "" })
                }
              >
                <option value="">No starting picture</option>
                {assets
                  .filter((a) => a.kind === "image")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </NSelect>
            </label>
            {image && (
              <div className="vx-scene-image">
                <AssetPreview asset={image} />
                <span>Scene picture to animate</span>
              </div>
            )}
            <div className="vx-actions">
              <VideoButton
                disabled={
                  !enabled ||
                  !!busy ||
                  !s.prompt.trim() ||
                  s.status === "working"
                }
                uses={["videoImage"]}
                onClick={() => void perform(s, "scene")}
              >
                {image ? "Remake still preview" : "Make still preview"}
              </VideoButton>
              <VideoButton
                disabled={
                  !enabled ||
                  !!busy ||
                  !s.prompt.trim() ||
                  s.status === "working" ||
                  (s.references.length + (s.background ? 1 : 0) > 1 && !s.image)
                }
                uses={[["videoScene", s.duration]]}
                onClick={() => void perform(s, "generate")}
              >
                Generate moving video{weekOn ? "" : ` · ~US$${(s.duration * 0.12).toFixed(2)}`}
              </VideoButton>
              {s.status === "working" && (
                <VideoButton
                  onClick={async () => {
                    try {
                      const r = await videoCall<{ status: string }>({
                        action: "cancel",
                        jobId: s.job,
                      });
                      patch(s.id, { status: r.status });
                    } catch (e) {
                      setFailure((e as Error).message);onError((e as Error).message);
                    }
                  }}
                >
                  Cancel generation
                </VideoButton>
              )}
            </div>
            <p className="vx-help">A still preview is a picture, not a video. Describe the movement, then choose Generate moving video. If your picture has several frames, make a preview with one frame first. If you don’t, the whole grid will move.</p>
            {!s.prompt.trim() && <p className="vx-help">To make a video, describe the movement in “What happens”.</p>}
            {s.references.length > 1 && !image && (
              <p className="vx-help">
                Make a picture with all your characters, then animate it.
              </p>
            )}
            {(busy === s.id || s.status === "working") && <AiLiveLine>{s.status === "working" ? "Making the video… We’ll carry on if you leave this page." : recording ? "Recording the voice-over…" : "Making the picture…"}</AiLiveLine>}
            {s.status && s.status !== "working" && (
              <p role="status">
                {s.status === "complete"
                    ? "Scene saved to your library."
                    : s.status === "failed"
                      ? "We couldn’t make this scene. Your timeline is still here."
                      : s.status}
              </p>
            )}
            {video?.kind === "video" && (
              <VideoButton onClick={() => onAdd(video)}>
                Add scene to timeline
              </VideoButton>
            )}
            {mode === "script" && (
              <div className="vx-fields">
                <label>
                  Dialogue / voice-over
                  <textarea
                    value={s.dialogue}
                    rows={2}
                    maxLength={3000}
                    onChange={(e) => patch(s.id, { dialogue: e.target.value })}
                  />
                </label>
                <p className="vx-help">
                  The voice-over is a separate clip, so it may not match the characters’ mouths.
                </p>
                <VideoButton
                  disabled={!enabled || !!busy || !s.dialogue.trim()}
                  uses={[["speech", s.dialogue.length]]}
                  onClick={() => void voice(s)}
                >
                  Make voice-over
                </VideoButton>
              </div>
            )}
            <div className="vx-actions">
              <VideoButton
                disabled={i === 0 || s.status === "working"}
                onClick={() =>
                  setScenes((a) => {
                    const n = [...a];
                    [n[i - 1], n[i]] = [n[i], n[i - 1]];
                    return n;
                  })
                }
              >
                Move scene earlier
              </VideoButton>
              <VideoButton
                disabled={scenes.length === 1 || s.status === "working"}
                onClick={() => setScenes((a) => a.filter((x) => x.id !== s.id))}
              >
                Remove scene
              </VideoButton>
            </div>
          </section>
        );
      })}
      <VideoButton
        disabled={scenes.length >= 20}
        onClick={() => setScenes((a) => [...a, scene()])}
      >
        Add a scene
      </VideoButton>
      <p className="vx-help">
        The estimate doesn’t include scene pictures or speech. Each new picture or recording uses your AI allowance. Playing saved media again is free.
      </p>
      </>}
    </div>
  );
}
