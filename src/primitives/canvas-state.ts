import type { ConnectDraft, MoveDraft, MovePoint, Viewport } from "@ui-sdk/core";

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
export type Edge = Readonly<{ from: string; to: string }>;

export type CanvasDocument = {
  readonly nodes: readonly Step[];
  readonly positions: Readonly<Record<string, Readonly<MovePoint>>>;
  readonly edges: readonly Edge[];
};

type EditorState = {
  viewport: Viewport;
  selected: string | null;
};

type InteractionState = {
  moving: MoveDraft | null;
  connecting: ConnectDraft | null;
};

type HistoryState = {
  past: readonly CanvasDocument[];
  future: readonly CanvasDocument[];
};

type ApplicationState = { saved: boolean };

export type CanvasState = CanvasDocument &
  EditorState &
  InteractionState &
  HistoryState &
  ApplicationState;

export function extractCanvasDocument(state: CanvasDocument): CanvasDocument {
  const { nodes, positions, edges } = state;
  return { nodes, positions, edges };
}

export function restoreCanvasDocument(
  state: CanvasState,
  document: CanvasDocument,
): CanvasState {
  return { ...state, ...extractCanvasDocument(document) };
}
