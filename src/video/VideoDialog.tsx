import type { ReactNode } from "react";
import { Window } from "../components/Window";

/** A window over the video editor: the shared frame. Its buttons go in <WinActions>. */
export function VideoDialog({ name, onClose, closeDisabled, children }: { name: string; onClose: () => void; closeDisabled?: boolean; children: ReactNode }) {
  return <Window title={name} size="sm" className="vx-window" contained="keys" onClose={onClose} closeDisabled={closeDisabled}>{children}</Window>;
}
