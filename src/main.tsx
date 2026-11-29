import { createRoot, hydrateRoot } from "react-dom/client";
import "./styles/index.css";
import { initPwaUpdater } from "./utils/pwaUpdater";

initPwaUpdater();

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element missing");
}
const rootElement: HTMLElement = root;

const rawPathname = window.location.pathname.replace(/\/+$/, "") || "/";
const isStandalonePwa =
  typeof window.matchMedia === "function" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

if (rawPathname === "/" && isStandalonePwa) {
  window.history.replaceState(null, "", "/splash");
}

const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
const publicDocument =
  pathname === "/" ||
  pathname === "/privacy" ||
  pathname === "/tos" ||
  pathname === "/schools" ||
  pathname === "/yabatech" ||
  pathname === "/unn" ||
  pathname.startsWith("/yabatech/") ||
  pathname.startsWith("/unn/") ||
  (import.meta.env.DEV && (pathname === "/preview/paywall" || pathname === "/preview/paper"));

async function boot() {
  // The design preview must not boot Firebase. Opening /ai-preview is a
  // front-end mock: no auth listener, no Firestore read or write.
  if (pathname === "/ai-preview") {
    if (localStorage.getItem("paperstack_theme") === "dark") {
      document.documentElement.classList.add("dark");
    }
    const { AiPreviewPage } = await import("./features/ai/AiPreviewPage");
    createRoot(rootElement).render(<AiPreviewPage />);
    return;
  }

  if (publicDocument) {
    const { PublicApp } = await import("./public/PublicApp");
    const tree = <PublicApp />;
    if (rootElement.childNodes.length > 0) {
      hydrateRoot(rootElement, tree);
    } else {
      createRoot(rootElement).render(tree);
    }
    return;
  }

  const [{ default: App }, { HelmetProvider }, { BrowserRouter }] = await Promise.all([
    import("./app/App"),
    import("react-helmet-async"),
    import("react-router-dom"),
  ]);
  createRoot(rootElement).render(
    <HelmetProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  );
}

void boot();
