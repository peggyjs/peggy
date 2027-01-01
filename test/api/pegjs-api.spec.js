"use strict";

const chai = require("chai");
const peg = require("../../lib/peg");
const pkg = require("../../package.json");
const { SourceMapConsumer } = require("source-map");
const { spy } = require("../utils.js");

chai.use(require("chai-like"));

beforeEach(() => {
  // In the browser, initialize SourceMapConsumer's wasm bits.
  // This is *async*, so make sure to return the promise to make
  // Mocha (which is what we use in the browser) pause until we're ready.
  if (typeof window !== "undefined") {
    return SourceMapConsumer.initialize({
      "lib/mappings.wasm": "https://raw.githubusercontent.com/mozilla/source-map/0.7.6/lib/mappings.wasm",
    });
  }
  return null;
});

const expect = chai.expect;

describe("Peggy API", () => {
  it("has the correct VERSION", () => {
    expect(peg.VERSION).to.equal(pkg.version);
    // Hack to get web tests working again
    globalThis.peggyVersion = peg.VERSION;
  });

  describe("generate", () => {
    it("generates a parser", () => {
      const parser = peg.generate("start = 'a'");

      expect(parser).to.be.an("object");
      expect(parser.parse("a")).to.equal("a");
    });

    it("throws an exception on syntax error", () => {
      expect(() => { peg.generate("start = @"); }).to.throw();
      // Expects EOF, but extra chars in input.
      expect(() => { peg.generate("start = 'a'\n\x01"); }).to.throw();
      expect(() => { peg.generate("start = 'a'\n\x9f"); }).to.throw();
    });

    it("throws an exception on semantic error", () => {
      expect(() => { peg.generate("start = undefined"); }).to.throw();
    });

    it("throws an exception on bad startRule", () => {
      expect(() => { peg.parser.parse("start = 'a'", { startRule: "BAD_START_RULE" }); }).to.throw();
    });

    describe("allowed start rules", () => {
      const grammar = [
        "a = 'x'",
        "b = 'x'",
        "c = 'x'",
      ].join("\n");

      describe("when |allowedStartRules| is not set", () => {
        it("generated parser can start only from the first rule", () => {
          const parser = peg.generate(grammar);

          expect(parser.parse("x", { startRule: "a" })).to.equal("x");
          expect(() => { parser.parse("x", { startRule: "b" }); }).to.throw();
          expect(() => { parser.parse("x", { startRule: "c" }); }).to.throw();
        });
      });

      describe("when |allowedStartRules| is set", () => {
        it("generated parser can start only from specified rules", () => {
          const parser = peg.generate(grammar, {
            allowedStartRules: ["b", "c"],
          });

          expect(() => { parser.parse("x", { startRule: "a" }); }).to.throw();
          expect(parser.parse("x", { startRule: "b" })).to.equal("x");
          expect(parser.parse("x", { startRule: "c" })).to.equal("x");
        });
      });
    });

    describe("intermediate results caching", () => {
      const grammar = [
        "{ var n = 0; }",
        "start = (a 'b') / (a 'c') { return n; }",
        "a = 'a' { n++; }",
      ].join("\n");

      describe("when |cache| is not set", () => {
        it("generated parser doesn't cache intermediate parse results", () => {
          const parser = peg.generate(grammar);

          expect(parser.parse("ac")).to.equal(2);
        });
      });

      describe("when |cache| is set to |false|", () => {
        it("generated parser doesn't cache intermediate parse results", () => {
          const parser = peg.generate(grammar, { cache: false });

          expect(parser.parse("ac")).to.equal(2);
        });
      });

      describe("when |cache| is set to |true|", () => {
        it("generated parser caches intermediate parse results", () => {
          const parser = peg.generate(grammar, { cache: true });

          expect(parser.parse("ac")).to.equal(1);
        });
      });
    });

    describe("tracing", () => {
      const grammar = "start = 'a'";

      describe("when |trace| is not set", () => {
        it("generated parser doesn't trace", () => {
          const parser = peg.generate(grammar);
          const tracer = { trace: spy() };

          parser.parse("a", { tracer });

          expect(tracer.trace.called).to.equal(false);
        });
      });

      describe("when |trace| is set to |false|", () => {
        it("generated parser doesn't trace", () => {
          const parser = peg.generate(grammar, { trace: false });
          const tracer = { trace: spy() };

          parser.parse("a", { tracer });

          expect(tracer.trace.called).to.equal(false);
        });
      });

      describe("when |trace| is set to |true|", () => {
        it("generated parser traces", () => {
          const parser = peg.generate(grammar, { trace: true });
          const tracer = { trace: spy() };

          parser.parse("a", { tracer });

          expect(tracer.trace.called).to.equal(true);
        });
      });
    });

    describe("output", () => {
      const grammar = "start = 'a'";

      describe("when |output| is not set", () => {
        it("returns generated parser object", () => {
          const parser = peg.generate(grammar);

          expect(parser).to.be.an("object");
          expect(parser.parse("a")).to.equal("a");
        });
      });

      describe("when |output| is set to |\"parser\"|", () => {
        it("returns generated parser object", () => {
          const parser = peg.generate(grammar, { output: "parser" });

          expect(parser).to.be.an("object");
          expect(parser.parse("a")).to.equal("a");
        });
      });

      describe("when |output| is set to |\"source\"|", () => {
        it("returns generated parser source code", () => {
          const source = peg.generate(grammar, { output: "source" });

          expect(source).to.be.a("string");
          // eslint-disable-next-line no-eval -- Required
          expect(eval(source).parse("a")).to.equal("a");
        });

        it("emits each repetition body once", () => {
          const source = peg.generate(
            "start = a* b+\na = 'a'\nb = 'b'",
            { output: "source" }
          );

          expect(source.match(/s\d+ = peg\$parsea\(\);/g)).to.have.length(1);
          expect(source.match(/s\d+ = peg\$parseb\(\);/g)).to.have.length(1);
        });

        describe("character class checks", () => {
          const charCodeCheck = /peg\$charCode = s\d+\.charCodeAt\(0\)/;
          const regexpCheck = /peg\$r\d+\.test\(/;

          it("uses charCodeAt for simple character class checks", () => {
            const source = peg.generate("start = [a-z]", { output: "source" });

            expect(source).to.contain("peg$charCode = s0.charCodeAt(0)");
            expect(source).to.not.contain("peg$r0.test(s0)");
          });

          it("uses charCodeAt for classes of single code units", () => {
            [
              "start = [a-zA-Z0-9_$]",
              "start = [^ \\t\\r\\n]",
              "start = [\\]\\\\^-]",
              "start = [^\\]\\\\^-]",
              "start = [\\0-\\x1F\\x7F]",
              "start = [a-a]",
              "start = [\\u2028\\u2029\\uFFFF]",
              "start = [\\uD800-\\uDBFF]",
              "start = [^\\uD800-\\uDFFF]",
              "start = $([a-z_] [a-z0-9_]* / [^\"\\\\\\n])+",
            ].forEach(grammar => {
              const source = peg.generate(grammar, { output: "source" });

              expect(source, grammar).to.match(charCodeCheck);
              expect(source, grammar).to.not.match(regexpCheck);
            });
          });

          it("uses RegExp for case-insensitive and unicode classes", () => {
            [
              "start = [a-z]i",
              "start = [^A-Z]i",
              "start = [a-z]u",
              "start = [^a-z]u",
              "start = [a-z]ui",
              "start = [\\p{L}]u",
              "start = [^\\p{L}\\p{N}]u",
              "start = [\\u{1F4A9}]",
              "start = [a-z\\u{1F4A9}]",
              "start = [\\ue000-\\u{10ffff}]",
            ].forEach(grammar => {
              const source = peg.generate(grammar, { output: "source" });

              expect(source, grammar).to.match(regexpCheck);
              expect(source, grammar).to.not.match(charCodeCheck);
            });
          });

          it("uses RegExp for classes with more than 32 parts", () => {
            function chars(n) {
              return Array.from(
                { length: n },
                (_, i) => `\\u${(0x100 + (i * 2)).toString(16).padStart(4, "0")}`
              ).join("");
            }

            const small = peg.generate(`start = [${chars(32)}]`, { output: "source" });
            expect(small).to.match(charCodeCheck);
            expect(small).to.not.match(regexpCheck);

            const large = peg.generate(`start = [${chars(33)}]`, { output: "source" });
            expect(large).to.match(regexpCheck);
            expect(large).to.not.match(charCodeCheck);
          });

          it("chooses the check for each class in a grammar", () => {
            const source = peg.generate(
              "start = [a-z] [0-9a-f]i [^\\p{L}]u [^,]",
              { output: "source" }
            );

            expect(source).to.not.contain("peg$r0.test(");
            expect(source).to.contain("peg$r1.test(");
            expect(source).to.contain("peg$r2.test(");
            expect(source).to.not.contain("peg$r3.test(");
            expect(source.match(/peg\$charCode = /g)).to.have.length(2);
          });

          it("only declares RegExps for classes that use them", () => {
            const source = peg.generate(
              "start = [a-z] [0-9a-f]i [^\\p{L}]u [^,]",
              { output: "source" }
            );

            expect(source).to.not.contain("const peg$r0 =");
            expect(source).to.contain("const peg$r1 = /^[0-9a-f]/i;");
            expect(source).to.contain("const peg$r2 = /^[^\\p{L}]/u;");
            expect(source).to.not.contain("const peg$r3 =");
          });
        });
      });

      describe("when |output| is set to |\"ast\"|", () => {
        it("returns generated parser AST", () => {
          const ast = peg.generate(grammar, { output: "ast" });

          expect(ast).to.be.an("object");
          expect(ast).to.be.like(peg.parser.parse(grammar));
        });
      });
    });

    // The |format|, |exportVars|, and |dependencies| options are not tested
    // because there is no meaningful way to test their effects without turning
    // this into an integration test.

    // The |plugins| option is tested in plugin API tests.

    describe("reserved words", () => {
      describe("throws an exception on reserved JS words used as a label", () => {
        for (const label of peg.RESERVED_WORDS) {
          it(label, () => {
            expect(() => {
              peg.generate([
                "start = " + label + ":end",
                "end = 'a'",
              ].join("\n"), { output: "source" });
            }).to.throw(peg.parser.SyntaxError);
          });
        }
      });

      describe("does not throw an exception on special non-reserved JS words used as a label", () => {
        const nonReserved = [
          // Reserved in old ECMAScript versions
          "abstract",
          "boolean",
          "byte",
          "char",
          "double",
          "final",
          "float",
          "goto",
          "int",
          "long",
          "native",
          "short",
          "synchronized",
          "throws",
          "transient",
          "volatile",
          // Never reserved, but used in special language constructs
          "as",
          "async",
          "from",
          "get",
          "of",
          "set",
        ];
        for (const label of nonReserved) {
          // One test per
          it(label, () => {
            const source = peg.generate([
              "start = " + label + ":end { return " + label + "; }",
              "end = 'a'",
            ].join("\n"), { output: "source" });
            // eslint-disable-next-line no-eval -- Required
            expect(eval(source).parse("a")).to.equal("a");
          });
        }
      });

      describe("does not throw an exception on reserved JS words used as a rule name", () => {
        for (const rule of peg.RESERVED_WORDS) {
          it(rule, () => {
            const source = peg.generate([
              "start = " + rule,
              rule + " = 'a'",
            ].join("\n"), { output: "source" });
            // eslint-disable-next-line no-eval -- Required
            expect(eval(source).parse("a")).to.equal("a");
          });
        }
      });
    });

    it("accepts custom options", () => {
      peg.generate("start = 'a'", { grammarSource: 42 });
    });

    describe("combines multiple grammars", () => {
      it("keeps imports from all grammars in order", () => {
        const source = peg.generate([
          {
            source: "first.peggy",
            text: 'import * as first from "./first.js"\nstart = first.a second.b named side',
          },
          {
            source: "second.peggy",
            text: 'import * as second from "./second.js"\nimport { named } from "./named.js"\nimport "./side.js"\nside = "s"',
          },
        ], { output: "source", format: "es" });

        expect(source).to.match(/import \* as peg\$import0 from "\.\/first\.js";/);
        expect(source).to.match(/import \* as peg\$import1 from "\.\/second\.js";/);
        expect(source).to.match(/import \* as peg\$import2 from "\.\/named\.js";/);
        expect(source).to.match(/import \* as peg\$import3 from "\.\/side\.js";/);
        expect(source).to.match(/peg\$callLibrary\(peg\$import0, "a"\)/);
        expect(source).to.match(/peg\$callLibrary\(peg\$import1, "b"\)/);
        expect(source).to.match(/peg\$callLibrary\(peg\$import2, "named"\)/);
      });

      it("keeps imports when only a later grammar has them", () => {
        const source = peg.generate([
          {
            source: "first.peggy",
            text: "start = foo",
          },
          {
            source: "second.peggy",
            text: 'import { foo } from "./foo.js"\nother = "x"',
          },
        ], { output: "source", format: "commonjs" });

        expect(source).to.match(/const peg\$import0 = require\("\.\/foo\.js"\);/);
      });

      it("reports duplicate namespace imports across grammars", () => {
        expect(() => {
          peg.generate([
            {
              source: "first.peggy",
              text: 'import * as lib from "./first.js"\nstart = lib.a',
            },
            {
              source: "second.peggy",
              text: 'import * as lib from "./second.js"\nother = lib.b',
            },
          ], { output: "source", format: "es" });
        }).to.throw(peg.GrammarError, 'Module "lib" is already imported');
      });
    });

    describe("generates source map", () => {
      function findLocationOf(input, chunk, source) {
        const offset = chunk instanceof RegExp
          ? input.search(chunk)
          : input.indexOf(chunk);
        let line = 1;
        let column = 0;

        for (let i = 0; i < offset; ++i) {
          if (input.charCodeAt(i) === 10) {
            ++line;
            column = 0;
          } else {
            ++column;
          }
        }

        if (source && source.offset) {
          const o = source.offset({ line, column, offset });
          delete o.offset;
          return o;
        }
        return { line, column };
      }

      const GLOBAL_INITIALIZER = "GLOBAL\nINITIALIZER";
      const PER_PARSE_INITIALIZER = "PER-PARSE\nINITIALIZER";
      const NOT_BLOCK = "NOT\nBLOCK";
      const AND_BLOCK = "AND\nBLOCK";
      const ACTION_BLOCK = "ACTION\nBLOCK";
      const MIN_BLOCK = "MIN\nBLOCK";
      const MAX_BLOCK = "MAX\nBLOCK";
      const EXACT_BLOCK = "EXACT\nBLOCK";
      const SOURCE = `
        {{${GLOBAL_INITIALIZER}}}
        {${PER_PARSE_INITIALIZER}}
        RULE_1 = !{${NOT_BLOCK}} 'a' rule:RULE_2 {${ACTION_BLOCK}};
        RULE_2 'named' = &{${AND_BLOCK}} @'b' [abc] 'def';
        RULE_3 = RULE_1 / RULE_2;
        RULE_4 = RULE_1|{${MIN_BLOCK}} .. {${MAX_BLOCK}}, RULE_2|{${EXACT_BLOCK}}| |;
      `;

      function check(chunk, source, name, generatedChunk = chunk) {
        const node = peg.generate(SOURCE, {
          grammarSource: source,
          output: "source-and-map",
          allowedStartRules: ["*"],
        });
        const { code, map } = node.toStringWithSourceMap();

        const original  = findLocationOf(SOURCE, chunk, source);
        const generated = findLocationOf(code, generatedChunk);

        delete original.offset;
        delete generated.offset;

        return SourceMapConsumer.fromSourceMap(map).then(consumer => {
          expect(consumer.originalPositionFor(generated))
            .to.be.deep.equal(Object.assign(original, {
              source: String(source),
              name,
            }));
        });
      }

      const gl = new peg.GrammarLocation("-", {
        offset: 51,
        line: 13,
        column: 7,
      });

      for (const source of [
        // Because of https://github.com/mozilla/source-map/issues/444 this variants not working
        // undefined,
        // null,
        // "",
        "-",
        gl,
      ]) {
        // Test each variant
        describe(`with source = ${chai.util.inspect(source)}`, () => {
          it("global initializer", () => check(GLOBAL_INITIALIZER, source, "$top_level_initializer"));
          it("per-parse initializer", () => check(PER_PARSE_INITIALIZER, source, "$initializer"));
          it("action block", () => check(ACTION_BLOCK, source, null));
          it("semantic and predicate", () => check(AND_BLOCK, source, null));
          it("semantic not predicate", () => check(NOT_BLOCK, source, null));
          it("min function boundary", () => check(MIN_BLOCK, source, null));
          it("max function boundary", () => check(MAX_BLOCK, source, null));
          it("exact function boundary", () => check(EXACT_BLOCK, source, null));

          it("rule name", () => check("RULE_1", source, "RULE_1", "peg$parseRULE_1() {"));
          it("labelled rule name", () => check("RULE_2 'named'", source, "RULE_2", "peg$parseRULE_2() {"));
          it("literal expression", () => check("'a'", source, null, "input.charCodeAt(peg$currPos) === 97"));
          it("multichar literal", () => check("'def'", source, null, "input.substr(peg$currPos, 3) === peg$c3"));
          it("chars expression", () => check("[abc]", source, null, /s\d = input\.charAt\(peg\$currPos\);\s*if \(\(peg\$charCode = s\d\.charCodeAt\(0\)/));
          it("rule expression", () => check("RULE_2", source, null, "peg$parseRULE_2();"));
          it("choice expression", () => check(
            "RULE_1 / RULE_2",
            source,
            null,
            new RegExp([
              // Lint complained about a long regex, so split and join.
              /peg\$parseRULE_1\(\);\s*/,
              /if \(s. === peg\$FAILED\) \{\s*/,
              /s. = peg\$parseRULE_2/,
            ].map(r => r.source).join(""))
          ));
        });
      }
    });
  });
});
