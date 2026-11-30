import { createContext, useContext } from "react";
import { Copy, Scissors, ClipboardPaste } from "lucide-react";
import type { Effect } from "./model";
import { isGlobalEffect } from "./effect-catalog";
import type { EffectLocation, StagedEffect } from "./effect-transfer";
export const EffectClipboard = createContext<{
  staged: StagedEffect | null;
  hasOwner: (loc: EffectLocation) => boolean;
  stage: (
    mode: StagedEffect["mode"],
    location: EffectLocation,
    e: Effect,
  ) => void;
  paste: (location: EffectLocation) => boolean;
}>({
  staged: null,
  hasOwner: () => false,
  stage: () => {},
  paste: () => false,
});
export function EffectCopyButtons({
  location,
  e,
}: {
  location: EffectLocation;
  e: Effect;
}) {
  const clip = useContext(EffectClipboard);
  return (
    <>
      <button
        className="icon-btn"
        type="button"
        title="复制效果"
        aria-label={"复制效果 " + e.name}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          clip.stage("copy", location, e);
        }}
      >
        <Copy size={14} />
      </button>
      {!e.fixedRankBonus && clip.hasOwner(location) && (
        <button
          className="icon-btn"
          type="button"
          title="剪切效果（粘贴时移动）"
          aria-label={"剪切效果 " + e.name}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            clip.stage("cut", location, e);
          }}
        >
          <Scissors size={14} />
        </button>
      )}
    </>
  );
}
export function PasteEffect({
  location,
  onDraftCopy,
  onPasted,
}: {
  location: EffectLocation;
  onDraftCopy?: () => void;
  onPasted?: (category: "global" | "realtime") => void;
}) {
  const clip = useContext(EffectClipboard);
  if (!clip.staged) return null;
  const saved = clip.hasOwner(location),
    canPaste = saved || (!!onDraftCopy && clip.staged.mode === "copy");
  return (
    <button
      type="button"
      className="text-btn paste-effect"
      disabled={!canPaste}
      title={
        canPaste
          ? "粘贴：" + clip.staged.effect.name
          : "请先完成草稿编辑，再移动效果"
      }
      onClick={() => {
        if (!saved) {
          onDraftCopy?.();
          return;
        }
        if (clip.paste(location))
          onPasted?.(
            isGlobalEffect(
              clip.staged!.effect,
              clip.staged!.location.kind === "global",
            )
              ? "global"
              : "realtime",
          );
      }}
    >
      <ClipboardPaste size={14} />
      {location.kind === "custom" ? "粘贴为独立效果" : "粘贴效果"}
    </button>
  );
}
