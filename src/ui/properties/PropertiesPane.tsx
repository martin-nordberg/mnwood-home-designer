/** The properties pane: the selected item, or the design when nothing is selected [UI-06]. */

import { Match, Show, Switch, useContext } from "solid-js";
import { renameItem } from "../../app/actions.ts";
import type { SelItem } from "../../app/selection.ts";
import { type Session, SessionContext } from "../../app/session.ts";
import { setCabinetStyle } from "../../commands/cabinets.ts";
import {
  placeBuilding,
  setMeta,
  setSettings,
  setSite,
  updateBuilding,
  updateLevel,
} from "../../commands/structure.ts";
import { USUAL_STYLE } from "../../data/cabinets.ts";
import { type FloorArea, levelArea } from "../../derive/dimensions.ts";
import { headroom } from "../../derive/headroom.ts";
import { roomAreas } from "../../derive/levelGraph.ts";
import { formatArea, formatLength } from "../../model/format.ts";
import { floorHeights } from "../../model/levels.ts";
import {
  BUILDING_KINDS,
  type Building,
  type BuildingId,
  type Level,
  type LevelId,
} from "../../model/types.ts";
import { turnedPlace } from "../../tools/siteSelect.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { CabinetStyleFields } from "./CabinetStyleFields.tsx";
import { FeatureProperties } from "./FeatureProperties.tsx";
import { Check, Choice, NumberField, Row, Section, TextField, useEdit } from "./fields.tsx";
import { GroundFields } from "./GroundFields.tsx";
import { BUILDING_NAMES } from "./labels.ts";
import { OutsideFields } from "./OutsideFields.tsx";
import { PaintPane } from "./PaintPane.tsx";
import {
  DimProperties,
  ItemProperties,
  ManualDimProperties,
  ManyProperties,
  NoteProperties,
  OpeningProperties,
  RoomProperties,
  TracingProperties,
  WallProperties,
} from "./PlanProperties.tsx";
import { PlatformProperties } from "./PlatformProperties.tsx";
import { ChimneyProperties, DormerProperties } from "./RoofPartProperties.tsx";
import { RoofEdgeProperties, RoofProperties } from "./RoofProperties.tsx";
import { RoutesPane } from "./RoutesPane.tsx";
import { StairProperties } from "./StairProperties.tsx";
import { StyleFields } from "./StyleFields.tsx";
import { TrimFields } from "./TrimFields.tsx";

export function PropertiesPane() {
  const { selection, ui } = useContext(SessionContext);
  const one = <K extends string>(kind: K) => {
    const s = selection.one();
    return s?.kind === kind ? s : undefined;
  };
  const building = () => {
    const s = one("building");
    return s && "building" in s ? s.building : undefined;
  };
  const level = () => {
    const s = one("level");
    return s && "level" in s ? s : undefined;
  };
  return (
    <div class="props">
      <Switch fallback={<DesignProperties />}>
        <Match when={ui.tool() === "paint"}>
          <PaintPane />
        </Match>
        <Match when={ui.tool() === "route"}>
          <RoutesPane />
        </Match>
        <Match when={selection.items().length > 1}>
          <ManyProperties items={selection.items()} />
        </Match>
        <Match when={one("site")}>
          <SiteProperties />
        </Match>
        <Match when={one("feature")}>
          {(s) => <FeatureProperties id={(s() as Extract<SelItem, { kind: "feature" }>).id} />}
        </Match>
        <Match when={building()}>{(id) => <BuildingProperties id={id()} />}</Match>
        <Match when={one("room")}>
          {(s) => <RoomProperties item={s() as Extract<SelItem, { kind: "room" }>} />}
        </Match>
        <Match when={one("wall")}>
          {(s) => <WallProperties item={s() as Extract<SelItem, { kind: "wall" }>} />}
        </Match>
        <Match when={one("opening")}>
          {(s) => <OpeningProperties item={s() as Extract<SelItem, { kind: "opening" }>} />}
        </Match>
        <Match when={one("tracing")}>
          {(s) => <TracingProperties item={s() as Extract<SelItem, { kind: "tracing" }>} />}
        </Match>
        <Match when={one("item")}>
          {(s) => <ItemProperties item={s() as Extract<SelItem, { kind: "item" }>} />}
        </Match>
        <Match when={one("stair")}>
          {(s) => <StairProperties item={s() as Extract<SelItem, { kind: "stair" }>} />}
        </Match>
        <Match when={one("roof")}>
          {(s) => <RoofProperties item={s() as Extract<SelItem, { kind: "roof" }>} />}
        </Match>
        <Match when={one("dormer")}>
          {(s) => <DormerProperties item={s() as Extract<SelItem, { kind: "dormer" }>} />}
        </Match>
        <Match when={one("platform")}>
          {(s) => <PlatformProperties item={s() as Extract<SelItem, { kind: "platform" }>} />}
        </Match>
        <Match when={one("chimney")}>
          {(s) => <ChimneyProperties item={s() as Extract<SelItem, { kind: "chimney" }>} />}
        </Match>
        <Match when={one("roofEdge")}>
          {(s) => <RoofEdgeProperties item={s() as Extract<SelItem, { kind: "roofEdge" }>} />}
        </Match>
        <Match when={one("note")}>
          {(s) => <NoteProperties item={s() as Extract<SelItem, { kind: "note" }>} />}
        </Match>
        <Match when={one("manual")}>
          {(s) => <ManualDimProperties item={s() as Extract<SelItem, { kind: "manual" }>} />}
        </Match>
        <Match when={one("dim")}>
          {(s) => <DimProperties item={s() as Extract<SelItem, { kind: "dim" }>} />}
        </Match>
        <Match when={level()}>
          {(s) => <LevelProperties building={s().building} id={s().level} />}
        </Match>
      </Switch>
    </div>
  );
}

