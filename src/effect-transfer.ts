import {
  effectCatalog,
  environmentEffect,
  isGlobalEffect,
  type EffectSourceKind,
} from "./effect-catalog";
import {
  uid,
  type Effect,
  type Project,
  type Talent,
  type TimelineEvent,
} from "./model";

export type EffectLocation = {
  kind: EffectSourceKind;
  ownerId?: string;
  seed?: Talent;
};
export type StagedEffect = {
  mode: "copy" | "cut";
  location: EffectLocation;
  effect: Effect;
};
export const locationKey = (loc: EffectLocation, id: string) =>
  [loc.kind, loc.ownerId, id].filter(Boolean).join("-");
const fields = {
  weapon: "weapons",
  artifact: "artifacts",
  skill: "skills",
  talent: "talents",
  constellation: "talents",
} as const;
export function hasLocation(p: Project, loc: EffectLocation) {
  return (
    loc.kind === "custom" ||
    loc.kind === "global" ||
    p[fields[loc.kind]].some((o) => o.id === loc.ownerId) ||
    !!loc.seed
  );
}
function writeEffects(
  p: Project,
  loc: EffectLocation,
  edit: (items: Effect[]) => Effect[],
): Project {
  if (loc.kind === "global") return { ...p, globals: edit(p.globals) };
  if (loc.kind === "custom")
    return { ...p, customEffects: edit(p.customEffects ?? []) };
  const field = fields[loc.kind];
  if (loc.seed && !p.talents.some((t) => t.id === loc.ownerId))
    return {
      ...p,
      talents: [...p.talents, { ...loc.seed, effects: edit(loc.seed.effects) }],
    };
  return {
    ...p,
    [field]: p[field].map((o) =>
      o.id === loc.ownerId ? { ...o, effects: edit(o.effects) } : o,
    ),
  };
}
export function preparePaste(
  staged: StagedEffect,
  dest: EffectLocation,
  characterId: string,
  source = staged.effect,
): Effect {
  const copy = structuredClone(source);
  if (staged.mode === "copy") {
    copy.id = uid();
    delete copy.fixedRankBonus;
  }
  const oldCharacter = copy.sourceId;
  copy.category = isGlobalEffect(copy, staged.location.kind === "global")
    ? "global"
    : "realtime";
  copy.global = copy.category === "global";
  if (dest.kind !== "custom" && dest.kind !== "global") {
    copy.sourceId = characterId;
    if (copy.variableCharacterId === oldCharacter)
      copy.variableCharacterId = characterId;
    copy.targetIds = [
      ...new Set(
        copy.targetIds.map((id) => (id === oldCharacter ? characterId : id)),
      ),
    ];
  }
  if (copy.levelValues) {
    if (dest.kind === "skill") delete copy.levelSkillId;
    else
      copy.levelSkillId =
        copy.levelSkillId ??
        (staged.location.kind === "skill"
          ? staged.location.ownerId
          : undefined);
  }
  if (
    dest.kind === "skill" &&
    (!copy.boundSkillIds ||
      (staged.mode === "copy" &&
        staged.location.kind !== "skill" &&
        !copy.boundSkillIds.length))
  ) {
    copy.boundSkillIds = [dest.ownerId!];
  } else if (
    dest.kind === "skill" &&
    staged.location.kind === "skill" &&
    copy.boundSkillIds
  ) {
    copy.boundSkillIds = [
      ...new Set(
        copy.boundSkillIds.map((id) =>
          id === staged.location.ownerId ? dest.ownerId! : id,
        ),
      ),
    ];
  } else if (staged.location.kind === "skill" && !copy.boundSkillIds) {
    copy.boundSkillIds = [staged.location.ownerId!];
  }
  delete copy.whileParentOff;
  return dest.kind === "global" ? environmentEffect(copy) : copy;
}
function renameKeys<T>(
  values: Record<string, T> | undefined,
  keys: string[],
  next: string,
) {
  if (!values || !keys.some((k) => k in values)) return values;
  const result = { ...values };
  const value = values[keys.find((k) => k in values)!];
  for (const k of keys) delete result[k];
  result[next] = value;
  return result;
}
function redirectEvent(
  e: TimelineEvent,
  from: string,
  to: string,
  staged: StagedEffect,
): TimelineEvent {
  const keys = [from];
  if (
    e.kind === "skill" &&
    staged.location.kind === "skill" &&
    e.skillId === staged.location.ownerId
  )
    keys.push(staged.effect.id);
  return {
    ...e,
    ...((e.kind === "stacks" || e.kind === "effectTrigger") &&
    e.effectKey === from
      ? { effectKey: to }
      : {}),
    ...(e.stackCounts
      ? { stackCounts: renameKeys(e.stackCounts, keys, to) }
      : {}),
    ...(e.effectTimings
      ? { effectTimings: renameKeys(e.effectTimings, keys, to) }
      : {}),
    ...(e.effectUsePresets
      ? { effectUsePresets: renameKeys(e.effectUsePresets, keys, to) }
      : {}),
    ...(e.disabledEffectKeys
      ? {
          disabledEffectKeys: e.disabledEffectKeys.map((k) =>
            keys.includes(k) ? to : k,
          ),
        }
      : {}),
  };
}
export function transferEffect(
  p: Project,
  staged: StagedEffect,
  dest: EffectLocation,
): Project {
  if (!hasLocation(p, dest)) throw Error("目标来源已删除");
  const catalog = effectCatalog(p),
    oldKey = locationKey(staged.location, staged.effect.id);
  const live = catalog.find((e) => e.key === oldKey);
  if (staged.mode === "cut" && (!live || live.effect.fixedRankBonus))
    throw Error("原效果不可移动，请重新选择");
  const owner =
    dest.kind === "global" || dest.kind === "custom"
      ? undefined
      : (p[fields[dest.kind]].find((o) => o.id === dest.ownerId) ?? dest.seed);
  const source = staged.mode === "cut" ? live!.effect : staged.effect;
  if (
    source.levelValues &&
    staged.location.kind === "skill" &&
    dest.kind !== "skill" &&
    !p.skills.some((s) => s.id === staged.location.ownerId)
  )
    throw Error("请先保存来源技能，以便粘贴的效果读取技能等级");
  const value = preparePaste(
    staged,
    dest,
    owner?.characterId ?? source.sourceId,
    source,
  );
  if (owner && "enabled" in owner && owner.enabled === false)
    value.enabled = false;
  const newKey = locationKey(dest, value.id);
  if (oldKey !== newKey && catalog.some((e) => e.key === newKey))
    value.id = uid();
  let next =
    staged.mode === "cut"
      ? writeEffects(p, staged.location, (items) =>
          items.filter((e) => e.id !== source.id),
        )
      : p;
  next = writeEffects(next, dest, (items) => [...items, value]);
  const key = locationKey(dest, value.id);
  if (staged.mode !== "cut" || key === oldKey) return next;
  // Trigger events, per-cast overrides and duration modifiers refer to the catalog key.
  const redirect = (e: Effect) =>
    e.durationTarget === oldKey ? { ...e, durationTarget: key } : e;
  return {
    ...next,
    timeline: next.timeline.map((e) => redirectEvent(e, oldKey, key, staged)),
    globals: next.globals.map(redirect),
    customEffects: next.customEffects?.map(redirect),
    skills: next.skills.map((o) => ({
      ...o,
      effects: o.effects.map(redirect),
    })),
    talents: next.talents.map((o) => ({
      ...o,
      effects: o.effects.map(redirect),
    })),
    weapons: next.weapons.map((o) => ({
      ...o,
      effects: o.effects.map(redirect),
    })),
    artifacts: next.artifacts.map((o) => ({
      ...o,
      effects: o.effects.map(redirect),
    })),
  };
}
