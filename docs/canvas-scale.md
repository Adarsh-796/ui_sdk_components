# Canvas performance playground

Run `npm run dev` and open [the playground](http://localhost:5173/tests/playground.html) on the Vite origin. Choose a size and press Generate. Reset stats zeroes the cumulative commit count and React render time without resetting the graph. Reloading regenerates the seed. Saves go to a separate sessionStorage key. The playground is a development HTML entry outside the production import graph.

Run `npm run profile:scale` with installed Chrome. The [Playwright benchmark](../tests/scale.spec.ts) prints medians and writes raw samples under `test-results/scale-scale-*/scale.json`. Copy the files before running another Playwright command.

## Protocol

Headless Chrome 159.0.8154.59 on Windows, 1280 × 720, React 19.3.1 in Vite development Strict Mode with React Compiler. Three fresh loads per size. Transform nodes form a chain of N − 1 edges on a grid with ceil(√N) columns and 300 × 140 spacing. Auto-fit changes scale with graph size. Each run pans and drags by 60 × 30 screen pixels in 12 mouse steps, undoes the move, clicks zoom-in four times one frame apart, then opens the picker and adds an unconnected Delay node.

React times are median sums of Profiler actualDuration in ms. A nested Profiler measures the edge layer including SVGs, buttons and preview. Edge time is included in total time. Playwright instruments Vite output after compilation to count component calls and canvas-view snapshot reads. These counters add overhead. Strict Mode can call a component twice per render. SDK internal work is outside the read counter.

## Original comparison

The corrected original harness (`npm run profile:canvas`) also ran without the scale counters. Median React times in ms were as follows.

| Nodes | Mount | Pan | Drag | Undo |
| ---: | ---: | ---: | ---: | ---: |
| 5 original | 63.8 | 176.3 | 134.7 | 12.6 |
| 5 current | 41.2 | 5.3 | 16.4 | 3.0 |
| 100 original | 385.3 | unverified | 545.4 | 28.5 |
| 100 current | 335.9 | 6.4 | 17.9 | 2.2 |

The [original audit](canvas-audit.md) only tested 5 and 100 nodes. At 100 nodes, mount went from 385.3 to 259.0 ms, drag from 545.4 to 17.1 ms and undo from 28.5 to 1.7 ms. This compares different revisions and instrumented sessions, with different selection and history state before drag. It cannot isolate the effect of one change.

The original 100-node “pan” started at (100, 120). Replaying that coordinate invoked node and edge renders and left Step 44 stationary. The point overlaps Step 0 after fit. Exclude the historical 660.5 ms from pan comparisons. Both harnesses now start at (15, 120) and check 60 px of actual movement. No original measurements exist for zoom, heap or edge-only time.

## React work

| Nodes | Mount | Pan | Drag | Undo | Zoom | Picker + add |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 62.1 | 5.4 | 16.5 | 2.8 | 2.3 | 21.5 |
| 100 | 259.0 | 5.5 | 17.1 | 1.7 | 2.2 | 22.6 |
| 500 | 511.5 | 9.1 | 36.2 | 2.5 | 2.7 | 80.8 |
| 1,000 | 1,803.8 | 24.2 | 129.5 | 4.3 | 3.7 | 149.4 |
| Commits at each size | 3 | 12 | 16 | 2 | 4 | 6 |

| Nodes | Edge mount ms | Edge drag ms | Edge undo ms | Edge picker + add ms | Pan reads | Drag reads | Zoom reads |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 14.6 | 6.7 | 0.5 | 1.0 | 1,356 | 2,594 | 472 |
| 100 | 97.9 | 7.4 | 0.3 | 3.7 | 12,156 | 17,002 | 4,072 |
| 500 | 288.1 | 12.5 | 0.5 | 39.1 | 60,156 | 81,002 | 20,072 |
| 1,000 | 994.8 | 31.0 | 1.4 | 71.5 | 120,156 | 161,002 | 40,072 |

At all sizes, mount called CanvasNode 2N times and CanvasEdge 2(N − 1) times. Pan and zoom called neither and recorded zero edge ms. Drag called them 30 and 56 times respectively, undo 2 and 4. Opening the picker and adding a node called CanvasNode four times with a previous selection and CanvasEdge 2(N − 1) times.

## Responsiveness and history

| Nodes | Pan gap ms | Drag gap ms | Zoom gap ms | 100 history entries, bytes |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 24.8 | 25.1 | 322.5 | 15,072 |
| 100 | 25.0 | 25.3 | 25.3 | 51,072 |
| 500 | 272.9 | 286.7 | 74.8 | 211,072 |
| 1,000 | 1,054.6 | 375.1 | 381.6 | 411,072 |

Gaps are the median of each run's longest requestAnimationFrame interval from gesture start through two settling frames. They include browser scheduling, machine load and automation. They cannot establish input latency or isolate paint. The 10-node zoom outlier and 1,000-node pan maxima ranging from 1,028 to 4,138 ms show substantial noise. In a separate trial the 1,000-node mount median was 767.9 ms and the worst pan gap median was 416.6 ms. Use repeated runs on an idle machine before setting thresholds.

History uses a separate canvas primitive on the same page. Each commit replaces the positions table and one point, sharing node and edge arrays. Chrome DevTools Protocol measures used JS heap after forced GC with 100 entries and again after clearing history, retaining the current document. The table gives the median difference over three trials after warmup. This estimates incremental retention for numeric grid IDs. UUID keys, graph edits and other browser activity can change it.

## Recommended experiments in order

1. **Skip unchanged edges on insert.** At 1,000 nodes the edge layer took 71.5 of 149.4 ms for picker + add. CanvasEdgeLayer subscribes to all nodes for labels, rebuilds a name map and remaps every edge with freshly computed labels and JSON keys. Test a shallow boundary around CanvasEdge using its existing stable edge, handle and label props. Verify endpoint renames, movement and disconnects still update. Measure again before keeping it.
2. **Trace viewport updates outside React.** A pan did 120,156 canvas-view snapshot reads with no node or edge calls. Each node and both edge endpoints independently subscribe to position and moving state. Ports also check connection targets. Profile selector evaluation, SDK notifications, layout and paint separately in Chrome. Try routing viewport-only notifications away from document selectors within the existing primitive subscription lifecycle. Compare frame gaps and reads before changing architecture.
3. **Reduce initial edge work.** The 999 edges took 994.8 ms on mount. Each mounts an SVG, a button and two icons. Test shared SVG paths or lighter icons while retaining keyboard-accessible disconnect controls and stable IDs. Recheck focus and hit testing.
4. **Measure graph scans before caching.** CanvasNodeLayer rebuilds a second name map and outgoing target arrays. Placement recreates Object.values(positions) on every collision retry. Hoist that enumeration out of the loop and time dense fixture inserts. Linear getNode and canConnect scans deserve a separate connection benchmark. The current timings include React work and cannot assign a duration to these calculations.

History retained about 401 KiB at 1,000 nodes for this workload. Keep structural sharing and the 100-entry limit. These measurements give no reason to migrate stores or add dependencies. Reassess virtualization only after separating DOM cost from subscription and scheduling overhead.
