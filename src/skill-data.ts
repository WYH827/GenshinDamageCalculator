import { z } from "zod";
import catalog from "./data/skill-db-index.json";
import {
  LEVELS,
  effect,
  skill,
  levelEffectRow,
  levelEffectUnit,
  isIndependentEffect,
  type Effect,
  type Project,
  type SkillGroup,
} from "./model";
import { realtimeConfig } from "./effect-catalog";
import { defaultSkillName } from "./effect-names";
import { databaseSkillIcon } from "./ability-icons";

export const SKILL_DATABASE = [...catalog].sort((a, b) =>
  a.name.localeCompare(b.name, "zh-CN"),
);
const blocks = z.array(
  z.object({
    slot: z.string(),
    name: z.string(),
    labels: z.array(z.string()),
    params: z.record(z.string(), z.array(z.number().finite())),
  }),
);
export type SkillParameter = {
  id: string;
  group: SkillGroup;
  talent: string;
  sourceKey?: string;
  iconName?: string;
  label: string;
  pattern: string;
  values: number[];
  unit: "percent" | "flat";
  seconds: boolean;
  constant: boolean;
};
export function isImportableParameter(name: string) {
  return !/冷却|(?:恢复|返还|消耗)(?:元素)?能量|(?:元素)?能量(?:恢复|消耗)|元素能量$/.test(
    name,
  );
}
export function skillParameters(
  raw: unknown,
  sourceKey?: string,
): SkillParameter[] {
  return blocks.parse(raw).flatMap((block) =>
    block.labels.flatMap((label, index) => {
      const [name, formula] = label.split("|");
      if (!formula || !isImportableParameter(name)) return [];
      const placeholder = /\{(param\d+):([A-Z0-9]+)\}/g;
      const fields = [...formula.matchAll(placeholder)];
      let position = 0;
      const pattern = formula.replace(
        placeholder,
        (_match, _key, format: string) =>
          "[" + ++position + "]" + (format.endsWith("P") ? "%" : ""),
      );
      return fields.map(([token, key, format], part): SkillParameter => {
        const data = block.params[key];
        if (!data || (data.length !== 15 && data.length !== 1))
          throw Error("技能资料的等级表不完整：" + block.name + " · " + name);
        const percent = format.endsWith("P"),
          seconds =
            !percent &&
            (formula
              .slice(fields[part].index! + token.length)
              .startsWith("秒") ||
              /持续时间|冷却时间|间隔/.test(name));
        const group =
          block.slot === "combat1"
            ? "普攻"
            : block.slot === "combat3"
              ? "大招"
              : "战技";
        return {
          id: block.slot + "-" + index + "-" + part,
          group,
          talent: block.name,
          sourceKey,
          iconName: sourceKey
            ? databaseSkillIcon(sourceKey, block.slot)
            : undefined,
          label: name + (fields.length > 1 ? " · 分项 " + (part + 1) : ""),
          pattern,
          unit: percent ? "percent" : "flat",
          seconds,
          constant: data.length === 1,
          values: LEVELS.map((_, i) =>
            Number(((data[i] ?? data[0]) * (percent ? 100 : 1)).toFixed(8)),
          ),
        };
      });
    }),
  );
}
export async function readSkillData(key: string, signal: AbortSignal) {
  if (!SKILL_DATABASE.some((c) => c.key === key)) throw Error("请选择资料角色");
  const r = await fetch(
    import.meta.env.BASE_URL +
      "skill-data/" +
      encodeURIComponent(key) +
      ".json",
    { signal },
  );
  if (!r.ok) throw Error("读取技能资料失败，请重试");
  return skillParameters(await r.json(), key);
}
export type SkillMapping = {
  rowId: string;
  kind: "damage" | "effect";
  skillId: string;
  effectId: string;
  field: "value" | "duration";
};
export const newMapping = (row: SkillParameter): SkillMapping => ({
  rowId: row.id,
  kind:
    row.unit === "percent" &&
    /伤害/.test(row.label) &&
    !/提升|加成/.test(row.label)
      ? "damage"
      : "effect",
  skillId: "",
  effectId: "",
  field: row.seconds ? "duration" : "value",
});
export function importSkillParameters(
  p: Project,
  characterId: string,
  rows: SkillParameter[],
  mappings: SkillMapping[],
): Project {
  const character = p.characters.find((c) => c.id === characterId);
  if (!character || !mappings.length) throw Error("请选择角色和要导入的数值");
  const skills = [...p.skills],
    writes = new Set<string>();
  for (const m of mappings) {
    const row = rows.find((r) => r.id === m.rowId);
    if (
      !row ||
      row.values.length !== 15 ||
      row.values.some((v) => !Number.isFinite(v))
    )
      throw Error("缺少完整等级表");
    if (
      m.kind === "damage" &&
      (row.unit !== "percent" || row.values.some((v) => v < 0))
    )
      throw Error("伤害倍率需要非负百分数");
    const idx = skills.findIndex((s) => s.id === m.skillId);
    if (
      m.skillId &&
      (idx < 0 ||
        skills[idx].characterId !== characterId ||
        skills[idx].kind !== m.kind)
    )
      throw Error("目标技能已变化，请重新选择");
    const label = row.talent + " · " + row.label;
    const s =
      idx < 0
        ? {
            ...skill(characterId),
            name: "",
            nameMode: "auto" as const,
            importedLabel: label,
            kind: m.kind,
            group: row.group,
          }
        : structuredClone(skills[idx]);
    if (idx < 0)
      s.damage = { ...s.damage, attack: row.group, element: character.element };
    if (idx < 0)
      s.name = defaultSkillName(
        p.characters,
        s,
        skills,
        row.sourceKey
          ? catalog.find((c) => c.key === row.sourceKey)?.name
          : undefined,
      );
    if (row.iconName) s.iconName = row.iconName;
    let dest = s.id;
    if (m.kind === "damage") {
      s.multiplier = row.values[0];
      s.multipliers = [...row.values];
    } else {
      const old = s.effects.find((e) => e.id === m.effectId);
      if (m.effectId && !old) throw Error("目标效果已变化，请重新选择");
      const e: Effect = old
        ? { ...old }
        : {
            ...effect(characterId),
            enabled: false,
            nameMode: "auto",
            importedParameter: row.label,
            boundSkillIds: [s.id],
            category: "realtime",
            unit: row.unit,
          };
      if (
        m.field === "duration" &&
        (row.unit !== "flat" ||
          row.values.some((v) => v < 0) ||
          (e.category ?? (e.global ? "global" : "realtime")) === "global")
      )
        throw Error("持续时间需要实时效果和非负秒数");
      if (m.field === "value" && old && old.valueMode !== "number")
        throw Error("请选择固定数值效果，或新建效果");
      if (
        m.field === "value" &&
        old &&
        levelEffectUnit(old, { ...levelEffectRow(old, 1), unit: row.unit }) !==
          row.unit
      )
        throw Error("所选效果的数值单位与资料不一致");
      if (
        m.field === "value" &&
        old &&
        (old.fixedRankBonus ||
          (old.type === "改变技能等级" &&
            row.values.some((v) => !Number.isInteger(v))) ||
          (isIndependentEffect(old.type) && row.values.some((v) => v < 0)))
      )
        throw Error("所选效果不能使用这组数值");
      dest += ":" + e.id + ":" + m.field;
      if (!old) e.realtime = realtimeConfig(e);
      e.levelValues = row.values.map((v, i) => ({
        ...levelEffectRow(e, i + 1),
        ...(m.field === "duration"
          ? { duration: v }
          : { value: v, unit: row.unit }),
      }));
      if (m.field === "value") {
        e.value = row.values[0];
        e.unit = row.unit;
      } else {
        e.duration = row.values[0];
        e.realtime = { ...realtimeConfig(e), duration: row.values[0] };
      }
      s.effects = old
        ? s.effects.map((x) => (x.id === old.id ? e : x))
        : [...s.effects, e];
    }
    if (writes.has(dest)) throw Error("两条数值指向同一个字段，请分别选择目标");
    writes.add(dest);
    if (idx < 0) skills.push(s);
    else skills[idx] = s;
  }
  const sourceKey = rows.find((row) => row.id === mappings[0].rowId)?.sourceKey;
  return {
    ...p,
    skills,
    characters: sourceKey
      ? p.characters.map((c) =>
          c.id === characterId ? { ...c, abilityIconKey: sourceKey } : c,
        )
      : p.characters,
  };
}
