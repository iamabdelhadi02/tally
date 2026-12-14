// Reset the demo store to the pristine seed. Safe by construction: it will
// only delete a directory inside this repo's data/ folder.
import { rmSync } from "node:fs";
import path from "node:path";

const dataRoot = path.resolve(process.cwd(), "data");
const target = process.env.TALLY_DATA_DIR
  ? path.resolve(process.cwd(), process.env.TALLY_DATA_DIR)
  : dataRoot;

if (target !== dataRoot && !target.startsWith(dataRoot + path.sep)) {
  console.error(`Refusing to reset outside ${dataRoot}: ${target}`);
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
console.log(`Reset ${path.relative(process.cwd(), target)} — the next request will seed it again.`);
