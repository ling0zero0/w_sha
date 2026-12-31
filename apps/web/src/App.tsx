import { lazy, Suspense } from "react";
import { getSurface } from "./routing";

const AiManagementScreen = lazy(() => import("./ai/AiManagementScreen").then((module) => ({ default: module.AiManagementScreen })));
const HostScreen = lazy(() => import("./host/HostScreen").then((module) => ({ default: module.HostScreen })));
const PlayerScreen = lazy(() => import("./player/PlayerScreen").then((module) => ({ default: module.PlayerScreen })));

export function App() {
  const surface = getSurface(window.location.pathname);
  const screen = surface === "player" ? <PlayerScreen /> : surface === "ai" ? <AiManagementScreen /> : surface === "host" ? <HostScreen /> : null;
  if (!screen) {
    return (
      <main className="not-found-screen">
        <p className="eyebrow">404</p>
        <h1>页面不存在</h1>
        <a href="/">返回主持人大厅</a>
      </main>
    );
  }

  return (
    <Suspense
      fallback={
        <main className="host-loading app-loading" role="status" aria-live="polite">
          正在准备页面…
        </main>
      }
    >
      {screen}
    </Suspense>
  );
}
