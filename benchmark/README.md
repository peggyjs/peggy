Peggy Benchmark Suite
======================

This is the Peggy benchmark suite. It measures speed of the parsers generated
by Peggy on various inputs. Its main goal is to provide data for code generator
optimizations.

Running in Node.js
------------------

All commands in the following steps need to be executed in Peggy root directory
(one level up from this one).

  1. Install all Peggy dependencies, including development ones:

     ```console
     $ npm install
     ```

  2. Execute the benchmark suite:

     ```console
     $ npm run benchmark
     ```

  3. Wait for results.

Running in the Browser
----------------------

From the repository root, build the browser bundles and start the docs server.

```console
pnpm install
npm run make
npm start
```

Open the [benchmark suite](http://localhost:8083/development/benchmark.html)
and click **Run**. The docs build copies `examples/`, `benchmark/css/`,
and `benchmark/json/` into the site, so local runs and GitHub Pages use
the files from the same checkout as the parser generator.
