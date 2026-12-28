// Copied from Emmenwood Designer, src/app/App.tsx at 9e81b76, and changed.
import { createEffect, createSignal } from "solid-js";
import { onLaunchFiles } from "../persistence/windows.ts";
import { Workbench } from "../ui/Workbench.tsx";
import { type Session, SessionContext } from "./session.ts";
import { UpdateToast } from "./UpdateToast.tsx";

/** A file the computer opened this window with [FILE-04]. Registered once, at startup. */
const [launched, setLaunched] = createSignal<FileSystemFileHandle>();
onLaunchFiles((handle) => setLaunched(() => handle));

export function App(props: { session: Session }) {
  createEffect(launched, (handle) => {
    if (handle) void props.session.files.openSomewhere(handle);
  });
  void props.session.files.adoptHandoff();
  return (
    <SessionContext value={props.session}>
      <Workbench />
      <UpdateToast />
    </SessionContext>
  );
}