function DesignProperties() {
  const { store } = useContext(SessionContext);
  const edit = useEdit();
  const design = () => store.model();
  return (
    <>
      <Section title="Design">
        <Row label="Title">
          <TextField
            label="Title"
            value={design().meta.title}
            onCommit={(title) => title.trim() && edit.run(setMeta, { title: title.trim() })}
          />
        </Row>
        <Row label="Notes">
          <TextField
            label="Notes"
            multiline
            value={design().meta.notes}
            onCommit={(notes) => edit.run(setMeta, { notes })}
          />
        </Row>
      </Section>
      <Section title="Dimensions">
        <Row label="Text size" hint="Of all dimensions and labels">
          <NumberField
            label="Text size"
            value={design().settings.dimTextSize}
            min={6}
            max={48}
            unit="px"
            onCommit={(dimTextSize) => edit.run(setSettings, { dimTextSize })}
          />
        </Row>
      </Section>
      <Section title="Snapping">
        <Row label="Drawing" hint="Wall lengths snap to this while drawing">
          <MeasureInput
            label="Drawing snap"
            kind="opening"
            slider={false}
            value={design().settings.drawSnap}
            onCommit={(drawSnap) => edit.run(setSettings, { drawSnap })}
          />
        </Row>
        <Row label="Adjusting" hint="Moves snap to this once something is drawn">
          <MeasureInput
            label="Adjusting snap"
            kind="opening"
            slider={false}
            value={design().settings.adjustSnap}
            onCommit={(adjustSnap) => edit.run(setSettings, { adjustSnap })}
          />
        </Row>
      </Section>
    </>
  );
}

function SiteProperties() {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const site = () => place().variant.site;
  return (
    <Section title="Site">
      <Row label="North" hint="Degrees counter-clockwise from the top of the plan">
        <NumberField
          label="North"
          value={site().north}
          min={-180}
          max={180}
          unit="°"
          onCommit={(north) => edit.run(setSite, { north })}
        />
      </Row>
      <Row label="Latitude" hint="For the height of the sun">
        <NumberField
          label="Latitude"
          value={site().latitude}
          min={-66}
          max={66}
          unit="°"
          onCommit={(latitude) => edit.run(setSite, { latitude })}
        />
      </Row>
    </Section>
  );
}

const named = (session: Session, item: { building: BuildingId; level?: LevelId }) => ({
  onCommit: (name: string) => renameItem(session, item, name),
});

