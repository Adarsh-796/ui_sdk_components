import {
  createChange,
  createConnect,
  createMove,
  createSelection,
  createViewport,
  definePrimitive,
} from "@ui-sdk/core";
import { createGraph } from "../behaviors/graph";
import { createHistory } from "../behaviors/history";
import {
  extractCanvasDocument,
  restoreCanvasDocument,
  sameCanvasDocument,
  types,
  type CanvasDocument,
  type CanvasState,
  type Kind,
} from "./canvas-state";

export { types, type Kind } from "./canvas-state";

export const width = 214;
export const height = 84;
const storageKey = "flowboard.v1";
const sample: CanvasDocument = {
  nodes: [
    { id: "start", kind: "webhook", name: "New lead" },
    { id: "clean", kind: "transform", name: "Format data" },
    { id: "rule", kind: "condition", name: "Qualified?" },
    { id: "save", kind: "table", name: "Add to CRM" },
    { id: "send", kind: "email", name: "Send follow-up" },
  ],
  positions: {
    start: { x: 0, y: 0 },
    clean: { x: 300, y: 0 },
    rule: { x: 600, y: 0 },
    save: { x: 940, y: -120 },
    send: { x: 940, y: 120 },
  },
  edges: [
    { from: "start:out", to: "clean:in" },
    { from: "clean:out", to: "rule:in" },
    { from: "rule:yes", to: "save:in" },
    { from: "rule:no", to: "send:in" },
  ],
};

function loadDocument(): CanvasDocument {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return extractCanvasDocument(JSON.parse(saved));
  } catch {
    return sample;
  }
  return sample;
}

function saveDocument(document: CanvasDocument) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(document));
    return true;
  } catch {
    return false;
  }
}

export function outputs(kind: Kind) {
  return kind === "condition" ? ["yes", "no"] : ["out"];
}

export function offset(port: string) {
  if (port === "yes") return 24;
  if (port === "no") return height - 24;
  return height / 2;
}

