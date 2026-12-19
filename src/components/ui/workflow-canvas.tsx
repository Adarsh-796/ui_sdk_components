import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createParts, usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { isCanvasControl } from "../../primitives/canvas-interactions";
import {
  createCanvasPersistence,
  localCanvasStorage,
  type SaveStatus,
} from "../../controllers/canvas-persistence";
import {
  extractCanvasDocument,
  type CanvasDocument,
} from "../../primitives/canvas-state";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import {
  Blocks,
  Braces,
  Check,
  ChevronRight,
  CircleHelp,
  Clock,
  GitBranch,
  Mail,
  Maximize,
  Minus,
  Pencil,
  Plus,
  Redo2,
  Save,
  Table2,
  Trash2,
  Undo2,
  Webhook,
  X,
} from "lucide-react";
import {
  canvas,
  height,
  offset,
  outputs,
  sample,
  types,
  width,
  type Kind,
} from "../../primitives/canvas";

const { Node, Port } = createParts(canvas, { node: "button", port: "span" });
const designs = {
  webhook: [Webhook, "bg-orange-100 text-orange-700"],
  transform: [Braces, "bg-violet-100 text-violet-700"],
  condition: [GitBranch, "bg-amber-100 text-amber-700"],
  table: [Table2, "bg-emerald-100 text-emerald-700"],
  email: [Mail, "bg-blue-100 text-blue-700"],
  delay: [Clock, "bg-pink-100 text-pink-700"],
} as const;

function SymbolTile({ kind }: { kind: Kind }) {
  const [Icon, colors] = designs[kind];
  return (
    <span
      className={`grid size-11 shrink-0 place-items-center rounded-xl ${colors}`}
    >
      <Icon size={23} />
    </span>
  );
}

