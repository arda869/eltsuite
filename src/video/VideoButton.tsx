import { Children, type ButtonHTMLAttributes, type ReactNode } from "react";
import { UiIcon } from "../components/UiIcon";
const textOf = (children: ReactNode): string =>
  Children.toArray(children)
    .filter((c) => typeof c === "string" || typeof c === "number")
    .join("");
const tools: [RegExp, string][] = [
  [/^Save project$/, "videoSave"],
  [/^Save/, "videoSave"],
  [/^Export/, "export"],
  [/^Upload/, "upload"],
  [/^Record voice/, "mic"],
  [/^Stop recording/, "videoStop"],
  [/^Play$/, "videoPlay"],
  [/^Pause$/, "videoPause"],
  [/^Start$/, "prev"],
  [/^Undo$/, "videoUndo"],
  [/^Redo$/, "videoRedo"],
  [/^Split/, "videoSplit"],
  [/^Delete and close/, "videoRipple"],
  [/^Duplicate/, "copyall"],
  [/^Detach/, "videoDetach"],
  [/^Add caption$/, "videoCaptions"],
  [/caption/i, "videoCaptions"],
  [/^Remove clip/, "trash"],
  [/^Remove/, "trash"],
  [/^Pause for/, "videoPause"],
  [/^Share/, "groups"],
  [/^(Make|Generate|Draft|Recover script|Continue generation)/, "ai"],
  [/^Add|^Use script/, "plus"],
  [/^Cancel|^Close|^×$/, "videoClose"],
  [/^Back|^Move scene earlier/, "prev"],
  [/^Start a new/, "plus"],
  [/^Media$/, "archive"],
  [/^Characters$/, "person"],
  [/^Describe/, "videoSparkles"],
  [/^Script/, "videoCaptions"],
  [/^Keyboard/, "videoKeyboard"],
  [/^↑$/, "videoUp"],
  [/^Hide$/, "videoEye"],
  [/^M$/, "beep"],
];
export function VideoButton({
  children,
  icon,
  shortcut,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: string;
  shortcut?: string;
}) {
  const label = textOf(children),
    item = tools.find(([re]) => re.test(label)),
    name = icon || item?.[1] || "videoAction",
    hint = shortcut;
  if (
    props.className?.includes("vx-clip") ||
    props.className?.includes("vx-card")
  )
    return (
      <button type="button" {...props}>
        {children}
      </button>
    );
  return (
    <button
      type="button"
      {...props}
      className={["vx-button", props.className].filter(Boolean).join(" ")}
      title={
        props.title ||
        `${props["aria-label"] || label}${hint ? ` · ${hint}` : ""}`
      }
    >
      {name !== "none" && <UiIcon name={name} size={16} />}
      <span>{children}</span>
    </button>
  );
}
