import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function settle(page: Page) {
  await page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

for (const zoom of [80, 125]) {
  test.describe(`gestures at ${zoom}%`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/");
      await button(page, zoom === 80 ? "Zoom out" : "Zoom in").click();
      await expect(button(page, zoom + "%")).toBeVisible();
    });

    test("ports connect without selecting, moving or panning", async ({ page }) => {
      const edge = button(page, "Disconnect Format data from Qualified?");
      const node = button(page, "Format data");
      const start = await node.boundingBox();
      await edge.click();
      const target = (await button(page, "Qualified?").boundingBox())!;
      await button(page, "Connect Format data").hover();
      await page.mouse.down();
      await page.mouse.move(target.x, target.y + target.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect(edge).toBeVisible();
      expect(await node.boundingBox()).toEqual(start);
      await expect(node).toHaveAttribute("aria-pressed", "false");
      await button(page, "Undo").click();
      await expect(edge).toHaveCount(0);
    });

    for (const cancel of ["Escape", "pointercancel", "lostpointercapture"]) {
      test(cancel + " ends move, connect and pan without a history entry", async ({ page }) => {
        const node = button(page, "Format data");
        const port = button(page, "Connect Format data");
        const board = page.getByRole("region", { name: "Workflow canvas" });
        const draft = page.locator("path[stroke-dasharray]");
        for (const owner of [node, port, board]) {
          const before = await node.boundingBox();
          await owner.evaluate(el => el.addEventListener("gotpointercapture", event => {
            el.dataset.pointer = String((event as PointerEvent).pointerId);
          }, { once: true }));
          if (owner === board) await page.mouse.move(130, 160);
          else await owner.hover();
          await page.mouse.down();
          await page.mouse.move(550, 290, { steps: 5 });
          await settle(page);
          await expect(owner).toHaveAttribute("data-pointer", /\d+/);
          if (owner === port) await expect(draft).toHaveCount(1);
          else expect(await node.boundingBox()).not.toEqual(before);
          if (cancel === "Escape") await page.keyboard.press("Escape");
          else await owner.evaluate((el, action) => {
            const pointerId = Number(el.dataset.pointer);
            if (action === "lostpointercapture") el.releasePointerCapture(pointerId);
            else el.dispatchEvent(new PointerEvent("pointercancel", {
              pointerId, pointerType: "mouse", bubbles: true,
            }));
          }, cancel);
          await page.mouse.move(590, 320, { steps: 3 });
          await settle(page);
          const stopped = await node.boundingBox();
          await page.mouse.move(650, 340, { steps: 3 });
          await page.mouse.up();
          await settle(page);
          expect(await node.boundingBox()).toEqual(owner === board ? stopped : before);
          await expect(draft).toHaveCount(0);
          await expect(button(page, "Undo")).toBeDisabled();
        }
        await button(page, "Zoom in").click();
        await expect(button(page, zoom + "%")).toHaveCount(0);
      });
    }

    test("a pending node move blocks a second pointer, keyboard connection and wheel", async ({ page }) => {
      const node = button(page, "Format data");
      const port = button(page, "Connect Format data");
      const board = page.getByRole("region", { name: "Workflow canvas" });
      const anchor = button(page, "Qualified?");
      const before = await anchor.boundingBox();
      await node.hover();
      await page.mouse.down();
      await port.dispatchEvent("pointerdown", { pointerId: 42, pointerType: "touch", button: 0 });
      await port.press("Enter");
      await expect(page.locator("path[stroke-dasharray]")).toHaveCount(0);
      await board.dispatchEvent("wheel", { deltaY: 110, ctrlKey: true });
      await page.mouse.move(560, 280, { steps: 6 });
      await page.mouse.up();
      await expect(button(page, zoom + "%")).toBeVisible();
      expect(await anchor.boundingBox()).toEqual(before);
      await expect(button(page, "Undo")).toBeEnabled();
    });
  });
}

test("nested inputs, buttons and menus keep native control of gestures and keys", async ({ page }) => {
  await page.goto("/");
  const node = button(page, "Format data");
  const before = await node.boundingBox();
  for (const tag of ["input", "button", "menu"]) {
    await node.evaluate((el, tag) => {
      const control = document.createElement(tag);
      control.id = "test-control";
      if (tag === "menu") control.setAttribute("role", "menu");
      control.tabIndex = 0;
      control.style.cssText = "position:absolute;inset:10px;width:90px;height:32px";
      el.append(control);
    }, tag);
    const control = page.locator("#test-control");
    await control.click();
    await control.press("Control+a");
    await control.press("Delete");
    await control.press("+");
    await control.dispatchEvent("wheel", { deltaY: 50 });
    await control.hover();
    await page.mouse.down();
    await page.mouse.move(650, 200, { steps: 5 });
    await page.mouse.up();
    await settle(page);
    await expect(node).toHaveAttribute("aria-pressed", "false");
    await expect(button(page, "Undo")).toBeDisabled();
    expect(await node.boundingBox()).toEqual(before);
    await control.evaluate(el => el.remove());
  }
});
