import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { createAgent } from "@ui-sdk/react/agent";

declare global {
  interface Window {
    commits: { phase: string; actualDuration: number; baseDuration: number }[];
    agent: ReturnType<typeof createAgent>;
    nodeRenders: string[];
  }
}

test("adding a node only renders the new node when selection is empty", async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => { window.nodeRenders = []; });
  // Instrument Vite's output so the counter cannot change compiler decisions.
  await page.route("**/canvas-nodes.tsx*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /function CanvasNode\([^)]*\)\s*\{/,
      "$& window.nodeRenders.push(arguments[0].node.id);",
    );
    await route.fulfill({ response, body });
  });
  await page.goto("/tests/profile.html");
  await expect(page.getByRole("button", { name: "New lead", exact: true })).toBeVisible();
  const mounted = await page.evaluate(() => window.nodeRenders.splice(0));
  expect(new Set(mounted).size).toBe(5);
  await page.getByRole("button", { name: "Add node" }).click();
  await page.getByText("Delay", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Delay", exact: true })).toBeVisible();
  const rendered = await page.evaluate(() => window.nodeRenders);
  expect(new Set(rendered).size).toBe(1);
  expect(mounted).not.toContain(rendered[0]);
});

for (const size of [5, 100]) {
  test("profile " + size + " nodes", async ({ page, browser }, testInfo) => {
    test.setTimeout(120000);
    if (size === 100) {
      await page.addInitScript(() => {
        const nodes = Array.from({ length: 100 }, (_, i) => ({
          id: String(i), kind: "transform", name: "Step " + i,
        }));
        const positions = Object.fromEntries(nodes.map(({ id }, i) =>
          [id, { x: (i % 10) * 300, y: Math.floor(i / 10) * 140 }]));
        const edges = nodes.slice(1).map(({ id }, i) => ({
          from: i + ":out", to: id + ":in",
        }));
        localStorage.setItem("flowboard.v1", JSON.stringify({ nodes, positions, edges }));
      });
    }

    const node = page.getByRole("button", {
      name: size === 5 ? "Format data" : "Step 44", exact: true,
    });
    const samples: { action: string; run: number; commits: Window["commits"] }[] = [];
    async function capture(action: string, run: number) {
      const commits = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return window.commits.splice(0);
      });
      expect(commits.length).toBeGreaterThan(0);
      samples.push({ action, run, commits });
      const total = commits.reduce((sum, entry) => sum + entry.actualDuration, 0);
      console.log(size, action, run, commits.length, total.toFixed(2));
    }
    async function drag(x: number, y: number) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 60, y + 30, { steps: 12 });
      await page.mouse.up();
    }
    for (let run = 1; run <= 3; run++) {
      await page.goto("/tests/profile.html");
      await expect(node).toBeVisible();
      await capture("mount", run);
      const beforePan = (await node.boundingBox())!;
      await drag(15, 120);
      await capture("pan", run);
      const box = (await node.boundingBox())!;
      expect(box.x - beforePan.x).toBeCloseTo(60, 0);
      await drag(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
      await capture("move", run);
      await page.getByRole("button", { name: "Undo" }).click();
      await capture("undo", run);
      await page.getByRole("button", { name: "Add node" }).click();
      await capture("dialog", run);
      await page.getByText("Delay", { exact: true }).click();
      await expect(page.getByRole("button", { name: "Delay", exact: true })).toBeVisible();
      await capture("add", run);
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(page.getByRole("button", { name: "Delay", exact: true })).toHaveCount(0);
    }
    await writeFile(
      testInfo.outputPath("react-profiler.json"),
      JSON.stringify({ browser: browser.version(), size, samples }, null, 2),
    );
    console.log("Browser", browser.version());
  });
}
