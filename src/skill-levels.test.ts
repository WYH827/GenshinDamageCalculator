import { readFileSync, readdirSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  newProject,
  skill,
  effect,
  rankTalent,
  toggleTalent,
  LEVELS,
  levelEffectRow,
  type Effect,
  type TimelineEvent,
} from "./model";
import {
  defaultTiming,
  effectCatalog,
  realtimeConfig,
  upgradeRealtimeProject,
} from "./effect-catalog";
import { calculateProject } from "./damage-engine";
import { calculateOutsidePanels, createPanelResolver } from "./panels";
import { activeEffectsAt } from "./effect-state";
import { realtimeTimeline } from "./realtime-state";
import {
  characterPreset,
  applyCharacterBundle,
  parsePreset,
  parseProject,
} from "./storage";

function setup() {
  const p = newProject(),
    c = p.characters[0];
  c.name = "测试";
  c.atk = 100;
  c.skillLevels = { 普攻: 10, 战技: 10, 大招: 9 };
  const s = skill(c.id);
  s.group = "战技";
  s.multipliers = LEVELS.map((n) => n * 100);
  p.skills = [s];
  const hit = (time: number, id: string, skillId = s.id): TimelineEvent => ({
    kind: "skill",
    id,
    time,
    skillId,
  });
  const timed = (e: Effect, duration: number): Effect => ({
    ...e,
    category: "realtime",
    realtime: { ...realtimeConfig(e), duration },
  });
  const trigger = (
    id: string,
    time: number,
    e: Effect,
    usePreset = true,
  ): TimelineEvent => ({
    kind: "effectTrigger",
    id,
    time,
    effectKey: "custom-" + e.id,
    timing: { ...defaultTiming(e), duration: 2 },
    usePreset,
  });
  return { p, c, s, hit, timed, trigger };
}

