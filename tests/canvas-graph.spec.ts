import { expect, test } from "@playwright/test";
import { createGraph, type GraphDocument } from "../src/behaviors/graph";

type Item = {
  readonly id: string;
  readonly label: string;
  readonly output: string;
};
type Document = GraphDocument<Item>;

function setup() {
  let state: Document = {
    nodes: ["a", "b", "ab"].map((id) => ({ id, label: id, output: "send" })),
    positions: { a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, ab: { x: 20, y: 0 } },
    edges: [],
  };
  const get = () => state;
  const writes: Partial<Document>[] = [];
  const graph = createGraph(
    { store: { get } },
    {
      set(changes) {
        writes.push(changes);
        state = { ...state, ...changes };
        return true;
      },
      portDirection(node, port) {
        if (port === "receive") return "input";
        if (port === node.output) return "output";
      },
    },
  );
  return { graph, get, writes };
}

test("nodes and positions change together without mutating snapshots", () => {
  const { graph, get, writes } = setup();
  const before = get();
  const position = { x: 12, y: 30 };
  const node = { id: "c", label: "Original", output: "send" };
  expect(graph.addNode(node, position)).toBe(true);
  const added = get();
  expect(graph.updateNode("c", { label: "Edited" })).toBe(true);
  expect(graph.getNode("c")?.label).toBe("Edited");
  expect(added.nodes.at(-1)?.label).toBe("Original");
  expect(added.positions.c).toEqual(position);
  expect(before.nodes).toHaveLength(3);
  expect(before.positions.c).toBeUndefined();
  expect(writes).toHaveLength(2);
});

test("invalid IDs, missing nodes and non-finite positions never commit", () => {
  const { graph, writes } = setup();
  const point = { x: 0, y: 0 };
  for (const id of ["", " ", "a", "bad:id"]) {
    expect(graph.duplicateNode("a", id, point)).toBe(false);
  }
  expect(graph.duplicateNode("missing", "c", point)).toBe(false);
  expect(graph.duplicateNode("a", "c", { x: Infinity, y: 1 })).toBe(false);
  expect(graph.updateNode("missing", { label: "New" })).toBe(false);
  expect(graph.removeNode("missing")).toBe(false);
  expect(writes).toHaveLength(0);
});

test("duplicate has independent identity and position and inherits no links", () => {
  const { graph, get } = setup();
  graph.addEdge("a:send", "b:receive");
  const point = { x: 0, y: 50 };
  expect(graph.duplicateNode("a", "copy", point)).toBe(true);
  expect(graph.getNode("copy")).toEqual({ ...graph.getNode("a"), id: "copy" });
  expect(get().positions.copy).toEqual(point);
  expect(graph.getConnectedNodes("copy")).toEqual([]);
  graph.updateNode("copy", { label: "Different" });
  expect(graph.getNode("a")?.label).toBe("a");
});

test("validation rejects invalid endpoints, duplicates and edits that orphan links", () => {
  const { graph, writes } = setup();
  expect(graph.addEdge("a:send", "b:receive")).toBe(true);
  for (const [from, to] of [
    ["a:send", "b:receive"],
    ["a:send", "a:receive"],
    ["missing:send", "a:receive"],
    ["a:send", "missing:receive"],
    ["a:receive", "b:send"],
    ["a:send", "ab:send"],
    ["a:unknown", "ab:receive"],
    ["a:send:extra", "ab:receive"],
    ["a", "ab:receive"],
    ["a:send", "ab:"],
  ]) {
    expect(graph.canConnect(from, to)).toBe(false);
    expect(graph.addEdge(from, to)).toBe(false);
  }
  expect(graph.updateNode("a", { output: "other" })).toBe(false);
  expect(writes).toHaveLength(1);
});

test("neighbors include both directions once, with cycles and multiple inputs", () => {
  const { graph, get } = setup();
  graph.addEdge("a:send", "b:receive");
  graph.addEdge("b:send", "a:receive");
  graph.addEdge("ab:send", "b:receive");
  expect(graph.getConnectedNodes("b").map((node) => node.id)).toEqual([
    "a",
    "ab",
  ]);
  const edge = { from: "a:send", to: "b:receive" };
  expect(graph.removeEdge(edge)).toBe(true);
  expect(graph.removeEdge(edge)).toBe(false);
  expect(get().edges).toHaveLength(2);
  expect(graph.canConnect(edge.from, edge.to)).toBe(true);
});

test("one removal drops only the matching position and incident edges", () => {
  const { graph, get, writes } = setup();
  graph.addEdge("a:send", "b:receive");
  graph.addEdge("ab:send", "a:receive");
  graph.addEdge("ab:send", "b:receive");
  const before = get();
  expect(graph.removeNode("a")).toBe(true);
  expect(writes).toHaveLength(4);
  expect(get().edges).toEqual([{ from: "ab:send", to: "b:receive" }]);
  expect(Object.keys(get().positions)).toEqual(["b", "ab"]);
  expect(graph.getNode("a")).toBeUndefined();
  expect(before.edges).toHaveLength(3);
  expect(before.positions.a).toEqual({ x: 0, y: 0 });
});
