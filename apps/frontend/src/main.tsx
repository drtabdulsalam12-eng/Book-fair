import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@fontsource/aref-ruqaa/400.css";
import "@fontsource/aref-ruqaa/700.css";
import "@fontsource/amiri/400.css";
import "@fontsource/amiri/700.css";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "./styles.css";

// Static hosting cannot send a frame-blocking header, so the app refuses to start inside another site.
if (window.top === window.self)
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
else document.getElementById("root")!.textContent = "افتح BOOKVERSE في صفحته الأصلية.";

// Keeps the app shell available on the fair's weak network.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
