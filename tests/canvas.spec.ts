import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function graph(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("flowboard.v1")!));
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "New lead")).toBeVisible();
});

test("select, deselect, move, undo, redo and invalidate redo", async ({ page }) => {
  const lead = button(page, "New lead");
  await lead.click();
  await expect(lead).toHaveAttribute("aria-pressed", "true");
  await lead.press("Escape");
  await expect(lead).toHaveAttribute("aria-pressed", "false");
  await expect(button(page, "Undo")).toBeDisabled();
  await lead.press("Alt+ArrowDown");
  expect((await graph(page)).positions.start.y).toBe(10);
  await page.keyboard.press("Control+z");
  expect((await graph(page)).positions.start.y).toBe(0);
  await page.keyboard.press("Control+Shift+z");
  expect((await graph(page)).positions.start.y).toBe(10);
  await button(page, "Undo").click();
  await lead.press("Alt+ArrowRight");
  await expect(button(page, "Redo")).toBeDisabled();
});

test("add, rename, reload and delete", async ({ page }) => {
  await button(page, "Add node").click();
  await page.getByText("Delay", { exact: true }).click();
  await button(page, "Rename node").click();
  await page.getByLabel("Node name").fill("  Pause  ");
  await button(page, "Save").click();
  await expect(button(page, "Pause")).toBeVisible();
  await page.reload();
  await expect(button(page, "Undo")).toBeDisabled();
  await button(page, "Pause").press("Delete");
  expect((await graph(page)).nodes).toHaveLength(5);
  await button(page, "Undo").click();
  await expect(button(page, "Pause")).toBeVisible();
});

test("removal cleans up both branch outputs, input and position atomically", async ({ page }) => {
  await button(page, "Qualified?").click();
  await button(page, "Delete node").click();
  const edited = await graph(page);
  expect(edited.edges).toEqual([{ from: "start:out", to: "clean:in" }]);
  expect(edited.positions.rule).toBeUndefined();
  await button(page, "Undo").click();
  expect((await graph(page)).edges).toHaveLength(4);
  await expect(button(page, "Qualified?")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Redo").click();
  await expect(button(page, "Qualified?")).toHaveCount(0);
});

test("pan and zoom stay out of history, dragging scales and snaps", async ({ page }) => {
  const node = button(page, "Format data");
  const initial = (await node.boundingBox())!;
  await page.mouse.move(150, 180);
  await page.mouse.down();
  await page.mouse.move(230, 200, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await node.boundingBox())!.x).toBeCloseTo(initial.x + 80);
  await button(page, "Fit workflow").click();
  await expect.poll(async () => (await node.boundingBox())!.x).toBeCloseTo(initial.x);
  await button(page, "Zoom in").click();
  await expect(button(page, "125%")).toBeVisible();
  await expect(button(page, "Undo")).toBeDisabled();
  const box = (await node.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 91, box.y + 55, { steps: 8 });
  await page.mouse.up();
  expect((await graph(page)).positions.clean).toEqual({ x: 340, y: 20 });
  await button(page, "Undo").click();
  expect((await graph(page)).positions.clean).toEqual({ x: 300, y: 0 });
  await expect(button(page, "Undo")).toBeDisabled();
  await expect(button(page, "125%")).toBeVisible();
});

test("releasing a drag after deletion cannot restore a removed position", async ({ page }) => {
  const lead = button(page, "New lead");
  await lead.focus();
  await lead.hover();
  await page.mouse.down();
  await page.mouse.move(240, 450, { steps: 5 });
  await page.keyboard.press("Delete");
  await page.mouse.up();
  await expect(lead).toHaveCount(0);
  expect((await graph(page)).positions.start).toBeUndefined();
  await button(page, "Undo").click();
  await expect(lead).toBeVisible();
  expect((await graph(page)).positions.start).toEqual({ x: 0, y: 0 });
});

test("keyboard connection cancels with Escape, then reconnects", async ({ page }) => {
  const edge = button(page, "Disconnect New lead from Format data");
  await edge.click();
  const output = button(page, "Connect New lead");
  for (const key of ["Escape", "Enter"]) {
    await output.press("Enter");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press(key);
    await expect(edge).toHaveCount(key === "Escape" ? 0 : 1);
  }
  expect((await graph(page)).edges).toHaveLength(4);
});

test("pointer connection rejects duplicates and self-links", async ({ page }) => {
  const node = button(page, "Format data");
  const output = button(page, "Connect Format data");
  const next = button(page, "Qualified?");
  async function link(target: typeof node) {
    const box = (await target.boundingBox())!;
    await output.hover();
    await page.mouse.down();
    await page.mouse.move(box.x, box.y + box.height / 2, { steps: 10 });
    await page.mouse.up();
  }
  await link(node);
  await link(next);
  await expect(button(page, "Undo")).toBeDisabled();
  await button(page, "Disconnect Format data from Qualified?").click();
  await link(next);
  expect((await graph(page)).edges).toHaveLength(4);
});

test("history retains only the last 50 edits", async ({ page }) => {
  test.setTimeout(60000);
  await button(page, "New lead").focus();
  for (let i = 0; i < 51; i++) await page.keyboard.press("Alt+ArrowRight");
  for (let i = 0; i < 50; i++) await page.keyboard.press("Control+z");
  await expect(button(page, "Undo")).toBeDisabled();
  expect((await graph(page)).positions.start.x).toBe(10);
});

test("invalid JSON falls back to the sample and failed writes keep edits in memory", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("flowboard.v1", "{");
    Storage.prototype.setItem = () => { throw new Error("Storage unavailable"); };
  });
  await page.reload();
  await button(page, "New lead").press("Delete");
  await expect(page.getByText("Changes unsaved")).toBeVisible();
  await expect(button(page, "New lead")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(button(page, "New lead")).toBeVisible();
});

test("edits preserve earlier documents and persist only document fields", async ({ page }) => {
  const lead = button(page, "New lead");
  await lead.press("Alt+ArrowRight");
  const moved = await graph(page);
  expect(Object.keys(moved).sort()).toEqual(["edges", "nodes", "positions"]);
  await lead.click();
  await button(page, "Rename node").click();
  await page.getByLabel("Node name").fill("Incoming");
  await button(page, "Save").click();
  await button(page, "Disconnect Incoming from Format data").click();
  await button(page, "Incoming").press("Alt+ArrowDown");
  const edited = await graph(page);
  for (let i = 0; i < 3; i++) await button(page, "Undo").click();
  expect(await graph(page)).toEqual(moved);
  for (let i = 0; i < 3; i++) await button(page, "Redo").click();
  expect(await graph(page)).toEqual(edited);
});

test("the SDK agent can discover the named workflow", async ({ page }) => {
  await page.goto("/tests/profile.html");
  await expect(button(page, "New lead")).toBeVisible();
  const entries = await page.evaluate(() => window.agent.snapshot());
  expect(entries).toContainEqual(expect.objectContaining({
    component: "workflow", label: "Workflow canvas",
  }));
});
