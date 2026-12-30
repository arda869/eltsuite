import { useRef, useState } from "react";
import { AddWindow, type AddSource } from "../components/AddWindow";
import { UiIcon } from "../components/UiIcon";
import { ArchivePicker } from "../editor/PictureDialog";
import type { ArchiveItem } from "../lib/archive";
import { ClipFilm } from "./ClipFilm";
import { PictureSearch } from "../editor/PictureSearch";
import { STOCK_FOR_VIDEO, stockForVideo, useStockOn, type StockAsset } from "../lib/stock";
import { isProxyTab } from "../lib/proxy";
import { usePhone } from "../lib/useMedia";
import { time, type VideoAsset } from "./model";

// Media for a video, from the house add window: My Files, the computer, or a file another video already has.
// What is added goes straight on the timeline, after what is there.
export type MediaFrom = "files" | "upload" | "videos" | "stock";
export function AddMedia({ uid, from, library, busy, onFiles, onItems, onAsset, onStock, onShare, onClose }: {
  uid: string;
  from: MediaFrom;
  library: VideoAsset[];
  busy: string;
  onFiles: (files: File[]) => void;
  onItems: (items: ArchiveItem[]) => void;
  onAsset: (asset: VideoAsset) => void;
  onStock: (asset: StockAsset) => void;
  onShare: (asset: VideoAsset) => void;
  onClose: () => void;
}) {
  const [at, setAt] = useState<MediaFrom>(from), [over, setOver] = useState(false);
  const stockOn = useStockOn(!isProxyTab());
  const file = useRef<HTMLInputElement>(null), phone = usePhone();
  const sources: AddSource<MediaFrom>[] = [
    { k: "files", label: "My Files", icon: "folder", about: "Pictures, recordings and videos you have used before." },
    { k: "upload", label: "Upload", icon: "upload", about: phone ? "From this phone." : "From your computer or phone." },
    ...(library.length ? [{ k: "videos" as const, label: "From your other videos", icon: "video", about: "Files you’ve used in a video before, and files colleagues share with you." }] : []),
    ...(stockOn ? [{ k: "stock" as const, label: "Stock videos and pictures", icon: "search", about: "Free videos and pictures from stock libraries, with a credit line added for you." }] : []),
  ];
  return (
    <AddWindow title="Add a video, picture or sound" sources={sources} source={at} onSource={setAt} onClose={onClose} status={busy} onDropFiles={onFiles} wide>
      {at === "upload" ? (
        <div
          className={"pic-drop" + (over ? " over" : "")} role="button" tabIndex={0}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onFiles(Array.from(e.dataTransfer.files)); }}
          onClick={() => file.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.current?.click(); } }}
        >
          <UiIcon name="upload" size={26} />
          <strong>Choose videos, pictures or sounds</strong>
          <span className="hint">{phone ? "" : "or drop them here. "}They play in order, and you can move them.</span>
          <input ref={file} type="file" multiple accept="video/*,audio/*,image/*" hidden onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        </div>
      ) : at === "stock" ? (
        <PictureSearch source={STOCK_FOR_VIDEO} onTake={async (p) => onStock(await stockForVideo(p))} />
      ) : at === "videos" ? (
        <ul className="va-list">
          {library.map((a) => (
            <li key={a.id}>
              <button type="button" className="va-item" disabled={!!busy} onClick={() => onAsset(a)}>
                <span className={"va-film is-" + a.kind}><ClipFilm asset={a} from={0} speed={1} pps={0} width={72} /></span>
                <span><b>{a.name}</b><small>{[a.kind === "image" ? "Picture" : `${a.kind === "audio" ? "Sound" : "Video"} · ${time(a.duration)}`, a.owner === uid ? "" : `From ${a.ownerName || "a colleague"}`].filter(Boolean).join(" · ")}</small></span>
              </button>
              {a.owner === uid && <button type="button" className="btn small-btn" onClick={() => onShare(a)} aria-label={`Share ${a.name}`}>Share</button>}
            </li>
          ))}
        </ul>
      ) : (
        <ArchivePicker uid={uid} kind="media" multiple onPick={onItems} busy={!!busy} onUpload={() => setAt("upload")} />
      )}
    </AddWindow>
  );
}
