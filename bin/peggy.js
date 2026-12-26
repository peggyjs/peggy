#!/usr/bin/env node

"use strict";

// Jest's coverage can't see into fork'd processes.
// See: https://github.com/facebook/jest/issues/5274
/* istanbul ignore if */
if (require.main === module) {
  (async () => {
    let code = 1;
    try {
      const { PeggyCLI } = /** @type {typeof import("./peggy-cli.mjs")} */(
        await import("./peggy-cli.mjs")
      );
      const cli = await (new PeggyCLI().parseAsync());
      code = await cli.main();
    } catch (er) {
      console.error("Uncaught Error\n", er);
    }
    process.exit(code);
  })();
}
