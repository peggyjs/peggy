"use strict";

const chai = require("chai");
const peg = require("../../lib/peg");
const expect = chai.expect;
const { stub } = require("../utils.js");

describe("generated parser behavior", () => {
  function clone(object) {
    const result = {};

    Object.keys(object).forEach(key => {
      result[key] = object[key];
    });

    return result;
  }

  function varyOptimizationOptions(block) {
    const optionsVariants = [
      { cache: false, trace: false },
      { cache: false, trace: true },
      { cache: true,  trace: false },
      { cache: true,  trace: true },
    ];

    optionsVariants.forEach(variant => {
      // This comment is a lint fix
      describe(
        "with options " + chai.util.inspect(variant),
        () => { block(clone(variant)); }
      );
    });
  }

  function withConsoleStub(block) {
    if (typeof console === "object") {
      stub(console, "log");
    }

    try {
      return block();
    } finally {
      if (typeof console === "object") {
        console.log.restore();
      }
    }
  }

  function helpers(chai, utils) {
    const Assertion = chai.Assertion;

    Assertion.addMethod("parse", function(input, expected, options) {
      options = options !== undefined ? options : {};

      const result = withConsoleStub(() => utils.flag(this, "object")
        .parse(input, options));

      if (expected !== undefined) {
        this.assert(
          utils.eql(result, expected),
          "expected #{this} to parse input as #{exp} but got #{act}",
          "expected #{this} to not parse input as #{exp}",
          expected,
          result,
          !utils.flag(this, "negate")
        );
      }
    });

    Assertion.addMethod("failToParse", function(input, props, options) {
      options = options !== undefined ? options : {};

      let passed = false;
      let result = undefined;

      try {
        result = withConsoleStub(() => utils.flag(this, "object")
          .parse(input, options));
        passed = true;
      } catch (e) {
        result = e;
      }

      this.assert(
        !passed,
        "expected #{this} to fail to parse input but got #{act}",
        "expected #{this} to not fail to parse input but #{act} was thrown",
        null,
        result
      );

      if (!passed && props !== undefined) {
        Object.keys(props).forEach(key => {
          new Assertion(result).to.have.property(key)
            .that.is.deep.equal(props[key]);
        });
      }
    });
  }

  // Helper activation needs to put inside a |beforeEach| block because the
  // helpers conflict with the ones in test/unit/parser.spec.js.
  beforeEach(() => {
    chai.use(helpers);
  });

  varyOptimizationOptions(options => {
    // This comment is a lint fix
    describe("initializer", () => {
      // This comment is a lint fix
      it("executes the code before parsing starts", () => {
        const parser = peg.generate([
          "{ var result = 42; }",
          "start = 'a' { return result; }",
        ].join("\n"), options);

        expect(parser).to.parse("a", 42);
      });

      describe("available variables and functions", () => {
        it("|options| contains options", () => {
          const parser = peg.generate([
            "{ var result = options; }",
            "start = 'a' { return result; }",
          ].join("\n"), options);

          expect(parser).to.parse("a", { a: 42 }, { a: 42 });
        });
      });
    });

    describe("rule", () => {
      if (options.cache) {
        // eslint-disable-next-line mocha/no-conditional-tests
        it("caches rule match results", () => {
          const parser = peg.generate([
            "{ var n = 0; }",
            "start = (a 'b') / (a 'c') { return n; }",
            "a = 'a' { n++; }",
          ].join("\n"), options);

          expect(parser).to.parse("ac", 1);
        });
      } else {
        // eslint-disable-next-line mocha/no-conditional-tests
        it("doesn't cache rule match results", () => {
          const parser = peg.generate([
            "{ var n = 0; }",
            "start = (a 'b') / (a 'c') { return n; }",
            "a = 'a' { n++; }",
          ].join("\n"), options);

          expect(parser).to.parse("ac", 2);
        });
      }

      describe("when the expression matches", () => {
        describe("without display name", () => {
          describe("returns its match result", () => {
            it("when expression may match", () => {
              const parser = peg.generate("start = 'a'", options);

              expect(parser).to.parse("a", "a");
            });

            it("when expression always match", () => {
              const parser = peg.generate("start = 'a'*", options);

              expect(parser).to.parse("", []);
            });
          });
        });

        describe("with display name", () => {
          describe("returns its match result", () => {
            it("when expression may match", () => {
              const parser = peg.generate("start 'start' = 'a'", options);

              expect(parser).to.parse("a", "a");
            });

            it("when expression always match", () => {
              const parser = peg.generate("start 'start' = 'a'*", options);

              expect(parser).to.parse("", []);
            });
          });
        });
      });

      describe("when the expression doesn't match", () => {
        describe("without display name", () => {
          describe("reports match failure and records an expectation", () => {
            it("when expression may match", () => {
              const parser = peg.generate("start = 'a'", options);

              expect(parser).to.failToParse("b", {
                expected: [{ type: "literal", text: "a", ignoreCase: false }],
              });
            });

            it("when expression never match", () => {
              const parser = peg.generate("start = []", options);

              expect(parser).to.failToParse("b", {
                expected: [{
                  type: "class",
                  parts: [],
                  inverted: false,
                  ignoreCase: false,
                  unicode: false,
                }],
              });
            });
          });
        });

        describe("with display name", () => {
          it("reports match failure and records an expectation of type \"other\" when expression may match", () => {
            const parser = peg.generate("start 'start' = 'a'", options);

            expect(parser).to.failToParse("b", {
              expected: [{ type: "other", description: "start" }],
            });
          });

          it("reports match failure and records an expectation of type \"other\" when expression never match", () => {
            const parser = peg.generate("start 'start' = []", options);

            expect(parser).to.failToParse("b", {
              expected: [{ type:"other", description: "start" }],
            });
          });

          it("discards any expectations recorded when matching the expression", () => {
            const parser = peg.generate("start 'start' = 'a'", options);

            expect(parser).to.failToParse("b", {
              expected: [{ type: "other", description: "start" }],
            });
          });
        });
      });
    });

    describe("literal", () => {
      describe("matching", () => {
        it("matches empty literals", () => {
          const parser = peg.generate("start = ''", options);

          expect(parser).to.parse("");
        });

        it("matches one-character literals", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.parse("a");
          expect(parser).to.failToParse("b");
        });

        it("matches multi-character literals", () => {
          const parser = peg.generate("start = 'abcd'", options);

          expect(parser).to.parse("abcd");
          expect(parser).to.failToParse("efgh");
        });

        it("is case sensitive without the \"i\" flag", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.parse("a");
          expect(parser).to.failToParse("A");
        });

        it("is case insensitive with the \"i\" flag", () => {
          const parser = peg.generate("start = 'a'i", options);

          expect(parser).to.parse("a");
          expect(parser).to.parse("A");
        });

        it("matches a case-insensitive literal whose lower case changes its length", () => {
          // "İ" (U+0130) is one UTF-16 code unit, but `.toLowerCase()` yields
          // two ("i" + U+0307). The case-insensitive match must read and
          // consume the original code units, not the lower-cased length.
          const parser = peg.generate("start = \"İ\"i .", options);

          expect(parser).to.parse("İx", ["İ", "x"]);
        });

        it("matches a NUL followed by a digit", () => {
          const parser = peg.generate("start = '\\x001'", options);

          expect(parser).to.parse("\x001");
          expect(parser).to.failToParse("\x01");
        });
      });

      describe("when it matches", () => {
        it("returns the matched text", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.parse("a", "a");
        });

        it("consumes the matched text", () => {
          const parser = peg.generate("start = 'a' .", options);

          expect(parser).to.parse("ab");
        });
      });

      describe("when it doesn't match", () => {
        it("reports match failure and records an expectation of type \"literal\"", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("b", {
            expected: [{ type: "literal", text: "a", ignoreCase: false }],
          });
        });
      });
    });

    describe("character class", () => {
      describe("matching", () => {
        it("matches empty classes", () => {
          const parser = peg.generate("start = []", options);

          expect(parser).to.failToParse("a");
        });

        it("matches classes with a character list", () => {
          const parser = peg.generate("start = [abc]", options);

          expect(parser).to.parse("a");
          expect(parser).to.parse("b");
          expect(parser).to.parse("c");
          expect(parser).to.failToParse("d");
        });

        it("matches classes with a character range", () => {
          const parser = peg.generate("start = [a-c]", options);

          expect(parser).to.parse("a");
          expect(parser).to.parse("b");
          expect(parser).to.parse("c");
          expect(parser).to.failToParse("d");
        });

        it("matches inverted classes", () => {
          const parser = peg.generate("start = [^a]", options);

          expect(parser).to.failToParse("a");
          expect(parser).to.parse("b");
        });

        it("is case sensitive without the \"i\" flag", () => {
          const parser = peg.generate("start = [a]", options);

          expect(parser).to.parse("a");
          expect(parser).to.failToParse("A");
        });

        it("is case insensitive with the \"i\" flag", () => {
          const parser = peg.generate("start = [a]i", options);

          expect(parser).to.parse("a");
          expect(parser).to.parse("A");
        });

        it("matches unicode classes", () => {
          const parser = peg.generate("start = [\\u{1F4A9}]", options);
          expect(parser).to.parse("\u{1F4A9}");
        });

        it("matches unicode class range", () => {
          const parser = peg.generate("start = [\\ue000-\\u{10ffff}]", options);
          expect(parser).to.parse("\u{1F4A9}");
        });

        it("matches explicit unicode classes", () => {
          const parser = peg.generate("start = [^a]u", options);
          expect(parser).to.parse("\u{1F4A9}");
          expect(parser).to.parse("A");
          expect(parser).to.failToParse("a");
        });

        it("matches explicit unicode classes, case-insensitive", () => {
          const parser = peg.generate("start = [^a]ui", options);
          expect(parser).to.parse("\u{1F4A9}");
          expect(parser).to.failToParse("A");
          expect(parser).to.failToParse("a");
        });

        it("matches not-nothing class", () => {
          const parser = peg.generate("start = [^]+", options);
          expect(parser).to.parse("A");
          expect(parser).to.parse("\u{1F4A9}");
          expect(parser).to.failToParse("");
        });

        it("matches not-nothing unicode class", () => {
          const parser = peg.generate("start = [^]u", options);
          expect(parser).to.parse("A");
          expect(parser).to.parse("\u{1F4A9}");
          expect(parser).to.failToParse("");
        });

        it("matches classes with mixed ranges and characters", () => {
          [
            ["[a-zA-Z0-9_$]", ["a", "z", "A", "Z", "0", "9", "_", "$"], ["`", "{", "@", "[", "/", ":", "-", ""]],
            ["[^ \\t\\r\\n]", ["a", "-", "\u00E9", "\uD83D"], [" ", "\t", "\r", "\n", ""]],
            ["[\\]\\\\^-]", ["]", "\\", "^", "-"], ["[", "a", ""]],
            ["[^\\]\\\\^-]", ["[", "a"], ["]", "\\", "^", "-", ""]],
            ["[\\0-\\x1F\\x7F]", ["\0", "\x1F", "\x7F"], [" ", "~", "\x80", ""]],
            ["[a-a]", ["a"], ["`", "b", ""]],
            ["[\\u2028\\u2029\\uFFFF]", ["\u2028", "\u2029", "\uFFFF"], ["\u2027", "\u202A", "\uFFFE", ""]],
          ].forEach(([cls, matches, fails]) => {
            const parser = peg.generate(`start = ${cls}`, options);

            matches.forEach(input => expect(parser).to.parse(input, input));
            fails.forEach(input => expect(parser).to.failToParse(input));
          });
        });

        it("matches a NUL followed by a digit in classes that use a RegExp", () => {
          ["i", "u"].forEach(flag => {
            const parser = peg.generate(`start = [\\x001]${flag}`, options);

            expect(parser).to.parse("\x00");
            expect(parser).to.parse("1");
            expect(parser).to.failToParse("\x01");
          });
        });

        it("matches surrogate code units in non-unicode classes", () => {
          const pair = peg.generate(
            "start = [\\uD800-\\uDBFF] [\\uDC00-\\uDFFF]",
            options
          );
          expect(pair).to.parse("\u{1F4A9}", ["\uD83D", "\uDCA9"]);
          expect(pair).to.failToParse("\uDCA9\uD83D");
          expect(pair).to.failToParse("\uD83D");

          const notSurrogate = peg.generate("start = [^\\uD800-\\uDFFF]", options);
          expect(notSurrogate).to.parse("\uFFFF");
          expect(notSurrogate).to.failToParse("\uD83D");
          expect(notSurrogate).to.failToParse("\uDCA9");
          expect(notSurrogate).to.failToParse("");
        });

        it("matches classes with more than 32 parts", () => {
          const codes = Array.from({ length: 40 }, (_, i) => 0x100 + (i * 2));
          const cls = codes.map(c => `\\u${c.toString(16).padStart(4, "0")}`).join("");
          const parser = peg.generate(`start = [${cls}]`, options);
          const inverted = peg.generate(`start = [^${cls}]`, options);

          codes.forEach(c => {
            expect(parser).to.parse(String.fromCharCode(c));
            expect(parser).to.failToParse(String.fromCharCode(c + 1));
            expect(inverted).to.failToParse(String.fromCharCode(c));
            expect(inverted).to.parse(String.fromCharCode(c + 1));
          });
          expect(parser).to.failToParse("");
          expect(inverted).to.failToParse("");
        });

        it("matches classes in loops up to the end of input", () => {
          const parser = peg.generate(
            "start = $[a-zA-Z_]+ $[^;]* ';'?",
            options
          );
          expect(parser).to.parse("abc_DEF xyz;", ["abc_DEF", " xyz", ";"]);
          expect(parser).to.parse("abc def", ["abc", " def", null]);
          expect(parser).to.parse("a", ["a", "", null]);
          expect(parser).to.failToParse("1abc");
        });

        it("matches simple classes mixed with case-insensitive and unicode classes", () => {
          const parser = peg.generate(
            "start = [a-z] [0-9a-f]i [^\\p{L}]u [^,]",
            options
          );
          expect(parser).to.parse(
            "aF\u{1F4A9}x",
            ["a", "F", "\u{1F4A9}", "x"]
          );
          expect(parser).to.parse("z0!\uD83D", ["z", "0", "!", "\uD83D"]);
          expect(parser).to.failToParse("A0!x");
          expect(parser).to.failToParse("aG!x");
          expect(parser).to.failToParse("a0bx");
          expect(parser).to.failToParse("a0!,");
          expect(parser).to.failToParse("a0!");
        });
      });

      describe("when it matches", () => {
        it("returns the matched character", () => {
          const parser = peg.generate("start = [a]", options);

          expect(parser).to.parse("a", "a");
        });

        it("consumes the matched character", () => {
          const parser = peg.generate("start = [a] .", options);

          expect(parser).to.parse("ab");
        });
      });

      describe("when it doesn't match", () => {
        it("reports match failure and records an expectation of type \"class\"", () => {
          const parser = peg.generate("start = [a]", options);

          expect(parser).to.failToParse("b", {
            expected: [{
              type: "class",
              parts: ["a"],
              inverted: false,
              ignoreCase: false,
              unicode: false,
            }],
          });
        });
      });
    });

    describe("dot", () => {
      describe("matching", () => {
        it("matches any character", () => {
          const parser = peg.generate("start = .", options);

          expect(parser).to.parse("a");
          expect(parser).to.parse("b");
          expect(parser).to.parse("c");
        });
      });

      describe("when it matches", () => {
        it("returns the matched character", () => {
          const parser = peg.generate("start = .", options);

          expect(parser).to.parse("a", "a");
        });

        it("consumes the matched character", () => {
          const parser = peg.generate("start = . .", options);

          expect(parser).to.parse("ab");
        });
      });

      describe("when it doesn't match", () => {
        it("reports match failure and records an expectation of type \"any\"", () => {
          const parser = peg.generate("start = .", options);

          expect(parser).to.failToParse("", {
            expected: [{ type: "any" }],
          });
        });
      });
    });

    describe("rule reference", () => {
      describe("when referenced rule's expression matches", () => {
        it("returns its result", () => {
          const parser = peg.generate([
            "start = a",
            "a = 'a'",
          ].join("\n"), options);

          expect(parser).to.parse("a", "a");
        });
      });

      describe("when referenced rule's expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate([
            "start = a",
            "a = 'a'",
          ].join("\n"), options);

          expect(parser).to.failToParse("b");
        });
      });
    });

    describe("positive semantic predicate", () => {
      describe("when the code returns a truthy value", () => {
        it("returns |undefined|", () => {
          // The |""| is needed so that the parser doesn't return just
          // |undefined| which we can't compare against in |toParse| due to the
          // way optional parameters work.
          const parser = peg.generate("start = &{ return true; } ''", options);

          expect(parser).to.parse("", [undefined, ""]);
        });
      });

      describe("when the code returns a falsey value", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = &{ return false; }", options);

          expect(parser).to.failToParse("");
        });
      });

      describe("label variables", () => {
        describe("in containing sequence", () => {
          it("can access variables defined by preceding labeled elements", () => {
            const parser = peg.generate(
              "start = a:'a' &{ return a === 'a'; }",
              options
            );

            expect(parser).to.parse("a");
          });

          it("cannot access variable defined by labeled predicate element", () => {
            const parser = peg.generate(
              "start = 'a' b:&{ return b === undefined; } 'c'",
              options
            );

            expect(parser).to.failToParse("ac");
          });

          it("cannot access variables defined by following labeled elements", () => {
            const parser = peg.generate(
              "start = &{ return a === 'a'; } a:'a'",
              options
            );

            expect(parser).to.failToParse("a");
          });

          it("cannot access variables defined by subexpressions", () => {
            const testcases = [
              {
                grammar: "start = (a:'a') &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')? &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')* &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')+ &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')| .. | &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|0.. | &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|1.. | &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|2.. | &{ return a === 'a'; }",
                input: "aa",
              },
              {
                grammar: "start = (a:'a')| ..1| &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')| ..3| &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|2..3| &{ return a === 'a'; }",
                input: "aa",
              },
              {
                grammar: "start = (a:'a')|3| &{ return a === 'a'; }",
                input: "aaa",
              },
              {
                grammar: "start = $(a:'a') &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = &(a:'a') 'a' &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = !(a:'a') 'b' &{ return a === 'a'; }",
                input: "b",
              },
              {
                grammar: "start = b:(a:'a') &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = ('a' b:'b' 'c') &{ return b === 'b'; }",
                input: "abc",
              },
              {
                grammar: "start = (a:'a' { return a; }) &{ return a === 'a'; }",
                input: "a",
              },
              {
                grammar: "start = ('a' / b:'b' / 'c') &{ return b === 'b'; }",
                input: "b",
              },
            ];

            testcases.forEach(testcase => {
              const parser = peg.generate(testcase.grammar, options);
              expect(parser).to.failToParse(testcase.input);
            });
          });
        });

        describe("in outer sequence", () => {
          it("can access variables defined by preceding labeled elements", () => {
            const parser = peg.generate(
              "start = a:'a' ('b' &{ return a === 'a'; })",
              options
            );

            expect(parser).to.parse("ab");
          });

          it("cannot access variable defined by labeled predicate element", () => {
            const parser = peg.generate(
              "start = 'a' b:('b' &{ return b === undefined; }) 'c'",
              options
            );

            expect(parser).to.failToParse("abc");
          });

          it("cannot access variables defined by following labeled elements", () => {
            const parser = peg.generate(
              "start = ('a' &{ return b === 'b'; }) b:'b'",
              options
            );

            expect(parser).to.failToParse("ab");
          });
        });
      });

      describe("initializer variables & functions", () => {
        it("can access variables defined in the initializer", () => {
          const parser = peg.generate([
            "{ var v = 42 }",
            "start = &{ return v === 42; }",
          ].join("\n"), options);

          expect(parser).to.parse("");
        });

        it("can access functions defined in the initializer", () => {
          const parser = peg.generate([
            "{ function f() { return 42; } }",
            "start = &{ return f() === 42; }",
          ].join("\n"), options);

          expect(parser).to.parse("");
        });
      });

      describe("available variables & functions", () => {
        it("|options| contains options", () => {
          const parser = peg.generate([
            "{ var result; }",
            "start = &{ result = options; return true; } { return result; }",
          ].join("\n"), options);

          expect(parser).to.parse("", { a: 42 }, { a: 42 });
        });

        it("|location| returns current location info", () => {
          const parser = peg.generate([
            "{ var result; }",
            "start = line (nl+ line)* { return result; }",
            "line = thing (' '+ thing)*",
            "thing = digit / mark",
            "digit = [0-9]",
            "mark = &{ result = location(); return true; } 'x'",
            "nl = '\\r'? '\\n'",
          ].join("\n"), options);

          expect(parser).to.parse("1\n2\n\n3\n\n\n4 5 x", {
            source: undefined,
            start: { offset: 13, line: 7, column: 5 },
            end: { offset: 13, line: 7, column: 5 },
          });

          // Newline representations
          expect(parser).to.parse("1\nx", {     // Unix
            source: undefined,
            start: { offset: 2, line: 2, column: 1 },
            end: { offset: 2, line: 2, column: 1 },
          });
          expect(parser).to.parse("1\r\nx", {   // Windows
            source: undefined,
            start: { offset: 3, line: 2, column: 1 },
            end: { offset: 3, line: 2, column: 1 },
          });
        });

        it("|offset| returns current start offset", () => {
          const parser = peg.generate([
            "start = [0-9]+ @mark",
            "mark = 'xx' { return offset(); }",
          ].join("\n"), options);

          expect(parser).to.parse("0123456xx", 7);
        });

        it("|range| returns current range", () => {
          const parser = peg.generate([
            "start = [0-9]+ @mark",
            "mark = 'xx' { return range(); }",
          ].join("\n"), options);

          expect(parser).to.parse("0123456xx", {
            source: undefined,
            start: 7,
            end: 9,
          });
        });
      });
    });

    describe("negative semantic predicate", () => {
      describe("when the code returns a falsey value", () => {
        it("returns |undefined|", () => {
          // The |""| is needed so that the parser doesn't return just
          // |undefined| which we can't compare against in |toParse| due to the
          // way optional parameters work.
          const parser = peg.generate("start = !{ return false; } ''", options);

          expect(parser).to.parse("", [undefined, ""]);
        });
      });

      describe("when the code returns a truthy value", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = !{ return true; }", options);

          expect(parser).to.failToParse("");
        });
      });

      describe("label variables", () => {
        describe("in containing sequence", () => {
          it("can access variables defined by preceding labeled elements", () => {
            const parser = peg.generate(
              "start = a:'a' !{ return a !== 'a'; }",
              options
            );

            expect(parser).to.parse("a");
          });

          it("cannot access variable defined by labeled predicate element", () => {
            const parser = peg.generate(
              "start = 'a' b:!{ return b !== undefined; } 'c'",
              options
            );

            expect(parser).to.failToParse("ac");
          });

          it("cannot access variables defined by following labeled elements", () => {
            const parser = peg.generate(
              "start = !{ return a !== 'a'; } a:'a'",
              options
            );

            expect(parser).to.failToParse("a");
          });

          it("cannot access variables defined by subexpressions", () => {
            const testcases = [
              {
                grammar: "start = (a:'a') !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')? !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')* !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')+ !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')| .. | !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|0.. | !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|1.. | !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|2.. | !{ return a !== 'a'; }",
                input: "aa",
              },
              {
                grammar: "start = (a:'a')| ..1| !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')| ..3| !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = (a:'a')|2..3| !{ return a !== 'a'; }",
                input: "aa",
              },
              {
                grammar: "start = (a:'a')|3| !{ return a !== 'a'; }",
                input: "aaa",
              },
              {
                grammar: "start = $(a:'a') !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = &(a:'a') 'a' !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = !(a:'a') 'b' !{ return a !== 'a'; }",
                input: "b",
              },
              {
                grammar: "start = b:(a:'a') !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = ('a' b:'b' 'c') !{ return b !== 'b'; }",
                input: "abc",
              },
              {
                grammar: "start = (a:'a' { return a; }) !{ return a !== 'a'; }",
                input: "a",
              },
              {
                grammar: "start = ('a' / b:'b' / 'c') !{ return b !== 'b'; }",
                input: "b",
              },
            ];

            testcases.forEach(testcase => {
              const parser = peg.generate(testcase.grammar, options);
              expect(parser).to.failToParse(testcase.input);
            });
          });
        });

        describe("in outer sequence", () => {
          it("can access variables defined by preceding labeled elements", () => {
            const parser = peg.generate(
              "start = a:'a' ('b' !{ return a !== 'a'; })",
              options
            );

            expect(parser).to.parse("ab");
          });

          it("cannot access variable defined by labeled predicate element", () => {
            const parser = peg.generate(
              "start = 'a' b:('b' !{ return b !== undefined; }) 'c'",
              options
            );

            expect(parser).to.failToParse("abc");
          });

          it("cannot access variables defined by following labeled elements", () => {
            const parser = peg.generate(
              "start = ('a' !{ return b !== 'b'; }) b:'b'",
              options
            );

            expect(parser).to.failToParse("ab");
          });
        });
      });

      describe("initializer variables & functions", () => {
        it("can access variables defined in the initializer", () => {
          const parser = peg.generate([
            "{ var v = 42 }",
            "start = !{ return v !== 42; }",
          ].join("\n"), options);

          expect(parser).to.parse("");
        });

        it("can access functions defined in the initializer", () => {
          const parser = peg.generate([
            "{ function f() { return 42; } }",
            "start = !{ return f() !== 42; }",
          ].join("\n"), options);

          expect(parser).to.parse("");
        });
      });

      describe("available variables & functions", () => {
        it("|options| contains options", () => {
          const parser = peg.generate([
            "{ var result; }",
            "start = !{ result = options; return false; } { return result; }",
          ].join("\n"), options);

          expect(parser).to.parse("", { a: 42 }, { a: 42 });
        });

        it("|location| returns current location info", () => {
          const parser = peg.generate([
            "{ var result; }",
            "start = line (nl+ line)* { return result; }",
            "line = thing (' '+ thing)*",
            "thing = digit / mark",
            "digit = [0-9]",
            "mark = !{ result = location(); return false; } 'x'",
            "nl = '\\r'? '\\n'",
          ].join("\n"), options);

          expect(parser).to.parse("1\n2\n\n3\n\n\n4 5 x", {
            source: undefined,
            start: { offset: 13, line: 7, column: 5 },
            end: { offset: 13, line: 7, column: 5 },
          });

          // Newline representations
          expect(parser).to.parse("1\nx", {     // Unix
            source: undefined,
            start: { offset: 2, line: 2, column: 1 },
            end: { offset: 2, line: 2, column: 1 },
          });
          expect(parser).to.parse("1\r\nx", {   // Windows
            source: undefined,
            start: { offset: 3, line: 2, column: 1 },
            end: { offset: 3, line: 2, column: 1 },
          });
        });
      });
    });

    describe("group", () => {
      describe("when the expression matches", () => {
        it("returns its match result", () => {
          const parser = peg.generate("start = ('a')", options);

          expect(parser).to.parse("a", "a");
        });
      });

      describe("when the expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = ('a')", options);

          expect(parser).to.failToParse("b");
        });
      });
    });

    describe("optional", () => {
      describe("when the expression matches", () => {
        it("returns its match result", () => {
          const parser = peg.generate("start = 'a'?", options);

          expect(parser).to.parse("a", "a");
        });
      });

      describe("when the expression doesn't match", () => {
        it("returns |null|", () => {
          const parser = peg.generate("start = 'a'?", options);

          expect(parser).to.parse("", null);
        });
      });
    });

    describe("zero or more", () => {
      describe("when the expression matches zero or more times", () => {
        it("returns an array of its match results", () => {
          const parser = peg.generate("start = 'a'*", options);

          expect(parser).to.parse("",    []);
          expect(parser).to.parse("a",   ["a"]);
          expect(parser).to.parse("aaa", ["a", "a", "a"]);
        });

        it("keeps falsy match results", () => {
          const parser = peg.generate(
            [
              "start = ('a' { return 0; }",
              "'b' { return null; }",
              "'c' { return false; }",
              "'d' { return ''; }",
              "'e' { return undefined; })*",
            ].join(" / "),
            options
          );

          expect(parser).to.parse("abcde", [0, null, false, "", undefined]);
        });

        it("stops at the first failure without consuming it", () => {
          const parser = peg.generate("start = 'a'* .", options);

          expect(parser).to.parse("b",   [[], "b"]);
          expect(parser).to.parse("aab", [["a", "a"], "b"]);
        });

        it("matches nested repetitions", () => {
          const parser = peg.generate("start = ('a'+ ',')*", options);

          expect(parser).to.parse("aa,a,", [[["a", "a"], ","], [["a"], ","]]);
          expect(parser).to.failToParse("aa,,");
        });
      });

      describe("when the next expression fails", () => {
        it("reports the expectation from the last iteration", () => {
          const parser = peg.generate("start = 'a'* 'b'", options);

          expect(parser).to.failToParse("aac", {
            expected: [
              { type: "literal", text: "a", ignoreCase: false },
              { type: "literal", text: "b", ignoreCase: false },
            ],
          });
        });
      });

      describe("when the expression never matches", () => {
        it("still reports its expectation", () => {
          const parser = peg.generate("start = []* 'a'", options);

          expect(parser).to.parse("a", [[], "a"]);
          expect(parser).to.failToParse("b", {
            message: "Expected \"a\" or [] but \"b\" found.",
          });
        });

        it("reports a failure inside the expression", () => {
          const parser = peg.generate("start = ('x' [])* 'a'", options);

          expect(parser).to.failToParse("xb", {
            message: "Expected [] but \"b\" found.",
            location: {
              source: undefined,
              start: { offset: 1, line: 1, column: 2 },
              end: { offset: 2, line: 1, column: 3 },
            },
          });
        });

        it("runs the expression once", () => {
          const parser = peg.generate([
            "{ let calls = 0; }",
            "start = (&{ calls++; return true; } [])* { return calls; }",
          ].join("\n"), options);

          expect(parser).to.parse("", 1);
        });
      });
    });

    describe("one or more", () => {
      describe("when the expression matches one or more times", () => {
        it("returns an array of its match results", () => {
          const parser = peg.generate("start = 'a'+", options);

          expect(parser).to.parse("a",   ["a"]);
          expect(parser).to.parse("aaa", ["a", "a", "a"]);
        });

        it("keeps falsy match results", () => {
          const parser = peg.generate(
            [
              "start = ('a' { return 0; }",
              "'b' { return null; }",
              "'c' { return false; }",
              "'d' { return ''; }",
              "'e' { return undefined; })+",
            ].join(" / "),
            options
          );

          expect(parser).to.parse("abcde", [0, null, false, "", undefined]);
          expect(parser).to.parse("b", [null]);
        });

        it("matches inside predicates without consuming input", () => {
          const parser = peg.generate("start = &('a'+) .", options);

          expect(parser).to.parse("a", [undefined, "a"]);
          expect(parser).to.failToParse("b");
        });
      });

      describe("when the expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = 'a'+", options);

          expect(parser).to.failToParse("");
          expect(parser).to.failToParse("b", {
            expected: [{ type: "literal", text: "a", ignoreCase: false }],
          });
        });
      });

      describe("when the expression never matches", () => {
        it("still reports its expectation", () => {
          const parser = peg.generate("start = []+ / 'a'", options);

          expect(parser).to.parse("a", "a");
          expect(parser).to.failToParse("b", {
            message: "Expected \"a\" or [] but \"b\" found.",
          });
        });

        it("runs the expression once", () => {
          const parser = peg.generate([
            "{ let calls = 0; }",
            "start = (&{ calls++; return true; } [])+ / '' { return calls; }",
          ].join("\n"), options);

          expect(parser).to.parse("", 1);
        });
      });
    });

    describe("repeated", () => {
      function buildParser(boundary) {
        const start = [];
        for (let i = 1; i <= 4; ++i) {
          for (let j = 1; j <= 4; ++j) {
            start[start.length] = "start" + String(i) + j;
          }
        }
        const opt = clone(options);
        opt.allowedStartRules = start;

        return peg.generate([
          "start11 =         val:n1      x|" + boundary + "|      $.*",
          "start12 =         val:n1 data:x|" + boundary + "|      $.*",
          "start13 =         val:n1      x|" + boundary + "| rest:$.*",
          "start14 =         val:n1 data:x|" + boundary + "| rest:$.*",

          "start21 = .       val:n1      x|" + boundary + "|      $.*",
          "start22 = .       val:n1 data:x|" + boundary + "|      $.*",
          "start23 = .       val:n1      x|" + boundary + "| rest:$.*",
          "start24 = .       val:n1 data:x|" + boundary + "| rest:$.*",

          "start31 = a:.     val:n1      x|" + boundary + "|      $.*",
          "start32 = a:.     val:n1 data:x|" + boundary + "|      $.*",
          "start33 = a:.     val:n1      x|" + boundary + "| rest:$.*",
          "start34 = a:.     val:n1 data:x|" + boundary + "| rest:$.*",

          "start41 = a:. b:. val:n1      x|" + boundary + "|      $.*",
          "start42 = a:. b:. val:n1 data:x|" + boundary + "|      $.*",
          "start43 = a:. b:. val:n1      x|" + boundary + "| rest:$.*",
          "start44 = a:. b:. val:n1 data:x|" + boundary + "| rest:$.*",

          "n1 = n:$[0-9] { return parseInt(n, 10); }",
          "x = '='",
        ].join(";\n"), opt);
      }

      describe("without delimiter", () => {
        describe("with constant boundaries", () => {
          it("| .. | matches correctly", () => {
            const parser = peg.generate("start = 'a'|..|", options);

            expect(parser).to.parse("",    []);
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
          });

          it("|0.. | matches correctly", () => {
            const parser = peg.generate("start = 'a'|0..|", options);

            expect(parser).to.parse("",    []);
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
          });

          it("|1.. | matches correctly", () => {
            const parser = peg.generate("start = 'a'|1..|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
          });

          it("|2.. | matches correctly", () => {
            const parser = peg.generate("start = 'a'|2..|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
          });

          it("| ..1| matches correctly", () => {
            const parser = peg.generate("start = 'a'|..1|", options);

            expect(parser).to.parse("",    []);
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.failToParse("aa");
            expect(parser).to.failToParse("aaa");
          });

          it("| ..2| matches correctly", () => {
            const parser = peg.generate("start = 'a'|..2|", options);

            expect(parser).to.parse("",    []);
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.failToParse("aaa");
          });

          it("|2..3| matches correctly", () => {
            const parser = peg.generate("start = 'a'|2..3|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
            expect(parser).to.failToParse("aaaa");
          });

          it("|2..2| matches correctly", () => {
            const parser = peg.generate("start = 'a'|2..2|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.failToParse("aaa");
          });

          it("| 2  | matches correctly", () => {
            const parser = peg.generate("start = 'a'|2|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.failToParse("aaa");
          });

          it("|3..2| matches correctly", () => {
            const parser = peg.generate("start = 'a'|3..2|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.failToParse("aa");
            expect(parser).to.failToParse("aaa");
          });

          it("does not consume input on failure", () => {
            const parser = peg.generate("start = 'a'|3| / 'a'|2| { return 42; }", options);

            expect(parser).to.parse("aa", 42);
          });

          // Regression tests for https://github.com/peggyjs/peggy/issues/364
          it("correctly pass external references to labels to repeated expression", () => {
            let parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|..|", options);
            expect(parser).to.parse("abb", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|2..|", options);
            expect(parser).to.parse("abb", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|..3|", options);
            expect(parser).to.parse("abb", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|2..3|", options);
            expect(parser).to.parse("abb", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|2|", options);
            expect(parser).to.parse("abb", ["a", [["b", undefined], ["b", undefined]]]);
          });
        });

        describe("with variable boundaries", () => {
          it("|min..   | matches correctly", () => {
            const parser = buildParser("val..");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("1", undefined, opt);
              expect(parser).to.failToParse("2=", undefined, opt);
              expect(parser).to.parse("2==", [2, ["=", "="], ""], opt);
              expect(parser).to.parse("2=====", [2, ["=", "=", "=", "=", "="], ""], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("-1", undefined, opt);
              expect(parser).to.failToParse("-2=", undefined, opt);
              expect(parser).to.parse("-2==", ["-", 2, ["=", "="], ""], opt);
              expect(parser).to.parse("-2=====", ["-", 2, ["=", "=", "=", "=", "="], ""], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("-1", undefined, opt);
              expect(parser).to.failToParse("-2=", undefined, opt);
              expect(parser).to.parse("-2==", ["-", 2, ["=", "="], ""], opt);
              expect(parser).to.parse("-2=====", ["-", 2, ["=", "=", "=", "=", "="], ""], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("--1", undefined, opt);
              expect(parser).to.failToParse("--2=", undefined, opt);
              expect(parser).to.parse("--2==", ["-", "-", 2, ["=", "="], ""], opt);
              expect(parser).to.parse("--2=====", ["-", "-", 2, ["=", "=", "=", "=", "="], ""], opt);
            }
          });

          it("|   ..max| matches correctly", () => {
            const parser = buildParser("..val");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, [], "=="], opt);
              expect(parser).to.parse("3", [3, [], ""], opt);
              expect(parser).to.parse("3=", [3, ["="], ""], opt);
              expect(parser).to.parse("3===", [3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("3=====", [3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-3", ["-", 3, [], ""], opt);
              expect(parser).to.parse("-3=", ["-", 3, ["="], ""], opt);
              expect(parser).to.parse("-3===", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=====", ["-", 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-3", ["-", 3, [], ""], opt);
              expect(parser).to.parse("-3=", ["-", 3, ["="], ""], opt);
              expect(parser).to.parse("-3===", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=====", ["-", 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, [], "=="], opt);
              expect(parser).to.parse("--3", ["-", "-", 3, [], ""], opt);
              expect(parser).to.parse("--3=", ["-", "-", 3, ["="], ""], opt);
              expect(parser).to.parse("--3===", ["-", "-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--3=====", ["-", "-", 3, ["=", "=", "="], "=="], opt);
            }
          });

          it("|min..max| matches correctly", () => {
            function buildRangeParser() {
              const start = [];
              for (let i = 1; i <= 4; ++i) {
                for (let j = 1; j <= 4; ++j) {
                  start[start.length] = "start" + String(i) + j;
                }
              }
              const opt = clone(options);
              opt.allowedStartRules = start;

              return peg.generate([
                "start11 =         min:n1 max:n1      .|min..max|      $.*",
                "start12 =         min:n1 max:n1 data:.|min..max|      $.*",
                "start13 =         min:n1 max:n1      .|min..max| rest:$.*",
                "start14 =         min:n1 max:n1 data:.|min..max| rest:$.*",

                "start21 = .       min:n1 max:n1      .|min..max|      $.*",
                "start22 = .       min:n1 max:n1 data:.|min..max|      $.*",
                "start23 = .       min:n1 max:n1      .|min..max| rest:$.*",
                "start24 = .       min:n1 max:n1 data:.|min..max| rest:$.*",

                "start31 = a:.     min:n1 max:n1      .|min..max|      $.*",
                "start32 = a:.     min:n1 max:n1 data:.|min..max|      $.*",
                "start33 = a:.     min:n1 max:n1      .|min..max| rest:$.*",
                "start34 = a:.     min:n1 max:n1 data:.|min..max| rest:$.*",

                "start41 = a:. b:. min:n1 max:n1      .|min..max|      $.*",
                "start42 = a:. b:. min:n1 max:n1 data:.|min..max|      $.*",
                "start43 = a:. b:. min:n1 max:n1      .|min..max| rest:$.*",
                "start44 = a:. b:. min:n1 max:n1 data:.|min..max| rest:$.*",

                "n1 = n:$[0-9] { return parseInt(n, 10); }",
              ].join(";\n"), opt);
            }

            const parser = buildRangeParser();

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("00", [0, 0, [], ""], opt);
              expect(parser).to.parse("00==", [0, 0, [], "=="], opt);
              expect(parser).to.failToParse("23", undefined, opt);
              expect(parser).to.failToParse("23=", undefined, opt);
              expect(parser).to.parse("23==", [2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("23===", [2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("23=====", [2, 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-00", ["-", 0, 0, [], ""], opt);
              expect(parser).to.parse("-00==", ["-", 0, 0, [], "=="], opt);
              expect(parser).to.failToParse("-23", undefined, opt);
              expect(parser).to.failToParse("-23=", undefined, opt);
              expect(parser).to.parse("-23==", ["-", 2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("-23===", ["-", 2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-23=====", ["-", 2, 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-00", ["-", 0, 0, [], ""], opt);
              expect(parser).to.parse("-00==", ["-", 0, 0, [], "=="], opt);
              expect(parser).to.failToParse("-23", undefined, opt);
              expect(parser).to.failToParse("-23=", undefined, opt);
              expect(parser).to.parse("-23==", ["-", 2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("-23===", ["-", 2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-23=====", ["-", 2, 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--00", ["-", "-", 0, 0, [], ""], opt);
              expect(parser).to.parse("--00==", ["-", "-", 0, 0, [], "=="], opt);
              expect(parser).to.failToParse("--23", undefined, opt);
              expect(parser).to.failToParse("--23=", undefined, opt);
              expect(parser).to.parse("--23==", ["-", "-", 2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("--23===", ["-", "-", 2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--23=====", ["-", "-", 2, 3, ["=", "=", "="], "=="], opt);
            }
          });

          it("|val..val| matches correctly", () => {
            const parser = buildParser("val");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, [], "=="], opt);
              expect(parser).to.failToParse("3", undefined, opt);
              expect(parser).to.failToParse("3=", undefined, opt);
              expect(parser).to.parse("3===", [3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("3=====", [3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.parse("-3===", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=====", ["-", 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.parse("-3===", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=====", ["-", 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, [], "=="], opt);
              expect(parser).to.failToParse("--3", undefined, opt);
              expect(parser).to.failToParse("--3=", undefined, opt);
              expect(parser).to.parse("--3===", ["-", "-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--3=====", ["-", "-", 3, ["=", "=", "="], "=="], opt);
            }
          });

          it("| exact  | matches correctly", () => {
            const parser = buildParser("val");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, [], "=="], opt);
              expect(parser).to.failToParse("3", undefined, opt);
              expect(parser).to.failToParse("3=", undefined, opt);
              expect(parser).to.parse("3===", [3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("3=====", [3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.parse("-3===", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=====", ["-", 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.parse("-3===", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=====", ["-", 3, ["=", "=", "="], "=="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, [], "=="], opt);
              expect(parser).to.failToParse("--3", undefined, opt);
              expect(parser).to.failToParse("--3=", undefined, opt);
              expect(parser).to.parse("--3===", ["-", "-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--3=====", ["-", "-", 3, ["=", "=", "="], "=="], opt);
            }
          });
        });

        describe("with function boundaries", () => {
          it("|{min}..     | matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }..|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
          });

          it("|     ..{max}| matches correctly", () => {
            const parser = peg.generate("start = 'a'|..{ return 2; }|", options);

            expect(parser).to.parse("",    []);
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.failToParse("aaa");
          });

          it("|{min}..{max}| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }..{ return 3; }|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.parse("aaa", ["a", "a", "a"]);
            expect(parser).to.failToParse("aaaa");
          });

          it("|{val}..{val}| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }..{ return 2; }|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.failToParse("aaa");
          });

          it("|  {exact}   | matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("aa",  ["a", "a"]);
            expect(parser).to.failToParse("aaa");
          });

          describe("function called only once", () => {
            it("in |{min}..     |", () => {
              const parser = peg.generate(`
                { let min = 0; }
                start = 'a'|{ ++min; return 2; }..| { return min; }
              `, options);

              // Always one check - after the loop
              expect(parser).to.parse("aa", 1);
              expect(parser).to.parse("aaa", 1);
            });

            it("in |     ..{max}|", () => {
              const parser = peg.generate(`
                { let max = 0; }
                start = 'a'|..{ ++max; return 3; }| { return max; }
              `, options);

              expect(parser).to.parse("aa", 1);
              expect(parser).to.parse("aaa", 1);
            });

            it("in |{min}..{max}|", () => {
              const parser = peg.generate(`
                {
                  let min = 0;
                  let max = 0;
                }
                start = 'a'|
                  { ++min; return 0; }
                  ..
                  { ++max; return 3; }
                | { return [min, max]; }
              `, options);

              expect(parser).to.parse("",    [1, 1]);
              expect(parser).to.parse("a",   [1, 1]);
              expect(parser).to.parse("aa",  [1, 1]);
              expect(parser).to.parse("aaa", [1, 1]);
            });

            it("in |  {exact}   |", () => {
              const parser = peg.generate(`
                { let count = 0; }
                start = 'a'|{ ++count; return options.exact; }| { return count; }
              `, options);

              expect(parser).to.parse("", 1, { exact: 0 });
              expect(parser).to.parse("aa", 1, { exact: 2 });
            });
          });

          // Regression tests for https://github.com/peggyjs/peggy/issues/364
          it("correctly pass external references to labels to boundary expression", () => {
            let parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }..|", options);
            expect(parser).to.parse("abb", ["a", ["b", "b"]]);

            parser = peg.generate("start = ref:'a' 'b'|..{ return ref === 'a' ? 3 : 0; }|", options);
            expect(parser).to.parse("abb", ["a", ["b", "b"]]);

            parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }..{ return ref === 'a' ? 3 : 0; }|", options);
            expect(parser).to.parse("abb", ["a", ["b", "b"]]);

            parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }|", options);
            expect(parser).to.parse("abb", ["a", ["b", "b"]]);
          });
        });

        // Regression tests for https://github.com/peggyjs/peggy/issues/381
        it("with functions returning non-integers", () => {
          // Like |0|
          let parser = peg.generate("start = 'a'|{ return 'a' }|", options);
          expect(parser).to.parse("", []);
          expect(parser).to.failToParse("aaa", {
            expected: [{ type: "end" }],
          });

          // Like |0..2|
          parser = peg.generate("start = 'a'|{ return 'a' }..2|", options);
          expect(parser).to.parse("", []);
          expect(parser).to.parse("a", ["a"]);
          expect(parser).to.parse("aa", ["a", "a"]);
          expect(parser).to.failToParse("aaa", {
            expected: [{ type: "end" }],
          });

          // Like |..0|
          parser = peg.generate("start = 'a'|..{ return 'a' }|", options);
          expect(parser).to.parse("", []);
          expect(parser).to.failToParse("a", {
            expected: [{ type: "end" }],
          });

          // Like |1..2|
          parser = peg.generate("start = 'a'|{return '1.8e0' }..{ return 2.8 }|", options);
          expect(parser).to.parse("a", ["a"]);
          expect(parser).to.parse("aa", ["a", "a"]);
          expect(parser).to.failToParse("aaa", {
            expected: [{ type: "end" }],
          });

          // Large numeric boundaries are not truncated to int32
          parser = peg.generate("start = 'a'|..{ return Infinity; }|", options);
          expect(parser).to.parse("aaa", ["a", "a", "a"]);

          parser = peg.generate("start = 'a'|{ return Infinity; }..|", options);
          expect(parser).to.failToParse("aaa");

          parser = peg.generate("start = 'a'|..{ return 2 ** 32; }|", options);
          expect(parser).to.parse("aaa", ["a", "a", "a"]);

          parser = peg.generate("start = 'a'|{ return 2 ** 32; }..|", options);
          expect(parser).to.failToParse("aaa");

          // Non-numeric boundaries still coerce like "| 0"
          parser = peg.generate("start = 'a'|..{ return '1'; }|", options);
          expect(parser).to.parse("a", ["a"]);
          expect(parser).to.failToParse("aa", {
            expected: [{ type: "end" }],
          });

          parser = peg.generate("start = 'a'|{ return '1'; }..|", options);
          expect(parser).to.parse("a", ["a"]);

          parser = peg.generate("start = 'a'|..{ return NaN; }|", options);
          expect(parser).to.failToParse("aaa");
        });
      });

      describe("with delimiter", () => {
        describe("with constant boundaries", () => {
          it("| .. , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|.., '~'|", options);

            expect(parser).to.parse("",      []);
            expect(parser).to.parse("a",     ["a"]);
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          });

          it("|0.. , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|0.., '~'|", options);

            expect(parser).to.parse("",      []);
            expect(parser).to.parse("a",     ["a"]);
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          });

          it("|1.. , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|1.., '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.parse("a",     ["a"]);
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          });

          it("|2.. , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|2.., '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          });

          it("| ..1, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|..1, '~'|", options);

            expect(parser).to.parse("",    []);
            expect(parser).to.parse("a",   ["a"]);
            expect(parser).to.failToParse("a~a");
            expect(parser).to.failToParse("a~a~a");
          });

          it("| ..2, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|..2, '~'|", options);

            expect(parser).to.parse("",     []);
            expect(parser).to.parse("a",    ["a"]);
            expect(parser).to.parse("a~a",  ["a", "a"]);
            expect(parser).to.failToParse("a~a~a");
          });

          it("|2..3, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|2..3, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
            expect(parser).to.failToParse("a~a~a~a");
          });

          it("|2..2, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|2..2, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",  ["a", "a"]);
            expect(parser).to.failToParse("a~a~a");
          });

          it("|2   , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|2, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",  ["a", "a"]);
            expect(parser).to.failToParse("a~a~a");
          });

          it("|3..2, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|3..2, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.failToParse("a~a");
            expect(parser).to.failToParse("a~a~a");
          });

          // Regression tests for https://github.com/peggyjs/peggy/issues/364
          it("correctly pass external references to labels to repeated expression", () => {
            let parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|.., ' '|", options);
            expect(parser).to.parse("ab b", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|2.., ' '|", options);
            expect(parser).to.parse("ab b", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|..3, ' '|", options);
            expect(parser).to.parse("ab b", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|2..3, ' '|", options);
            expect(parser).to.parse("ab b", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' ('b' &{ return ref === 'a'; })|2, ' '|", options);
            expect(parser).to.parse("ab b", ["a", [["b", undefined], ["b", undefined]]]);

            parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }, ' '|", options);
            expect(parser).to.parse("ab b", ["a", ["b", "b"]]);
          });
        });

        describe("with variable boundaries", () => {
          it("|min..   , delimiter| matches correctly", () => {
            const parser = buildParser("val.., '~'");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, ["="], "="], opt);
              expect(parser).to.parse("0=~=", [0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("1", undefined, opt);
              expect(parser).to.failToParse("1~", undefined, opt);
              expect(parser).to.failToParse("2=", undefined, opt);
              expect(parser).to.failToParse("2=~", undefined, opt);
              expect(parser).to.failToParse("2==", undefined, opt);
              expect(parser).to.parse("2=~=", [2, ["=", "="], ""], opt);
              expect(parser).to.parse("2=~=~", [2, ["=", "="], "~"], opt);
              expect(parser).to.parse("2=~=~=~=~=", [2, ["=", "=", "=", "=", "="], ""], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, ["="], "="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("-1", undefined, opt);
              expect(parser).to.failToParse("-1~", undefined, opt);
              expect(parser).to.failToParse("-2=", undefined, opt);
              expect(parser).to.failToParse("-2=~", undefined, opt);
              expect(parser).to.failToParse("-2==", undefined, opt);
              expect(parser).to.parse("-2=~=", ["-", 2, ["=", "="], ""], opt);
              expect(parser).to.parse("-2=~=~", ["-", 2, ["=", "="], "~"], opt);
              expect(parser).to.parse("-2=~=~=~=~=", ["-", 2, ["=", "=", "=", "=", "="], ""], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, ["="], "="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("-1", undefined, opt);
              expect(parser).to.failToParse("-1~", undefined, opt);
              expect(parser).to.failToParse("-2=", undefined, opt);
              expect(parser).to.failToParse("-2=~", undefined, opt);
              expect(parser).to.failToParse("-2==", undefined, opt);
              expect(parser).to.parse("-2=~=", ["-", 2, ["=", "="], ""], opt);
              expect(parser).to.parse("-2=~=~", ["-", 2, ["=", "="], "~"], opt);
              expect(parser).to.parse("-2=~=~=~=~=", ["-", 2, ["=", "=", "=", "=", "="], ""], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, ["="], "="], opt);
              expect(parser).to.parse("--0=~=", ["-", "-", 0, ["=", "="], ""], opt);
              expect(parser).to.failToParse("--1", undefined, opt);
              expect(parser).to.failToParse("--1~", undefined, opt);
              expect(parser).to.failToParse("--2=", undefined, opt);
              expect(parser).to.failToParse("--2=~", undefined, opt);
              expect(parser).to.failToParse("--2==", undefined, opt);
              expect(parser).to.parse("--2=~=", ["-", "-", 2, ["=", "="], ""], opt);
              expect(parser).to.parse("--2=~=~", ["-", "-", 2, ["=", "="], "~"], opt);
              expect(parser).to.parse("--2=~=~=~=~=", ["-", "-", 2, ["=", "=", "=", "=", "="], ""], opt);
            }
          });

          it("|   ..max, delimiter| matches correctly", () => {
            const parser = buildParser("..val, '~'");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, [], "=="], opt);
              expect(parser).to.parse("0=~=", [0, [], "=~="], opt);
              expect(parser).to.parse("3", [3, [], ""], opt);
              expect(parser).to.parse("3=", [3, ["="], ""], opt);
              expect(parser).to.parse("3===", [3, ["="], "=="], opt);
              expect(parser).to.parse("3=~=~", [3, ["=", "="], "~"], opt);
              expect(parser).to.parse("3=~=~=", [3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("3=~=~=~=~=", [3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, [], "=~="], opt);
              expect(parser).to.parse("-3", ["-", 3, [], ""], opt);
              expect(parser).to.parse("-3=", ["-", 3, ["="], ""], opt);
              expect(parser).to.parse("-3===", ["-", 3, ["="], "=="], opt);
              expect(parser).to.parse("-3=~=~", ["-", 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("-3=~=~=", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=~=~=~=~=", ["-", 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, [], "=~="], opt);
              expect(parser).to.parse("-3", ["-", 3, [], ""], opt);
              expect(parser).to.parse("-3=", ["-", 3, ["="], ""], opt);
              expect(parser).to.parse("-3===", ["-", 3, ["="], "=="], opt);
              expect(parser).to.parse("-3=~=~", ["-", 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("-3=~=~=", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=~=~=~=~=", ["-", 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, [], "=="], opt);
              expect(parser).to.parse("--0=~=", ["-", "-", 0, [], "=~="], opt);
              expect(parser).to.parse("--3", ["-", "-", 3, [], ""], opt);
              expect(parser).to.parse("--3=", ["-", "-", 3, ["="], ""], opt);
              expect(parser).to.parse("--3===", ["-", "-", 3, ["="], "=="], opt);
              expect(parser).to.parse("--3=~=~", ["-", "-", 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("--3=~=~=", ["-", "-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--3=~=~=~=~=", ["-", "-", 3, ["=", "=", "="], "~=~="], opt);
            }
          });

          it("|min..max, delimiter| matches correctly", () => {
            function buildRangeParser() {
              const start = [];
              for (let i = 1; i <= 4; ++i) {
                for (let j = 1; j <= 4; ++j) {
                  start[start.length] = "start" + String(i) + j;
                }
              }
              const opt = clone(options);
              opt.allowedStartRules = start;

              return peg.generate([
                "start11 =         min:n1 max:n1      .|min..max, '~'|      $.*",
                "start12 =         min:n1 max:n1 data:.|min..max, '~'|      $.*",
                "start13 =         min:n1 max:n1      .|min..max, '~'| rest:$.*",
                "start14 =         min:n1 max:n1 data:.|min..max, '~'| rest:$.*",

                "start21 = .       min:n1 max:n1      .|min..max, '~'|      $.*",
                "start22 = .       min:n1 max:n1 data:.|min..max, '~'|      $.*",
                "start23 = .       min:n1 max:n1      .|min..max, '~'| rest:$.*",
                "start24 = .       min:n1 max:n1 data:.|min..max, '~'| rest:$.*",

                "start31 = a:.     min:n1 max:n1      .|min..max, '~'|      $.*",
                "start32 = a:.     min:n1 max:n1 data:.|min..max, '~'|      $.*",
                "start33 = a:.     min:n1 max:n1      .|min..max, '~'| rest:$.*",
                "start34 = a:.     min:n1 max:n1 data:.|min..max, '~'| rest:$.*",

                "start41 = a:. b:. min:n1 max:n1      .|min..max, '~'|      $.*",
                "start42 = a:. b:. min:n1 max:n1 data:.|min..max, '~'|      $.*",
                "start43 = a:. b:. min:n1 max:n1      .|min..max, '~'| rest:$.*",
                "start44 = a:. b:. min:n1 max:n1 data:.|min..max, '~'| rest:$.*",

                "n1 = n:$[0-9] { return parseInt(n, 10); }",
              ].join(";\n"), opt);
            }

            const parser = buildRangeParser();

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("00", [0, 0, [], ""], opt);
              expect(parser).to.parse("00==", [0, 0, [], "=="], opt);
              expect(parser).to.parse("00=~=", [0, 0, [], "=~="], opt);
              expect(parser).to.failToParse("23", undefined, opt);
              expect(parser).to.failToParse("23=", undefined, opt);
              expect(parser).to.failToParse("23=~", undefined, opt);
              expect(parser).to.failToParse("23==", undefined, opt);
              expect(parser).to.parse("23=~=", [2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("23=~=~", [2, 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("23=~=~=", [2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("23=~=~=~=~=", [2, 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-00", ["-", 0, 0, [], ""], opt);
              expect(parser).to.parse("-00==", ["-", 0, 0, [], "=="], opt);
              expect(parser).to.parse("-00=~=", ["-", 0, 0, [], "=~="], opt);
              expect(parser).to.failToParse("-23", undefined, opt);
              expect(parser).to.failToParse("-23=", undefined, opt);
              expect(parser).to.failToParse("-23=~", undefined, opt);
              expect(parser).to.failToParse("-23==", undefined, opt);
              expect(parser).to.parse("-23=~=", ["-", 2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("-23=~=~", ["-", 2, 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("-23=~=~=", ["-", 2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-23=~=~=~=~=", ["-", 2, 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-00", ["-", 0, 0, [], ""], opt);
              expect(parser).to.parse("-00==", ["-", 0, 0, [], "=="], opt);
              expect(parser).to.parse("-00=~=", ["-", 0, 0, [], "=~="], opt);
              expect(parser).to.failToParse("-23", undefined, opt);
              expect(parser).to.failToParse("-23=", undefined, opt);
              expect(parser).to.failToParse("-23=~", undefined, opt);
              expect(parser).to.failToParse("-23==", undefined, opt);
              expect(parser).to.parse("-23=~=", ["-", 2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("-23=~=~", ["-", 2, 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("-23=~=~=", ["-", 2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-23=~=~=~=~=", ["-", 2, 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--00", ["-", "-", 0, 0, [], ""], opt);
              expect(parser).to.parse("--00==", ["-", "-", 0, 0, [], "=="], opt);
              expect(parser).to.parse("--00=~=", ["-", "-", 0, 0, [], "=~="], opt);
              expect(parser).to.failToParse("--23", undefined, opt);
              expect(parser).to.failToParse("--23=", undefined, opt);
              expect(parser).to.failToParse("--23=~", undefined, opt);
              expect(parser).to.failToParse("--23==", undefined, opt);
              expect(parser).to.parse("--23=~=", ["-", "-", 2, 3, ["=", "="], ""], opt);
              expect(parser).to.parse("--23=~=~", ["-", "-", 2, 3, ["=", "="], "~"], opt);
              expect(parser).to.parse("--23=~=~=", ["-", "-", 2, 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--23=~=~=~=~=", ["-", "-", 2, 3, ["=", "=", "="], "~=~="], opt);
            }
          });

          it("|val..val, delimiter| matches correctly", () => {
            const parser = buildParser("val, '~'");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, [], "=="], opt);
              expect(parser).to.parse("0=~=", [0, [], "=~="], opt);
              expect(parser).to.failToParse("3", undefined, opt);
              expect(parser).to.failToParse("3=", undefined, opt);
              expect(parser).to.failToParse("3=~", undefined, opt);
              expect(parser).to.parse("3=~=~=", [3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("3=~=~=~", [3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("3=~=~=~=~=", [3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, [], "=~="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.failToParse("-3=~", undefined, opt);
              expect(parser).to.parse("-3=~=~=", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=~=~=~", ["-", 3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("-3=~=~=~=~=", ["-", 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, [], "=~="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.failToParse("-3=~", undefined, opt);
              expect(parser).to.parse("-3=~=~=", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=~=~=~", ["-", 3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("-3=~=~=~=~=", ["-", 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, [], "=="], opt);
              expect(parser).to.parse("--0=~=", ["-", "-", 0, [], "=~="], opt);
              expect(parser).to.failToParse("--3", undefined, opt);
              expect(parser).to.failToParse("--3=", undefined, opt);
              expect(parser).to.failToParse("--3=~", undefined, opt);
              expect(parser).to.parse("--3=~=~=", ["-", "-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--3=~=~=~", ["-", "-", 3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("--3=~=~=~=~=", ["-", "-", 3, ["=", "=", "="], "~=~="], opt);
            }
          });

          it("| exact  , delimiter| matches correctly", () => {
            const parser = buildParser("val, '~'");

            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start1" + i };
              expect(parser).to.failToParse("", undefined, opt);
              expect(parser).to.parse("0", [0, [], ""], opt);
              expect(parser).to.parse("0==", [0, [], "=="], opt);
              expect(parser).to.parse("0=~=", [0, [], "=~="], opt);
              expect(parser).to.failToParse("3", undefined, opt);
              expect(parser).to.failToParse("3=", undefined, opt);
              expect(parser).to.failToParse("3=~", undefined, opt);
              expect(parser).to.parse("3=~=~=", [3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("3=~=~=~", [3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("3=~=~=~=~=", [3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start2" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, [], "=~="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.failToParse("-3=~", undefined, opt);
              expect(parser).to.parse("-3=~=~=", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=~=~=~", ["-", 3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("-3=~=~=~=~=", ["-", 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start3" + i };
              expect(parser).to.failToParse("-", undefined, opt);
              expect(parser).to.parse("-0", ["-", 0, [], ""], opt);
              expect(parser).to.parse("-0==", ["-", 0, [], "=="], opt);
              expect(parser).to.parse("-0=~=", ["-", 0, [], "=~="], opt);
              expect(parser).to.failToParse("-3", undefined, opt);
              expect(parser).to.failToParse("-3=", undefined, opt);
              expect(parser).to.failToParse("-3=~", undefined, opt);
              expect(parser).to.parse("-3=~=~=", ["-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("-3=~=~=~", ["-", 3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("-3=~=~=~=~=", ["-", 3, ["=", "=", "="], "~=~="], opt);
            }
            for (let i = 1; i <= 4; ++i) {
              const opt = { startRule: "start4" + i };
              expect(parser).to.failToParse("--", undefined, opt);
              expect(parser).to.parse("--0", ["-", "-", 0, [], ""], opt);
              expect(parser).to.parse("--0==", ["-", "-", 0, [], "=="], opt);
              expect(parser).to.parse("--0=~=", ["-", "-", 0, [], "=~="], opt);
              expect(parser).to.failToParse("--3", undefined, opt);
              expect(parser).to.failToParse("--3=", undefined, opt);
              expect(parser).to.failToParse("--3=~", undefined, opt);
              expect(parser).to.parse("--3=~=~=", ["-", "-", 3, ["=", "=", "="], ""], opt);
              expect(parser).to.parse("--3=~=~=~", ["-", "-", 3, ["=", "=", "="], "~"], opt);
              expect(parser).to.parse("--3=~=~=~=~=", ["-", "-", 3, ["=", "=", "="], "~=~="], opt);
            }
          });
        });

        describe("with function boundaries", () => {
          it("|{2}..   , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }.., '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          });

          it("|   ..{2}, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|..{ return 2; }, '~'|", options);

            expect(parser).to.parse("",     []);
            expect(parser).to.parse("a",    ["a"]);
            expect(parser).to.parse("a~a",  ["a", "a"]);
            expect(parser).to.failToParse("a~a~a");
          });

          it("|{2}..{3}, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }..{ return 3; }, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",   ["a", "a"]);
            expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
            expect(parser).to.failToParse("a~a~a~a");
          });

          it("|{2}..{2}, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }..{ return 2; }, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",  ["a", "a"]);
            expect(parser).to.failToParse("a~a~a");
          });

          it("|{2}     , delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 2; }, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.parse("a~a",  ["a", "a"]);
            expect(parser).to.failToParse("a~a~a");
          });

          it("|{3}..{2}, delimiter| matches correctly", () => {
            const parser = peg.generate("start = 'a'|{ return 3; }..{ return 2; }, '~'|", options);

            expect(parser).to.failToParse("");
            expect(parser).to.failToParse("a");
            expect(parser).to.failToParse("a~a");
            expect(parser).to.failToParse("a~a~a");
          });

          // Regression tests for https://github.com/peggyjs/peggy/issues/364
          it("correctly pass external references to labels to boundary expression", () => {
            let parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }.., ' '|", options);
            expect(parser).to.parse("ab b", ["a", ["b", "b"]]);

            parser = peg.generate("start = ref:'a' 'b'|..{ return ref === 'a' ? 3 : 0; }, ' '|", options);
            expect(parser).to.parse("ab b", ["a", ["b", "b"]]);

            parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }..{ return ref === 'a' ? 3 : 0; }, ' '|", options);
            expect(parser).to.parse("ab b", ["a", ["b", "b"]]);

            parser = peg.generate("start = ref:'a' 'b'|{ return ref === 'a' ? 2 : 0; }, ' '|", options);
            expect(parser).to.parse("ab b", ["a", ["b", "b"]]);
          });
        });
      });

      describe("handle delimiter correctly", () => {
        it("with constant boundaries", () => {
          const parser = peg.generate("start = 'a'|2..3, '~'|", options);

          expect(parser).to.failToParse("");
          expect(parser).to.failToParse("a");
          expect(parser).to.failToParse("aa");
          expect(parser).to.failToParse("a~");
          expect(parser).to.parse("a~a",   ["a", "a"]);
          expect(parser).to.failToParse("a~a~");
          expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          expect(parser).to.failToParse("a~a~a~");
          expect(parser).to.failToParse("a~a~a~a");
        });

        it("with variable boundaries", () => {
          const parser = peg.generate([
            "start = min:n1 max:n1 'a'|min..max, '~'|",
            "n1 = n:$[0-9] { return parseInt(n, 10); }",
          ].join(";\n"), options);

          expect(parser).to.failToParse("23");
          expect(parser).to.failToParse("23a");
          expect(parser).to.failToParse("23aa");
          expect(parser).to.failToParse("23a~");
          expect(parser).to.parse("23a~a",   [2, 3, ["a", "a"]]);
          expect(parser).to.failToParse("23a~a~");
          expect(parser).to.parse("23a~a~a", [2, 3, ["a", "a", "a"]]);
          expect(parser).to.failToParse("23a~a~a~");
          expect(parser).to.failToParse("23a~a~a~a");
        });

        it("with variable boundaries in delimiter", () => {
          const parser = peg.generate([
            "start = min:n1 max:n1 'a'|2, '~'|min..max||",
            "n1 = n:$[0-9] { return parseInt(n, 10); }",
          ].join(";\n"), options);

          expect(parser).to.failToParse("23");
          expect(parser).to.failToParse("23a");
          expect(parser).to.failToParse("23aa");
          expect(parser).to.failToParse("23a~");
          expect(parser).to.failToParse("23a~a");
          expect(parser).to.failToParse("23a~~");
          expect(parser).to.parse("23a~~a",   [2, 3, ["a", "a"]]);
          expect(parser).to.parse("23a~~~a",   [2, 3, ["a", "a"]]);
          expect(parser).to.failToParse("23a~~~~a");
          expect(parser).to.failToParse("23a~~a~~a");
        });

        it("with function boundaries", () => {
          const parser = peg.generate("start = 'a'|{ return 2; }..{ return 3; }, '~'|", options);

          expect(parser).to.failToParse("");
          expect(parser).to.failToParse("a");
          expect(parser).to.failToParse("aa");
          expect(parser).to.failToParse("a~");
          expect(parser).to.parse("a~a",   ["a", "a"]);
          expect(parser).to.failToParse("a~a~");
          expect(parser).to.parse("a~a~a", ["a", "a", "a"]);
          expect(parser).to.failToParse("a~a~a~");
          expect(parser).to.failToParse("a~a~a~a");
        });

        it("correctly pass external references to labels to delimiter when boundaries are functions", () => {
          const boundaries = [
            "{ return 2; }..",
            "..{ return 3; }",
            "{ return 2; }..{ return 3; }",
            "{ return 2; }",
          ];

          boundaries.forEach(boundary => {
            const parser = peg.generate(
              "start = sep:. items:'a'|" + boundary + ", d:. &{ return d === sep; }| { return items; }",
              options
            );

            expect(parser).to.parse("~a~a", ["a", "a"]);
            expect(parser).to.parse("-a-a", ["a", "a"]);
            expect(parser).to.failToParse("~a-a");
          });
        });
      });
    });

    describe("text", () => {
      describe("when the expression matches", () => {
        it("returns the matched text", () => {
          const parser = peg.generate("start = $('a' 'b' 'c')", options);

          expect(parser).to.parse("abc", "abc");
        });
      });

      describe("when the expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = $('a')", options);

          expect(parser).to.failToParse("b");
        });
      });
    });

    describe("positive simple predicate", () => {
      describe("when the expression matches", () => {
        it("returns |undefined|", () => {
          const parser = peg.generate("start = &'a' 'a'", options);

          expect(parser).to.parse("a", [undefined, "a"]);
        });

        it("resets parse position", () => {
          const parser = peg.generate("start = &'a' 'a'", options);

          expect(parser).to.parse("a");
        });
      });

      describe("when the expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = &'a'", options);

          expect(parser).to.failToParse("b");
        });

        it("discards any expectations recorded when matching the expression", () => {
          const parser = peg.generate("start = 'a' / &'b' / 'c'", options);

          expect(parser).to.failToParse("d", {
            expected: [
              { type: "literal", text: "a", ignoreCase: false },
              { type: "literal", text: "c", ignoreCase: false },
            ],
          });
        });
      });
    });

    describe("negative simple predicate", () => {
      describe("when the expression matches", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = !'a'", options);

          expect(parser).to.failToParse("a");
        });
      });

      describe("when the expression doesn't match", () => {
        it("returns |undefined|", () => {
          const parser = peg.generate("start = !'a' 'b'", options);

          expect(parser).to.parse("b", [undefined, "b"]);
        });

        it("resets parse position", () => {
          const parser = peg.generate("start = !'a' 'b'", options);

          expect(parser).to.parse("b");
        });

        it("discards any expectations recorded when matching the expression", () => {
          const parser = peg.generate("start = 'a' / !'b' / 'c'", options);

          expect(parser).to.failToParse("b", {
            expected: [
              { type: "literal", text: "a", ignoreCase: false },
              { type: "literal", text: "c", ignoreCase: false },
            ],
          });
        });
      });
    });

    describe("label", () => {
      describe("when the expression matches", () => {
        it("returns its match result", () => {
          const parser = peg.generate("start = a:'a'", options);

          expect(parser).to.parse("a", "a");
        });
      });

      describe("when the expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = a:'a'", options);

          expect(parser).to.failToParse("b");
        });
      });
    });

    describe("sequence", () => {
      describe("when all expressions match", () => {
        it("returns an array of their match results", () => {
          const parser = peg.generate("start = 'a' 'b' 'c'", options);

          expect(parser).to.parse("abc", ["a", "b", "c"]);
        });

        it("plucks a single value", () => {
          let parser = peg.generate("start = @'a'", options);
          expect(parser).to.parse("a", "a");

          parser = peg.generate("start = @'a' / @'b'", options);
          expect(parser).to.parse("a", "a");
          expect(parser).to.parse("b", "b");

          parser = peg.generate("start = 'a' @'b' 'c'", options);
          expect(parser).to.parse("abc", "b");

          parser = peg.generate("start = 'a' ( @'b' 'c' )", options);
          expect(parser).to.parse("abc", ["a", "b"]);

          parser = peg.generate("start = 'a' @( 'b' @'c' 'd' )", options);
          expect(parser).to.parse("abcd", "c");

          parser = peg.generate("start = 'a' ( @'b' 'c' ) @'d'", options);
          expect(parser).to.parse("abcd", "d");

          parser = peg.generate("start = 'a' @'b' 'c' / 'd' 'e' @'f'", options);
          expect(parser).to.parse("def", "f");

          parser = peg.generate("start = 'a' ( @'b' 'c' ) { return text(); }", options);
          expect(parser).to.parse("abc", "abc");

          parser = peg.generate("start = ( @'b' 'c' / 'd' )* { return text(); }", options);
          expect(parser).to.parse("bcdbc", "bcdbc");
        });

        it("plucks a multiple values", () => {
          let parser = peg.generate("start = 'a' @'b' @'c'", options);
          expect(parser).to.parse("abc", ["b", "c"]);

          parser = peg.generate("start = 'a' ( @'b' @'c' )", options);
          expect(parser).to.parse("abc", ["a", ["b", "c"]]);

          parser = peg.generate("start = 'a' @( 'b' @'c' @'d' )", options);
          expect(parser).to.parse("abcd", ["c", "d"]);

          parser = peg.generate("start = 'a' @( @'b' 'c' ) @'d' 'e'", options);
          expect(parser).to.parse("abcde", ["b", "d"]);

          parser = peg.generate("start = 'a' @'b' 'c' / @'d' 'e' @'f'", options);
          expect(parser).to.parse("def", ["d", "f"]);
        });

        it("prevents \"@\" on a semantic predicate", () => {
          expect(() => peg.generate("start1 = 'a' @&{ /* semantic_and */ } 'c'"), options).to.throw();
          expect(() => peg.generate("start2 = 'a' @!{ /* semantic_not */ } 'c'"), options).to.throw();
        });
      });

      describe("when any expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = 'a' 'b' 'c'", options);

          expect(parser).to.failToParse("dbc");
          expect(parser).to.failToParse("adc");
          expect(parser).to.failToParse("abd");
        });

        it("resets parse position", () => {
          const parser = peg.generate("start = 'a' 'b' / 'a'", options);

          expect(parser).to.parse("a", "a");
        });
      });
    });

    describe("action", () => {
      describe("when the expression matches", () => {
        it("returns the value returned by the code", () => {
          const parser = peg.generate("start = 'a' { return 42; }", options);

          expect(parser).to.parse("a", 42);
        });

        it("keeps the indentation inside a multi-line template literal", () => {
          const parser = peg.generate([
            "start = 'a' {",
            "  return `x",
            "  y",
            "z`;",
            "}",
          ].join("\n"), options);

          expect(parser).to.parse("a", "x\n  y\nz");
        });

        it("keeps the indentation after a line continuation in a string", () => {
          const parser = peg.generate([
            "start = 'a' {",
            "  return 'x\\",
            "  y';",
            "}",
          ].join("\n"), options);

          expect(parser).to.parse("a", "x  y");
        });

        describe("label variables", () => {
          describe("in the expression", () => {
            it("can access variable defined by labeled expression", () => {
              const parser = peg.generate("start = a:'a' { return a; }", options);

              expect(parser).to.parse("a", "a");
            });

            it("can access variables defined by labeled sequence elements", () => {
              const parser = peg.generate(
                "start = a:'a' b:'b' c:'c' { return [a, b, c]; }",
                options
              );

              expect(parser).to.parse("abc", ["a", "b", "c"]);
            });

            it("cannot access variables defined by subexpressions", () => {
              const testcases = [
                {
                  grammar: "start = (a:'a') { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')? { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')* { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')+ { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')| .. | { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')|0.. | { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')|1.. | { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')|2.. | { return a; }",
                  input: "aa",
                },
                {
                  grammar: "start = (a:'a')| ..1| { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')| ..3| { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = (a:'a')|2..3| { return a; }",
                  input: "aa",
                },
                {
                  grammar: "start = (a:'a')|3| { return a; }",
                  input: "aaa",
                },
                {
                  grammar: "start = $(a:'a') { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = &(a:'a') 'a' { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = !(a:'a') 'b' { return a; }",
                  input: "b",
                },
                {
                  grammar: "start = b:(a:'a') { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = ('a' b:'b' 'c') { return b; }",
                  input: "abc",
                },
                {
                  grammar: "start = (a:'a' { return a; }) { return a; }",
                  input: "a",
                },
                {
                  grammar: "start = ('a' / b:'b' / 'c') { return b; }",
                  input: "b",
                },
              ];

              testcases.forEach(testcase => {
                const parser = peg.generate(testcase.grammar, options);
                expect(parser).to.failToParse(testcase.input);
              });
            });
          });

          describe("in outer sequence", () => {
            it("can access variables defined by preceding labeled elements", () => {
              const parser = peg.generate(
                "start = a:'a' ('b' { return a; })",
                options
              );

              expect(parser).to.parse("ab", ["a", "a"]);
            });

            it("cannot access variable defined by labeled action element", () => {
              const parser = peg.generate(
                "start = 'a' b:('b' { return b; }) c:'c'",
                options
              );

              expect(parser).to.failToParse("abc");
            });

            it("cannot access variables defined by following labeled elements", () => {
              const parser = peg.generate(
                "start = ('a' { return b; }) b:'b'",
                options
              );

              expect(parser).to.failToParse("ab");
            });
          });
        });

        describe("initializer variables & functions", () => {
          it("can access variables defined in the initializer", () => {
            const parser = peg.generate([
              "{ var v = 42 }",
              "start = 'a' { return v; }",
            ].join("\n"), options);

            expect(parser).to.parse("a", 42);
          });

          it("can access functions defined in the initializer", () => {
            const parser = peg.generate([
              "{ function f() { return 42; } }",
              "start = 'a' { return f(); }",
            ].join("\n"), options);

            expect(parser).to.parse("a", 42);
          });
        });

        describe("available variables & functions", () => {
          it("|options| contains options", () => {
            const parser = peg.generate(
              "start = 'a' { return options; }",
              options
            );

            expect(parser).to.parse("a", { a: 42 }, { a: 42 });
          });

          it("|text| returns text matched by the expression", () => {
            const parser = peg.generate(
              "start = 'a' { return text(); }",
              options
            );

            expect(parser).to.parse("a", "a");
          });

          it("|location| returns location info of the expression", () => {
            const parser = peg.generate([
              "{ var result; }",
              "start = line (nl+ line)* { return result; }",
              "line = thing (' '+ thing)*",
              "thing = digit / mark",
              "digit = [0-9]",
              "mark = 'x' { result = location(); }",
              "nl = '\\r'? '\\n'",
            ].join("\n"), options);

            expect(parser).to.parse("1\n2\n\n3\n\n\n4 5 x", {
              source: undefined,
              start: { offset: 13, line: 7, column: 5 },
              end: { offset: 14, line: 7, column: 6 },
            });

            // Newline representations
            expect(parser).to.parse("1\nx", {     // Unix
              source: undefined,
              start: { offset: 2, line: 2, column: 1 },
              end: { offset: 3, line: 2, column: 2 },
            });
            expect(parser).to.parse("1\r\nx", {   // Windows
              source: undefined,
              start: { offset: 3, line: 2, column: 1 },
              end: { offset: 4, line: 2, column: 2 },
            });
          });

          describe("|expected|", () => {
            it("terminates parsing and throws an exception", () => {
              const parser = peg.generate(
                "start = 'a' { expected('a'); }",
                options
              );

              expect(parser).to.failToParse("a", {
                message: "Expected a but \"a\" found.",
                expected: [{ type: "other", description: "a" }],
                found: "a",
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 1, line: 1, column: 2 },
                },
              });
            });

            it("allows to set custom location info", () => {
              const parser = peg.generate([
                "start = 'a' {",
                "  expected('a', {",
                "    start: { offset: 1, line: 1, column: 2 },",
                "    end: { offset: 2, line: 1, column: 3 }",
                "  });",
                "}",
              ].join("\n"), options);

              expect(parser).to.failToParse("a", {
                message: "Expected a but \"a\" found.",
                expected: [{ type: "other", description: "a" }],
                found: "a",
                location: {
                  start: { offset: 1, line: 1, column: 2 },
                  end: { offset: 2, line: 1, column: 3 },
                },
              });
            });
          });

          describe("|error|", () => {
            it("terminates parsing and throws an exception", () => {
              const parser = peg.generate(
                "start = 'a' { error('a'); }",
                options
              );

              expect(parser).to.failToParse("a", {
                message: "a",
                found: null,
                expected: null,
                location: {
                  source: undefined,
                  start: { offset: 0, line: 1, column: 1 },
                  end: { offset: 1, line: 1, column: 2 },
                },
              });
            });

            it("allows to set custom location info", () => {
              const parser = peg.generate([
                "start = 'a' {",
                "  error('a', {",
                "    start: { offset: 1, line: 1, column: 2 },",
                "    end: { offset: 2, line: 1, column: 3 }",
                "  });",
                "}",
              ].join("\n"), options);

              expect(parser).to.failToParse("a", {
                message: "a",
                expected: null,
                found: null,
                location: {
                  start: { offset: 1, line: 1, column: 2 },
                  end: { offset: 2, line: 1, column: 3 },
                },
              });
            });
          });
        });
      });

      describe("when the expression doesn't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = 'a' { return 42; }", options);

          expect(parser).to.failToParse("b");
        });

        it("doesn't execute the code", () => {
          const parser = peg.generate(
            "start = 'a' { throw 'Boom!'; } / 'b'",
            options
          );

          expect(parser).to.parse("b");
        });
      });
    });

    describe("choice", () => {
      describe("when any expression matches", () => {
        it("returns its match result", () => {
          const parser = peg.generate("start = 'a' / 'b' / 'c'", options);

          expect(parser).to.parse("a", "a");
          expect(parser).to.parse("b", "b");
          expect(parser).to.parse("c", "c");
        });
      });

      describe("when all expressions don't match", () => {
        it("reports match failure", () => {
          const parser = peg.generate("start = 'a' / 'b' / 'c'", options);

          expect(parser).to.failToParse("d");
        });

        it("does not match characters between astral alternatives", () => {
          const parser = peg.generate("start = '\u{1F600}' / '\u{1F680}'", options);

          expect(parser).to.parse("\u{1F600}");
          expect(parser).to.parse("\u{1F680}");
          expect(parser).to.failToParse("\u{1F642}");
        });

        it("does not match characters between BMP and astral alternatives", () => {
          const parser = peg.generate("start = '\uD7FF' / '\u{10000}'", options);

          expect(parser).to.parse("\uD7FF");
          expect(parser).to.parse("\u{10000}");
          expect(parser).to.failToParse("\uE000");
        });

        it("keeps astral alternatives next to a BMP range", () => {
          const parser = peg.generate("start = '\u{1F600}' / [a-\uFFFF]", options);

          expect(parser).to.parse("\u{1F600}");
          expect(parser).to.parse("b");
        });
      });
    });

    describe("error reporting", () => {
      describe("behavior", () => {
        it("reports only the rightmost error", () => {
          const parser = peg.generate("start = 'a' 'b' / 'a' 'c' 'd'", options);

          expect(parser).to.failToParse("ace", {
            expected: [{ type: "literal", text: "d", ignoreCase: false }],
          });
        });
      });

      describe("expectations reporting", () => {
        it("reports expectations correctly with no alternative", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("ab", {
            expected: [{ type: "end" }],
          });
        });

        it("reports expectations correctly with one alternative", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("b", {
            expected: [{ type: "literal", text: "a", ignoreCase: false }],
          });
        });

        it("reports expectations correctly with multiple alternatives", () => {
          const parser = peg.generate("start = 'aa' / 'bb' / 'cc'", options);

          expect(parser).to.failToParse("dd", {
            expected: [
              { type: "literal", text: "aa", ignoreCase: false },
              { type: "literal", text: "bb", ignoreCase: false },
              { type: "literal", text: "cc", ignoreCase: false },
            ],
          });
        });
      });

      describe("found string reporting", () => {
        it("reports found string correctly at the end of input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("", { found: null });
        });

        it("reports found string correctly in the middle of input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("b", { found: "b" });
        });
      });

      describe("message building", () => {
        it("builds message correctly with no alternative", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("ab", {
            message: "Expected end of input but \"b\" found.",
          });
        });

        it("builds message correctly for unicode property escapes in classes", () => {
          [
            "[\\p{L}]u",
            "[^\\p{Lu}\\P{ASCII}]u",
            "[_\\-\\p{Script=Greek}]u",
            "[\\\\p{L}]", // Escaped backslash, not a property escape
          ].forEach(cls => {
            const parser = peg.generate(`start = ${cls}`, options);

            expect(parser).to.failToParse("", {
              message: `Expected ${cls} but end of input found.`,
            });
          });
        });

        it("builds message correctly for other escapes in classes", () => {
          [
            ["[\\u0041\\u{42}\\x43]", "[ABC]"],
            ["[\\u0041-\\u005A]u", "[A-Z]u"],
            ["[\\u{1F600}]u", "[\u{1F600}]u"],
            ["[\\u200B\\n\\0]", "[\\u{200B}\\n\\0]"],
            ["[\\u005Cp{L}]u", "[\\\\p{L}]u"], // Backslash, not a property escape
          ].forEach(([cls, printed]) => {
            const parser = peg.generate(`start = ${cls}`, options);

            expect(parser).to.failToParse("", {
              message: `Expected ${printed} but end of input found.`,
            });
          });
        });

        it("builds message correctly for runs of backslashes in classes", () => {
          // An odd run ends in an escape, an even run is only backslashes.
          [
            [String.raw`[\p{L}]`, String.raw`[\p{L}]u`],
            [String.raw`[\\p{L}]`, String.raw`[\\p{L}]`],
            [String.raw`[\\\p{L}]`, String.raw`[\\\p{L}]u`],
            [String.raw`[\\\\p{L}]`, String.raw`[\\\\p{L}]`],
            [String.raw`[\\\\\P{L}]`, String.raw`[\\\\\P{L}]u`],
            [String.raw`[!-\\\p{L}]`, String.raw`[!-\\\p{L}]u`],
            [String.raw`[\\u{41}]`, String.raw`[\\u{41}]`],
            [String.raw`[\\\u{41}]`, String.raw`[\\A]`],
            [String.raw`[\\\\u{41}]`, String.raw`[\\\\u{41}]`],
            [String.raw`[\\n]`, String.raw`[\\n]`],
            [String.raw`[\\\n]`, String.raw`[\\\n]`],
            [String.raw`[\\\\n]`, String.raw`[\\\\n]`],
            [String.raw`[\\\]]`, String.raw`[\\\]]`],
            [String.raw`[\\\\]`, String.raw`[\\\\]`],
            [String.raw`[\\\a]`, String.raw`[\\a]`],
          ].forEach(([cls, printed]) => {
            const printedU = printed.endsWith("u") ? printed : `${printed}u`;

            // The printed class is itself valid, and prints as itself.
            [
              [cls, printed],
              [printed, printed],
              [`${cls}u`, printedU],
              [printedU, printedU],
            ].forEach(([source, expected]) => {
              const parser = peg.generate(`start = ${source}`, options);

              expect(parser).to.failToParse("", {
                message: `Expected ${expected} but end of input found.`,
              });
            });
          });
        });

        it("builds message correctly with one alternative", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("b", {
            message: "Expected \"a\" but \"b\" found.",
          });
        });

        it("builds message correctly with multiple alternatives", () => {
          const parser = peg.generate("start = 'aa' / 'bb' / 'cc'", options);

          expect(parser).to.failToParse("dd", {
            message: "Expected \"aa\", \"bb\", or \"cc\" but \"d\" found.",
          });
        });

        it("builds message correctly at the end of input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("", {
            message: "Expected \"a\" but end of input found.",
          });
        });

        it("builds message correctly in the middle of input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("b", {
            message: "Expected \"a\" but \"b\" found.",
          });
        });

        it("builds message correctly with no expectations", () => {
          const parser = peg.generate("start = 'a' &{ return false; }", options);

          expect(parser).to.failToParse("a", {
            expected: [],
            message: "Unexpected \"a\".",
          });
          expect(parser).to.failToParse("ab", {
            expected: [],
            message: "Unexpected \"a\".",
          });

          const parser2 = peg.generate("start = !{ return true; }", options);

          expect(parser2).to.failToParse("", {
            expected: [],
            message: "Unexpected end of input.",
          });
        });

        it("removes duplicates from expectations", () => {
          const parser = peg.generate("start = 'a' / 'a'", options);

          expect(parser).to.failToParse("b", {
            message: "Expected \"a\" but \"b\" found.",
          });
        });

        it("sorts expectations", () => {
          const parser = peg.generate("start = 'cc' / 'bb' / 'aa'", options);

          expect(parser).to.failToParse("d", {
            message: "Expected \"aa\", \"bb\", or \"cc\" but \"d\" found.",
          });
        });

        it("escapes special characters in literals", () => {
          const parser = peg.generate(String.raw`start = 'a"\\\0\t\x01\x7F'`, options);

          expect(parser).to.failToParse("\"", {
            message: String.raw`Expected "a\"\\\0\t\x01\x7F" but "\"" found.`,
          });
        });

        it("escapes special characters in classes", () => {
          const parser = peg.generate(String.raw`start = [\]\\^\-a-z\t]`, options);

          expect(parser).to.failToParse("!", {
            message: String.raw`Expected [\]\\\^\-a-z\t] but "!" found.`,
          });
        });
      });

      describe("position reporting", () => {
        it("reports position correctly at the end of input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("", {
            location: {
              source: undefined,
              start: { offset: 0, line: 1, column: 1 },
              end: { offset: 0, line: 1, column: 1 },
            },
          });
        });

        it("reports position correctly in the middle of input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("b", {
            location: {
              source: undefined,
              start: { offset: 0, line: 1, column: 1 },
              end: { offset: 1, line: 1, column: 2 },
            },
          });
        });

        it("reports position correctly with trailing input", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("aa", {
            location: {
              source: undefined,
              start: { offset: 1, line: 1, column: 2 },
              end: { offset: 2, line: 1, column: 3 },
            },
          });
        });

        it("reports position correctly at an astral character", () => {
          const parser = peg.generate("start = 'a'", options);

          expect(parser).to.failToParse("\u{1F600}", {
            found: "\u{1F600}",
            location: {
              source: undefined,
              start: { offset: 0, line: 1, column: 1 },
              end: { offset: 2, line: 1, column: 3 },
            },
          });
          expect(parser).to.failToParse("a\u{1F600}", {
            found: "\u{1F600}",
            location: {
              source: undefined,
              start: { offset: 1, line: 1, column: 2 },
              end: { offset: 3, line: 1, column: 4 },
            },
          });
        });

        it("reports position correctly in complex cases", () => {
          const parser = peg.generate([
            "start = line (nl+ line)*",
            "line = digit (' '+ digit)*",
            "digit = [0-9]",
            "nl = '\\r'? '\\n'",
          ].join("\n"), options);

          expect(parser).to.failToParse("1\n2\n\n3\n\n\n4 5 x", {
            location: {
              source: undefined,
              start: { offset: 13, line: 7, column: 5 },
              end: { offset: 14, line: 7, column: 6 },
            },
          });

          // Newline representations
          expect(parser).to.failToParse("1\nx", {     // Old Mac
            location: {
              source: undefined,
              start: { offset: 2, line: 2, column: 1 },
              end: { offset: 3, line: 2, column: 2 },
            },
          });
          expect(parser).to.failToParse("1\r\nx", {   // Windows
            location: {
              source: undefined,
              start: { offset: 3, line: 2, column: 1 },
              end: { offset: 4, line: 2, column: 2 },
            },
          });
        });

        it("reports location source correctly", () => {
          const source = { source: "object" };
          const parser = peg.generate([
            "start = line (nl+ line)*",
            "line = digit (' '+ digit)*",
            "digit = [0-9]",
            "nl = '\\r'? '\\n'",
          ].join("\n"), options);

          expect(parser).to.failToParse("1\n2\n\n3\n\n\n4 5 x", {
            location: {
              source,
              start: { offset: 13, line: 7, column: 5 },
              end: { offset: 14, line: 7, column: 6 },
            },
          }, { grammarSource: source });
        });
      });
    });

    // Following examples are from Wikipedia, see
    // http://en.wikipedia.org/w/index.php?title=Parsing_expression_grammar&oldid=335106938.
    describe("complex examples", () => {
      it("handles arithmetics example correctly", () => {
        // Value   ← [0-9]+ / '(' Expr ')'
        // Product ← Value (('*' / '/') Value)*
        // Sum     ← Product (('+' / '-') Product)*
        // Expr    ← Sum
        const parser = peg.generate([
          "Expr = Sum",
          "Sum = head:Product tail:(('+' / '-') Product)* {",
          "        return tail.reduce(function(result, element) {",
          "          if (element[0] === '+') { return result + element[1]; }",
          "          if (element[0] === '-') { return result - element[1]; }",
          "        }, head);",
          "      }",
          "Product = head:Value tail:(('*' / '/') Value)* {",
          "            return tail.reduce(function(result, element) {",
          "              if (element[0] === '*') { return result * element[1]; }",
          "              if (element[0] === '/') { return result / element[1]; }",
          "            }, head);",
          "          }",
          "Value = digits:[0-9]+     { return parseInt(digits.join(''), 10); }",
          "      / '(' expr:Expr ')' { return expr; }",
        ].join("\n"), options);

        // The "value" rule
        expect(parser).to.parse("0",       0);
        expect(parser).to.parse("123",     123);
        expect(parser).to.parse("(42+43)", 42 + 43);

        // The "product" rule
        expect(parser).to.parse("42",          42);
        expect(parser).to.parse("42*43",       42 * 43);
        expect(parser).to.parse("42*43*44*45", 42 * 43 * 44 * 45);
        expect(parser).to.parse("42/43",       42 / 43);
        expect(parser).to.parse("42/43/44/45", 42 / 43 / 44 / 45);

        // The "sum" rule
        expect(parser).to.parse("42*43",                   42 * 43);
        expect(parser).to.parse("42*43+44*45",             (42 * 43) + (44 * 45));
        expect(parser).to.parse("42*43+44*45+46*47+48*49", (42 * 43) + (44 * 45) + (46 * 47) + (48 * 49));
        expect(parser).to.parse("42*43-44*45",             (42 * 43) - (44 * 45));
        expect(parser).to.parse("42*43-44*45-46*47-48*49", (42 * 43) - (44 * 45) - (46 * 47) - (48 * 49));

        // The "expr" rule
        expect(parser).to.parse("42+43", 42 + 43);

        // Complex test
        expect(parser).to.parse("(1+2)*(3+4)", (1 + 2) * (3 + 4));
      });

      it("handles non-context-free language correctly", () => {
        // The following parsing expression grammar describes the classic
        // non-context-free language { a^n b^n c^n : n >= 1 }:
        //
        // S ← &(A c) a+ B !(a/b/c)
        // A ← a A? b
        // B ← b B? c
        const parser = peg.generate([
          "S = &(A 'c') a:'a'+ B:B !('a' / 'b' / 'c') { return a.join('') + B; }",
          "A = a:'a' A:A? b:'b' { return [a, A, b].join(''); }",
          "B = b:'b' B:B? c:'c' { return [b, B, c].join(''); }",
        ].join("\n"), options);

        expect(parser).to.parse("abc",       "abc");
        expect(parser).to.parse("aaabbbccc", "aaabbbccc");
        expect(parser).to.failToParse("aabbbccc");
        expect(parser).to.failToParse("aaaabbbccc");
        expect(parser).to.failToParse("aaabbccc");
        expect(parser).to.failToParse("aaabbbbccc");
        expect(parser).to.failToParse("aaabbbcc");
        expect(parser).to.failToParse("aaabbbcccc");
      });

      it("handles nested comments example correctly", () => {
        // Begin ← "(*"
        // End ← "*)"
        // C ← Begin N* End
        // N ← C / (!Begin !End Z)
        // Z ← any single character
        const parser = peg.generate([
          "C = begin:Begin ns:N* end:End { return begin + ns.join('') + end; }",
          "N = C",
          "  / !Begin !End z:Z { return z; }",
          "Z = .",
          "Begin = '(*'",
          "End = '*)'",
        ].join("\n"), options);

        expect(parser).to.parse("(**)",     "(**)");
        expect(parser).to.parse("(*abc*)",  "(*abc*)");
        expect(parser).to.parse("(*(**)*)", "(*(**)*)");
        expect(parser).to.parse(
          "(*abc(*def*)ghi(*(*(*jkl*)*)*)mno*)",
          "(*abc(*def*)ghi(*(*(*jkl*)*)*)mno*)"
        );
      });
    });

    describe("run side-effects in non-matching", () => {
      it("positive semantic predicate", () => {
        let parser = peg.generate(`
        { let i = 0; }
        start = (neverMatched / .) { return i; };
        neverMatched = &{ i = 1; return true; } [];
        `, options);

        expect(parser).to.parse("b", 1);

        parser = peg.generate(`
        { let i = 0; }
        start = ("a" / neverMatched / .) { return i; };
        neverMatched = &{ i = 1; return true; } [];
        `, options);

        expect(parser).to.parse("b", 1);
      });

      it("negative semantic predicate", () => {
        let parser = peg.generate(`
        { let i = 0; }
        start = (neverMatched / .) { return i; };
        neverMatched = !{ i = 1; return false; } [];
        `, options);

        expect(parser).to.parse("b", 1);

        parser = peg.generate(`
        { let i = 0; }
        start = ("a" / neverMatched / .) { return i; };
        neverMatched = !{ i = 1; return false; } [];
        `, options);

        expect(parser).to.parse("b", 1);
      });

      it("action", () => {
        let parser = peg.generate(`
        { let i = 0; }
        start = (neverMatched / .) { return i; };
        neverMatched = (. { i = 1; }) [];
        `, options);

        expect(parser).to.parse("b", 1);

        parser = peg.generate(`
        { let i = 0; }
        start = ("a" / neverMatched / .) { return i; };
        neverMatched = (. { i = 1; }) [];
        `, options);

        expect(parser).to.parse("b", 1);
      });
    });
  });

  describe("syntax errors", () => {
    it("formats", () => {
      const source = { source: "stdin",  text: "===" };
      try {
        peg.generate(source.text, { grammarSource: source.source });
      } catch (er) {
        expect(er).to.be.an.instanceof(peg.parser.SyntaxError);
        expect(er.format([source])).to.equal(`\
Error: Expected "import", "{", code block, comment, end of line, identifier, or whitespace but "=" found.
 --> stdin:1:1
  |
1 | ===
  | ^`);
      }

      try {
        peg.generate("===", { grammarSource: "stdin" });
      } catch (er) {
        expect(er).to.be.an.instanceof(peg.parser.SyntaxError);
        expect(er.format([])).to.equal(`\
Error: Expected "import", "{", code block, comment, end of line, identifier, or whitespace but "=" found.
 at stdin:1:1`);
      }
    });

    it("counts a bare CR as a line break", () => {
      // "\n", "\r\n" and a bare "\r" (old Mac OS) each end one line.
      function formatError(grammar, text) {
        const parser = peg.generate(grammar);
        const source = { source: "input", text };
        let er = null;
        try {
          parser.parse(text, { grammarSource: "input" });
        } catch (e) {
          er = e;
        }
        expect(er).to.be.an.instanceof(parser.SyntaxError);
        return [er.location.start, er.format([source])];
      }

      let [start, text] = formatError('start = "a\\r" "b\\r" "x"', "a\rb\rc");
      expect(start).to.eql({ offset: 4, line: 3, column: 1 });
      expect(text).to.equal(`\
Error: Expected "x" but "c" found.
 --> input:3:1
  |
3 | c
  | ^`);

      [start, text] = formatError('start = "a\\r\\n" "b\\r" "x"', "a\r\nb\rc");
      expect(start).to.eql({ offset: 5, line: 3, column: 1 });
      expect(text).to.equal(`\
Error: Expected "x" but "c" found.
 --> input:3:1
  |
3 | c
  | ^`);

      [start] = formatError('start = "a\\r" "x"', "a\r");
      expect(start).to.eql({ offset: 2, line: 2, column: 1 });
    });

    it("reports grammar errors on the right line after a bare CR", () => {
      const source = { source: "stdin", text: 'start = "a"\rfoo = bar' };
      let er = null;
      try {
        peg.generate(source.text, { grammarSource: source.source });
      } catch (e) {
        er = e;
      }
      expect(er).to.be.an.instanceof(peg.GrammarError);
      expect(er.format([source])).to.equal(`\
error: Rule "bar" is not defined
 --> stdin:2:7
  |
2 | foo = bar
  |       ^^^`);
    });

    it("detects infinite loops before other errors", () => {
      try {
        peg.generate(`
          start = start
          dup = label:"foo" label:"bar"
        `);
      } catch (e) {
        expect(e).with.property("stage", "prepare");
        expect(e).with.property("problems").to.be.an("array");
        // Get second elements of errors (error messages)
        const messages = e.problems.filter(p => p[0] === "error").map(p => p[1]);

        // Check that only infloop errors are present
        expect(messages).to.deep.equal([
          "Possible infinite loop when parsing (left recursion: start -> start)",
        ]);
      }
    });

    it("reports multiple errors in each compilation stage", () => {
      try {
        peg.generate(`
          start = leftRecursion
          leftRecursion = duplicatedLabel:duplicatedRule duplicatedLabel:missingRule
          duplicatedRule = missingRule
          duplicatedRule = "nothing"
        `);
      } catch (e) {
        expect(e).with.property("stage", "check");
        expect(e).with.property("problems").to.be.an("array");

        // Check that each problem is an array with at least two members and the first is a severity
        e.problems.forEach(problem => {
          expect(problem).to.be.an("array").lengthOf.gte(2);
          expect(problem[0]).to.be.oneOf(["error", "warning", "info"]);
        });

        // Get second elements of errors (error messages)
        const messages = e.problems.filter(p => p[0] === "error").map(p => p[1]);

        // Check that all messages present in the list
        expect(messages).to.include.members([
          "Rule \"missingRule\" is not defined",
          "Rule \"duplicatedRule\" is already defined",
          "Label \"duplicatedLabel\" is already defined",
        ]);
      }
    });
  });
});
