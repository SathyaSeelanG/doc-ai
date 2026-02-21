import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Log unhandled promise rejections so silent failures are visible in DevTools.
// In production this can be forwarded to an error-tracking service (e.g. Sentry).
window.addEventListener('unhandledrejection', (event) => {
    console.error('[DocuMate] Unhandled promise rejection:', event.reason);
});

createRoot(document.getElementById("root")!).render(<App />);
