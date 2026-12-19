import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function graph(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("flowboard.v1")!).document);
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

test("node and edge elements survive edits and keep their labels in sync", async ({ page }) => {
  const lead = button(page, "New lead");
  const edge = button(page, "Disconnect New lead from Format data");
  const originalLead = await lead.elementHandle();
  const originalEdge = await edge.elementHandle();
  await button(page, "Format data").click();
  await button(page, "Rename node").click();
  await page.getByLabel("Node name").fill("Normalize");
  await button(page, "Save").click();
  await expect(lead).toHaveAttribute("aria-description", "Connected to Normalize");
  await expect(button(page, "Disconnect New lead from Normalize")).toBeVisible();
  await button(page, "Undo").click();
  await expect(edge).toBeVisible();
  expect(await lead.evaluate((el, old) => el === old, originalLead)).toBe(true);
  expect(await edge.evaluate((el, old) => el === old, originalEdge)).toBe(true);
});

test("the optional minimap tracks zoom, deletion and undo", async ({ page }) => {
  const map = page.locator("main > svg");
  await expect(map).toHaveCount(0);
  await page.goto("/tests/profile.html?minimap");
  await expect(map.locator("rect")).toHaveCount(6);
  const view = map.locator("rect").last();
  await expect.poll(async () => Number(await view.getAttribute("width"))).toBeGreaterThan(0);
  const width = Number(await view.getAttribute("width"));
  await button(page, "Zoom in").click();
  await expect.poll(async () => Number(await view.getAttribute("width"))).toBeLessThan(width);
  await button(page, "New lead").press("Delete");
  await expect(map.locator("rect")).toHaveCount(5);
  await button(page, "Undo").click();
  await expect(map.locator("rect")).toHaveCount(6);
});

test("selection actions only affect existing nodes and leave redo intact", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = "/src/primitives/canvas.ts";
    const { canvas }: typeof import("../src/primitives/canvas") = await import(path);
    const instance = canvas({ id: "selection-test" });
    const { api, get } = instance;
    try {
      api.rename("start", "Edited");
      api.history("past");
      const saved = localStorage.getItem("flowboard.v1");
      api.select("start");
      api.deselect("rule");
      api.select("missing");
      const single = get().selected;
      api.toggle("start");
      const toggledOff = get().selected;
      api.toggle("rule");
      const toggledOn = get().selected;
      api.selectAll();
      api.selectAll();
      api.deselect("clean");
      const remaining = get().selected.toSorted();
      api.select(null);
      return {
        single, toggledOff, toggledOn, remaining, cleared: get().selected,
        past: get().past.length, future: get().future.length,
        persisted: saved === localStorage.getItem("flowboard.v1"),
      };
    } finally {
      instance.destroy();
    }
  });
  expect(result).toEqual({
    single: ["start"], toggledOff: [], toggledOn: ["rule"],
    remaining: ["rule", "save", "send", "start"], cleared: [],
    past: 0, future: 1, persisted: true,
  });
});

