import { useSyncExternalStore } from "react";
import type { PrimitiveHandle } from "@ui-sdk/react/primitive";
import type { canvas } from "../../../primitives/canvas";
import type { CanvasState } from "../../../primitives/canvas-state";

export type CanvasHandle = PrimitiveHandle<typeof canvas>;
export type Step = CanvasState["nodes"][number];

export function useCanvasValue<T>(
  { instance }: CanvasHandle,
  select: (state: CanvasState) => T,
) {
  return useSyncExternalStore(instance.subscribe, () => select(instance.get()));
}

export function useNodePosition(handle: CanvasHandle, id: string) {
  const point = useCanvasValue(handle, (state) => state.positions[id]);
  const draft = useCanvasValue(handle, ({ moving }) =>
    moving?.keys.includes(id) ? moving : null,
  );
  return draft && point
    ? { x: point.x + draft.dx, y: point.y + draft.dy }
    : point;
}

export function portName(name: string, port: string) {
  return port === "yes" || port === "no" ? name + " " + port : name;
}

export function revealOnFocus(handle: CanvasHandle, target: Element) {
  const { viewport } = handle.api;
  if (target.matches(":focus-visible"))
    viewport.reveal(viewport.rectOf(target), { padding: 24 });
}

export const tool =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-zinc-100 disabled:cursor-default disabled:opacity-35";
export const bar =
  "flex items-center gap-1 rounded-xl border border-zinc-200 bg-white p-1 shadow-sm";
