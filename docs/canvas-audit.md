# Canvas audit

Baseline for `feature/workflow-canvas` at `4ea3337`. The application entry is [main.tsx](../src/main.tsx) → [App](../src/App.tsx) → [WorkflowCanvas](../src/components/ui/workflow-canvas.tsx). [The primitive](../src/primitives/canvas.ts) owns ten fields. React owns the dialog mode. Vite uses the React and Tailwind plugins. React Compiler is absent from this configuration.

## State dependency map

Initialization reads `flowboard.v1` synchronously. Missing data, a read error or invalid JSON selects the five-node sample. Parsed JSON has no runtime shape validation. The initializer fills the remaining seven fields. Each row below includes subsequent mutations.

| Field and initial value | Writers | Readers and effects |
| --- | --- | --- |
| `nodes` from graph | `add`, `remove`, `rename` through `commit`, plus `history` | `snapshot`, `label`, add/remove/rename, `frameWorkflow`, `current`, `describe`, node cards, port types and labels |
| `positions` from graph | `move.set`, add/remove through commit, history | snapshot, move, add collision check, remove, fit, frameWorkflow, `position` → `endpoint` → curves and disconnect controls |
| `edges` from graph | `connect.connect`, `disconnect`, remove through commit, history | snapshot, `canConnect` duplicate check, connection append/filter, SVG paths, midpoint buttons, node descriptions |
| `viewport` = (0, 0, 1) | SDK wheel, background drag, pinch, keys, zoom controls, fit, reveal and narrow-screen `setViewport` | world transform, grid, zoom label, move scale, `connect.point` → `toCanvas`, add → `visible`, reveal and fit calculations |
| `moving` = null | SDK move gesture lifecycle, history clears | move behavior, `position` adds draft offsets to nodes and endpoints, toolbar visibility |
| `connecting` = null | SDK pointer/keyboard start, targeting, completion, cancellation, remove and history clear | connect behavior, root/node keyboard routing, output key handler, preview curve and target highlight |
| `selected` = null | `select` from node press/click, background and Escape, add selects new ID, remove/history clear | current node lookup, pressed state and edit toolbar |
| `past` = [] | commit pushes previous graph with 50-entry cap, history pops on undo and pushes on redo | commit, history, Undo disabled state |
| `future` = [] | commit clears, history pushes on undo and pops on redo | history, Redo disabled state |
| `saved` = true | commit and history store `saveGraph` result | header status, visually hidden below the medium breakpoint |
| React `dialog` = null | Add, Rename and Help buttons, dialog close, successful form submissions and add choice | controlled Dialog open state, title/content, window shortcut guard |

The frame ref holds a DOM element. The rename input uses the DOM's current value and FormData. Current node, offsets, targets, transform and zoom percentage are derived during render. The SDK owns internal dialog focus and dismissal behavior.

## Mutation paths and coordination

```mermaid
flowchart LR
  UI[React events and SDK slots] --> Edit[add / remove / rename / disconnect]
  UI --> Move[createMove]
  UI --> Connect[createConnect]
  UI --> View[createViewport]
  UI --> Select[select]
  UI --> History[history]
  Edit --> Commit[commit]
  Move -->|positions| Commit
  Connect -->|edges| Commit
  Commit --> Save[saveGraph]
  History --> Save
  Save --> Storage[(localStorage)]
  Storage --> Load[loadGraph]
  Load --> Store[Primitive store]
  Commit --> Store
  History --> Store
  View --> Store
  Move -->|moving| Store
  Connect -->|connecting| Store
  Select --> Store
  Store -->|useSyncExternalStore| UI
```

- `snapshot()` returns references to the three graph fields. Immutable updates preserve prior snapshots. `commit()` merges the patch for a synchronous full-graph write, then updates the store, pushes history and clears redo. It returns true even on storage failure. `saved` reports the last write result and starts true even after a failed read. There is no dirty comparison, retry queue or independent controller.
- `history(direction)` ignores an empty stack. Otherwise it restores the last snapshot, saves it, transfers the current graph to the opposite stack and clears selection and both drafts. It preserves the viewport. Reload restores only graph data.
- `add` chooses a free position near the visible center, commits, selects separately and reveals. `remove` commits removal of the node, position and incident edges together, then clears selection and connection. `rename` trims and ignores blank or unchanged names. `disconnect` filters by edge object identity.
- A node pointer press selects before movement. Movement uses 10-unit steps and viewport scale. During connection, the root routes keys to connect and the node skips movement and deletion. Outputs start connections. The guard requires an input on another node and rejects duplicate pairs. It allows multiple incoming links and cycles. Background presses clear selection and cancel connection before pan.
- The global Ctrl/Command+Z handler uses Shift for redo and skips open dialogs. The layout effect frames on mount and on ResizeObserver callbacks. Below 720 px it anchors the first node at 100% when present. Focus-visible handlers reveal nodes, outputs and edge controls.

