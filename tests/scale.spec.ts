import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { createAgent } from "@ui-sdk/react/agent";

declare global {
  interface Window {
    agent: ReturnType<typeof createAgent>;
    stats: { commits: number; ms: number; edgeMs: number; nodes: number; edges: number; reads: number };
    resetStats(): void;
    historyProbe(): { fill(): number; clear(): boolean };
    probe: ReturnType<Window["historyProbe"]>;
    frameTimes: number[];
    tick: number;
  }
}

function median(values: number[]) {
  return Number(values.sort((a, b) => a - b)[1].toFixed(1));
}

for (const size of [10, 100, 500, 1000]) {
  test("scale " + size, async ({ page, browser }, info) => {
    test.setTimeout(600000);
    page.setDefaultTimeout(30000);
    // Instrument after compilation to preserve compiler decisions.
    await page.route(/\/canvas-(nodes|edges|view)\.tsx?(\?|$)/, async route => {
      const response = await route.fetch();
      let body = (await response.text())
        .replace(/function CanvasNode\([^)]*\)\s*\{/, "$& window.stats.nodes++;")
        .replace(/function CanvasEdge\([^)]*\)\s*\{/, "$& window.stats.edges++;")
        .replaceAll("instance.get()", "(window.stats.reads++, instance.get())");
      if (route.request().url().includes("canvas-edges.tsx")) {
        body = body.replace("function CanvasEdgeLayer(", `function CanvasEdgeLayer(props) {
          return window.profileEdges(MeasuredLayer, props);
        }
        function MeasuredLayer(`);
      }
      await route.fulfill({ response, body });
    });
    const samples: (Window["stats"] & { action: string; run: number; gaps: number[] })[] = [];
    async function capture(action: string, run: number) {
      const data = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        cancelAnimationFrame(window.tick);
        const frames = window.frameTimes ?? [];
        const gaps = frames.slice(1).map((t, i) => t - frames[i]);
        const stats = { ...window.stats, gaps };
        window.resetStats();
        window.frameTimes = [];
        return stats;
      });
      expect(data.commits).toBeGreaterThan(0);
      samples.push({ action, run, ...data });
      return data;
    }
    async function startFrames() {
      await page.evaluate(() => new Promise<void>(resolve => {
        function frame(t: number) {
          window.frameTimes.push(t);
          window.tick = requestAnimationFrame(frame);
          resolve();
        }
        requestAnimationFrame(frame);
      }));
    }
    async function drag(x: number, y: number) {
      await page.mouse.move(x, y);
      await startFrames();
      await page.mouse.down();
      await page.mouse.move(x + 60, y + 30, { steps: 12 });
      await page.mouse.up();
    }
    const center = size === 100 ? 44 : Math.floor(size / 2) - 1;
    const node = page.locator('button[aria-label="Step ' + center + '"]');
    const box = async () => (await node.boundingBox())!;
    const memory: number[] = [];
    const cdp = await page.context().newCDPSession(page);
    async function heap() {
      await cdp.send("HeapProfiler.collectGarbage");
      return (await cdp.send("Runtime.getHeapUsage")).usedSize;
    }
    for (let run = 1; run <= 3; run++) {
      await page.goto("/tests/playground.html?size=" + size);
      await expect(node).toBeVisible({ timeout: 45000 });
      const mount = await capture("mount", run);
      expect(mount.nodes).toBeGreaterThanOrEqual(size);
      expect(mount.edges).toBeGreaterThanOrEqual(size - 1);
      expect(mount.reads).toBeGreaterThan(0);
      expect(mount.edgeMs).toBeGreaterThan(0);
      const before = await box();
      await drag(15, 120);
      const pan = await capture("pan", run);
      expect(pan.nodes + pan.edges).toBe(0);
      const panned = await box();
      expect(panned.x - before.x).toBeCloseTo(60, 0);
      await drag(panned.x + panned.width / 2, panned.y + panned.height / 2);
      await capture("drag", run);
      expect((await box()).x).toBeGreaterThan(panned.x);
      await page.locator('[aria-label="Undo"]').click();
      await capture("undo", run);
      expect((await box()).x).toBeCloseTo(panned.x, 0);
      await startFrames();
      await page.evaluate(async () => {
        const zoom = document.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!;
        for (let i = 0; i < 4; i++) {
          zoom.click();
          await new Promise(requestAnimationFrame);
        }
      });
      await capture("zoom", run);
      expect((await box()).width).toBeGreaterThan(panned.width);
      await page.getByText("Add node", { exact: true }).click();
      await page.getByText("Delay", { exact: true }).click();
      await expect(page.locator('button[aria-label="Delay"]')).toBeAttached();
      await capture("addWithDialog", run);
      expect(await page.evaluate(() => localStorage.getItem("flowboard.v1"))).toBeNull();
      if (run !== 3) continue;
      expect(await page.evaluate(() => window.agent.snapshot())).toContainEqual(
        expect.objectContaining({ component: "workflow", label: "Workflow canvas" }),
      );
      await page.evaluate(() => { window.probe = window.historyProbe(); });
      const trials = [];
      for (let i = 0; i < 4; i++) {
        expect(await page.evaluate(() => window.probe.fill())).toBe(100);
        const full = await heap();
        await page.evaluate(() => window.probe.clear());
        const empty = await heap();
        if (i) trials.push(full - empty);
      }
      memory.push(...trials);
    }
    console.log(size, browser.version(), "history bytes", median([...memory]));
    console.table([...new Set(samples.map(s => s.action))].map(action => {
      const group = samples.filter(s => s.action === action);
      return {
        action,
        commits: median(group.map(s => s.commits)),
        ms: median(group.map(s => s.ms)),
        edgeMs: median(group.map(s => s.edgeMs)),
        nodes: median(group.map(s => s.nodes)),
        edges: median(group.map(s => s.edges)),
        reads: median(group.map(s => s.reads)),
        worstGapMs: median(group.map(s => Math.max(0, ...s.gaps))),
      };
    }));
    await writeFile(info.outputPath("scale.json"), JSON.stringify({
      browser: browser.version(), size, samples, memory,
    }, null, 2));
  });
}
