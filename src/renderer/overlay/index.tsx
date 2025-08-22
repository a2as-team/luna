import React from "react";
import { createRoot } from "react-dom/client";
import OverlayApp from "./components/OverlayApp";
import "./styles/globals.css";

const container = document.getElementById("overlay-root");
if (!container) {
    throw new Error("Overlay root element not found");
}

const root = createRoot(container);
root.render(<OverlayApp />);
