"use strict";

const chai = require("chai");
const peg = require("../../lib/peg");
const { spy } = require("../utils.js");
const expect = chai.expect;

describe("generated parser API", () => {
  it("emits ES module imports and tracer exports", () => {
    const source = peg.generate(
      'import { value } from "./value.js"\nstart = value',
      { output: "source", format: "es", trace: true }
    );

    expect(source).to.include('import * as peg$import0 from "./value.js";');
    expect(source).to.include("peg$DefaultTracer as DefaultTracer");
  });

  describe("parse", () => {
    it("parses input", () => {
      const parser = peg.generate("start = 'a'");

      expect(parser.parse("a")).to.equal("a");
    });

    it("parses input in library mode", () => {
      const parser = peg.generate("start = 'a'");

      const result = parser.parse("a", { peg$library: true });
      expect(result.peg$result).to.equal("a");
      expect(result.peg$success).to.equal(true);
      expect(result.peg$throw).to.equal(undefined);
    });

    it("throws an exception on syntax error", () => {
      const parser = peg.generate("start = 'a'");

      expect(() => { parser.parse("b"); }).to.throw();
    });

    it("gives partial result on syntax error in library mode", () => {
      const parser = peg.generate("start = 'a'+");

      const result = parser.parse("aab", { peg$library: true });
      expect(result.peg$result).to.deep.equal(["a", "a"]);
      expect(result.peg$success).to.equal(false);
      expect(result.peg$throw).to.throw('Expected "a" or end of input but "b" found.');
    });

    it("keeps the furthest failure when calling an imported rule", () => {
      function load(source, deps) {
        const mod = { exports: {} };
        // eslint-disable-next-line no-new-func
        new Function("module", "exports", "require", source)(
          mod,
          mod.exports,
          id => deps[id]
        );
        return mod.exports;
      }
      const opts = { output: "source", format: "commonjs" };
      const num = load(peg.generate("num = [0-9]+", opts), {});
      function generate(start) {
        return load(peg.generate(
          `import { num } from './num.js'\nstart = ${start}`,
          opts
        ), { "./num.js": num });
      }

      // The errors must be the same as if num were defined in the grammar.
      // "c" fails at offset 2, past the offset 1 where num is called.
      const past = generate("'a' 'b' 'c' / 'a' num");
      expect(() => past.parse("abx"))
        .to.throw(past.SyntaxError, 'Expected "c" but "x" found.')
        .with.nested.property("location.start.offset", 2);

      // "x" fails at offset 1, short of the offset 2 where num is called.
      const short = generate("('a' 'x' / 'ab') num");
      expect(() => short.parse("abz"))
        .to.throw(short.SyntaxError, 'Expected [0-9] but "z" found.')
        .with.nested.property("location.start.offset", 2);
    });

    // Regression: https://github.com/peggyjs/peggy/pull/197
    it("correctly describe character class in syntax error", () => {
      const parser = peg.generate("start = [123-5]");

      expect(() => { parser.parse("0"); }).to.throw("[123-5]");
    });

    describe("start rule", () => {
      const parser = peg.generate([
        "a = 'x' { return 'a'; }",
        "b = 'x' { return 'b'; }",
        "c = 'x' { return 'c'; }",
      ].join("\n"), { allowedStartRules: ["b", "c"] });

      describe("when |startRule| is not set", () => {
        it("starts parsing from the first allowed rule", () => {
          expect(parser.parse("x")).to.equal("b");
        });
      });

      describe("when |startRule| is set to an allowed rule", () => {
        it("starts parsing from specified rule", () => {
          expect(parser.parse("x", { startRule: "b" })).to.equal("b");
          expect(parser.parse("x", { startRule: "c" })).to.equal("c");
        });
      });

      describe("when |startRule| is set to a disallowed start rule", () => {
        it("throws an exception", () => {
          expect(() => { parser.parse("x", { startRule: "a" }); }).to.throw();
        });
      });
    });

    describe("tracing", () => {
      const parser = peg.generate([
        "start = a / b",
        "a = 'a'i",
        "b = 'b'",
      ].join("\n"), { trace: true });

      describe("custom tracers", () => {
        describe("trace", () => {
          it("receives tracing events", () => {
            const events = [
              {
                type: "rule.enter",
                rule: "start",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 0, line: 1, column: 1 },
                },
              },
              {
                type: "rule.enter",
                rule: "a",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 0, line: 1, column: 1 },
                },
              },
              {
                type: "rule.fail",
                rule: "a",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 0, line: 1, column: 1 },
                },
              },
              {
                type: "rule.enter",
                rule: "b",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 0, line: 1, column: 1 },
                },
              },
              {
                type: "rule.match",
                rule: "b",
                result: "b",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 1, line: 1, column: 2 },
                },
              },
              {
                type: "rule.match",
                rule: "start",
                result: "b",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 1, line: 1, column: 2 },
                },
              },
            ];

            const tracer = { trace: spy() };

            parser.parse("b", { tracer });

            expect(tracer.trace.callCount).to.equal(events.length);
            events.forEach((event, index) => {
              const call = tracer.trace.getCall(index);
              expect(call.calledWithExactly(event)).to.equal(true);
            });
          });
        });
      });
    });

    it("accepts custom options", () => {
      const parser = peg.generate("start = 'a'");

      parser.parse("a", { foo: 42 });
    });
  });
});
