/** Draws the starter house and saves it with the app's files [FILE-06]: `bun --conditions=browser scripts/starter.ts`. */

import { wrapFile } from "../src/model/factory.ts";
import { drawStarter } from "../tests/homes/starter.ts";

const text = JSON.stringify(wrapFile(drawStarter().store.current()));
await Bun.write(`${import.meta.dir}/../public/templates/starter.mnhd`, text);
