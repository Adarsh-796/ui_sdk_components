export type HistoryState<T> = {
  past: readonly T[];
  future: readonly T[];
  transaction: { readonly before: T } | null;
};

type HistoryContext<T> = {
  store: {
    get(): HistoryState<T>;
    set(patch: Partial<HistoryState<T>>): void;
  };
};

type HistoryOptions<T> = {
  snapshot(): T;
  equals?: (left: T, right: T) => boolean;
  set(
    value: T,
    patch: Partial<HistoryState<T>>,
    reason: "record" | "preview" | "restore" | "cancel",
  ): void;
};

const limit = 100;

export function createHistory<T>(
  context: HistoryContext<T>,
  options: HistoryOptions<T>,
) {
  const { get, set } = context.store;
  const { snapshot, equals = Object.is } = options;

  function append(before: T, next: T) {
    options.set(
      next,
      {
        past: [...get().past.slice(1 - limit), before],
        future: [],
        transaction: null,
      },
      "record",
    );
  }

  function record(next: T) {
    const before = snapshot();
    if (equals(before, next)) return false;
    if (get().transaction) options.set(next, {}, "preview");
    else append(before, next);
    return true;
  }

  function step(direction: "past" | "future") {
    const state = get();
    const stack = state[direction];
    if (state.transaction || !stack.length) return false;
    const other = direction === "past" ? "future" : "past";
    options.set(
      stack[stack.length - 1],
      {
        [direction]: stack.slice(0, -1),
        [other]: [...state[other], snapshot()],
      },
      "restore",
    );
    return true;
  }

  function clear() {
    if (get().transaction) return false;
    set({ past: [], future: [] });
    return true;
  }

  function beginTransaction() {
    if (get().transaction) return false;
    set({ transaction: { before: snapshot() } });
    return true;
  }

  function commitTransaction() {
    const transaction = get().transaction;
    if (!transaction) return false;
    const next = snapshot();
    if (equals(transaction.before, next)) {
      set({ transaction: null });
      return false;
    }
    append(transaction.before, next);
    return true;
  }

  function cancelTransaction() {
    const transaction = get().transaction;
    if (!transaction) return false;
    options.set(transaction.before, { transaction: null }, "cancel");
    return true;
  }

  return {
    get past() {
      return get().past;
    },
    get future() {
      return get().future;
    },
    record,
    undo: () => step("past"),
    redo: () => step("future"),
    clear,
    beginTransaction,
    commitTransaction,
    cancelTransaction,
  };
}
