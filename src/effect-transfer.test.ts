import { it, expect } from "vitest";
import { effect, skill, newProject, LEVELS, levelEffectRow } from "./model";
import { defaultTiming, skillBoundEffects } from "./effect-catalog";
import { globalEffects } from "./effect-state";
import { resolvePanelsFromEffects } from "./panels";
import { transferEffect, locationKey } from "./effect-transfer";
import { syncProjectName, syncEffectNames } from "./effect-names";
import { parseProject } from "./storage";
it("moving a skill effect preserves manual casts, overrides, disabled children, duration targets and level ownership", () => {
  const p = newProject(),
    [c, d] = p.characters,
    s = { ...skill(c.id), kind: "effect" as const };
  const e = {
    ...effect(c.id),
    target: "self" as const,
    boundSkillIds: [s.id],
    levelValues: LEVELS.map((n) => ({
      ...levelEffectRow(effect(c.id), n),
      value: n * 2,
    })),
  };
  s.effects = [e];
  p.skills = [s];
  const source = { kind: "skill" as const, ownerId: s.id },
    dest = { kind: "artifact" as const, ownerId: p.artifacts[1].id };
  const old = locationKey(source, e.id),
    key = locationKey(dest, e.id);
  p.globals = [
    {
      ...effect(c.id, true),
      type: "改变效果默认持续时间",
      durationTarget: old,
    },
  ];
  const timing = defaultTiming(e);
  p.timeline = [
    {
      kind: "skill",
      id: "cast",
      time: 1,
      skillId: s.id,
      effectUsePresets: { [e.id]: false },
      effectTimings: { [e.id]: timing },
      disabledEffectKeys: [old],
    },
    { kind: "effectTrigger", id: "trigger", time: 2, effectKey: old, timing },
  ];
  const staged = { location: source, mode: "cut" as const, effect: e };
  const next = transferEffect(p, staged, dest);
  expect(next.skills[0].effects).toEqual([]);
  expect(p.skills[0].effects).toEqual([e]);
  expect(next.artifacts[1].effects[0]).toMatchObject({
    id: e.id,
    sourceId: d.id,
    variableCharacterId: d.id,
    levelSkillId: s.id,
  });
  expect(next.globals[0].durationTarget).toBe(key);
  expect(next.timeline[0]).toMatchObject({
    effectUsePresets: { [key]: false },
    effectTimings: { [key]: timing },
    disabledEffectKeys: [key],
  });
  expect(next.timeline[0].effectTimings).not.toHaveProperty(e.id);
  expect(parseProject(next).timeline[1]).toMatchObject({ effectKey: key });
  expect(skillBoundEffects(next, s.id).map((x) => x.key)).toContain(key);
  const levelled = next.artifacts[1].effects[0];
  next.characters[0].skillLevels = { 普攻: 6, 战技: 6, 大招: 6 };
  levelled.category = "global";
  levelled.global = true;
  expect(
    resolvePanelsFromEffects(next, "", globalEffects(next)).evaluate(
      levelled,
      "live",
    ),
  ).toBe(12);
});
it("copies create independent definitions and preserve explicit self targeting in the environment", () => {
  const p = newProject(),
    w = p.weapons[0],
    e = { ...effect(w.characterId), target: "self" as const };
  w.effects = [e];
  const next = transferEffect(
    p,
    { mode: "copy", effect: e, location: { kind: "weapon", ownerId: w.id } },
    { kind: "global" },
  );
  expect(next.weapons[0].effects[0]).toEqual(e);
  expect(next.globals[0]).toMatchObject({
    sourceId: "",
    target: "custom",
    targetIds: [w.characterId],
    category: "realtime",
  });
  expect(next.globals[0].id).not.toBe(e.id);
  expect(() => parseProject(next)).not.toThrow();
});
it("automatic names distinguish equal effects and follow the team while custom names persist", () => {
  const p = newProject(),
    c = p.characters[0],
    w = p.weapons[0];
  c.name = "芙宁娜";
  w.name = "试验剑";
  w.effects = [effect(c.id), effect(c.id)];
  const names = syncEffectNames(p).weapons[0].effects.map((e) => e.name);
  expect(names).toEqual([
    "芙宁娜-武器-试验剑 · 全队 攻击力",
    "芙宁娜-武器-试验剑 · 全队 攻击力 2",
  ]);
  const named = syncProjectName(p);
  expect(named.name).toBe("芙宁娜队");
  c.short = "芙";
  expect(syncProjectName(named).name).toBe("芙队");
  expect(syncProjectName({ ...p, name: "手动命名" }).name).toBe("手动命名");
});
