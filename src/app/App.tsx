import { Workbench } from "../ui/Workbench.tsx";
import { type Session, SessionContext } from "./session.ts";
import { UpdateToast } from "./UpdateToast.tsx";

export function App(props: { session: Session }) {
  return (
    <SessionContext value={props.session}>
      <Workbench />
      <UpdateToast />
    </SessionContext>
  );
}