describe("skill levels, constellation gates and duration presets", () => {
  it("uses each skill level's fixed or percentage unit in outside and live panels", () => {
    const { p, c, s, hit } = setup();
    c.atk = 200;
    const equippedAttack = createPanelResolver(p, "").resolve(
      c.id,
      "攻击力",
      "outside",
    );
    const buff: Effect = {
      ...effect(c.id),
      type: "攻击力",
      value: 10,
      unit: "flat",
      category: "global",
      outsideActive: true,
    };
    buff.levelValues = LEVELS.map((n) => ({
      ...levelEffectRow(buff, n),
      unit: n === 11 ? "percent" : "flat",
    }));
    s.effects = [buff];
    p.timeline = [hit(1, "damage")];
    expect(
      createPanelResolver(p, "damage").resolve(c.id, "攻击力", "outside"),
    ).toBe(equippedAttack + 10);
    p.globals.push({
      ...effect(c.id),
      type: "改变技能等级",
      levelGroups: ["战技"],
      unit: "flat",
      value: 1,
      category: "global",
      outsideActive: false,
    });
    const resolver = createPanelResolver(parseProject(p), "damage");
    expect(resolver.resolve(c.id, "攻击力", "outside")).toBe(
      equippedAttack + 10,
    );
    expect(resolver.resolve(c.id, "攻击力", "live")).toBe(equippedAttack + 20);
    expect(resolver.trace(buff).unit).toBe("percent");
  });
  it("keeps legacy team damage and timing identical at every base skill level until a table is edited", () => {
    const dir = "public/presets/方案预设/";
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const project = upgradeRealtimeProject(
        parseProject(JSON.parse(readFileSync(dir + file, "utf8"))),
      );
      const before = calculateProject(project);
      expect(before.failed).toBe(0);
      project.characters.forEach((c) => {
        c.skillLevels = { 普攻: 15, 战技: 9, 大招: 12 };
      });
      expect(calculateProject(project).rows.map((r) => r.expected)).toEqual(
        before.rows.map((r) => r.expected),
      );
    }
  });
  it("reads unlocked +3 and temporary levels once, bounds levels, and restores them at expiry", () => {
    const { p, c, s, hit, timed, trigger } = setup();
    const t = rankTalent(c, 3);
    t.effects[0].levelGroups = ["战技", "普攻"];
    p.talents = [t];
    c.constellation = "3";
    const boost = timed(
      {
        ...effect(c.id),
        type: "改变技能等级",
        levelGroups: ["战技"],
        value: 5,
        unit: "flat",
      },
      2,
    );
    p.customEffects = [boost];
    p.timeline = [
      hit(0, "before"),
      trigger("boost", 1, boost),
      hit(1, "now"),
      hit(3, "end"),
    ];
    expect(calculateOutsidePanels(p)[0].levels).toBe("13-13-9");
    expect(
      calculateProject(p).rows.map((r) => r.breakdown?.originalMultiplier),
    ).toEqual([1300, 1500, 1300]);
    c.constellation = "2";
    expect(createPanelResolver(p, "before").levelLabel(c.id, "live")).toBe(
      "10-10-9",
    );
    c.constellation = "3";
    p.talents = [toggleTalent(t, false)];
    expect(createPanelResolver(p, "before").level(c.id, "战技", "live")).toBe(
      10,
    );
    Object.assign(p.talents[0].effects[0], {
      enabled: true,
      whileParentOff: true,
    });
    expect(createPanelResolver(p, "before").level(c.id, "战技", "live")).toBe(
      13,
    );
    expect(s.multiplier).toBe(100);
  });
  it("selects formulas and snapshots default duration on a bound cast, with additive modifiers and explicit overrides", () => {
    const { p, c, s, hit, timed, trigger } = setup();
    const buff = timed(
      {
        ...effect(c.id),
        type: "元素精通",
        unit: "flat",
        valueMode: "base",
        advanced: true,
        boundSkillIds: [s.id],
      },
      1,
    );
    buff.levelValues = LEVELS.map((n) => ({
      ...levelEffectRow(buff, n),
      duration: n,
      formulas: [{ id: "r", condition: "", formula: "x * " + n }],
    }));
    s.effects = [buff];
    const key = "skill-" + s.id + "-" + buff.id;
    const add = {
      ...effect(c.id),
      type: "改变效果默认持续时间" as const,
      unit: "flat" as const,
      durationTarget: key,
      global: true,
      value: 2,
    };
    const cut = timed({ ...add, id: "cut", global: false, value: -3 }, 1);
    p.customEffects = [add, cut];
    const marker = skill(c.id);
    p.skills.push(marker);
    p.timeline = [
      trigger("mod", 0, cut),
      hit(0, "cast"),
      hit(8, "still", marker.id),
      hit(9, "end", marker.id),
      {
        kind: "effectTrigger",
        id: "custom",
        time: 10,
        effectKey: key,
        timing: { ...defaultTiming(buff), duration: 2 },
        usePreset: false,
      },
      hit(12, "customEnd", marker.id),
    ];
    expect(
      createPanelResolver(p, "cast").resolve(c.id, "元素精通", "live"),
    ).toBe(1000);
    const state = realtimeTimeline(p, { collect: true });
    expect(state.presetDurations.get("cast")?.get(key)).toBe(9);
    expect(
      state.changes.filter((x) => x.key === key).map((x) => x.time),
    ).toEqual([9, 12]);
    expect(activeEffectsAt(p, "still").some((x) => x.key === key)).toBe(true);
    expect(activeEffectsAt(p, "customEnd").some((x) => x.key === key)).toBe(
      false,
    );
    expect(
      calculateProject(upgradeRealtimeProject(parseProject(p))).rows.map(
        (r) => r.nonCrit,
      ),
    ).toEqual(calculateProject(p).rows.map((r) => r.nonCrit));
  });
  it("gates manual and repeating constellation damage, bound effects and DPS duration without losing events", () => {
    const { p, c, s, hit, timed } = setup();
    const rankHit = { ...skill(c.id), requiredRank: 2 };
    p.skills.push(rankHit);
    const bonus = timed(
      {
        ...effect(c.id),
        type: "元素精通",
        value: 5,
        unit: "flat",
        boundSkillIds: [rankHit.id],
      },
      10,
    );
    p.weapons[0].effects = [bonus];
    p.timeline = [
      hit(1, "basic", s.id),
      hit(2, "c2", rankHit.id),
      {
        ...hit(3, "rr", rankHit.id),
        kind: "skill",
        skillId: rankHit.id,
        repeat: { duration: 2, interval: 1 },
      },
    ];
    const timeline = structuredClone(p.timeline);
    expect(calculateProject(p)).toMatchObject({
      time: 1,
      rows: [{ event: { id: "basic" } }],
    });
    c.constellation = "2";
    expect(calculateProject(p).rows.map((r) => r.event.id)).toEqual([
      "basic",
      "c2",
      "rr~1",
      "rr~2",
    ]);
    expect(createPanelResolver(p, "c2").resolve(c.id, "元素精通", "live")).toBe(
      5,
    );
    p.talents = [toggleTalent(rankTalent(c, 2), false)];
    expect(calculateProject(p).time).toBe(1);
    expect(p.timeline).toEqual(timeline);
  });
  it("copies a character to another team slot with skill bindings, duration targets and constellation damage", () => {
    const { p, c, s, timed } = setup();
    s.requiredRank = 4;
    c.constellation = "4";
    const buff = timed({ ...effect(c.id), boundSkillIds: [s.id] }, 4);
    s.effects = [buff];
    const talent = rankTalent(c, 4);
    talent.effects = [
      {
        ...effect(c.id),
        type: "改变效果默认持续时间",
        durationTarget: "skill-" + s.id + "-" + buff.id,
        target: "self",
        value: 2,
        global: true,
      },
    ];
    p.talents = [talent];
    const preset = parsePreset(characterPreset(p, c.id, "分享"));
    if (preset.kind !== "character") throw Error();
    const next = applyCharacterBundle(p, preset, p.characters[1].id);
    const copy = next.skills[1],
      track = effectCatalog(next).find((r) => r.ownerId === copy.id)!;
    next.timeline = [{ id: "again", kind: "skill", time: 1, skillId: copy.id }];
    const again = applyCharacterBundle(next, preset, p.characters[1].id);
    expect(again.skills[1].id).toBe(copy.id);
    expect(again.timeline).toEqual(next.timeline);
    expect(copy.id).not.toBe(s.id);
    expect(copy.requiredRank).toBe(4);
    expect(copy.effects[0].boundSkillIds).toEqual([copy.id]);
    expect(next.talents[1].effects[0].durationTarget).toBe(track.key);
    expect(next.characters[1].skillLevels).toEqual(c.skillLevels);
    expect(() => parseProject(next)).not.toThrow();
  });
});
