import { UiIcon } from "../components/UiIcon";
import { byTouch } from "../lib/touch";
import "../media/recording-start.css";
import "../startPages/start-pages.css";
import { FilesArt, VoiceArt } from "../media/startCards";

// A new video starts here, as a new recording does: one big button, and the other ways to begin under it. The
// preview, the timeline and the settings come with the first clip.
export function VideoStart({ busy, error, onUpload, onFiles, onVoice }: { busy: string; error: string; onUpload: () => void; onFiles: () => void; onVoice: () => void }) {
  return (
    <div className="rs vstart">
      <div className="rs-main">
        <button type="button" className="rs-rec vs-up" onClick={onUpload} disabled={!!busy} aria-label="Upload a video, picture or sound"><i><UiIcon name="upload" size={34} /></i></button>
        <strong>{busy || "Upload a video or a picture"}</strong>
        {error ? <span className="rs-err" role="alert">{error}</span> : <span className="rs-note">{busy || byTouch() ? "" : "Or drop it anywhere here."}</span>}
      </div>
      <ul className="rs-ways" aria-label="More options">
        <li><button type="button" onClick={onFiles} disabled={!!busy}><span className="rs-art"><FilesArt /></span>Choose from My Files</button></li>
        <li><button type="button" onClick={onVoice} disabled={!!busy}><span className="rs-art"><VoiceArt /></span>Record your voice</button></li>
      </ul>
    </div>
  );
}
