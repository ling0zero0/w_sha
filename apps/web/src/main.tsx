import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/host.css";
import "./styles/player.css";
import "./styles/responsive.css";
import "./styles/ai.css";
import "./styles/motion.css";
import "./styles/visuals.css";
import "./styles/immersion.css";
import "./styles/stage.css";
import "./styles/dawn-news.css";
import "./styles/effects.css";
import "./styles/vote-ceremony.css";
import "./styles/icons.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Application root was not found");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
