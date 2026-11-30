import { createContext, useContext } from "react";
import { Copy, Scissors, ClipboardPaste } from "lucide-react";
import type {
  DamageClipboardItem,
  DamageDestination,
  DamageEvent,
} from "./damage-transfer";
import type { Skill } from "./model";
export const DamageClipboard = createContext<{
  item: DamageClipboardItem | null;
  stage: (item: DamageClipboardItem) => void;
  pasteDefinition: (dest: DamageDestination) => void;
  pasteEvent: (time: number) => boolean;
}>({
  item: null,
  stage: () => {},
  pasteDefinition: () => {},
  pasteEvent: () => false,
});
export function DamageActions({
  skill,
  event,
}: {
  skill: Skill;
  event?: DamageEvent;
}) {
  const { stage } = useContext(DamageClipboard);
  if (skill.kind !== "damage") return null;
  return (
    <>
      {(["copy", "cut"] as const).map((mode) => {
        const label =
          (mode === "copy" ? "复制" : "剪切") +
          (event ? "事件 " : "伤害定义 ") +
          skill.name;
        const Icon = mode === "copy" ? Copy : Scissors;
        return (
          <button
            key={mode}
            type="button"
            className="icon-btn"
            aria-label={label}
            title={label}
            onClick={() =>
              stage(
                event
                  ? { mode, kind: "event", event }
                  : { mode, kind: "definition", skill },
              )
            }
          >
            <Icon size={14} />
          </button>
        );
      })}
    </>
  );
}
export function PasteDamage({ dest }: { dest: DamageDestination }) {
  const clip = useContext(DamageClipboard);
  if (clip.item?.kind !== "definition") return null;
  return (
    <button
      type="button"
      className="btn small-btn"
      title={clip.item.skill.name}
      onClick={() => clip.pasteDefinition(dest)}
    >
      <ClipboardPaste size={14} />
      粘贴伤害事件
    </button>
  );
}
