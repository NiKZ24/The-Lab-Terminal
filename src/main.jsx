import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./design/tokens.css";      // elevated monochrome design tokens
import "./index.css";              // v2 base
import "./workspace/workspace.css";// composable tiling workspace
import "./design/v3.css";          // v3 shell layout + motion

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
