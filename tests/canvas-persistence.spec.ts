import { expect, test } from "@playwright/test";
import {
  createCanvasPersistence,
  type SaveStatus,
} from "../src/controllers/canvas-persistence";
import type { CanvasDocument } from "../src/primitives/canvas-state";

const original: CanvasDocument = {
  nodes: [{ id: "a", kind: "email", name: "Message" }],
  positions: { a: { x: 0, y: 0 } },
  edges: [],
};
const moved = { ...original, positions: { a: { x: 10, y: 20 } } };

test("manual mode compares document content with the last successful save", async () => {
  const statuses: SaveStatus[] = [];
  const writes: unknown[] = [];
  const controller = createCanvasPersistence(
    {
      load: () => original,
      save(data) {
        writes.push(data);
      },
    },
    (status) => statuses.push(status),
    false,
  );
  expect(await controller.load()).toEqual(original);
  await controller.onDocumentChange(moved);
  expect(statuses.at(-1)).toBe("unsaved");
  expect(controller.isDirty(moved)).toBe(true);
  await controller.onDocumentChange(structuredClone(original));
  expect(statuses.at(-1)).toBe("saved");
  expect(writes).toHaveLength(0);
  await controller.save(moved);
  expect(writes).toEqual([{ version: 1, document: moved }]);
  expect(controller.isDirty(moved)).toBe(false);
  expect(controller.isDirty(original)).toBe(true);
});

test("failed writes preserve the last successful baseline", async () => {
  const statuses: SaveStatus[] = [];
  const controller = createCanvasPersistence(
    {
      load: () => ({ version: 1, document: original }),
      async save() {
        throw new Error("Offline");
      },
    },
    (status) => statuses.push(status),
  );
  await controller.load();
  await controller.onDocumentChange(moved);
  expect(statuses.at(-1)).toBe("save-error");
  expect(controller.isDirty(moved)).toBe(true);
  await controller.onDocumentChange(original);
  expect(statuses.at(-1)).toBe("saved");
  expect(controller.isDirty(original)).toBe(false);
});

test("undo queued during a slow save restores the correct persisted document", async () => {
  const writes: CanvasDocument[] = [];
  const statuses: SaveStatus[] = [];
  let finish!: () => void;
  const delay = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const controller = createCanvasPersistence(
    {
      load: async () => original,
      async save({ document }) {
        if (document.positions.a.x === 10) await delay;
        writes.push(document);
      },
    },
    (status) => statuses.push(status),
  );
  await controller.load();
  const first = controller.onDocumentChange(moved);
  const undo = controller.onDocumentChange(original);
  expect(statuses.at(-1)).toBe("saving");
  finish();
  await Promise.all([first, undo]);
  expect(writes).toEqual([moved, original]);
  expect(controller.isDirty(original)).toBe(false);
  expect(statuses.at(-1)).toBe("saved");
});

test("future versions and incomplete documents are protected from autosave", async () => {
  for (const invalid of [
    { version: 2, document: original },
    { ...original, positions: {} },
    { ...original, edges: [{ from: "a:out", to: "missing:in" }] },
  ]) {
    const statuses: SaveStatus[] = [];
    const writes: unknown[] = [];
    const controller = createCanvasPersistence(
      {
        load: () => invalid,
        save(data) {
          writes.push(data);
        },
      },
      (status) => statuses.push(status),
    );
    expect(await controller.load()).toBeUndefined();
    await controller.onDocumentChange(moved);
    expect(statuses.at(-1)).toBe("load-error");
    expect(writes).toHaveLength(0);
  }
});
