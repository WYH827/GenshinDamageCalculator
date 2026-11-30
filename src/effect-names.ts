import {
  skillGroup,
  type Skill,
  isEnemyEffect,
  isDamageEffect,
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

export function defaultSkillName(
  characters: Character[],
  s: Skill,
  siblings: Skill[],
  sourceName?: string,
) {
  const index = characters.findIndex((c) => c.id === s.characterId);
  const owner =
    characters[index]?.name ||
    sourceName ||
    (s.importedLabel && s.name?.split("-")[0]) ||
    (index < 0 ? "角色" : charName(characters[index], index));
  const group = s.requiredRank ? s.requiredRank + "命" : skillGroup(s);
  const action =
    s.importedLabel ||
    (s.kind === "damage"
      ? s.damage.special +
        s.damage.element +
        (s.damage.element === "物理" ? "" : "元素") +
        "伤害"
      : s.kind === "empty"
        ? "不造成伤害"
        : "提供效果");
  return uniqueName(
    [owner, group, action].join("-"),
    siblings
      .filter((o) => o.id !== s.id && o.characterId === s.characterId)
      .map((o) => o.name),
  );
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
  const isSkill = ["技能", "普攻", "战技", "大招"].includes(sourceType);
  const clean = suffix.replace(/^[-·\s]+/, "");
  const base =
    isSkill && character && name.startsWith(character + "-" + sourceType + "-")
      ? name
      : [character, sourceType, clean === sourceType ? "" : clean]
          .filter(Boolean)
          .join("-");
  if (!value) return base;
  const sameSource = siblings.filter(
    (e) => e.sourceId === value.sourceId || sourceType === "环境/元素共鸣",
  );
  const describe = (e: Effect) => {
    const target = isEnemyEffect(e.type)
      ? "敌方"
      : {
          team: "全队",
          self: "自身",
          foreground: "前台",
          elements: e.targetElements.join("/") + "元素队员",
          custom:
            characters
              .filter((c) => e.targetIds.includes(c.id))
              .map((c) => charName(c, characters.indexOf(c)))
              .join("/") || "指定队友",
        }[e.target];
    const restriction =
      e.type === "敌方抗性" ||
      isDamageEffect(e.type) ||
      ["暴击率", "暴击伤害"].includes(e.type)
        ? [
            e.damage.special,
            e.damage.element === "全部" ? "" : e.damage.element,
            e.damage.attack === "全部" ? "" : e.damage.attack,
          ]
            .filter(Boolean)
            .join("")
        : "";
    const type =
      e.type === "敌方抗性"
        ? "抗性"
        : e.type === "改变技能等级"
          ? (e.levelGroups?.join("/") || "技能") + "等级"
          : effectTypeName(e.type);
    const value =
      e.valueMode !== "number"
        ? "（随" + e.variableStat + "变化）"
        : e.levelValues
          ? "（随等级变化）"
          : e.value === 0
            ? ""
            : (e.type.startsWith("独立乘区")
                ? " ×"
                : e.value > 0
                  ? " +"
                  : " ") +
              e.value +
              (e.unit === "percent" ? "%" : "");
    return target + " " + restriction + type + value;
  };
  const context =
    value.importedParameter && !base.includes(value.importedParameter)
      ? base + " · " + value.importedParameter
      : base;
  const title = context + " · " + describe(value);
  const used = new Set(
    sameSource
      .filter((e) => e.id !== value.id && !automaticEffectName(e))
      .map((e) => e.name.trim()),
  );
  const position = sameSource.findIndex((e) => e.id === value.id);
  let skip = sameSource
    .slice(0, position < 0 ? sameSource.length : position)
    .filter(
      (e) =>
        automaticEffectName(e) &&
        e.importedParameter === value.importedParameter &&
        describe(e) === describe(value),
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
  const skills = p.skills.map((s) => ({ ...s }));
  for (const s of skills)
    if (s.nameMode === "auto")
      s.name = defaultSkillName(p.characters, s, skills);
  return {
    ...p,
    weapons: names(p.weapons, "武器"),
    artifacts: names(p.artifacts, "圣遗物"),
    talents: p.talents.map((t) => names([t], t.rank ? "命座" : "天赋")[0]),
    skills: skills.map(
      (s) => names([s], s.requiredRank ? "命座" : skillGroup(s))[0],
    ),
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
