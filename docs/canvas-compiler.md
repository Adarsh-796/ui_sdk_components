# React Compiler and the workflow canvas

React 19.3.1, Vite 8.3.8 and @vitejs/plugin-react 6.3.0 use the [React Compiler Vite preset](https://react.dev/learn/react-compiler/installation#vite) with Babel and @rolldown/plugin-babel. The compiler is enabled by default. The [compiler logger](https://react.dev/reference/react-compiler/logger) is opt-in.

## Coverage

The build compiled all 15 canvas components and both hooks.

- WorkflowCanvas, CanvasEditor, CanvasScene
- CanvasViewport, CanvasMinimap
- CanvasNodeLayer, CanvasNode, CanvasPort, SymbolTile
- CanvasEdgeLayer, CanvasEdge, ConnectionPreview
- CanvasControls, CanvasToolbar, CanvasDialog
- useCanvasValue, useNodePosition

Initially the compiler skipped WorkflowCanvas because it could not lower the default in the destructured minimap parameter (AssignmentPattern). Moving the fallback to the prop passed to CanvasEditor resolved it. SDK-supplied parts come from dependencies outside this audit. usePrimitive still owns the handle lifecycle, usePart and createParts still bind slots, and useSyncExternalStore reads selected snapshots through instance.subscribe and instance.get.

The compiler alone called CanvasNode for all six IDs when adding a sixth node to an unselected canvas. The list changes on insertion. A single shallow memo boundary around CanvasNode lets stable node references and unchanged props skip that work. The previous CanvasScene memo was removed. In a separate Playwright test, a counter injected after Vite transformation observed all five original IDs on mount and only one new ID on add. Strict Mode can call the same function twice. A previously selected node can legitimately render to hide its controls.

## React Profiler

**Correction from the [scale benchmark](canvas-scale.md)**. The historical 100-node pan started over Step 0. Exclude the 100-node pan columns from viewport comparisons. The harness now checks actual viewport movement.

Chrome 159.0.8154.59, development Strict Mode, 1280 × 720, three runs per size. Values are median sums of React Profiler actualDuration across commits per action in milliseconds. Pan and move use 12 pointer steps. Add starts with the picker open. The original column uses commit 86af668 with the expanded timing harness. Off and on use identical final source with the node memo and no scene memo. Compare off and on to isolate the compiler. Runs were sequential and machine load varies. These times exclude most browser layout, paint and storage work and do not predict production latency.

| Action | 5 original | 5 off | 5 on | 100 original | 100 off | 100 on |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mount | 110.8 | 62.9 | 32.4 | 520.6 | 313.0 | 503.1 |
| Pan | 9.1 | 8.3 | 7.3 | 84.0 | 245.4 | 20.8 |
| Move | 175.1 | 121.2 | 17.5 | 114.5 | 135.0 | 22.7 |
| Undo move | 25.9 | 59.4 | 1.7 | 25.1 | 66.3 | 1.9 |
| Open picker | 20.2 | 30.8 | 8.0 | 15.9 | 45.6 | 9.4 |
| Add | 54.0 | 36.4 | 12.9 | 361.5 | 201.8 | 17.6 |

The largest remaining cost was mounting all 100 nodes and 99 edges. In the matched runs, mount ranged from 274.9 to 431.9 ms off and 346.4 to 749.0 ms on. An earlier compiled run with the render-count test first had a 198.5 ms mount median and 12.8 ms add median. This variance warrants more sampling before attributing the mount slowdown to compilation. Both matched 100-node runs still took 16 commits per pan and move and four per add. The layer components still rebuild lookup maps and iterate the lists on node changes. Per-item external store snapshots also need checking on notifications. These are candidates for separate profiling.

## Reproduce in PowerShell

```powershell
$env:REACT_COMPILER = "log"
npm.cmd run build
$env:REACT_COMPILER = "off"
npm.cmd run profile:canvas -- --grep "profile [0-9]"
Remove-Item Env:REACT_COMPILER
npm.cmd run profile:canvas -- --grep "profile [0-9]"
npm.cmd run profile:canvas
```

The last command includes the separate render-count assertion. Each timing test writes react-profiler.json under its Playwright output directory. Copy results before the next run if you need the raw commits.
