import { UpdateToast } from "./UpdateToast.tsx";
import { APP_NAME, APP_VERSION } from "./version.ts";

export function App() {
  return (
    <>
      <main class="placeholder">
        <h1>{APP_NAME}</h1>
        <p class="version">Version {APP_VERSION}</p>
      </main>
      <UpdateToast />
    </>
  );
}
