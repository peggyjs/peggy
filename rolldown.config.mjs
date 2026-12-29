import { esmExternalRequirePlugin, replacePlugin } from "rolldown/plugins";
import { defineConfig } from "rolldown";
import { fileURLToPath } from "node:url";
import { globSync } from "glob";
import { normalize } from "node:path";
import { readFile } from "node:fs/promises";

const packagePath = fileURLToPath(new URL("./package.json", import.meta.url));
const browserTests = "virtual:browser-tests";

function testImports() {
  const files = globSync("test/**/*.spec.js", {
    absolute: true,
    ignore: ["test/cli/**", "**/node_modules/**"],
  });
  if (!files.length) {
    throw new Error("No browser tests found");
  }
  return files.sort().map(file => `import ${JSON.stringify(file)};`).join("\n");
}

export default defineConfig([
  {
    input: "build/ts/lib/peg.js",
    platform: "browser",
    transform: { target: "es2015" },
    checks: { eval: false },
    output: {
      file: "browser/peggy.min.js",
      format: "umd",
      name: "peggy",
      minify: true,
      comments: { annotation: false },
      generatedCode: { preset: "es5" },
    },
  },
  {
    input: browserTests,
    platform: "browser",
    checks: { eval: false },
    plugins: [
      {
        name: "browser-tests",
        resolveId: id => (id === browserTests ? id : null),
        load: id => (id === browserTests ? testImports() : null),
      },
      {
        name: "package-version-only",
        async load(id) {
          if (normalize(id) !== packagePath) {
            return null;
          }
          const { version } = JSON.parse(await readFile(id, "utf8"));
          return JSON.stringify({ version });
        },
      },
      esmExternalRequirePlugin({ external: ["chai"] }),
      // Browsers provide URL, so source-map doesn't need its Node 8 fallback.
      replacePlugin({ "typeof URL": '"function"' }),
    ],
    output: {
      file: "docs/js/test-bundle.min.js",
      format: "iife",
      name: "peggy_tests",
      globals: { chai: "chai" },
      minify: true,
      comments: { annotation: false },
    },
  },
  {
    input: "benchmark/browser.stub.js",
    platform: "browser",
    external: ["../lib/peg"],
    output: {
      file: "docs/js/benchmark-bundle.min.js",
      format: "umd",
      name: "peggy_benchmark",
      globals: { "../lib/peg": "peggy" },
      minify: true,
      comments: { annotation: false },
      generatedCode: { preset: "es5" },
    },
  },
]);
