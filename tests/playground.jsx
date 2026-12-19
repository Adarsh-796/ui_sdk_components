import { createElement, Profiler, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createAgent } from "@ui-sdk/react/agent";
import { WorkflowCanvas } from "../src/components/ui/workflow-canvas";
import { canvas } from "../src/primitives/canvas";
import "../src/index.css";

if (!import.meta.env.DEV) throw new Error("Development only");

const sizes = [10, 100, 500, 1000];
const requested = Number(new URLSearchParams(location.search).get("size"));
const size = sizes.includes(requested) ? requested : 100;
const select = document.querySelector("select");
for (const count of sizes) select.add(new Option(count, count, false, count === size));

const columns = Math.ceil(Math.sqrt(size));
const nodes = Array.from({ length: size }, (_, i) => ({
  id: String(i), kind: "transform", name: "Step " + i,
}));
const positions = Object.fromEntries(nodes.map(({ id }, i) =>
  [id, { x: (i % columns) * 300, y: Math.floor(i / columns) * 140 }]));
const edges = nodes.slice(1).map(({ id }, i) => ({ from: i + ":out", to: id + ":in" }));
const seed = JSON.stringify({ nodes, positions, edges });
const storage = {
  load: () => JSON.parse(seed),
  save: data => sessionStorage.setItem("playground.v1", JSON.stringify(data)),
};

window.agent = createAgent();
window.profileEdges = (Layer, props) => createElement(Profiler, {
  id: "edges", onRender: (_, phase, ms) => { window.stats.edgeMs += ms; },
}, createElement(Layer, props));
window.stats = { commits: 0, ms: 0, edgeMs: 0, nodes: 0, edges: 0, reads: 0 };
const stats = window.stats;
const display = document.querySelector("form span");
function show() {
  display.textContent = `${stats.commits} commits · ${stats.ms.toFixed(1)} ms React`;
}
window.resetStats = () => {
  for (const key of Object.keys(stats)) stats[key] = 0;
  show();
};
document.querySelector('button[type="button"]').onclick = window.resetStats;
function record(id, phase, duration) {
  stats.commits++;
  stats.ms += duration;
  show();
}

// Separate primitive so GC measurements exclude React updates and autosave.
window.historyProbe = () => {
  const instance = canvas({ id: "memory", initialDocument: storage.load() });
  const history = instance.api.documentHistory;
  return {
    fill() {
      for (let x = 1; x <= 100; x++) {
        const { nodes, positions, edges } = instance.get();
        history.record({ nodes, edges, positions: { ...positions, 0: { x, y: 0 } } });
      }
      return history.past.length;
    },
    clear: history.clear,
  };
};

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Profiler id="Canvas" onRender={record}>
      <WorkflowCanvas storage={storage} />
    </Profiler>
  </StrictMode>,
);
