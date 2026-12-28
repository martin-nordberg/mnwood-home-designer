// Copied from Emmenwood Designer, src/app/context.ts at 9e81b76.
/** Contexts shared by the UI. */

import { createContext } from "solid-js";
import type { ActionRegistry } from "./actions.ts";

export const ActionsContext = createContext<ActionRegistry>();
