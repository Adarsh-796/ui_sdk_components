import type { MovePoint } from "@ui-sdk/core";

type GraphNode = { readonly id: string };
export type Edge = Readonly<{ from: string; to: string }>;

export type GraphDocument<Node extends GraphNode> = {
  readonly nodes: readonly Node[];
  readonly positions: Readonly<Record<string, Readonly<MovePoint>>>;
  readonly edges: readonly Edge[];
};

type GraphOptions<Node extends GraphNode> = {
  set: (changes: Partial<GraphDocument<Node>>) => boolean;
  portDirection: (node: Node, port: string) => "input" | "output" | undefined;
};

export function createGraph<Node extends GraphNode>(
  context: { store: { get: () => GraphDocument<Node> } },
  options: GraphOptions<Node>,
) {
  const { get } = context.store;

  function getNode(id: string) {
    return get().nodes.find((node) => node.id === id);
  }

  function addNode(node: Node, position: MovePoint) {
    const { nodes, positions } = get();
    if (!node.id.trim() || node.id.includes(":") || getNode(node.id))
      return false;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y))
      return false;
    return options.set({
      nodes: [...nodes, { ...node }],
      positions: { ...positions, [node.id]: { ...position } },
    });
  }

  function duplicateNode(id: string, newId: string, position: MovePoint) {
    const original = getNode(id);
    return original ? addNode({ ...original, id: newId }, position) : false;
  }

  function removeNode(id: string) {
    if (!getNode(id)) return false;
    const { nodes, edges, positions } = get();
    const { [id]: _removed, ...remaining } = positions;
    return options.set({
      nodes: nodes.filter((node) => node.id !== id),
      edges: edges.filter(
        ({ from, to }) =>
          !from.startsWith(id + ":") && !to.startsWith(id + ":"),
      ),
      positions: remaining,
    });
  }

  function updateNode(id: string, patch: Partial<Omit<Node, "id">>) {
    const original = getNode(id);
    if (!original || "id" in patch) return false;
    const updated = { ...original, ...patch };
    const { nodes, edges } = get();
    for (const { from, to } of edges) {
      if (
        from.startsWith(id + ":") &&
        options.portDirection(updated, from.slice(id.length + 1)) !== "output"
      )
        return false;
      if (
        to.startsWith(id + ":") &&
        options.portDirection(updated, to.slice(id.length + 1)) !== "input"
      )
        return false;
    }
    return options.set({
      nodes: nodes.map((node) => (node.id === id ? updated : node)),
    });
  }

  function canConnect(from: string, to: string) {
    const [sourceId, output, extraFrom] = from.split(":");
    const [targetId, input, extraTo] = to.split(":");
    if (!output || !input || extraFrom !== undefined || extraTo !== undefined)
      return false;
    const source = getNode(sourceId);
    const target = getNode(targetId);
    if (!source || !target || sourceId === targetId) return false;
    return (
      options.portDirection(source, output) === "output" &&
      options.portDirection(target, input) === "input" &&
      !get().edges.some((edge) => edge.from === from && edge.to === to)
    );
  }

  function addEdge(from: string, to: string) {
    if (!canConnect(from, to)) return false;
    return options.set({ edges: [...get().edges, { from, to }] });
  }

  function removeEdge({ from, to }: Edge) {
    const { edges } = get();
    const remaining = edges.filter(
      (edge) => edge.from !== from || edge.to !== to,
    );
    return (
      remaining.length !== edges.length && options.set({ edges: remaining })
    );
  }

  function getConnectedNodes(id: string) {
    const { nodes, edges } = get();
    const neighbors = new Set<string>();
    for (const { from, to } of edges) {
      const [source] = from.split(":");
      const [target] = to.split(":");
      if (source === id) neighbors.add(target);
      if (target === id) neighbors.add(source);
    }
    return nodes.filter((node) => neighbors.has(node.id));
  }

  return {
    addNode,
    removeNode,
    updateNode,
    duplicateNode,
    addEdge,
    removeEdge,
    getNode,
    getConnectedNodes,
    canConnect,
  };
}
