import { createRoot, hydrateRoot } from "react-dom/client";
import "./styles/index.css";
import { SKIP_LANDING_CLASS, concealPrerenderedLanding, isNativeShell, shouldSkipLanding } from "./lib/authHint";
import { installNativeBridges } from "./native/bridge";
import { initPwaUpdater } from "./utils/pwaUpdater";

installNativeBridges();
if (!isNativeShell()) initPwaUpdater();

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element missing");
}
const rootElement: HTMLElement = root;

const rawPathname = window.location.pathname.replace(/\/+$/, "") || "/";
const rawSearch = window.location.search;
// The inline script in index.html adds SKIP_LANDING_CLASS before first paint.
// Honor that decision here so a hinted or installed-app session never hydrates Landing.
const skipLanding =
  document.documentElement.classList.contains(SKIP_LANDING_CLASS) ||
  shouldSkipLanding(rawPathname, rawSearch);

if (skipLanding && rawPathname === "/") {
  concealPrerenderedLanding();
  window.history.replaceState(null, "", `/splash${rawSearch}${window.location.hash}`);
  rootElement.replaceChildren();
}

const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
const publicDocument =
  pathname === "/" ||
  pathname === "/delete-account/request" ||
  pathname === "/privacy" ||
  pathname === "/terms" ||
  pathname === "/tos" ||
  pathname === "/copyright" ||
  pathname === "/join-the-team" ||
  pathname === "/refunds" ||
  pathname === "/schools" ||
  pathname === "/yabatech" ||
  pathname === "/unn" ||
  pathname.startsWith("/yabatech/") ||
  pathname.startsWith("/unn/") ||
  (import.meta.env.DEV && (pathname === "/preview/paywall" || pathname === "/preview/paper" || pathname === "/preview/receipt" || pathname === "/preview/profile"));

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