function BuildingProperties(props: { id: BuildingId }) {
  const session = useContext(SessionContext);
  const edit = useEdit();
  const b = () => session.place().variant.buildings[props.id];
  return (
    <Show when={b()}>
      {(building) => (
        <Section title="Building">
          <Row label="Name">
            <TextField
              label="Name"
              value={building().name}
              {...named(session, { building: props.id })}
            />
          </Row>
          <Row label="Kind">
            <Choice
              label="Kind"
              value={building().kind}
              options={BUILDING_KINDS.map((value) => ({ value, label: BUILDING_NAMES[value] }))}
              onChange={(kind) => edit.run(updateBuilding, { id: props.id, kind })}
            />
          </Row>
          <Row label="Turned" hint="On the site, in degrees counter-clockwise">
            <NumberField
              label="Turned by"
              value={Math.round(building().place.angle * 100) / 100}
              min={-180}
              max={180}
              unit="°"
              onCommit={(angle) =>
                edit.run(placeBuilding, {
                  id: props.id,
                  place: turnedPlace(building(), angle),
                  label: `Turn ${building().name}`,
                })
              }
            />
          </Row>
          <Row label="Levels">
            <span class="prop-readonly">{building().levelOrder.length}</span>
          </Row>
          <AreaRows building={building()} levels={building().levelOrder} />
          <GroundFields id={props.id} />
          <h3>Style</h3>
          <StyleFields building={props.id} own={building().style} />
          <h3>Trim</h3>
          <TrimFields building={props.id} own={building().trim} />
          <h3>Outside trim</h3>
          <OutsideFields building={props.id} own={building().outside} />
          <h3>Cabinets</h3>
          <CabinetStyleFields
            own={undefined}
            usual={building().cabinets ?? USUAL_STYLE}
            onChange={(style) =>
              edit.run(setCabinetStyle, { building: props.id, ...(style ? { style } : {}) })
            }
          />
        </Section>
      )}
    </Show>
  );
}

/** Floor area of one level, or of a whole building [DIM-05]. */
function AreaRows(props: { building: Building; levels: readonly LevelId[] }) {
  const areas = () =>
    props.levels.map((id) => {
      const l = props.building.levels[id] as Level;
      return levelArea(l, roomAreas(l), headroom(props.building, id)?.areas);
    });
  const attic = () => props.levels.some((id) => props.building.levels[id]?.attic);
  const total = (key: keyof FloorArea) => formatArea(areas().reduce((sum, a) => sum + a[key], 0));
  return (
    <>
      <Row
        label="Rooms"
        hint={`The clear floor area inside the walls${attic() ? ". In an attic, only with 5 ft of headroom" : ""}`}
      >
        <span class="prop-readonly">{total("rooms")}</span>
      </Row>
      <Row label="With walls" hint="The area to the outside faces of the walls">
        <span class="prop-readonly">{total("outside")}</span>
      </Row>
    </>
  );
}

function LevelProperties(props: { building: BuildingId; id: LevelId }) {
  const session = useContext(SessionContext);
  const edit = useEdit();
  const building = () => session.place().variant.buildings[props.building];
  const level = () => building()?.levels[props.id];
  const floor = () => {
    const b = building();
    return formatLength(b ? (floorHeights(b).get(props.id) ?? 0) : 0, "feet");
  };
  const at = () => ({ building: props.building, id: props.id });
  /** The top one, over another. */
  const atop = () => {
    const order = building()?.levelOrder ?? [];
    return order.length > 1 && order.at(-1) === props.id;
  };
  return (
    <Show when={level()}>
      {(l) => (
        <Section title="Level">
          <Row label="Name">
            <TextField
              label="Name"
              value={l().name}
              {...named(session, { building: props.building, level: props.id })}
            />
          </Row>
          <Row label="Ceiling">
            <MeasureInput
              label="Ceiling height"
              kind="height"
              value={l().ceiling}
              quickPicks={[96, 108, 120].map((value) => ({ value }))}
              onPreview={(ceiling) => edit.preview(updateLevel, { ...at(), ceiling })}
              onCommit={(ceiling) => edit.run(updateLevel, { ...at(), ceiling })}
              onCancel={edit.cancel}
            />
          </Row>
          <Row label="Floor under it" hint="Thickness of the structure below this level's floor">
            <MeasureInput
              label="Floor thickness"
              kind="thickness"
              value={l().floorThickness}
              onPreview={(floorThickness) => edit.preview(updateLevel, { ...at(), floorThickness })}
              onCommit={(floorThickness) => edit.run(updateLevel, { ...at(), floorThickness })}
              onCancel={edit.cancel}
            />
          </Row>
          <Row label="Floor height" hint="Above the first floor">
            <span class="prop-readonly">{floor()}</span>
          </Row>
          <Show when={atop() || l().attic}>
            <Row label="" hint="Its walls, floor and ceilings end at the roof of the level below">
              <Check
                label="Attic, within the roof"
                checked={!!l().attic}
                onChange={(attic) => edit.run(updateLevel, { ...at(), attic })}
              />
            </Row>
          </Show>
          <Show when={building()}>{(b) => <AreaRows building={b()} levels={[props.id]} />}</Show>
          <Row label="3-D">
            <Check
              label="Show this level"
              checked={session.ui.levelShown(props.building, props.id)}
              onChange={() => session.ui.toggleLevel(props.building, props.id)}
            />
          </Row>
        </Section>
      )}
    </Show>
  );
}
