import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { createAgent } from "@ui-sdk/react/agent";

declare global {
  interface Window {
    commits: { phase: string; actualDuration: number; baseDuration: number }[];
    agent: ReturnType<typeof createAgent>;
  }
}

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
      await drag(100, 120);
      await capture("pan", run);
      const box = (await node.boundingBox())!;
      await drag(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
      await capture("move", run);
      await page.getByRole("button", { name: "Undo" }).click();
      await capture("undo", run);
    }
    await writeFile(
      testInfo.outputPath("react-profiler.json"),
      JSON.stringify({ browser: browser.version(), size, samples }, null, 2),
    );
    console.log("Browser", browser.version());
  });
}