test("selection survives unrelated deletion and only retains surviving IDs", async ({ page }) => {
  const lead = button(page, "New lead");
  const other = button(page, "Format data");
  const selected = page.getByRole("button", { pressed: true });
  await lead.click();
  await other.press("Delete");
  await expect(lead).toHaveAttribute("aria-pressed", "true");
  await button(page, "Undo").click();
  await lead.press("Control+a");
  await expect(selected).toHaveCount(5);
  await expect(button(page, "Rename node")).toHaveCount(0);
  await button(page, "Redo").click();
  await expect(selected).toHaveCount(4);
  await button(page, "Undo").click();
  await expect(selected).toHaveCount(4);
  await expect(other).toHaveAttribute("aria-pressed", "false");
  await other.click();
  await expect(selected).toHaveCount(1);
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await page.mouse.click(100, 150);
  await expect(selected).toHaveCount(0);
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

test("restore keeps valid selection and drops a selected node that disappears", async ({ page }) => {
  const lead = button(page, "New lead");
  await lead.click();
  await lead.press("Alt+ArrowDown");
  await button(page, "Undo").click();
  await expect(lead).toHaveAttribute("aria-pressed", "true");
  await button(page, "Redo").click();
  await expect(lead).toHaveAttribute("aria-pressed", "true");
  await button(page, "Add node").click();
  await page.getByText("Delay", { exact: true }).click();
  await expect(button(page, "Delay")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Undo").click();
  await expect(button(page, "Delay")).toHaveCount(0);
  await button(page, "Redo").click();
  await expect(button(page, "Delay")).toHaveAttribute("aria-pressed", "false");
});

test("canvas transactions persist only the final document and undo atomically", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = "/src/primitives/canvas.ts";
    const { canvas }: typeof import("../src/primitives/canvas") = await import(path);
    const controllerPath = "/src/controllers/canvas-persistence.ts";
    const { createCanvasPersistence, localCanvasStorage }: typeof import("../src/controllers/canvas-persistence") =
      await import(controllerPath);
    const controller = createCanvasPersistence(localCanvasStorage, () => {});
    let pending: Promise<void> | undefined;
    const instance = canvas({
      id: "transaction-test",
      initialDocument: await controller.load(),
      onDocumentChange(document) {
        pending = controller.onDocumentChange(document);
      },
    });
    const { api } = instance;
    const history = api.documentHistory;
    const saved = () => localStorage.getItem("flowboard.v1");
    const initial = saved();
    try {
      history.beginTransaction();
      api.rename("start", "Draft");
      api.remove("rule");
      await pending;
      const preview = saved();
      history.cancelTransaction();
      const cancelled = instance.get();
      history.beginTransaction();
      api.rename("start", "Draft");
      api.rename("start", "New lead");
      const netZero = history.commitTransaction();
      await pending;
      const unchanged = saved();
      history.beginTransaction();
      api.rename("start", "Published");
      api.remove("rule");
      history.commitTransaction();
      await pending;
      const committed = saved();
      const count = history.past.length;
      history.undo();
      await pending;
      const restored = saved();
      history.redo();
      await pending;
      return {
        initial, preview, cancelled, netZero, unchanged, count,
        committed, restored, redone: saved(),
      };
    } finally {
      instance.destroy();
    }
  });
  expect(result.preview).toBe(result.initial);
  expect(result.cancelled.nodes[0].name).toBe("New lead");
  expect(result.cancelled.edges).toHaveLength(4);
  expect(result.cancelled.past).toHaveLength(0);
  expect(result.netZero).toBe(false);
  expect(result.unchanged).toBe(result.initial);
  expect(result.count).toBe(1);
  expect(JSON.parse(result.committed!).document.edges).toHaveLength(1);
  expect(JSON.parse(result.committed!).document.nodes[0].name).toBe("Published");
  const restored = JSON.parse(result.restored!).document;
  expect(restored.nodes[0].name).toBe("New lead");
  expect(restored.positions.rule).toEqual({ x: 600, y: 0 });
  expect(restored.edges).toHaveLength(4);
  expect(result.redone).toBe(result.committed);
});

test("history retains only the last 100 edits", async ({ page }) => {
  test.setTimeout(60000);
  await button(page, "New lead").focus();
  for (let i = 0; i < 101; i++) await page.keyboard.press("Alt+ArrowRight");
  for (let i = 0; i < 100; i++) await page.keyboard.press("Control+z");
  await expect(button(page, "Undo")).toBeDisabled();
  expect((await graph(page)).positions.start.x).toBe(10);
});

test("invalid JSON opens the sample without autosaving over unreadable data", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("flowboard.v1", "{"));
  await page.reload();
  await expect(page.getByText(/Could not load workflow/)).toBeVisible();
  await button(page, "New lead").press("Delete");
  await expect(page.getByText(/Autosave paused/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("flowboard.v1"))).toBe("{");
});

test("legacy storage loads without rewriting and manual save upgrades the schema", async ({ page }) => {
  const legacy = {
    nodes: [{ id: "legacy", name: "Legacy step", kind: "delay" }],
    positions: { legacy: { x: 60, y: 30 } },
    edges: [],
  };
  await page.evaluate(data => localStorage.setItem("flowboard.v1", JSON.stringify(data)), legacy);
  await page.reload();
  await button(page, "Legacy step").click();
  await button(page, "Zoom in").click();
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("flowboard.v1")!));
  expect(await stored()).toEqual(legacy);
  await button(page, "Save workflow").click();
  await expect.poll(stored).toEqual({ version: 1, document: legacy });
});

test("manual save, failed autosave, undo to clean and retry", async ({ page }) => {
  await button(page, "Save workflow").click();
  await expect(page.getByText("Saved locally")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("flowboard.v1")!).version)).toBe(1);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "flowboard.v1" && !sessionStorage.getItem("retry"))
        throw new Error("Storage unavailable");
      write.call(this, key, value);
    };
  });
  await button(page, "New lead").press("Delete");
  await expect(page.getByText("Changes unsaved")).toBeVisible();
  await expect(button(page, "New lead")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(button(page, "New lead")).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await button(page, "Redo").click();
  await expect(page.getByText("Changes unsaved")).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("retry", "yes"));
  await button(page, "Save workflow").click();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(button(page, "Format data")).toBeVisible();
  await expect(button(page, "New lead")).toHaveCount(0);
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
