import { expect, test } from "@playwright/test";
import {
  extractCanvasDocument,
  restoreCanvasDocument,
  sameCanvasDocument,
  type CanvasState,
} from "../src/primitives/canvas-state";

test("document helpers share immutable data and preserve non-document fields", () => {
  const state: CanvasState = {
    nodes: [{ id: "a", kind: "delay", name: "Wait" }],
    positions: { a: { x: 40, y: 80 } },
    edges: [],
    selected: ["a"],
    viewport: { x: 10, y: 20, zoom: 2 },
    moving: { keys: ["a"], dx: 10, dy: 20 },
    connecting: null,
    past: [],
    future: [],
    transaction: null,
    saved: false,
  };
  const before = structuredClone(state);
  const document = extractCanvasDocument(state);
  expect(sameCanvasDocument(document, structuredClone(document))).toBe(true);
  expect(Object.keys(document).sort()).toEqual(["edges", "nodes", "positions"]);
  expect(document.nodes).toBe(state.nodes);
  expect(document.positions).toBe(state.positions);
  expect(document.edges).toBe(state.edges);

  const source = {
    ...state,
    positions: { a: { x: 0, y: 0 } },
    selected: [],
    saved: true,
    past: [document],
  };
  const restored = restoreCanvasDocument(state, source);
  expect(sameCanvasDocument(document, restored)).toBe(false);
  expect(restored).toEqual({ ...before, positions: source.positions });
  expect(state).toEqual(before);
  expect(restoreCanvasDocument(restored, document)).toEqual(before);
  const empty = restoreCanvasDocument(state, { nodes: [], positions: {}, edges: [] });
  expect(empty.selected).toEqual([]);
  expect(restoreCanvasDocument(empty, document).selected).toEqual([]);
});
