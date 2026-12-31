import { createRoot } from "react-dom/client";
import "@cloudflare/kumo/styles/standalone";
import "@fontsource/ibm-plex-sans-jp/400.css";
import "@fontsource/ibm-plex-sans-jp/600.css";
import "@fontsource/ibm-plex-sans-jp/700.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./styles.css";
import App from "./App";

document.documentElement.dataset.mode = "dark";

createRoot(document.getElementById("root")!).render(<App />);
