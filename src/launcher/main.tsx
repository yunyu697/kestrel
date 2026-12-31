import React from "react";
import { createRoot } from "react-dom/client";
import "../shared/theme.css";
import "./launcher.css";
import "./styles.css";
import Launcher from "./Launcher";

// Rows and cards draw the app's own right-click menu from their React
// `onContextMenu` handlers; anywhere else a right click used to open the
// webview's browser menu (刷新 / 另存为 / 打印 / 查看源). Cancel the event at
// the window after React has had its turn: the handlers open their popups in
// the same event and calling `preventDefault` twice changes nothing, so the
// app menus keep working and the browser has nothing left to show.
window.addEventListener("contextmenu", (e) => e.preventDefault());

const el = document.getElementById("root");
if (el) {
  createRoot(el).render(
    <React.StrictMode>
      <Launcher />
    </React.StrictMode>
  );
}
