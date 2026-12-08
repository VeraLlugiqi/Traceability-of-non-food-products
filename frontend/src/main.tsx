import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { VerifyPage } from "./VerifyPage";
import { parseVerifyPath } from "./verification";
import "./styles.css";

const publicRoute = parseVerifyPath(window.location.pathname);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {publicRoute ? (
      <VerifyPage
        initial={publicRoute.identifier}
        initialKind={publicRoute.kind}
      />
    ) : (
      <App />
    )}
  </StrictMode>,
);
