import { expect, test } from "@playwright/test";
import { createHistory, type HistoryState } from "../src/behaviors/history";

function setup() {
  let state: HistoryState<number> & { value: number } = {
    past: [],
    future: [],
    transaction: null,
    value: 0,
  };
  const store = {
    get: () => state,
    set(patch: Partial<typeof state>) {
      state = { ...state, ...patch };
    },
  };
  const writes: number[] = [];
  const history = createHistory<number>(
    { store },
    {
      snapshot: () => state.value,
      set(value, patch, reason) {
        if (reason === "record" || reason === "restore") writes.push(value);
        store.set({ ...patch, value });
      },
    },
  );
  return { history, writes, get: store.get };
}

test("undo, redo, divergent edits and clearing use the owner's stacks", () => {
  const { history, get } = setup();
  expect(history.undo()).toBe(false);
  expect(history.redo()).toBe(false);
  history.record(1);
  history.record(2);
  expect(history.past).toBe(get().past);
  history.undo();
  expect(get().value).toBe(1);
  expect(history.future).toEqual([2]);
  expect(history.record(1)).toBe(false);
  expect(history.redo()).toBe(true);
  expect(get().value).toBe(2);
  history.undo();
  history.record(3);
  expect(history.future).toEqual([]);
  history.undo();
  history.clear();
  expect(get()).toEqual({ value: 1, past: [], future: [], transaction: null });
});

test("100 snapshots survive a full undo and redo cycle", () => {
  const { history, get } = setup();
  for (let i = 1; i <= 103; i++) history.record(i);
  expect(history.past).toHaveLength(100);
  for (let i = 0; i < 100; i++) history.undo();
  expect(get().value).toBe(3);
  expect(history.undo()).toBe(false);
  for (let i = 0; i < 100; i++) history.redo();
  expect(get().value).toBe(103);
  expect(history.redo()).toBe(false);
});

test("grouped edits publish one commit and clear redo only on commit", () => {
  const { history, writes, get } = setup();
  history.record(1);
  history.undo();
  history.beginTransaction();
  history.record(2);
  history.record(3);
  expect(get().value).toBe(3);
  expect(history.future).toEqual([1]);
  expect(history.beginTransaction()).toBe(false);
  expect(history.redo()).toBe(false);
  expect(history.clear()).toBe(false);
  expect(history.commitTransaction()).toBe(true);
  expect(history.future).toEqual([]);
  expect(history.past).toEqual([0]);
  expect(writes).toEqual([1, 0, 3]);
  history.undo();
  expect(get().value).toBe(0);
  history.redo();
  expect(get().value).toBe(3);
});

test("cancel and net-zero transactions preserve both stacks and avoid writes", () => {
  const { history, writes, get } = setup();
  history.record(1);
  history.record(2);
  history.undo();
  const before = get();
  history.beginTransaction();
  history.record(9);
  expect(history.undo()).toBe(false);
  expect(history.cancelTransaction()).toBe(true);
  expect(get()).toEqual(before);
  history.beginTransaction();
  history.record(4);
  history.record(1);
  expect(history.commitTransaction()).toBe(false);
  expect(get()).toEqual(before);
  expect(history.cancelTransaction()).toBe(false);
  expect(history.commitTransaction()).toBe(false);
  expect(writes).toEqual([1, 2, 1]);
});
