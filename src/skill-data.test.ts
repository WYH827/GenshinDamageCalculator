import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  SKILL_DATABASE,
  skillParameters,
  isImportableParameter,
  importSkillParameters,
  newMapping,
} from "./skill-data";
import { newProject, skill, effect, LEVELS, levelEffectRow } from "./model";
import { parseProject } from "./storage";
const file = (key: string) =>
  JSON.parse(readFileSync("public/skill-data/" + key + ".json", "utf8"));
describe("bundled skill data", () => {
  it("reads each displayed operand for every character, including fixed parameters", () => {
    for (const c of SKILL_DATABASE) {
      const raw = file(c.key) as { labels: string[] }[],
        rows = skillParameters(raw, c.key);
      const operands = raw
        .flatMap((b) => b.labels)
        .filter((l) => isImportableParameter(l.split("|")[0]))
        .join("")
        .match(/\{param\d+:/g)!.length;
      expect(rows.length, c.key).toBe(operands);
      expect(rows.every((r) => r.iconName && r.sourceKey === c.key)).toBe(true);
      expect(new Set(rows.map((r) => r.id)).size).toBe(operands);
      expect(
        rows.every(
          (r) => r.values.length === 15 && r.values.every(Number.isFinite),
        ),
      ).toBe(true);
      expect(
        rows
          .filter((r) => r.constant)
          .every((r) => new Set(r.values).size === 1),
      ).toBe(true);
    }
  });
  it("skips cooldowns and energy costs but retains interval, duration, and energy-based damage", () => {
    const rows = skillParameters(file("furina"), "furina");
    expect(
      rows.some((r) => r.label === "冷却时间" || r.label === "元素能量"),
    ).toBe(false);
    expect(rows.some((r) => r.label === "持续时间" && r.seconds)).toBe(true);
    expect(
      ["每层能量伤害", "元素充能效率提升", "伤害间隔"].every(
        isImportableParameter,
      ),
    ).toBe(true);
    const r = rows.find((r) => r.label === "海薇玛夫人伤害")!,
      p = newProject();
    const next = parseProject(
      importSkillParameters(p, p.characters[0].id, rows, [newMapping(r)]),
    );
    expect(next.skills[0].name).toBe("芙宁娜-战技-孤心沙龙 · 海薇玛夫人伤害");
    expect(next.skills[0].iconName).toBe(r.iconName);
    expect(next.characters[0].abilityIconKey).toBe("furina");
  });
  it("retains separate ratios, the original formula and hit count for a mixed scaling skill", () => {
    const parts = skillParameters(file("alhaitham")).filter((r) =>
      r.label.startsWith("2枚光幕攻击伤害"),
    );
    expect(parts).toHaveLength(2);
    expect(parts[0].pattern).toBe("([1]%攻击力+[2]%元素精通)*2");
    expect(parts[0].values).not.toEqual(parts[1].values);
  });
  it("updates an existing skill and effect table atomically, preserving IDs, settings and other level fields", () => {
    const p = newProject(),
      c = p.characters[0],
      s = skill(c.id),
      b = { ...skill(c.id), kind: "effect" as const };
    const e = effect(c.id);
    e.levelValues = LEVELS.map((n) => ({
      ...levelEffectRow(e, n),
      duration: n,
    }));
    b.effects = [e];
    s.damage.scaling = "生命值";
    s.name = "保留技能";
    p.skills = [s, b];
    p.timeline = [{ id: "cast", kind: "skill", time: 1, skillId: s.id }];
    const rows = skillParameters(file("furina")),
      r = rows.find((r) => r.label === "海薇玛夫人伤害")!,
      d = rows.find((r) => r.label === "持续时间")!;
    expect(r.values[0]).toBe(3.232);
    expect(r.values[14]).toBe(7.676);
    const damage = { ...newMapping(r), kind: "damage" as const, skillId: s.id };
    const value = {
      ...newMapping(r),
      kind: "effect" as const,
      skillId: b.id,
      effectId: e.id,
    };
    const dur = {
      ...newMapping(d),
      kind: "effect" as const,
      skillId: b.id,
      effectId: e.id,
    };
    const after = importSkillParameters(p, c.id, rows, [damage, value, dur]);
    expect(after.skills[0]).toMatchObject({
      id: s.id,
      name: s.name,
      multipliers: r.values,
      damage: s.damage,
    });
    const updated = after.skills[1].effects[0];
    expect(updated.levelValues?.map((v) => v.value)).toEqual(r.values);
    expect(updated.levelValues?.map((v) => v.duration)).toEqual(d.values);
    expect(parseProject(after).timeline[0]).toMatchObject(p.timeline[0]);
    expect(() =>
      importSkillParameters(p, c.id, rows, [damage, damage]),
    ).toThrow("同一个字段");
    expect(e.levelValues.map((r) => r.duration)).toEqual(LEVELS);
    expect(s.multipliers).toBeUndefined();
    const added = importSkillParameters(p, c.id, rows, [
      { ...newMapping(r), kind: "effect" },
    ]);
    expect(added.skills.at(-1)?.effects[0]).toMatchObject({
      enabled: false,
      boundSkillIds: [added.skills.at(-1)!.id],
    });
  });
});
