import { ChevronRight, X } from "lucide-react";
import { offset, width } from "../../../primitives/canvas";
import type { Edge } from "../../../primitives/canvas-state";
import { portName, revealOnFocus, useCanvasValue, useNodePosition, type CanvasHandle } from "./canvas-view";

type Point = { x: number; y: number };
function curve(a: Point, b: Point) {
  const bend = Math.max(44, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}`;
}

function endpoint(point: Point, port: string) {
  return {
    x: point.x + (port === "in" ? 0 : width),
    y: point.y + offset(port),
  };
}

export function CanvasEdgeLayer({ handle }: { handle: CanvasHandle }) {
  const edges = useCanvasValue(handle, (state) => state.edges);
  const nodes = useCanvasValue(handle, (state) => state.nodes);
  const names = new Map(nodes.map(({ id, name }) => [id, name]));

  function describe(key: string) {
    const [id, port] = key.split(":");
    return portName(names.get(id) ?? id, port);
  }

  return (
    <div className="absolute isolate">
      {edges.map((edge) => (
        <CanvasEdge
          key={JSON.stringify([edge.from, edge.to])}
          handle={handle}
          edge={edge}
          label={`Disconnect ${describe(edge.from)} from ${describe(edge.to)}`}
        />
      ))}
      <ConnectionPreview handle={handle} />
    </div>
  );
}

function CanvasEdge({
  handle, edge, label,
}: {
  handle: CanvasHandle;
  edge: Edge;
  label: string;
}) {
  const [from, output] = edge.from.split(":");
  const [to, input] = edge.to.split(":");
  const a = endpoint(useNodePosition(handle, from), output);
  const b = endpoint(useNodePosition(handle, to), input);

  return (
    <>
      <svg
        className="absolute overflow-visible"
        width="1"
        height="1"
        aria-hidden="true"
      >
        <path d={curve(a, b)} fill="none" stroke="#9596ab" strokeWidth="2.2" />
      </svg>
      <button
        aria-label={label}
        title={label}
        onFocus={(event) => revealOnFocus(handle, event.target)}
        onClick={() => handle.api.disconnect(edge)}
        className="group pointer-events-auto absolute z-10 grid size-7 -translate-1/2 cursor-pointer place-items-center rounded-full hover:bg-white focus-visible:bg-white"
        style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }}
      >
        <ChevronRight
          size={16}
          className="text-zinc-500 group-hover:hidden group-focus-visible:hidden"
        />
        <X
          size={16}
          className="hidden text-red-600 group-hover:block group-focus-visible:block"
        />
      </button>
    </>
  );
}

function ConnectionPreview({ handle }: { handle: CanvasHandle }) {
  const connecting = useCanvasValue(handle, (state) => state.connecting);
  const positions = useCanvasValue(handle, (state) =>
    state.connecting ? state.positions : null,
  );
  if (!connecting || !positions) return null;

  function portPoint(key: string) {
    const [id, port] = key.split(":");
    return endpoint(positions![id], port);
  }

  return (
    <svg className="absolute overflow-visible" width="1" height="1" aria-hidden="true">
      <path
        d={curve(
          portPoint(connecting.from),
          connecting.to ? portPoint(connecting.to) : connecting,
        )}
        fill="none"
        stroke="#6941db"
        strokeWidth="2.5"
        strokeDasharray="6 4"
      />
    </svg>
  );
}
