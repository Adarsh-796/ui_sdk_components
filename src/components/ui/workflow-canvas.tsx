import { memo, useEffect, useRef, useState } from "react";
import { usePrimitive } from "@ui-sdk/react/primitive";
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
import { canvas, sample } from "../../primitives/canvas";
import { CanvasControls, CanvasToolbar } from "./canvas/canvas-controls";
import { CanvasDialog, type DialogName } from "./canvas/canvas-dialog";
import { CanvasEdgeLayer } from "./canvas/canvas-edges";
import { CanvasMinimap, CanvasViewport } from "./canvas/canvas-viewport";
import { CanvasNodeLayer } from "./canvas/canvas-nodes";
import type { CanvasHandle } from "./canvas/canvas-view";

export function WorkflowCanvas({ minimap = false }: { minimap?: boolean }) {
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
    <CanvasEditor
      initial={initial}
      persistence={persistence}
      status={status}
      minimap={minimap}
    />
  );
}

function CanvasEditor({
  initial,
  persistence,
  status,
  minimap,
}: {
  initial: CanvasDocument;
  persistence: ReturnType<typeof createCanvasPersistence>;
  status: SaveStatus;
  minimap: boolean;
}) {
  const handle = usePrimitive(canvas, {
    initialDocument: initial,
    onDocumentChange: persistence.onDocumentChange,
  });
  const { api, instance } = handle;
  const [dialog, setDialog] = useState<DialogName>(null);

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

  return (
    <main className="relative flex h-dvh flex-col bg-white font-sans text-zinc-900 select-none [color-scheme:light]">
      <CanvasToolbar
        handle={handle}
        status={status}
        onSave={() => persistence.save(extractCanvasDocument(instance.get()))}
        onAdd={() => setDialog("add")}
      />
      <CanvasScene handle={handle} minimap={minimap} openDialog={setDialog} />
      <CanvasControls handle={handle} onHelp={() => setDialog("help")} />
      <CanvasDialog handle={handle} dialog={dialog} close={() => setDialog(null)} />
    </main>
  );
}

// Save status and dialog changes otherwise render every node and edge.
const CanvasScene = memo(function CanvasScene({
  handle,
  minimap,
  openDialog,
}: {
  handle: CanvasHandle;
  minimap: boolean;
  openDialog: (dialog: "rename") => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  return (
    <>
      <CanvasViewport handle={handle} frame={frame}>
        <CanvasEdgeLayer handle={handle} />
        <CanvasNodeLayer handle={handle} onRename={() => openDialog("rename")} />
      </CanvasViewport>
      {minimap && <CanvasMinimap handle={handle} frame={frame} />}
    </>
  );
});
