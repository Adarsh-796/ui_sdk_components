import {
  extractCanvasDocument,
  sameCanvasDocument,
  types,
  type CanvasDocument,
} from "../primitives/canvas-state";

type StoredCanvas = { version: 1; document: CanvasDocument };

export interface CanvasStorage {
  load(): unknown;
  save(data: StoredCanvas): void | Promise<void>;
}

const key = "flowboard.v1";

export const localCanvasStorage: CanvasStorage = {
  load() {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  },
  save(data) {
    localStorage.setItem(key, JSON.stringify(data));
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDocument(value: unknown): value is CanvasDocument {
  if (!isRecord(value)) return false;
  const { nodes, positions, edges } = value;
  if (!Array.isArray(nodes) || !Array.isArray(edges) || !isRecord(positions))
    return false;
  const ids = new Set<string>();
  for (const node of nodes) {
    if (
      !isRecord(node) ||
      typeof node.id !== "string" ||
      !node.id.trim() ||
      node.id.includes(":") ||
      ids.has(node.id) ||
      typeof node.name !== "string" ||
      typeof node.kind !== "string" ||
      !Object.hasOwn(types, node.kind)
    )
      return false;
    const point = positions[node.id];
    if (
      !isRecord(point) ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    )
      return false;
    ids.add(node.id);
  }
  function validPort(key: unknown) {
    if (typeof key !== "string") return false;
    const [id, port, extra] = key.split(":");
    return ids.has(id) && !!port && extra === undefined;
  }
  return (
    Object.keys(positions).length === ids.size &&
    edges.every(
      (edge) => isRecord(edge) && validPort(edge.from) && validPort(edge.to),
    )
  );
}

function decode(data: unknown) {
  // Existing flowboard.v1 entries stored the document directly.
  if (isRecord(data) && "version" in data) {
    if (data.version !== 1) throw new Error("Unsupported canvas version");
    data = data.document;
  }
  if (!isDocument(data)) throw new Error("Invalid canvas document");
  return extractCanvasDocument(data);
}

export type SaveStatus =
  "new" | "saved" | "saving" | "unsaved" | "load-error" | "save-error";

export function createCanvasPersistence(
  storage: CanvasStorage,
  notify: (status: SaveStatus) => void,
  autosave = true,
) {
  let baseline: CanvasDocument | undefined;
  let loadFailed = false;
  let pending = Promise.resolve();
  let revision = 0;

  function isDirty(document: CanvasDocument) {
    return !baseline || !sameCanvasDocument(baseline, document);
  }

  function load() {
    const request = ++revision;
    const read = pending.then(async () => {
      try {
        const data = await storage.load();
        baseline = data === null ? undefined : decode(data);
        loadFailed = false;
        if (request === revision) notify(baseline ? "saved" : "new");
        return baseline;
      } catch {
        loadFailed = true;
        if (request === revision) notify("load-error");
        return undefined;
      }
    });
    pending = read.then(() => {});
    return read;
  }

  function write(document: CanvasDocument, manual: boolean) {
    const snapshot = extractCanvasDocument(document);
    const request = ++revision;
    notify("saving");
    // Serialize writes so a slow adapter cannot overwrite a newer document.
    pending = pending.then(async () => {
      try {
        if (!manual && loadFailed) {
          if (request === revision) notify("load-error");
          return;
        }
        if (manual || isDirty(snapshot)) {
          await storage.save({ version: 1, document: snapshot });
          baseline = snapshot;
          loadFailed = false;
        }
        if (request === revision) notify("saved");
      } catch {
        if (request === revision) notify("save-error");
      }
    });
    return pending;
  }

  function onDocumentChange(document: CanvasDocument) {
    if (autosave) return write(document, false);
    const request = ++revision;
    return pending.then(() => {
      if (request === revision) notify(isDirty(document) ? "unsaved" : "saved");
    });
  }

  return {
    load,
    save: (document: CanvasDocument) => write(document, true),
    isDirty,
    onDocumentChange,
  };
}
