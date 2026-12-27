"use strict";

const peg = globalThis.peggy || require("../lib/peg");

const Runner = {
  async run(benchmarks, runCount, options, callbacks) {
    callbacks.start();
    let totalInputSize = 0;
    let totalParseTime = 0;

    // Fetching one input at a time gives the browser a chance to render
    // results between tests. Only time parsing, excluding I/O and parser generation.
    for (const benchmark of benchmarks) {
      callbacks.benchmarkStart(benchmark);
      const grammar = await callbacks.readFile(`../examples/${benchmark.id}.pegjs`);
      const parser = peg.generate(grammar, options);
      let benchmarkInputSize = 0;
      let benchmarkParseTime = 0;

      for (const test of benchmark.tests) {
        callbacks.testStart(benchmark, test);
        const input = await callbacks.readFile(`${benchmark.id}/${test.file}`);

        // Warm up the parser once per input before timing the requested runs.
        parser.parse(input);

        let parseTime = 0;
        for (let i = 0; i < runCount; i++) {
          const t = (new Date()).getTime();
          parser.parse(input);
          parseTime += (new Date()).getTime() - t;
        }
        const averageParseTime = parseTime / runCount;

        callbacks.testFinish(benchmark, test, input.length, averageParseTime);

        benchmarkInputSize += input.length;
        benchmarkParseTime += averageParseTime;
      }

      callbacks.benchmarkFinish(benchmark, benchmarkInputSize, benchmarkParseTime);
      totalInputSize += benchmarkInputSize;
      totalParseTime += benchmarkParseTime;
    }

    callbacks.finish(totalInputSize, totalParseTime);
  },
};

module.exports = Runner;
