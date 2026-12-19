import { useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { usePart } from "@ui-sdk/react/primitive";
import { height, width } from "../../../primitives/canvas";
import { useCanvasValue, type CanvasHandle } from "./canvas-view";

type ViewProps = {
  handle: CanvasHandle;
  frame: RefObject<HTMLDivElement | null>;
};

export function CanvasViewport({
  frame,
  handle,
  children,
}: ViewProps & {
  children: ReactNode;
}) {
  const { api, instance } = handle;
  const { zoom, x, y } = useCanvasValue(handle, (state) => state.viewport);

  useLayoutEffect(() => {
    const element = frame.current!;
    function frameWorkflow() {
      const { nodes, positions } = instance.get();
      if (element.clientWidth >= 720 || !nodes.length) {
        api.fit();
        return;
      }
      const first = positions[nodes[0].id];
      api.viewport.setViewport({
        x: 32 - first.x,
        y: (element.clientHeight - height) / 2 - first.y,
        zoom: 1,
      });
    }
    frameWorkflow();
    const observer = new ResizeObserver(frameWorkflow);
    observer.observe(element);
    return () => observer.disconnect();
  }, [api, frame, instance]);

  const world = (
    <div
      className="pointer-events-none absolute top-0 left-0 origin-top-left"
      style={{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }}
    >
      {children}
    </div>
  );

  return usePart(
    handle,
    "root",
    {},
    {
      ref: frame,
      "aria-label": "Workflow canvas",
      role: "region",
      className:
        "relative min-h-0 flex-1 touch-none cursor-grab overflow-clip bg-[#f8f9fc] outline-offset-[-3px] active:cursor-grabbing",
      style: {
        backgroundImage: "radial-gradient(#cdd0db 1px, transparent 1px)",
        backgroundSize: `${Math.max(8, 22 * zoom)}px ${Math.max(8, 22 * zoom)}px`,
        backgroundPosition: `${x}px ${y}px`,
      },
      children: world,
    },
    "div",
  );
}

export function CanvasMinimap({ handle, frame }: ViewProps) {
  const positions = useCanvasValue(handle, (state) => state.positions);
  const moving = useCanvasValue(handle, (state) => state.moving);
  const { x, y, zoom } = useCanvasValue(handle, (state) => state.viewport);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, [frame]);

  const view = {
    x: -x / zoom,
    y: -y / zoom,
    width: size.width / zoom,
    height: size.height / zoom,
  };
  const points = Object.entries(positions).map(([id, point]) => ({
    id,
    x: point.x + (moving?.keys.includes(id) ? moving.dx : 0),
    y: point.y + (moving?.keys.includes(id) ? moving.dy : 0),
  }));
  const left = Math.min(view.x, ...points.map((p) => p.x));
  const top = Math.min(view.y, ...points.map((p) => p.y));
  const right = Math.max(view.x + view.width, ...points.map((p) => p.x + width));
  const bottom = Math.max(view.y + view.height, ...points.map((p) => p.y + height));

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute right-5 bottom-20 h-28 w-44 rounded-xl border border-zinc-200 bg-white p-2 shadow-sm"
      viewBox={`${left - 10} ${top - 10} ${right - left + 20} ${bottom - top + 20}`}
    >
      {points.map(({ id, x, y }) => (
        <rect key={id} x={x} y={y} width={width} height={height} rx={12} fill="#9596ab" />
      ))}
      <rect {...view} fill="#6941db12" stroke="#6941db" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
