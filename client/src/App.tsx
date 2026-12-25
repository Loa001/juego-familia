import { Background, FxLayer, Toast, TopBar } from "./components/Chrome";
import { Home } from "./components/Home";
import { Lobby } from "./components/Lobby";
import { Finished, Result } from "./components/Result";
import { Turn } from "./components/Turn";
import { useGame } from "./state/useGame";

const urlCode = (new URLSearchParams(location.search).get("sala") ?? "").toUpperCase();

export function App() {
  const { view, online, restoring, toast, actions } = useGame();

  let screen: React.ReactNode;
  if (restoring) {
    screen = <p className="sub" style={{ marginTop: "30vh" }}>Volviendo a tu sala…</p>;
  } else if (!view) {
    screen = <Home prefillCode={urlCode} onCreate={actions.create} onJoin={actions.join} onError={(t) => actions.toast(t, true)} />;
  } else {
    // Cada fase es un componente distinto; dentro de una fase React solo actualiza lo que cambió
    // (sin repetir la animación de entrada ni perder lo que alguien está escribiendo).
    switch (view.phase) {
      case "lobby":
        screen = <Lobby view={view} game={actions} />;
        break;
      case "ready":
      case "running":
        screen = <Turn view={view} game={actions} />;
        break;
      case "result":
        screen = <Result view={view} game={actions} />;
        break;
      case "finished":
        screen = <Finished view={view} game={actions} />;
        break;
    }
  }

  return (
    <>
      <Background />
      {view && <TopBar view={view} online={online} game={actions} />}
      <main className="app">{screen}</main>
      <Toast toast={toast} />
      <FxLayer />
    </>
  );
}
