import { test, expect } from "@playwright/test";

test("a constellation hit stays on the timeline and follows rank changes across editors", async ({
  page,
}) => {
  await page.goto("/");
  const nav = (name: string) =>
    page
      .locator("nav")
      .getByRole("button", { name: new RegExp("^" + name + "\\s") })
      .click();
  await page.getByLabel("角色名称", { exact: true }).fill("测试角色");
  await nav("技能");
  for (const [group, level] of [
    ["普攻", "10"],
    ["战技", "10"],
    ["大招", "9"],
  ]) {
    await page.getByLabel(group + "等级", { exact: true }).selectOption(level);
  }
  await expect(page.locator(".character-card").first()).toContainText(
    "10-10-9",
  );
  await page.locator(".character-card").nth(1).click();
  await expect(page.getByLabel("战技等级", { exact: true })).toHaveValue("1");
  await nav("命座");
  const rank = page.locator(".rank-panel").nth(1);
  await rank.getByRole("button", { name: "添加伤害事件" }).click();
  await rank.getByLabel("技能名称", { exact: true }).fill("二命追击");
  await rank
    .getByRole("combobox", { name: "属性", exact: true })
    .selectOption("冰");
  await rank
    .getByRole("combobox", { name: "伤害类型", exact: true })
    .selectOption("重击");
  await rank.getByLabel("按技能等级填写倍率").check();
  await rank.getByLabel("技能所属类别", { exact: true }).selectOption("战技");
  await rank.getByLabel("10级技能倍率", { exact: true }).fill("222");
  await nav("时间轴");
  await page.getByRole("button", { name: "添加技能事件", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").selectOption({ label: "二命追击（2命）" });
  await dialog.getByLabel("起始时间", { exact: false }).fill("4");
  await dialog.getByRole("button", { name: "添加到时间轴" }).click();
  const row = page
    .locator(".timeline-row")
    .filter({ has: page.getByLabel("时间轴技能", { exact: true }) });
  await expect(row).toHaveClass(/rank-locked/);
  await expect(row).toContainText("需要2命");
  await nav("角色");
  await page.getByLabel("命座", { exact: true }).selectOption("2");
  await nav("命座");
  await expect(page.getByLabel("命座", { exact: true })).toHaveValue("2");
  await expect(rank).toHaveClass(/unlocked/);
  await nav("时间轴");
  await expect(row).not.toHaveClass(/rank-locked/);
  await nav("计算结果");
  await page.getByRole("button", { name: "开始计算", exact: true }).click();
  await expect(page.locator(".calculation-status")).toContainText("已完成计算");
  await page.locator(".damage-event > summary").click();
  await expect(page.locator(".damage-snapshot")).toContainText("222%");
  await expect(page.locator(".snapshot-character").first()).toContainText(
    "10-10-9",
  );
  await nav("命座");
  await rank.getByRole("button", { name: "禁用2命" }).click();
  await nav("时间轴");
  await expect(row).toHaveClass(/rank-locked/);
  await expect(row).toContainText("2命已关闭");
  await page.reload();
  await nav("时间轴");
  await expect(row).toHaveClass(/rank-locked/);
});