type Point = { x: number; y: number };
function curve(a: Point, b: Point) {
  const bend = Math.max(44, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}`;
}

const tool =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-zinc-100 disabled:cursor-default disabled:opacity-35";
const bar =
  "flex items-center gap-1 rounded-xl border border-zinc-200 bg-white p-1 shadow-sm";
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

const statusText: Record<SaveStatus, string> = {
  new: "New workflow",
  saved: "Saved locally",
  saving: "Saving…",
  unsaved: "Changes unsaved",
  "load-error": "Could not load workflow. Autosave paused.",
  "save-error": "Changes unsaved",
};

export function WorkflowCanvas() {
  const [status, setStatus] = useState<SaveStatus>("new");
  const [persistence] = useState(() =>
    createCanvasPersistence(localCanvasStorage, setStatus),
  );
  const [initial, setInitial] = useState<CanvasDocument>();
  useEffect(() => {
    let active = true;
    persistence.load().then((document) => {
      if (active) setInitial(document ?? sample);
    });
    return () => {
      active = false;
    };
  }, [persistence]);

  if (!initial) return <p role="status">Loading workflow…</p>;
  return (
    <CanvasEditor initial={initial} persistence={persistence} status={status} />
  );
}

function CanvasEditor({
  initial,
  persistence,
  status,
}: {
  initial: CanvasDocument;
  persistence: ReturnType<typeof createCanvasPersistence>;
  status: SaveStatus;
}) {
  const handle = usePrimitive(canvas, {
    initialDocument: initial,
    onDocumentChange: persistence.onDocumentChange,
  });
  const { api, instance } = handle;
  const state = useSyncExternalStore(instance.subscribe, instance.get);
  const { nodes, positions, edges, moving, connecting, selected, viewport } =
    state;
  const { zoom, x, y } = viewport;
  const frame = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<"add" | "help" | "rename" | null>(null);
  const current =
    selected.length === 1
      ? nodes.find((node) => node.id === selected[0])
      : undefined;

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
  }, [api, instance]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        dialog ||
        isCanvasControl(event.target) ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "z"
      )
        return;
      event.preventDefault();
      api.history(event.shiftKey ? "future" : "past");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [api, dialog]);

  function position(id: string) {
    const point = positions[id];
    return moving?.keys.includes(id)
      ? { x: point.x + moving.dx, y: point.y + moving.dy }
      : point;
  }
  function endpoint(key: string) {
    const [id, port] = key.split(":");
    const point = position(id);
    return {
      x: point.x + (port === "in" ? 0 : width),
      y: point.y + offset(port),
    };
  }
  function describe(key: string) {
    const [id, port] = key.split(":");
    const name = nodes.find((node) => node.id === id)?.name;
    return port === "yes" || port === "no" ? name + " " + port : name;
  }

  const world = (
    <div
      className="pointer-events-none absolute top-0 left-0 origin-top-left"
      style={{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }}
    >
      <svg
        className="absolute overflow-visible"
        width="1"
        height="1"
        aria-hidden="true"
      >
        {edges.map((edge) => (
          <path
            key={edge.from + edge.to}
            d={curve(endpoint(edge.from), endpoint(edge.to))}
            fill="none"
            stroke="#9596ab"
            strokeWidth="2.2"
          />
        ))}
        {connecting && (
          <path
            d={curve(
              endpoint(connecting.from),
              connecting.to ? endpoint(connecting.to) : connecting,
            )}
            fill="none"
            stroke="#6941db"
            strokeWidth="2.5"
            strokeDasharray="6 4"
          />
        )}
      </svg>
      {edges.map((edge) => {
        const a = endpoint(edge.from);
        const b = endpoint(edge.to);
        const label =
          "Disconnect " + describe(edge.from) + " from " + describe(edge.to);
        return (
          <button
            key={edge.from + edge.to}
            aria-label={label}
            title={label}
            onFocus={(event) => {
              if (event.target.matches(":focus-visible"))
                api.viewport.reveal(api.viewport.rectOf(event.target), {
                  padding: 24,
                });
            }}
            onClick={() => api.disconnect(edge)}
            className="group pointer-events-auto absolute grid size-7 -translate-1/2 cursor-pointer place-items-center rounded-full hover:bg-white focus-visible:bg-white"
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
        );
      })}
      {nodes.map((node) => {
        const { id, kind, name } = node;
        const point = position(id);
        const targets = edges
          .filter((edge) => edge.from.startsWith(id + ":"))
          .map((edge) => describe(edge.to));
        return (
          <div
            key={id}
            className="absolute"
            style={{ left: point.x, top: point.y, width, height }}
          >
            <Node
              value={id}
              aria-label={name}
              aria-pressed={selected.includes(id)}
              aria-description={
                targets.length
                  ? "Connected to " + targets.join(", ")
                  : "No outgoing connections"
              }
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
            {(kind === "webhook"
              ? outputs(kind)
              : ["in", ...outputs(kind)]
            ).map((port) => {
              const key = id + ":" + port;
              const input = port === "in";
              const target = connecting?.to === key;
              return (
                <Port
                  key={key}
                  value={key}
                  role={input ? undefined : "button"}
                  aria-label={input ? undefined : "Connect " + describe(key)}
                  tabIndex={input ? undefined : 0}
                  onFocus={(event) => {
                    if (event.target.matches(":focus-visible"))
                      api.viewport.reveal(api.viewport.rectOf(event.target), {
                        padding: 24,
                      });
                  }}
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
            })}
            {current?.id === id && !moving && (
              <div
                className={`${bar} pointer-events-auto absolute right-0 bottom-full mb-2`}
              >
                <button
                  className={tool}
                  aria-label="Rename node"
                  title="Rename node"
                  onClick={() => setDialog("rename")}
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
      })}
    </div>
  );

  const board = usePart(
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

  return (
    <main className="relative flex h-dvh flex-col bg-white font-sans text-zinc-900 select-none [color-scheme:light]">
      <header className="flex h-17 shrink-0 items-center gap-3 border-b border-zinc-200 px-3 sm:px-6">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-600 text-white">
          <Blocks size={21} />
        </span>
        <span className="hidden text-lg font-bold tracking-tight sm:block">
          Flowboard
        </span>
        <span className="hidden text-zinc-300 sm:block">/</span>
        <h1 className="truncate text-sm font-semibold">Lead routing</h1>
        <span
          role="status"
          className={`ms-auto items-center gap-1.5 text-xs md:flex ${
            status.endsWith("-error")
              ? "text-red-700 max-md:absolute max-md:top-20 max-md:left-3 max-md:z-10 max-md:rounded-md max-md:bg-white max-md:p-2"
              : "hidden text-zinc-500"
          }`}
        >
          {status === "saved" && <Check size={15} />}
          {statusText[status]}
        </span>
        <div className="ms-auto flex md:ms-2">
          <button
            className={tool}
            title={
              status === "load-error"
                ? "Replace unreadable workflow"
                : status === "save-error"
                  ? "Retry save"
                  : "Save workflow"
            }
            aria-label="Save workflow"
            disabled={status === "saving" || !!state.transaction}
            onClick={() =>
              persistence.save(extractCanvasDocument(instance.get()))
            }
          >
            <Save size={18} />
          </button>
          <button
            className={tool}
            title="Undo"
            aria-label="Undo"
            disabled={!state.past.length}
            onClick={() => api.history("past")}
          >
            <Undo2 size={18} />
          </button>
          <button
            className={tool}
            title="Redo"
            aria-label="Redo"
            disabled={!state.future.length}
            onClick={() => api.history("future")}
          >
            <Redo2 size={18} />
          </button>
        </div>
        <button
          className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-sm font-semibold text-white hover:bg-violet-700 sm:px-4"
          onClick={() => setDialog("add")}
        >
          <Plus size={18} />
          Add node
        </button>
      </header>
      {board}
      <div className={`${bar} absolute bottom-5 left-5`}>
        <button
          className={tool}
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => api.viewport.zoomBy(0.8)}
        >
          <Minus size={17} />
        </button>
        <button
          className="w-14 cursor-pointer text-sm font-medium tabular-nums"
          title="Reset zoom"
          onClick={() => api.viewport.zoomTo(1)}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          className={tool}
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => api.viewport.zoomBy(1.25)}
        >
          <Plus size={17} />
        </button>
        <span className="mx-1 h-5 border-l border-zinc-200" />
        <button
          className={tool}
          title="Fit workflow"
          aria-label="Fit workflow"
          onClick={api.fit}
        >
          <Maximize size={17} />
        </button>
      </div>
      <button
        className={`${bar} absolute right-5 bottom-5 size-11 cursor-pointer justify-center hover:bg-zinc-50`}
        title="Canvas shortcuts"
        aria-label="Canvas shortcuts"
        onClick={() => setDialog("help")}
      >
        <CircleHelp size={19} />
      </button>
      <Dialog
        open={!!dialog}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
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
                  setDialog(null);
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
                setDialog(null);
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
    </main>
  );
}
