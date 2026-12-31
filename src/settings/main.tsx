import React from "react";
import { createRoot } from "react-dom/client";
import "../shared/theme.css";
import "./settings.css";
import "./styles.css";
import Settings from "./Settings";

// No browser context menu (刷新 / 另存为 / 打印 / 查看源) anywhere in the
// settings window. The window has no right-click menu of its own, and the
// webview's own switch did not silence it here (set, read back off, menu
// still popped — see the AU entry in docs/plan-1.8.md), so the page cancels
// the event before the browser can draw one. Editing shortcuts are keyboard
// driven and do not go through this menu.
window.addEventListener("contextmenu", (e) => e.preventDefault());

const el = document.getElementById("root");
if (el) {
  createRoot(el).render(
    <React.StrictMode>
      <Settings />
    </React.StrictMode>
  );
}
