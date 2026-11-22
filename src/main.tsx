import { createRoot, hydrateRoot } from "react-dom/client";
import "./styles/index.css";
import { initPwaUpdater } from "./utils/pwaUpdater";

initPwaUpdater();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element missing");
}

const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
const publicDocument =
  pathname === "/" ||
  pathname === "/schools" ||
  pathname === "/yabatech" ||
  pathname === "/unn" ||
  pathname.startsWith("/yabatech/") ||
  pathname.startsWith("/unn/") ||
  (import.meta.env.DEV && pathname === "/preview/paywall");

async function boot() {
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
