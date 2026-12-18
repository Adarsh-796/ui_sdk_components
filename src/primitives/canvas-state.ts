import type { ConnectDraft, MoveDraft, Viewport } from "@ui-sdk/core";
import type { GraphDocument } from "../behaviors/graph";
import type { HistoryState } from "../behaviors/history";

export type { Edge } from "../behaviors/graph";

export const types = {
  webhook: ["Webhook", "Receive data"],
  transform: ["Transform", "Edit fields"],
  condition: ["Condition", "Split by rule"],
  table: ["Spreadsheet", "Append row"],
  email: ["Email", "Send message"],
  delay: ["Delay", "Wait for a duration"],
} as const;

export type Kind = keyof typeof types;
type Step = Readonly<{ id: string; kind: Kind; name: string }>;
export type CanvasDocument = GraphDocument<Step>;

type EditorState = {
  viewport: Viewport;
  selected: string[];
};

type InteractionState = {
  moving: MoveDraft | null;
  connecting: ConnectDraft | null;
};

type ApplicationState = { saved: boolean };

export type CanvasState = CanvasDocument &
  EditorState &
  InteractionState &
  HistoryState<CanvasDocument> &
  ApplicationState;

export function extractCanvasDocument(state: CanvasDocument): CanvasDocument {
  const { nodes, positions, edges } = state;
  return { nodes, positions, edges };
}

export function sameCanvasDocument(a: CanvasDocument, b: CanvasDocument) {
  if (
    a.nodes !== b.nodes &&
    (a.nodes.length !== b.nodes.length ||
      a.nodes.some((node, index) => {
        const other = b.nodes[index];
        return (
          node.id !== other.id ||
          node.kind !== other.kind ||
          node.name !== other.name
        );
      }))
  )
    return false;

  if (
    a.edges !== b.edges &&
    (a.edges.length !== b.edges.length ||
      a.edges.some(
        (edge, index) =>
          edge.from !== b.edges[index].from || edge.to !== b.edges[index].to,
      ))
  )
    return false;

  if (a.positions === b.positions) return true;
  const ids = Object.keys(a.positions);
  return (
    ids.length === Object.keys(b.positions).length &&
    ids.every((id) => {
      const point = a.positions[id];
      const other = b.positions[id];
      return point.x === other?.x && point.y === other?.y;
    })
  );
}

export function restoreCanvasDocument(
  state: CanvasState,
  document: CanvasDocument,
): CanvasState {
  let selected = state.selected;
  if (selected.length && document.nodes !== state.nodes) {
    const ids = new Set(document.nodes.map((node) => node.id));
    selected = selected.filter((id) => ids.has(id));
  }
  return { ...state, ...extractCanvasDocument(document), selected };
}
