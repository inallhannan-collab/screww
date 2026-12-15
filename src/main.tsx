import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installGlobalErrorHandlers } from "./lib/errorReporting";
import { installNewVersionReload } from "./lib/appUpdate";

installGlobalErrorHandlers();
installNewVersionReload();

createRoot(document.getElementById("root")!).render(<App />);
