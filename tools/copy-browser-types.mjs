import { readFile, writeFile } from "node:fs/promises";

const source = new URL("../lib/peg.d.ts", import.meta.url);
const target = new URL("../browser/peggy.min.d.ts", import.meta.url);
const types = await readFile(source, "utf8");

// Match the UMD global while preserving the package's legacy PEG namespace.
const browserTypes = types
  .replace("global variable PEG", "global variable peggy")
  .replace("export as namespace PEG;", "export as namespace peggy;");
if (!browserTypes.includes("export as namespace peggy;")) {
  throw new Error("Missing browser namespace in Peggy declarations");
}
await writeFile(target, browserTypes);
