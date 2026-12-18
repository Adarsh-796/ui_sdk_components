import {
  createConnect,
  createMove,
  createViewport,
  definePrimitive,
  type ConnectDraft,
  type MoveDraft,
  type MovePoint,
} from "@ui-sdk/core";

export const types = {
  webhook: ["Webhook", "Receive data"],
  transform: ["Transform", "Edit fields"],
  condition: ["Condition", "Split by rule"],
  table: ["Spreadsheet", "Append row"],
  email: ["Email", "Send message"],
  delay: ["Delay", "Wait for a duration"],
};

export type Kind = keyof typeof types;
type Step = { id: string; kind: Kind; name: string };
type Edge = { from: string; to: string };
type Graph = {
  nodes: Step[];
  positions: Record<string, MovePoint>;
  edges: Edge[];
};

export const width = 214;
export const height = 84;
const storageKey = "flowboard.v1";
const sample: Graph = {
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

function loadGraph(): Graph {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return JSON.parse(saved);
  } catch {
    return sample;
  }
  return sample;
}

function saveGraph(graph: Graph) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(graph));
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
  state: () => ({
    ...loadGraph(),
    saved: true,
    viewport: { x: 0, y: 0, zoom: 1 },
    moving: null as MoveDraft | null,
    connecting: null as ConnectDraft | null,
    selected: null as string | null,
    past: [] as Graph[],
    future: [] as Graph[],
  }),
  api: (context) => {
    const { get, set } = context.store;
    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("root"),
      minZoom: () => 0.05,
      maxZoom: () => 2.5,
    });
    function snapshot(): Graph {
      const { nodes, edges, positions } = get();
      return { nodes, edges, positions };
    }
    function commit(changes: Partial<Graph>) {
      const before = snapshot();
      const saved = saveGraph({ ...before, ...changes });
      set({
        ...changes,
        saved,
        past: [...get().past.slice(-49), before],
        future: [],
      });
      return true;
    }
    function history(direction: "past" | "future") {
      const stack = get()[direction];
      const previous = stack.at(-1);
      if (!previous) return;
      const other = direction === "past" ? "future" : "past";
      set({
        ...previous,
        saved: saveGraph(previous),
        [direction]: stack.slice(0, -1),
        [other]: [...get()[other], snapshot()],
        selected: null,
        connecting: null,
        moving: null,
      });
    }
    const label = (id: string) =>
      get().nodes.find((node) => node.id === id)?.name ?? id;
    const move = createMove(context, {
      key: "positions",
      draft: "moving",
      step: () => 10,
      label,
      scale: () => get().viewport.zoom,
      set: (positions) => commit({ positions }),
    });
    const connect = createConnect(context, {
      slot: "port",
      draft: "connecting",
      point: (x, y) => viewport.toCanvas(x, y),
      label: (key) => {
        const [id, port] = key.split(":");
        return label(id) + " " + port;
      },
      canConnect: (from, to) =>
        !from.endsWith(":in") &&
        to.endsWith(":in") &&
        from.split(":")[0] !== to.split(":")[0] &&
        !get().edges.some((edge) => edge.from === from && edge.to === to),
      connect: (from, to) => commit({ edges: [...get().edges, { from, to }] }),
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
      const { nodes, positions } = get();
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
      commit({
        nodes: [...nodes, { id, kind, name: types[kind][0] }],
        positions: { ...positions, [id]: { x, y } },
      });
      set({ selected: id });
      viewport.reveal(
        { left: x, top: y, right: x + width, bottom: y + height },
        { padding: 60 },
      );
    }
    function remove(id: string) {
      const { nodes, positions, edges } = snapshot();
      const remaining = { ...positions };
      delete remaining[id];
      commit({
        positions: remaining,
        nodes: nodes.filter((n) => n.id !== id),
        edges: edges.filter(
          (e) => !e.from.startsWith(id + ":") && !e.to.startsWith(id + ":"),
        ),
      });
      set({ selected: null, connecting: null });
    }
    return {
      viewport,
      move,
      connect,
      fit,
      add,
      remove,
      history,
      select: (selected: string | null) => set({ selected }),
      disconnect: (edge: Edge) =>
        commit({ edges: get().edges.filter((e) => e !== edge) }),
      rename(id: string, name: string) {
        if (name.trim() && name.trim() !== label(id))
          commit({
            nodes: get().nodes.map((n) =>
              n.id === id ? { ...n, name: name.trim() } : n,
            ),
          });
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
          api.select(null);
          api.connect.cancel();
          api.viewport.pointerdown(event);
        },
        keydown: (event, { api }) => {
          if (api.connect.active()) api.connect.keydown(event);
          else if (event.key === "Escape") api.select(null);
          else api.viewport.keydown(event);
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
