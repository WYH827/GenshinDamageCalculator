import { test, expect } from "@playwright/test";
import {
  newProject,
  skill,
  effect,
  STORAGE_KEY,
  type Project,
} from "../src/model";
test("damage clipboard moves into a constellation and retains the instance through a timed cut and a copy", async ({
  page,
}) => {
  const p = newProject(),
    c = p.characters[0];
  c.name = "丝柯克";
  c.element = "冰";
  c.constellation = "2";
  const s = skill(c.id);
  s.name = "追击";
  s.group = "战技";
  p.skills = [s];
  const item = {
    ...effect(c.id),
    value: 12,
    type: "暴击率" as const,
    category: "global" as const,
  };
  p.talents = [
    { id: "c2", rank: 2, name: "2命", characterId: c.id, effects: [item] },
  ];
  p.timeline = [
    { kind: "skill", id: "h", time: 2, skillId: s.id, amplification: "融化" },
  ];
  const nav = (name: string) =>
    page.locator("nav").getByRole("button", { name }).click();
  const saved = (): Promise<Project> =>
    page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY);
  // Keep UI assertions independent of the external image service.
  const tiny = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lrZkAAAAASUVORK5CYII=",
    "base64",
  );
  await page.route("https://enka.network/ui/**", (r) =>
    r.fulfill({ contentType: "image/png", body: tiny }),
  );
  await page.goto("/");
  await page
    .getByLabel("导入方案文件", { exact: true })
    .setInputFiles({
      name: "p.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(p)),
    });
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await nav("技能");
  const icon = page.locator(".skill-card-header .ability-icon");
  await expect(icon.locator("b")).toHaveText("E");
  await expect(icon.locator("img")).toHaveAttribute(
    "src",
    /Skill_S_SkirkNew_01/,
  );
  await page
    .getByRole("button", { name: "剪切伤害定义 追击", exact: true })
    .click();
  await nav("命座");
  const rank = page.locator(".rank-panel").nth(1);
  await rank.getByRole("button", { name: "粘贴伤害事件", exact: true }).click();
  await expect(rank.locator(".rank-damage-label .ability-icon b")).toHaveText(
    "2",
  );
  await expect(rank.locator(".rank-damage-label img")).toHaveAttribute(
    "src",
    /UI_Talent_S_SkirkNew_02/,
  );
  await nav("效果列表");
  const entry = page.locator(".global-card").filter({ hasText: "暴击率 +12%" });
  await expect(entry).toContainText("丝柯克-命座-2命");
  await expect(entry.locator(".ability-icon b")).toHaveText("2");
  await nav("时间轴");
  await expect(
    page.locator(".timeline-row.event-skill .ability-icon b"),
  ).toHaveText("2");
  const paste = async (time: string) => {
    await page
      .getByRole("button", { name: "粘贴伤害事件", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("粘贴到第几秒", { exact: true }).fill(time);
    await dialog.getByRole("button", { name: "确认粘贴" }).click();
  };
  await page.getByRole("button", { name: "剪切事件 追击" }).click();
  await paste("6");
  await expect.poll(async () => (await saved()).timeline[0].time).toBe(6);
  expect((await saved()).timeline[0].id).toBe("h");
  await page.getByRole("button", { name: "复制事件 追击" }).click();
  await paste("9");
  await expect.poll(async () => (await saved()).timeline.length).toBe(2);
  expect((await saved()).timeline[1]).toMatchObject({
    kind: "skill",
    time: 9,
    skillId: s.id,
    amplification: "融化",
  });
  await nav("计算结果");
  await page.getByRole("button", { name: "开始计算" }).click();
  await expect(
    page.locator(".damage-event .damage-skill-label .ability-icon b"),
  ).toHaveText(["2", "2"]);
});