## Rendering and installed SDK conventions

`usePrimitive` creates one handle. `useSyncExternalStore(instance.subscribe, instance.get)` subscribes WorkflowCanvas to the entire snapshot. `usePart` renders the root and shares the handle with the generated Node and Port parts. Dialog has its own SDK state. The resize callback reads `instance.get()` imperatively. Neither it nor the window key listener is a second React store subscription.

Every changed snapshot can re-run the parent, including viewport and draft changes. The render maps edges twice, scans edges per node for outgoing descriptions and calls linear node lookups in `describe`. These scans can grow as nodes × edges. Profiler totals below cover the whole subtree and cannot attribute costs to individual functions.

Installed UI SDK beta.16 references under `node_modules/@ui-sdk/react/docs/`:

- `llms.txt`, `rendering.md`, `custom-parts.md` and `components/dialog.md` cover the adapter, context and dialog conventions in use.
- `core.md` headings Canvas, Moving in Two Dimensions and Live State describe live keys and direct slot updates for frequent gestures. The current primitive declares no live keys or per-slot selectors. Its React world, grid, nodes and SVG paths explicitly consume those values.
- Selecting Items documents `createSelection` with a string array even for single selection. Current selection uses a nullable ID and direct writes. Graph and history are local functions inside the primitive. The proposed separate behaviors and persistence controller are future architecture.
- Testing and the project skill's testing and agent references informed the browser checks. Agent discovery verifies the workflow label only.

## Verification

Run `npm ci` and use installed Chrome, or install Playwright Chromium with `npx playwright install chromium` and set `CANVAS_BROWSER=chromium`. The Playwright config starts a dedicated Vite server on port 5198 with one worker. Run the commands sequentially.

- `npm test` runs [nine browser regressions](../tests/canvas.spec.ts) in isolated contexts. These cover selection, keyboard movement, history limits and branching, graph edits, storage, connection guards and cancellation, scaled dragging, pan/fit/zoom and SDK agent discovery.
- `npm run profile:canvas` runs [the baseline](../tests/profile.spec.ts). Per-commit data is in `test-results/*/react-profiler.json` until the next Playwright invocation. The [test entry](../tests/profile.jsx) wraps App in React Profiler inside StrictMode and initializes the SDK agent. The production entry is untouched.

## React Profiler baseline

**Correction from the [scale benchmark](canvas-scale.md)**. The historical 100-node pan started over Step 0. Treat that row as an unverified gesture. The harness now checks actual viewport movement.

Measured with React 19.3.1 in Vite development mode, StrictMode, headless Chrome 159.0.8154.59 on Windows at 1280 × 720. Each scenario ran three times, with a page navigation before each sequence. The sample has 5 nodes and 4 edges. The synthetic graph has 100 transform nodes in a 10 × 10 grid with 99 sequential edges. Both use automatic fit, so their zoom levels differ.

Each time is the median across three runs of summed React `actualDuration` per action, in milliseconds. Parentheses show the observed range. Counts are Profiler commits per run. Mount includes initial framing. Both gestures use 12 mouse steps over 60 × 30 screen pixels. Each capture waits two animation frames. Undo uses the toolbar.

| Action | 5 nodes, commits | 5 nodes, ms | 100 nodes, commits | 100 nodes, ms |
| --- | ---: | ---: | ---: | ---: |
| Mount | 2 | 63.8 (50.1–102.6) | 2 | 385.3 (322.3–688.7) |
| Pan | 12 | 176.3 (117.8–187.2) | 15 | 660.5 (606.3–689.6) |
| Drag node | 15 | 134.7 (121.4–142.7) | 15 | 545.4 (521.9–550.2) |
| Undo | 1 | 12.6 (7.6–13.7) | 1 | 28.5 (21.7–30.6) |

The 100-node drag took about 4.0× the React render time at the same commit count. The pan committed more often as well. Compare runs on the same machine with other workloads idle. These development measurements exclude browser paint and do not measure end-to-end input latency, production frame rate or storage write time. No timing threshold is enforced.
