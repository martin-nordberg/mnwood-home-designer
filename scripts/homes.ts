/**
 * Draws homes with the tools and saves them: the starter house with the app's files [FILE-06], and
 * the last three reference homes as samples. `bun --conditions=browser scripts/homes.ts`
 */

import { wrapFile } from "../src/model/factory.ts";
import { drawColonial } from "../tests/homes/colonial.ts";
import { drawFarmhouse } from "../tests/homes/farmhouse.ts";
import { drawHomestead } from "../tests/homes/homestead.ts";
import { drawStarter } from "../tests/homes/starter.ts";

const save = (path: string, draw: () => ReturnType<typeof drawStarter>) =>
  Bun.write(`${import.meta.dir}/../${path}.mnhd`, JSON.stringify(wrapFile(draw().store.current())));

await save("public/templates/starter", drawStarter);
await save("samples/colonial", drawColonial);
await save("samples/farmhouse", drawFarmhouse);
await save("samples/homestead", drawHomestead);
