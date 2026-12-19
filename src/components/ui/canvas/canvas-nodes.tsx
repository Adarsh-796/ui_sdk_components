import { memo } from "react";
import { createParts } from "@ui-sdk/react/primitive";
import { Braces, Clock, GitBranch, Mail, Pencil, Table2, Trash2, Webhook } from "lucide-react";
import { canvas, height, offset, outputs, types, width, type Kind } from "../../../primitives/canvas";
import { isCanvasControl } from "../../../primitives/canvas-interactions";
import {
  bar, portName, revealOnFocus, tool, useCanvasValue, useNodePosition,
  type CanvasHandle, type Step,
} from "./canvas-view";

const { Node, Port } = createParts(canvas, { node: "button", port: "span" });
const designs = {
  webhook: [Webhook, "bg-orange-100 text-orange-700"],
  transform: [Braces, "bg-violet-100 text-violet-700"],
  condition: [GitBranch, "bg-amber-100 text-amber-700"],
  table: [Table2, "bg-emerald-100 text-emerald-700"],
  email: [Mail, "bg-blue-100 text-blue-700"],
  delay: [Clock, "bg-pink-100 text-pink-700"],
} as const;

export function SymbolTile({ kind }: { kind: Kind }) {
  const [Icon, colors] = designs[kind];
  return (
    <span
      className={`grid size-11 shrink-0 place-items-center rounded-xl ${colors}`}
    >
      <Icon size={23} />
    </span>
  );
}

type NodeLayerProps = {
  handle: CanvasHandle;
  onRename: () => void;
};

export function CanvasNodeLayer({ handle, onRename }: NodeLayerProps) {
  const nodes = useCanvasValue(handle, (state) => state.nodes);
  const edges = useCanvasValue(handle, (state) => state.edges);
  const names = new Map(nodes.map(({ id, name }) => [id, name]));
  const targets = new Map<string, string[]>();
  for (const { from, to } of edges) {
    const [source] = from.split(":");
    const [target] = to.split(":");
    const list = targets.get(source) ?? [];
    list.push(names.get(target) ?? target);
    targets.set(source, list);
  }

  return nodes.map((node) => (
    <CanvasNode
      key={node.id}
      handle={handle}
      node={node}
      onRename={onRename}
      connections={targets.get(node.id)?.join(", ")}
    />
  ));
}

// The compiler caches the mapped list as a whole. Adding a node invalidates it.
const CanvasNode = memo(function CanvasNode({
  handle, node, onRename, connections,
}: NodeLayerProps & { node: Step; connections?: string }) {
  const { id, kind, name } = node;
  const { api } = handle;
  const point = useNodePosition(handle, id);
  const selected = useCanvasValue(handle, (state) => state.selected.includes(id));
  const showTools = useCanvasValue(handle, ({ selected, moving }) =>
    !moving && selected.length === 1 && selected[0] === id,
  );
  const ports = kind === "webhook" ? outputs(kind) : ["in", ...outputs(kind)];

  return (
    <div className="absolute" style={{ left: point.x, top: point.y, width, height }}>
      <Node
        value={id}
        aria-label={name}
        aria-pressed={selected}
        aria-description={connections ? "Connected to " + connections : "No outgoing connections"}
        onClick={(event) => {
          if (!api.busy() && !isCanvasControl(event.target))
            api.select(id);
        }}
        className="pointer-events-auto flex size-full touch-none cursor-grab items-center gap-3 rounded-2xl border border-zinc-300 bg-white px-4 text-left shadow-[0_3px_6px_#25233a0a,0_1px_2px_#25233a0d] hover:border-violet-400 active:cursor-grabbing aria-pressed:border-violet-600 aria-pressed:ring-3 aria-pressed:ring-violet-100"
      >
        <SymbolTile kind={kind} />
        <span className="min-w-0">
          <strong className="block truncate text-[15px] font-semibold">
            {name}
          </strong>
          <span className="mt-1 block truncate text-xs text-zinc-500">
            {types[kind][1]}
          </span>
        </span>
      </Node>
      {ports.map((port) => (
        <CanvasPort key={port} handle={handle} node={node} port={port} />
      ))}
      {showTools && (
        <div
          className={`${bar} pointer-events-auto absolute right-0 bottom-full mb-2`}
        >
          <button
            className={tool}
            aria-label="Rename node"
            title="Rename node"
            onClick={onRename}
          >
            <Pencil size={16} />
          </button>
          <button
            className={tool}
            aria-label="Delete node"
            title="Delete node"
            onClick={() => api.remove(id)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
    </div>
  );
});

function CanvasPort({
  handle, node, port,
}: {
  handle: CanvasHandle;
  node: Step;
  port: string;
}) {
  const { id, kind, name } = node;
  const key = id + ":" + port;
  const input = port === "in";
  const target = useCanvasValue(handle, (state) => state.connecting?.to === key);

  return (
    <Port
      value={key}
      role={input ? undefined : "button"}
      aria-label={input ? undefined : "Connect " + portName(name, port)}
      tabIndex={input ? undefined : 0}
      onFocus={(event) => revealOnFocus(handle, event.target)}
      className={`pointer-events-auto absolute grid size-6 -translate-1/2 touch-none cursor-crosshair place-items-center rounded-full ${input ? "left-0" : "left-full"}`}
      style={{ top: offset(port) }}
    >
      <span
        className={`size-3.5 rounded-full border-2 ${target ? "border-violet-600 bg-violet-400 ring-4 ring-violet-100" : "border-zinc-400 bg-white hover:border-violet-600"}`}
      />
      {kind === "condition" && !input && (
        <span className="absolute left-6 bg-[#f8f9fc] px-1 text-xs font-medium text-zinc-600">
          {port === "yes" ? "Yes" : "No"}
        </span>
      )}
    </Port>
  );
}
