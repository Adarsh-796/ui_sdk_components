import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { X } from "lucide-react";
import { types, type Kind } from "../../../primitives/canvas";
import { SymbolTile } from "./canvas-nodes";
import { useCanvasValue, type CanvasHandle } from "./canvas-view";

const shortcuts = [
  ["Pan", "Drag the background or scroll"],
  ["Zoom", "Pinch, Ctrl / ⌘ + scroll, or + / −"],
  ["Move a node", "Drag or Alt + arrow keys"],
  ["Select a node", "Click or press Enter"],
  ["Select all nodes", "Ctrl / ⌘ + A on the canvas"],
  ["Connect", "Drag an output to an input"],
  [
    "Connect by keyboard",
    "Focus an output, press Enter, then arrows and Enter",
  ],
  ["Cancel", "Escape"],
  [
    "Remove a connection",
    "Click its midpoint arrow or focus it and press Enter",
  ],
  ["Remove a node", "Focus it and press Delete"],
  ["Undo / redo", "Ctrl / ⌘ + Z / Shift + Z"],
];

export type DialogName = "add" | "help" | "rename" | null;

export function CanvasDialog({
  handle,
  dialog,
  close,
}: {
  handle: CanvasHandle;
  dialog: DialogName;
  close: () => void;
}) {
  const { api } = handle;
  const current = useCanvasValue(handle, ({ selected, nodes }) =>
    dialog === "rename" && selected.length === 1
      ? nodes.find((node) => node.id === selected[0])
      : undefined,
  );

  return (
    <Dialog
      open={!!dialog}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogBackdrop />
      <DialogContent className="max-h-[85dvh] overflow-auto bg-white text-zinc-900 [color-scheme:light]">
        <DialogTitle>
          {dialog === "add"
            ? "Add node"
            : dialog === "rename"
              ? "Rename node"
              : "Canvas shortcuts"}
        </DialogTitle>
        <DialogClose aria-label="Close">
          <X size={18} />
        </DialogClose>
        {dialog === "add" &&
          (Object.keys(types) as Kind[]).map((kind) => (
            <button
              key={kind}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-2 text-left hover:bg-zinc-100"
              onClick={() => {
                api.add(kind);
                close();
              }}
            >
              <SymbolTile kind={kind} />
              <span>
                <strong className="block text-sm">{types[kind][0]}</strong>
                <span className="text-xs text-zinc-500">
                  {types[kind][1]}
                </span>
              </span>
            </button>
          ))}
        {dialog === "help" && (
          <dl>
            {shortcuts.map(([action, keys]) => (
              <div
                key={action}
                className="flex justify-between gap-6 border-b border-zinc-100 py-3 text-sm"
              >
                <dt className="shrink-0 font-medium">{action}</dt>
                <dd className="text-right text-zinc-600">{keys}</dd>
              </div>
            ))}
          </dl>
        )}
        {dialog === "rename" && current && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(
                new FormData(event.currentTarget).get("name"),
              );
              if (!name.trim()) return;
              api.rename(current.id, name);
              close();
            }}
          >
            <input
              name="name"
              aria-label="Node name"
              defaultValue={current.name}
              required
              pattern=".*\S.*"
              maxLength={60}
              className="my-4 w-full rounded-lg border border-zinc-300 p-3"
            />
            <button className="cursor-pointer rounded-lg bg-violet-600 px-4 py-2 text-white">
              Save
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
