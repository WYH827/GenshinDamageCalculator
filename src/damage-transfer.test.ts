import { expect, it } from "vitest";
import { effect, newProject, skill, skillLockReason } from "./model";
import { sortedTimeline } from "./model";
import { defaultTiming } from "./effect-catalog";
import { parseProject } from "./storage";
import {
  pasteDamageDefinition,
  pasteDamageEvent,
  type DamageEvent,
} from "./damage-transfer";
import { abilityIcon } from "./ability-icons";

it("copies nested overrides independently and moves the original cast without changing its ID", () => {
  const p = newProject(),
    c = p.characters[0],
    s = skill(c.id),
    e = effect(c.id);
  p.skills = [s];
  const cast: DamageEvent = {
    id: "hit",
    kind: "skill",
    skillId: s.id,
    time: 2,
    amplification: "融化",
    starStacks: 3,
    disabledEffectKeys: ["x"],
    effectTimings: { x: defaultTiming(e) },
    effectUsePresets: { x: false },
  };
  p.timeline = [cast];
  const copied = pasteDamageEvent(
    p,
    { kind: "event", mode: "copy", event: cast },
    7,
  );
  expect(copied.timeline[1]).toMatchObject({
    ...cast,
    id: expect.not.stringMatching(/^hit$/),
    time: 7,
  });
  copied.timeline[1].effectTimings!.x.count = 22;
  expect(cast.effectTimings!.x.count).not.toBe(22);
  const changed = { ...p, timeline: [{ ...cast, enabled: false }] };
  const cut = pasteDamageEvent(
    changed,
    { kind: "event", mode: "cut", event: cast },
    10,
  );
  expect(cut.timeline).toEqual([{ ...cast, enabled: false, time: 10 }]);
  expect(() =>
    pasteDamageEvent(
      { ...p, timeline: [] },
      { kind: "event", mode: "cut", event: cast },
      0,
    ),
  ).toThrow();
});
it("moves a hit to a teammate's constellation, applies its lock and badge, and retains timeline references", () => {
  const p = newProject(),
    [a, b] = p.characters;
  a.name = "芙宁娜";
  b.name = "丝柯克";
  const s = skill(a.id),
    e = effect(a.id);
  s.group = "大招";
  s.name = "追击";
  s.multipliers = Array.from({ length: 15 }, (_, i) => 55 + i);
  s.effects = [
    {
      ...e,
      boundSkillIds: [s.id],
      durationTarget: "skill-" + s.id + "-" + e.id,
    },
  ];
  p.skills = [s];
  p.timeline = [{ kind: "skill", id: "h", skillId: s.id, time: 1 }];
  const dest = { characterId: b.id, group: "战技" as const, rank: 2 };
  const copied = pasteDamageDefinition(
    p,
    { mode: "copy", kind: "definition", skill: s },
    dest,
  );
  const clone = copied.skills[1];
  expect(clone.id).not.toBe(s.id);
  expect(clone.effects[0].id).not.toBe(e.id);
  expect(clone.effects[0].boundSkillIds).toEqual([clone.id]);
  expect(clone.effects[0].durationTarget).toBe(
    "skill-" + clone.id + "-" + clone.effects[0].id,
  );
  const moved = parseProject(
    pasteDamageDefinition(
      p,
      { mode: "cut", kind: "definition", skill: s },
      dest,
    ),
  );
  expect(moved.timeline[0]).toMatchObject({ skillId: s.id });
  expect(moved.skills).toHaveLength(1);
  expect(moved.skills[0].multipliers).toEqual(s.multipliers);
  expect(skillLockReason(moved, moved.skills[0])).toBe("需要2命");
  expect(abilityIcon(moved.characters[1], moved.skills[0])).toBe(
    "UI_Talent_S_SkirkNew_02",
  );
});

it("pastes a single loop occurrence as a standalone cast and suppresses only its origin on cut", () => {
  const p = newProject(),
    s = skill(p.characters[0].id);
  p.skills = [s];
  p.timeline = [
    {
      id: "loop",
      kind: "skill",
      skillId: s.id,
      time: 0,
      repeat: { interval: 1, duration: 3 },
    },
  ];
  const hit = sortedTimeline(p.timeline)[1] as DamageEvent;
  const copied = pasteDamageEvent(
    p,
    { kind: "event", mode: "copy", event: hit },
    5,
  );
  expect(copied.timeline[1]).not.toHaveProperty("generatedBy");
  expect(copied.timeline[0].disabledOccurrences).toBeUndefined();
  const moved = pasteDamageEvent(
    p,
    { kind: "event", mode: "cut", event: hit },
    5,
  );
  expect(moved.timeline[0].disabledOccurrences).toEqual(["loop~1"]);
  expect(
    sortedTimeline(moved.timeline)
      .filter((r) => r.kind === "skill" && !r.repeat)
      .map((r) => r.time),
  ).toEqual([2, 3, 5]);
});
