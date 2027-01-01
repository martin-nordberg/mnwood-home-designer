// Copied from Emmenwood Designer, src/ui/Workbench.tsx at 9e81b76, and changed.
/** The main window: the shell filled with the menu bar, toolbar, panes and drawing area. */

import type { JSX } from "@solidjs/web";
import { createEffect, onSettled, Show, useContext } from "solid-js";
import { type ActionRegistry, createActions } from "../app/actions.ts";
import { type Autosaver, offerRecovery, startAutosave } from "../app/autosave.tsx";
import { ActionsContext } from "../app/context.ts";
import { windowTitle } from "../app/files.ts";
import { type Session, SessionContext } from "../app/session.ts";
import { onSystemTheme, showTheme } from "../app/theme.ts";
import { DialogHost, Toasts } from "./dialogs/DialogHost.tsx";
import { About, ExpressKeyCard, printExpressKeyCard, ShortcutReference } from "./dialogs/help.tsx";
import { MenuBar } from "./menubar/MenuBar.tsx";
import { ProblemsDrawer, ProblemsTitle } from "./problems/ProblemsDrawer.tsx";
import { PropertiesPane } from "./properties/PropertiesPane.tsx";
import { Shell } from "./shell/Shell.tsx";
import { StatusBar } from "./status/StatusBar.tsx";
import { Tooltip } from "./Tooltip.tsx";
import { PlaceBar } from "./toolbar/PlaceBar.tsx";
import { Toolbar } from "./toolbar/Toolbar.tsx";
import { ToolOptions } from "./toolbar/ToolOptions.tsx";
import { DesignTree } from "./tree/DesignTree.tsx";
import { isTyping } from "./typing.ts";
import { ContextMenu } from "./viewport/ContextMenu.tsx";
import { InlineEntry } from "./viewport/InlineEntry.tsx";
import { PieMenu } from "./viewport/PieMenu.tsx";
import { Viewports } from "./viewport/Viewports.tsx";

export function Workbench() {
  const session = useContext(SessionContext);
  const actions = createActions(session);
  createEffect(
    () =>
      windowTitle(
        session.files.fileName() ?? session.store.model().meta.title,
        session.store.dirty(),
      ),
    (title) => {
      document.title = title;
    },
  );
  const theme = () => session.prefs.prefs().theme;
  createEffect(theme, (choice) => session.ui.setLightTheme(showTheme(choice) === "light"));
  onSettled(() =>
    onSystemTheme(() =>
      session.ui.setLightTheme(showTheme(session.prefs.current().theme) === "light"),
    ),
  );
  bindHelp(session, actions);
  onSettled(() => {
    const saver = startAutosave(session);
    if (!saver) return;
    if (new URLSearchParams(location.search).has("e2e"))
      (window as unknown as { __autosave: Autosaver }).__autosave = saver;
    void offerRecovery(session, saver);
    return () => saver.stop();
  });
  onSettled(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (session.store.dirty()) e.preventDefault(); // the browser asks first
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  });

  onSettled(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      // A modal dialog owns the keyboard (Escape closes it).
      if (document.querySelector("dialog[open]")) return;
      if (isTyping(e.target)) {
        // Saving and the like work everywhere. Undo and the clipboard are the field's own.
        if (!(e.ctrlKey || e.metaKey) || /^[zyxcva]$/i.test(e.key)) return;
      }
      if (e.repeat && !/^Page/.test(e.key)) return;
      // The active tool comes first, while it's in the middle of something.
      if (!isTyping(e.target) && session.tools.key(e)) return e.preventDefault();
      // Copy, cut and paste go through the browser's clipboard events, so that they work between
      // windows without asking for permission [FILE-05].
      if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[cxv]$/i.test(e.key)) return;
      if (actions.handleKey(e)) e.preventDefault();
    };
    const typingIn = (e: Event) => isTyping(e.target) || isTyping(document.activeElement);
    const onCopy = (e: ClipboardEvent) => {
      if (typingIn(e)) return;
      if (e.type === "cut" && !actions.get("edit.cut").enabled()) return;
      const text = session.clipboard.copyText();
      if (!text) return;
      e.clipboardData?.setData("text/plain", text);
      e.preventDefault();
      if (e.type === "cut") session.clipboard.cut();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typingIn(e)) return;
      if (session.clipboard.paste(e.clipboardData?.getData("text/plain"))) e.preventDefault();
    };
    // Outside text fields, a right click opens our own menus or nothing.
    const onContextMenu = (e: MouseEvent) => {
      if (isTyping(e.target) || window.getSelection()?.toString()) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  });

  return (
    <ActionsContext value={actions}>
      <Shell
        menubar={
          <div class="menubar-row">
            <MenuBar />
            <span class="doc-title" data-dirty={session.store.dirty() ? "true" : "false"}>
              {session.store.dirty() ? "• " : ""}
              {session.store.model().meta.title}
              <Show when={session.files.fileName()}>
                {(name) => <span class="doc-file"> — {name()}.mnhd</span>}
              </Show>
            </span>
          </div>
        }
        toolbar={<Toolbar />}
        left={<DesignTree />}
        center={
          <div class="drawing">
            <PlaceBar />
            <div class="drawing-area">
              <Viewports />
              <ToolOptions />
            </div>
          </div>
        }
        right={<PropertiesPane />}
        bottomTitle={<ProblemsTitle />}
        bottom={<ProblemsDrawer />}
        status={<StatusBar />}
      />
      <ContextMenu />
      <PieMenu />
      <InlineEntry />
      <DialogHost />
      <Toasts />
      <Tooltip />
    </ActionsContext>
  );
}

function bindHelp({ dialogs }: Session, actions: ActionRegistry): void {
  const show = (title: string, body: () => JSX.Element, wide = false) =>
    void dialogs.ask({
      title,
      body,
      wide,
      buttons: [{ label: "Close", value: "close", primary: true }],
      dismissValue: "close",
    });
  actions.bind("help.shortcuts", {
    run: () => show("Shortcuts and pen reference", () => <ShortcutReference />, true),
  });
  actions.bind("help.about", { run: () => show("About", () => <About />) });
  actions.bind("help.expressKeys", {
    run: async () => {
      const a = await dialogs.ask({
        title: "ExpressKey card",
        body: () => <ExpressKeyCard />,
        buttons: [
          { label: "Print", value: "print" },
          { label: "Close", value: "close", primary: true },
        ],
        dismissValue: "close",
        wide: true,
      });
      if (a === "print") printExpressKeyCard();
    },
  });
}
