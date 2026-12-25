import type { ReactNode } from 'react';

// Pictures for Media Editor's row of things to make (startPages/MakeRow): a small drawing of what opens.
// Decoration: the card's name says what it is.

const Art = ({ children }: { children: ReactNode }) => <svg className="mk-media" viewBox="0 0 176 132" aria-hidden="true">{children}</svg>;
const WAVE = [6, 12, 22, 30, 20, 34, 26, 14, 24, 36, 28, 16, 30, 22, 10, 18, 8];
const Wave = ({ x, y, w, tone = 'var(--mk-deep)', scale = 1 }: { x: number; y: number; w: number; tone?: string; scale?: number }) => {
  const step = 7, n = Math.floor(w / step);
  return <g fill={tone}>{Array.from({ length: n }, (_, i) => { const h = WAVE[(i * 5 + 3) % WAVE.length] * scale; return <rect key={i} x={x + i * step} y={y - h / 2} width="3" height={h} rx="1.5" />; })}</g>;
};
const Plus = ({ x, y }: { x: number; y: number }) => <g><circle cx={x} cy={y} r="13" fill="var(--mk-deep)" /><path d={`M${x} ${y - 5}v10M${x - 5} ${y}h10`} stroke="#fff" strokeWidth="2" strokeLinecap="round" /></g>;

export const RecordingArt = () => <Art><rect x="16" y="34" width="144" height="64" rx="8" className="mk-media-card" /><Wave x={28} y={66} w={122} /><path d="M88 26v80" stroke="var(--ink)" strokeWidth="1.5" /><Plus x={148} y={98} /></Art>;
export const SpeechArt = () => <Art>
  <rect x="16" y="18" width="104" height="28" rx="8" className="mk-media-card" /><path d="M28 28h72M28 36h48" className="mk-media-line" />
  <rect x="56" y="54" width="104" height="28" rx="8" className="mk-media-card" /><path d="M68 64h64M68 72h78" className="mk-media-line" />
  <Wave x={29} y={106} w={122} scale={0.7} />
</Art>;
export const SongArt = () => <Art><rect x="16" y="24" width="144" height="84" rx="8" className="mk-media-card" /><path d="M30 44h64M30 58h84M30 72h52M30 86h72" className="mk-media-line" /><path d="M132 86V54l14-4v31" fill="none" stroke="var(--mk-deep)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" /><circle cx="127" cy="87" r="5.5" fill="var(--mk-deep)" /><circle cx="141" cy="82" r="5.5" fill="var(--mk-deep)" /></Art>;
export const UploadArt = () => <Art><rect x="16" y="34" width="144" height="64" rx="8" className="mk-media-card" /><Wave x={28} y={66} w={122} tone="color-mix(in srgb, var(--mk-deep) 40%, var(--paper))" /><circle cx="88" cy="66" r="19" fill="var(--mk-deep)" /><path d="M88 75V58M81 64.5l7-7 7 7" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></Art>;
export const ReadArt = () => <Art><rect x="34" y="16" width="108" height="100" rx="8" className="mk-media-card" /><path d="M50 36h76M50 82h64M50 98h40" className="mk-media-line" /><path d="M50 58h76" stroke="var(--mk-deep)" strokeWidth="8" strokeLinecap="round" /></Art>;
export const VideoArt = () => <Art><rect x="16" y="14" width="144" height="81" rx="8" className="mk-media-card" /><path d="M80 42v24l20-12z" fill="var(--mk-deep)" /><path d="M56 84h64" className="mk-media-line" /><rect x="16" y="104" width="58" height="12" rx="4" fill="var(--mk-deep)" /><rect x="78" y="104" width="36" height="12" rx="4" fill="var(--mk-deep)" opacity=".45" /><Plus x={148} y={98} /></Art>;
export const TogetherArt = () => <Art>{[30, 66, 102].map((y, i) => <g key={y}><rect x="16" y={y - 15} width="144" height="30" rx="8" className="mk-media-card" /><circle cx="33" cy={y} r="9" fill="var(--mk-deep)" opacity={1 - i * 0.28} /><Wave x={50 + i * 8} y={y} w={98 - i * 22} scale={0.55} /></g>)}</Art>;
export const FilesArt = () => <Art><path d="M20 40a8 8 0 0 1 8-8h34l10 12h76a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8z" fill="color-mix(in srgb, var(--mk-deep) 45%, var(--paper))" /><rect x="34" y="24" width="52" height="40" rx="6" className="mk-media-card" /><rect x="92" y="28" width="52" height="40" rx="6" className="mk-media-card" /><path d="M54 36v16l14-8z" fill="var(--mk-deep)" /><Wave x={101} y={48} w={38} scale={0.6} /><path d="M20 62h136v42a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8z" fill="var(--mk-deep)" /></Art>;
export const VoiceArt = () => <Art><rect x="74" y="18" width="28" height="54" rx="14" fill="var(--mk-deep)" /><path d="M62 56v4a26 26 0 0 0 52 0v-4M88 86v14M72 100h32" fill="none" stroke="var(--mk-deep)" strokeWidth="5" strokeLinecap="round" /><Wave x={18} y={62} w={36} scale={0.7} /><Wave x={124} y={62} w={36} scale={0.7} /></Art>;
