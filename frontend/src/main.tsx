import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { VerifyPage } from "./VerifyPage";
import { parseVerifyPath } from "./verification";
import "./styles.css";

// /verify and /verify/<serial or batch ID> is the public page a QR code opens.
// It renders without the wallet-based organization app.
const publicRoute = parseVerifyPath(window.location.pathname);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {publicRoute ? <VerifyPage initial={publicRoute.identifier} /> : <App />}
  </StrictMode>,
);
