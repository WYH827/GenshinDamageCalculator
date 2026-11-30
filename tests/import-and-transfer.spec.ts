import { test, expect, type Page } from "@playwright/test";
import {
  effect,
  skill,
  newProject,
  STORAGE_KEY,
  type Project,
} from "../src/model";
import { defaultTiming } from "../src/effect-catalog";
const nav = (page: Page, name: string) =>
  page.locator("nav").getByRole("button", { name }).click();
const saved = (page: Page): Promise<Project> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
async function open(page: Page, p: Project) {
  await page.goto("/");
  await page.getByLabel("导入方案文件", { exact: true }).setInputFiles({
    name: "test.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await page.getByRole("button", { name: "确认", exact: true }).click();
}
test("matched slots follow the team, unmatched slots stay skipped through reorder and apply", async ({
  page,
}) => {
  const p = newProject(),
    [a, b, c, d] = p.characters;
  a.name = "班尼特";
  b.name = "待保留";
  c.name = "安柏";
  d.name = "未匹配";
  await open(page, p);
  await page.getByRole("button", { name: "快速导入", exact: true }).click();
  const modal = page.getByRole("dialog");
  await modal.getByRole("tab", { name: "GGScanner JSON" }).click();
  await modal.getByLabel("快速导入JSON").setInputFiles({
    name: "g.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "GOOD",
        version: 3,
        characters: [
          { key: "Amber", level: 80 },
          { key: "Bennett", level: 71 },
        ],
      }),
    ),
  });
  await modal.getByRole("tab", { name: "四角色批量导入" }).click();
  for (const [i, key] of ["Bennett", "", "Amber", ""].entries())
    await expect(modal.getByLabel("批量来源角色" + (i + 1))).toHaveValue(key);
  await modal.getByLabel("角色3上移").click();
  await expect(modal.getByLabel("批量来源角色2")).toHaveValue("Amber");
  await expect(modal.getByLabel("批量来源角色3")).toHaveValue("");
  await modal.getByRole("button", { name: "确认导入", exact: true }).click();
  await expect
    .poll(async () => (await saved(page)).characters.map((c) => c.id))
    .toEqual([a.id, c.id, b.id, d.id]);
  expect((await saved(page)).characters.map((c) => [c.name, c.level])).toEqual([
    ["班尼特", 71],
    ["安柏", 80],
    ["待保留", 90],
    ["未匹配", 90],
  ]);
});
test("read and import one or more specific talent parameters through the skill editor", async ({
  page,
}) => {
  const p = newProject(),
    c = p.characters[0],
    existing = skill(c.id);
  c.name = "芙宁娜";
  existing.name = "既有召唤物";
  existing.damage.scaling = "生命值";
  p.skills = [existing];
  await open(page, p);
  await nav(page, "技能");
  const d = page.getByRole("dialog");
  async function read() {
    await page
      .getByRole("button", { name: "技能快速导入", exact: true })
      .click();
    await expect(d.getByLabel("资料角色")).toHaveValue("furina");
    await d.getByRole("button", { name: "读取技能资料" }).click();
  }
  await read();
  const madame = d
    .locator(".skill-import-row")
    .filter({ hasText: "海薇玛夫人伤害" });
  await expect(madame.locator(".ability-icon b")).toHaveText("E");
  await expect(
    d.locator(".skill-import-row").filter({ hasText: /冷却时间|元素能量/ }),
  ).toHaveCount(0);
  await expect(
    d.locator(".skill-import-row").filter({ hasText: "持续时间" }).first(),
  ).toBeAttached();
  await madame.getByRole("radio").check();
  await madame.getByLabel("目标技能").selectOption(existing.id);
  await madame.locator("summary").click();
  await expect(madame.locator(".skill-import-levels span")).toHaveCount(15);
  await d.getByRole("button", { name: "确认导入（1）" }).click();
  await expect
    .poll(async () => (await saved(page)).skills[0].multipliers?.[14])
    .toBe(7.676);
  await read();
  await d.getByRole("tab", { name: "批量导入", exact: true }).click();
  for (const label of ["乌瑟勋爵伤害", "谢贝蕾妲小姐伤害"])
    await d
      .locator(".skill-import-row")
      .filter({ hasText: label })
      .getByRole("checkbox")
      .check();
  await d.getByRole("button", { name: "确认导入（2）" }).click();
  await expect.poll(async () => (await saved(page)).skills.length).toBe(3);
  await page.reload();
  const result = await saved(page);
  expect(result.skills[0]).toMatchObject({
    id: existing.id,
    name: "既有召唤物",
    damage: { scaling: "生命值" },
  });
  expect(result.skills[1].name).toBe("芙宁娜-战技-孤心沙龙 · 乌瑟勋爵伤害");
  expect(result.skills[2].name).toContain("谢贝蕾妲小姐伤害");
});
test("cut from weapon into artifacts preserves a trigger, copying to the library creates a second effect", async ({
  page,
}) => {
  const p = newProject(),
    w = p.weapons[0],
    e = {
      ...effect(w.characterId),
      name: "测试增益",
      category: "realtime" as const,
    };
  w.effects = [e];
  p.timeline = [
    {
      kind: "effectTrigger",
      id: "t",
      time: 2,
      effectKey: "weapon-" + w.id + "-" + e.id,
      timing: defaultTiming(e),
    },
  ];
  await open(page, p);
  await nav(page, "武器");
  await page.getByRole("button", { name: "剪切效果 测试增益" }).click();
  expect((await saved(page)).weapons[0].effects).toHaveLength(1);
  await nav(page, "圣遗物");
  await page.getByRole("button", { name: "粘贴效果", exact: true }).click();
  await expect
    .poll(async () => (await saved(page)).artifacts[0].effects.length)
    .toBe(1);
  await nav(page, "时间轴");
  await expect(
    page.getByText("测试增益", { exact: false }).first(),
  ).toBeVisible();
  await nav(page, "圣遗物");
  await page.getByRole("button", { name: "复制效果 测试增益" }).click();
  await nav(page, "效果列表");
  await page.getByRole("button", { name: "粘贴为独立效果" }).click();
  await expect(page.getByRole("tab", { name: /实时效果/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect
    .poll(async () => (await saved(page)).customEffects?.length)
    .toBe(1);
  const result = await saved(page);
  expect(result.timeline[0]).toMatchObject({
    effectKey: "artifact-" + p.artifacts[0].id + "-" + e.id,
  });
  expect(result.weapons[0].effects).toHaveLength(0);
  expect(result.customEffects![0].id).not.toBe(e.id);
});
