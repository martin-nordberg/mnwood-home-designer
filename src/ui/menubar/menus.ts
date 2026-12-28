// Copied from Emmenwood Designer, src/ui/menubar/menus.ts at 9e81b76, and changed.
/** Menu contents. Strings are action IDs; "-" is a separator "#Title" a heading
 * and "@recent" the recent files. */

export interface MenuDef {
  label: string;
  items: string[];
}

export const MENUS: MenuDef[] = [
  {
    label: "File",
    items: ["file.new", "file.open", "@recent", "-", "file.save", "file.saveAs", "-", "file.print"],
  },
  {
    label: "Edit",
    items: [
      "edit.undo",
      "edit.redo",
      "-",
      "edit.rename",
      "edit.delete",
      "#Variants",
      "variant.duplicate",
      "variant.add",
      "variant.rename",
      "variant.delete",
      "-",
      "edit.preferences",
    ],
  },
  {
    label: "View",
    items: [
      "view.plan",
      "view.front",
      "view.back",
      "view.left",
      "view.right",
      "view.iso",
      "-",
      "view.fit",
      "view.fitSelection",
      "-",
      "level.up",
      "level.down",
      "#Projection",
      "view.perspective",
      "view.closer",
      "view.farther",
      "#Layout",
      "view.layout.single",
      "view.layout.side",
      "view.layout.quad",
      "#Plan style",
      "view.planStyle.theme",
      "view.planStyle.blueprint",
      "view.planStyle.white",
      "#Show",
      "view.dimensions",
      "view.fullDimensions",
      "view.restoreDimensions",
      "view.lightTheme",
      "view.panel.tree",
      "view.panel.properties",
      "view.panel.problems",
    ],
  },
  {
    label: "Insert",
    items: [
      "tool.wall",
      "tool.room",
      "tool.door",
      "tool.window",
      "tool.opening",
      "tool.stairs",
      "tool.cabinet",
      "tool.roof",
      "tool.dimension",
      "tool.note",
      "#Levels",
      "level.addAbove",
      "level.addBelow",
      "#Buildings",
      "building.house",
      "building.garage",
      "building.workshop",
      "building.shed",
    ],
  },
  { label: "Tools", items: ["tool.paint", "tool.measure", "tool.section", "tool.walk"] },
  { label: "Help", items: ["help.shortcuts", "help.expressKeys", "-", "help.about"] },
];
