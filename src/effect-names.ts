import {
  charName,
  effectTypeName,
  type Character,
  type Effect,
  type Project,
} from "./model";

export function uniqueName(base: string, existing: string[]) {
  const used = new Set(existing.map((n) => n.trim()));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(base + " " + n)) n++;
  return base + " " + n;
}

export function syncProjectName(p: Project): Project {
  if (
    p.nameMode === "custom" ||
    (!p.nameMode && p.name.trim() && p.name !== "未命名方案")
  )
    return p;
  const names = p.characters
    .map((c) => c.short.trim() || c.name.trim())
    .filter(Boolean);
  return {
    ...p,
    name: names.length ? names.join("·") + "队" : "未命名方案",
    nameMode: "auto",
  };
}

export function defaultEffectName(
  characters: Character[],
  sourceId: string,
  sourceType: string,
  ownerName = "",
  value?: Effect,
  siblings: Effect[] = [],
) {
  const index = characters.findIndex((c) => c.id === sourceId);
  const character = index < 0 ? "" : charName(characters[index], index);
  const name = ownerName.trim();
  const suffix =
    character && name.startsWith(character)
      ? name.slice(character.length).trimStart()
      : name;
  const base =
    character + (suffix.startsWith(sourceType) ? suffix : sourceType + suffix);
  if (!value) return base;
  const sameSource = siblings.filter(
    (e) => e.sourceId === value.sourceId || sourceType === "环境/元素共鸣",
  );
  if (
    suffix &&
    sameSource.filter((e) => automaticEffectName(e) || e.id === value.id)
      .length <= 1 &&
    !sameSource.some(
      (e) =>
        e.id !== value.id && !automaticEffectName(e) && e.name.trim() === base,
    )
  )
    return base;
  const describe = (e: Effect) =>
    (e.type === "敌方抗性"
      ? e.damage.element
      : {
          team: "全队",
          self: "自身",
          foreground: "前台",
          elements: e.targetElements.join("/"),
          custom: "指定队友",
        }[e.target]) +
    " " +
    effectTypeName(e.type);
  const title = base + " · " + describe(value);
  const used = new Set(
    sameSource
      .filter((e) => e.id !== value.id && !automaticEffectName(e))
      .map((e) => e.name.trim()),
  );
  const position = sameSource.findIndex((e) => e.id === value.id);
  let skip = sameSource
    .slice(0, position < 0 ? sameSource.length : position)
    .filter(
      (e) => automaticEffectName(e) && describe(e) === describe(value),
    ).length;
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? title : title + " " + n;
    if (used.has(candidate)) continue;
    if (skip === 0) return candidate;
    skip--;
  }
}
export const automaticEffectName = (e: Effect) =>
  e.nameMode === "auto" || (!e.nameMode && !e.name.trim());
export function namedEffect(e: Effect, defaultName: string): Effect {
  return automaticEffectName(e)
    ? { ...e, name: defaultName, nameMode: "auto" }
    : e;
}

/** Save automatic names with their current owner; never replace a custom name or ID. */
export function syncEffectNames(p: Project): Project {
  const names = <
    T extends { name: string; characterId: string; effects: Effect[] },
  >(
    owners: T[],
    type: string,
  ): T[] =>
    owners.map((o) => ({
      ...o,
      effects: o.effects.map((e) =>
        namedEffect(
          e,
          defaultEffectName(
            p.characters,
            o.characterId,
            type,
            o.name,
            e,
            o.effects,
          ),
        ),
      ),
    }));
  return {
    ...p,
    weapons: names(p.weapons, "武器"),
    artifacts: names(p.artifacts, "圣遗物"),
    talents: p.talents.map((t) => names([t], t.rank ? "命座" : "天赋")[0]),
    skills: names(p.skills, "技能"),
    globals: p.globals.map((e) =>
      namedEffect(
        e,
        defaultEffectName(p.characters, "", "环境/元素共鸣", "", e, p.globals),
      ),
    ),
    customEffects: (p.customEffects ?? []).map((e) =>
      namedEffect(
        e,
        defaultEffectName(
          p.characters,
          e.sourceId,
          "独立效果",
          "",
          e,
          p.customEffects,
        ),
      ),
    ),
  };
}
