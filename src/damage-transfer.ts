import { copyTimelineEvent } from "./timeline-batch";
import { defaultSkillName, uniqueName } from "./effect-names";
import {
  skillGroup,
  sortedTimeline,
  uid,
  type Skill,
  type SkillGroup,
  type Project,
  type TimelineEvent,
} from "./model";
export type DamageEvent = Extract<TimelineEvent, { kind: "skill" }>;
export type DamageClipboardItem = { mode: "copy" | "cut" } & (
  { kind: "definition"; skill: Skill } | { kind: "event"; event: DamageEvent }
);
export type DamageDestination = {
  characterId: string;
  group: SkillGroup;
  rank?: number;
};
export function pasteDamageDefinition(
  p: Project,
  item: Extract<DamageClipboardItem, { kind: "definition" }>,
  dest: DamageDestination,
): Project {
  const copy = item.mode === "copy",
    s = copy ? item.skill : p.skills.find((s) => s.id === item.skill.id);
  if (
    !s ||
    s.kind !== "damage" ||
    !p.characters.some((c) => c.id === dest.characterId)
  )
    throw Error("伤害事件或目标角色已移除");
  const next = structuredClone(s),
    id = copy ? uid() : s.id;
  if (copy) delete next.presetOwnerId;
  next.id = id;
  next.characterId = dest.characterId;
  next.requiredRank = dest.rank;
  next.group = dest.rank ? skillGroup(s) : dest.group;
  if (next.characterId !== s.characterId || next.group !== skillGroup(s))
    delete next.iconName;
  const effectIds = new Map(s.effects.map((e) => [e.id, copy ? uid() : e.id]));
  const keys = new Map(
    s.effects.map((e) => [
      "skill-" + s.id + "-" + e.id,
      "skill-" + id + "-" + effectIds.get(e.id),
    ]),
  );
  next.effects = next.effects.map((e) => ({
    ...e,
    id: effectIds.get(e.id)!,
    sourceId: dest.characterId,
    variableCharacterId:
      e.variableCharacterId === s.characterId
        ? dest.characterId
        : e.variableCharacterId,
    targetIds: [
      ...new Set(
        e.targetIds.map((c) => (c === s.characterId ? dest.characterId : c)),
      ),
    ],
    boundSkillIds: e.boundSkillIds?.map((k) => (k === s.id ? id : k)),
    levelSkillId: e.levelSkillId === s.id ? id : e.levelSkillId,
    skillFilter:
      e.skillFilter?.id === s.id ? { ...e.skillFilter, id } : e.skillFilter,
    durationTarget: e.durationTarget
      ? (keys.get(e.durationTarget) ?? e.durationTarget)
      : undefined,
  }));
  next.name =
    next.nameMode === "auto"
      ? defaultSkillName(p.characters, next, p.skills)
      : copy
        ? uniqueName(
            next.name || "伤害事件",
            p.skills
              .filter((x) => x.characterId === dest.characterId)
              .map((x) => x.name),
          )
        : next.name;
  return {
    ...p,
    skills: copy
      ? [...p.skills, next]
      : p.skills.map((old) => (old.id === id ? next : old)),
  };
}
export function pasteDamageEvent(
  p: Project,
  item: Extract<DamageClipboardItem, { kind: "event" }>,
  time: number,
): Project {
  if (!Number.isFinite(time) || time < 0) throw Error("请输入有效的起始时间");
  const copy = item.mode === "copy";
  const e = copy
    ? item.event
    : (item.event.generatedBy
        ? sortedTimeline(p.timeline, true)
        : p.timeline
      ).find((row) => row.id === item.event.id);
  if (
    e?.kind !== "skill" ||
    !p.skills.some((s) => s.id === e.skillId && s.kind === "damage")
  )
    throw Error("原伤害事件或技能已移除");
  if (!copy && !e.generatedBy)
    return {
      ...p,
      timeline: p.timeline.map((row) =>
        row.id === e.id ? { ...e, time } : row,
      ),
    };
  const pasted = copyTimelineEvent(e);
  if (pasted.kind !== "skill") throw Error("请选择伤害事件");
  // A generated hit becomes a standalone cast. A cut suppresses just that occurrence.
  if (e.generatedBy) {
    delete pasted.generatedBy;
    delete pasted.disabledOccurrences;
  }
  const timeline =
    !copy && e.generatedBy
      ? p.timeline.map((row) =>
          row.id === e.generatedBy
            ? {
                ...row,
                disabledOccurrences: [
                  ...new Set([...(row.disabledOccurrences ?? []), e.id]),
                ],
              }
            : row,
        )
      : p.timeline;
  return { ...p, timeline: [...timeline, { ...pasted, time }] };
}