export const canvas = definePrimitive({
  name: "workflow",
  state: (): CanvasState => ({
    ...loadDocument(),
    viewport: { x: 0, y: 0, zoom: 1 },
    selected: [],
    moving: null,
    connecting: null,
    past: [],
    future: [],
    transaction: null,
    saved: true,
  }),
  api: (context) => {
    const { get, set } = context.store;
    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("root"),
      minZoom: () => 0.05,
      maxZoom: () => 2.5,
    });
    const documentHistory = createHistory<CanvasDocument>(context, {
      snapshot: () => extractCanvasDocument(get()),
      equals: sameCanvasDocument,
      set(document, patch, reason) {
        const state = get();
        const restoring = reason === "restore" || reason === "cancel";
        const persist = reason === "record" || reason === "restore";
        set({
          ...restoreCanvasDocument(state, document),
          ...patch,
          saved: persist ? saveDocument(document) : state.saved,
          connecting: restoring ? null : state.connecting,
          moving: restoring ? null : state.moving,
        });
      },
    });
    function commit(changes: Partial<CanvasDocument>) {
      return documentHistory.record({
        ...extractCanvasDocument(get()),
        ...changes,
      });
    }
    function history(direction: "past" | "future") {
      return direction === "past"
        ? documentHistory.undo()
        : documentHistory.redo();
    }
    const graph = createGraph(context, {
      set: commit,
      portDirection: ({ kind }, port) => {
        if (port === "in" && kind !== "webhook") return "input";
        if (outputs(kind).includes(port)) return "output";
      },
    });
    const label = (id: string) => graph.getNode(id)?.name ?? id;
    const change = createChange(context);
    const selection = createSelection(context, {
      key: "selected",
      order: () => get().nodes.map((node) => node.id),
      selectable: (id) => Boolean(graph.getNode(id)),
      multiple: () => true,
      set: (ids, details) => change("selected", ids, details),
    });
    function clear() {
      if (get().selected.length) change("selected", [], { reason: "clear" });
    }
    function select(id: string | null) {
      if (id === null) return clear();
      selection.choose(id, { reason: "item-press" });
    }
    function toggle(id: string) {
      selection.toggle(id, { reason: "item-press" });
    }
    function deselect(id: string) {
      if (selection.isSelected(id)) toggle(id);
    }
    function selectAll() {
      const { selected, nodes } = get();
      if (selected.length < nodes.length)
        selection.toggleAll({ reason: "select-all" });
    }
    const move = createMove(context, {
      key: "positions",
      draft: "moving",
      step: () => 10,
      label,
      scale: () => get().viewport.zoom,
      set: (positions) => {
        const current = get().positions;
        if (Object.keys(positions).some((id) => !Object.hasOwn(current, id)))
          return false;
        return commit({ positions });
      },
    });
    const connect = createConnect(context, {
      slot: "port",
      draft: "connecting",
      point: (x, y) => viewport.toCanvas(x, y),
      label: (key) => {
        const [id, port] = key.split(":");
        return label(id) + " " + port;
      },
      canConnect: graph.canConnect,
      connect: graph.addEdge,
    });
    function fit() {
      const points = Object.values(get().positions);
      if (!points.length) return viewport.setViewport({ x: 0, y: 0, zoom: 1 });
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      viewport.fit(
        {
          left: Math.min(...xs),
          top: Math.min(...ys),
          right: Math.max(...xs) + width,
          bottom: Math.max(...ys) + height,
        },
        { padding: 38, maxZoom: 1 },
      );
    }
    function add(kind: Kind) {
      const id = crypto.randomUUID();
      const { positions } = get();
      const rect = viewport.visible();
      const x = Math.round((rect.left + rect.right - width) / 2 / 10) * 10;
      let y = Math.round((rect.top + rect.bottom - height) / 2 / 10) * 10;
      while (
        Object.values(positions).some(
          (p) =>
            Math.abs(p.x - x) < width + 20 && Math.abs(p.y - y) < height + 20,
        )
      )
        y += 120;
      if (!graph.addNode({ id, kind, name: types[kind][0] }, { x, y })) return;
      select(id);
      viewport.reveal(
        { left: x, top: y, right: x + width, bottom: y + height },
        { padding: 60 },
      );
    }
    function remove(id: string) {
      if (!graph.removeNode(id)) return;
      const { moving } = get();
      set({
        connecting: null,
        moving: moving?.keys.includes(id) ? null : moving,
      });
    }
    return {
      viewport,
      move,
      connect,
      fit,
      add,
      remove,
      history,
      documentHistory,
      select,
      deselect,
      toggle,
      clear,
      selectAll,
      disconnect: graph.removeEdge,
      rename(id: string, name: string) {
        if (name.trim() && name.trim() !== label(id))
          graph.updateNode(id, { name: name.trim() });
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({ tabindex: "0" }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        pointerdown: (event, { el, api }) => {
          if (event.target !== el) return;
          api.clear();
          api.connect.cancel();
          api.viewport.pointerdown(event);
        },
        keydown: (event, { api }) => {
          if (api.connect.active()) api.connect.keydown(event);
          else if (event.key === "Escape") api.clear();
          else if (
            (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a"
          ) {
            event.preventDefault();
            api.selectAll();
          } else api.viewport.keydown(event);
        },
      },
    }),
    node: slot<{ value: string }>({
      props: { value: "string" },
      attrs: () => ({ type: "button" }),
      on: {
        focus: (_, { el, api }) => {
          if (el?.matches(":focus-visible"))
            api.viewport.reveal(api.viewport.rectOf(el), { padding: 24 });
        },
        pointerdown: (event, { el, key, api }) => {
          if (!el) return;
          api.select(key);
          api.move.pointerdown(event, key, el);
        },
        keydown: (event, { key, api }) => {
          if (api.connect.active()) return;
          if (event.key === "Delete" || event.key === "Backspace")
            api.remove(key);
          else api.move.keydown(event, key);
        },
      },
    }),
    port: slot<{ value: string }>({
      props: { value: "string" },
      on: {
        pointerdown: (event, { el, api, key }) => {
          if (el && !key.endsWith(":in"))
            api.connect.pointerdown(event, key, el);
        },
      },
    }),
  }),
});
