import { Profiler, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createAgent } from "@ui-sdk/react/agent";
import App from "../src/App";
import "../src/index.css";

window.commits = [];
window.agent = createAgent();
function record(id, phase, actualDuration, baseDuration) {
  window.commits.push({ id, phase, actualDuration, baseDuration });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Profiler id="Canvas" onRender={record}>
      <App />
    </Profiler>
  </StrictMode>,
);
