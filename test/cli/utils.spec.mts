import * as path from "node:path";
import { mkFileDir } from "../../bin/utils.mjs";

const testFile = import.meta.filename;

describe("cli utilities", () => {
  it("ensureDirectoryExists", async () => {
    await expect(() => mkFileDir(
      path.join(testFile, "BAD_FILE")
    )).rejects.toThrow(/exists and is not a directory/);
  });
});
