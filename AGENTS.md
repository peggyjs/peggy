# Repository guide

## Project

Peggy is a JavaScript parser generator based on parsing expression grammars (PEGs). It is the successor to PEG.js. The package provides a parser generation API, a `peggy` command-line tool, generated browser bundles, TypeScript declarations, documentation, examples, and benchmarks.

The package manifest currently identifies the project as `peggy` version `5.1.1`. The package is MIT licensed and supports Node.js `>=22.12.0`.

## Repository layout

- `src/parser.pegjs` — source grammar for Peggy's own grammar parser.
- `src/opts.mjs` — options used to generate the parser.
- `lib/` — parser-generation implementation, compiler passes, generated parser, public API, and declarations.
- `bin/` — CLI implementation, argument handling, utilities, and watcher.
- `test/` — Jest unit, API, behavior, CLI, and type tests.
- `browser/` — browser distribution output.
- `docs/` — documentation site source and generated site assets.
- `web-test/` — browser-oriented tests.
- `examples/` — example grammars and uses.
- `benchmark/` — benchmark cases and runner.
- `tools/` — maintenance utilities.

## Development tools

- Package manager: pnpm (`pnpm@12.30.1` in `package.json`).
- The root package scripts use npm-compatible commands.
- Jest is configured by `jest.config.js`; it discovers `.spec.js`, `.spec.ts`, `.spec.mts`, and `.test-d.ts` files under `test/`. TypeScript tests are transformed with `ts-jest` in ESM mode.
- All `.js` test scripts under `test/` except the CLI tests in `test/cli/` must also run in the browser. Do not rely on Node.js built-in modules, Node-only packages, or unguarded Node.js globals.
- Rolldown automatically discovers `test/**/*.spec.js` outside `test/cli/` and `node_modules/` when building the browser test bundle.
- TypeScript project references are configured in the root `tsconfig.json`.
- For every change to `lib/peg.d.ts`, add a corresponding type test in `test/types/peg.test-d.ts`.
- The CLI's in-memory module loader dependency is `@peggyjs/from-mem` 4.0.2.

The executable `bin/peggy.js` is a CommonJS launcher that dynamically imports the ESM CLI in `bin/peggy-cli.mjs`. The CLI's options and utilities are ESM modules (`opts.mjs` and `utils.mjs`); `watcher.js` remains CommonJS and is loaded lazily.

## Useful commands

- `npm test` — run the Jest suite (sets `NODE_OPTIONS=--experimental-vm-modules`).
- `npm run test:web` — run browser tests from `web-test/`.
- `npm run test:all` — run both test suites.
- `npm run lint` — run ESLint after code changes and before handing work back.
- `npm run parser` — regenerate the parser from the source grammar.
- `npm run ts` — check all referenced TypeScript projects, bundle the compiled library and documentation scripts with Rolldown, and copy the public declaration file.
- `npm run examples` — regenerate the documentation examples parser.
- `npm run docs` — build the documentation site.
- `npm run build` — clean, typecheck and bundle, lint, and run the project's audit script (tests and benchmarks).
- `npm run clean` — remove build and selected generated artifacts.

Keep `CHANGELOG.md` up to date with notable user-facing changes. A commit that
only updates dependencies trivially does not need a changelog entry.
When adding a changelog entry for work expected to go into a pull request,
estimate the next PR number from recent GitHub numbering and link to that
predicted PR in the entry.

After a failed test run, delete `test/cli/output-with-default-map.js` and `test/cli/output-with-default-map.js.map` if they were generated.

When moving or renaming tracked files, use `git mv` so the operation is recorded in Git. Preserve any in-progress file contents while doing so, and check `git status` afterward to confirm the rename and edits are represented correctly.

Whenever `.gitignore` is changed, sort its entries.

The `make` script generates the parser, bundles, and examples, adds headers, copies the browser bundle into `docs/vendor/peggy`, then builds the docs. Inspect generated changes after running generation commands before committing them.

## Project entry points

- Node package entry point: `lib/peg.js` (`main` in `package.json`).
- Type declarations: `lib/peg.d.ts`.
- CLI executable: `bin/peggy.js`.
- Browser entry point: `browser/peggy.min.js`.

## Running under different Node.js versions

The package requires Node.js `>=22.12.0`. When `nve` is installed, run the test suite under a selected Node.js major version with `nve <version> npm test`, for example:

- `nve 22 npm test`
- `nve 24 npm test`

Replace the version with the Node.js version you want to check. To run Jest serially under that version, append `-- --runInBand`, as in `nve 22 npm test -- --runInBand`. In environments with tight file-descriptor limits, use `--runInBand` if watcher tests fail with `EMFILE`.

Run `npm run ts` from the repository root to check all TypeScript projects. It runs `tsc --build` once. Rolldown uses the ES2015 output in `build/ts/lib` for the browser bundle. The script removes temporary compiler outputs after a successful build.

## Contribution context

The README points contributors to `CONTRIBUTING.md` and the project documentation at `peggyjs.org`. Tests and build scripts are defined in the root `package.json`.
