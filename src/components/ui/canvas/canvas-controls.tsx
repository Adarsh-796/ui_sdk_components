import { Blocks, Check, CircleHelp, Maximize, Minus, Plus, Redo2, Save, Undo2 } from "lucide-react";
import type { SaveStatus } from "../../../controllers/canvas-persistence";
import { bar, tool, useCanvasValue, type CanvasHandle } from "./canvas-view";

const statusText: Record<SaveStatus, string> = {
  new: "New workflow",
  saved: "Saved locally",
  saving: "Saving…",
  unsaved: "Changes unsaved",
  "load-error": "Could not load workflow. Autosave paused.",
  "save-error": "Changes unsaved",
};

export function CanvasToolbar({
  handle,
  status,
  onSave,
  onAdd,
}: {
  handle: CanvasHandle;
  status: SaveStatus;
  onSave: () => void;
  onAdd: () => void;
}) {
  const { api } = handle;
  const inTransaction = useCanvasValue(handle, (state) => !!state.transaction);
  const canUndo = useCanvasValue(handle, (state) => !!state.past.length);
  const canRedo = useCanvasValue(handle, (state) => !!state.future.length);

  return (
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
          disabled={status === "saving" || inTransaction}
          onClick={onSave}
        >
          <Save size={18} />
        </button>
        <button
          className={tool}
          title="Undo"
          aria-label="Undo"
          disabled={!canUndo}
          onClick={() => api.history("past")}
        >
          <Undo2 size={18} />
        </button>
        <button
          className={tool}
          title="Redo"
          aria-label="Redo"
          disabled={!canRedo}
          onClick={() => api.history("future")}
        >
          <Redo2 size={18} />
        </button>
      </div>
      <button
        className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-sm font-semibold text-white hover:bg-violet-700 sm:px-4"
        onClick={onAdd}
      >
        <Plus size={18} />
        Add node
      </button>
    </header>
  );
}

export function CanvasControls({
  handle,
  onHelp,
}: {
  handle: CanvasHandle;
  onHelp: () => void;
}) {
  const { api } = handle;
  const zoom = useCanvasValue(handle, (state) => state.viewport.zoom);

  return (
    <>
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
        onClick={onHelp}
      >
        <CircleHelp size={19} />
      </button>
    </>
  );
}
