/* eslint-disable @stylistic/list-style */
"use strict";

const chai = require("chai");
const { SourceNode } = require("source-map");
const peg = require("../../lib/peg");
const op = require("../../lib/compiler/opcodes");

const expect = chai.expect;

describe("plugin API", () => {
  describe("use", () => {
    const grammar = "start = 'a'";

    it("is called for each plugin", () => {
      const pluginsUsed = [false, false, false];
      const plugins = [
        { use() { pluginsUsed[0] = true; } },
        { use() { pluginsUsed[1] = true; } },
        { use() { pluginsUsed[2] = true; } },
      ];

      peg.generate(grammar, { plugins });

      expect(pluginsUsed).to.deep.equal([true, true, true]);
    });

    it("receives configuration", () => {
      const plugin = {
        use(config) {
          expect(config).to.be.an("object");

          expect(config.parser).to.be.an("object");
          expect(config.parser.parse("start = 'a'")).to.be.an("object");

          expect(config.passes).to.be.an("object");

          expect(config.passes.check).to.be.an("array");
          config.passes.check.forEach(pass => {
            expect(pass).to.be.a("function");
          });

          expect(config.passes.transform).to.be.an("array");
          config.passes.transform.forEach(pass => {
            expect(pass).to.be.a("function");
          });

          expect(config.passes.generate).to.be.an("array");
          config.passes.generate.forEach(pass => {
            expect(pass).to.be.a("function");
          });

          expect(config.reservedWords).to.be.an("array");
          config.reservedWords.forEach(word => {
            expect(word).to.be.a("string");
          });
        },
      };

      peg.generate(grammar, { plugins: [plugin] });
    });

    it("receives options", () => {
      const plugin = {
        use(_config, options) {
          // eslint-disable-next-line no-use-before-define -- Mutual recursion
          expect(options).to.equal(generateOptions);
        },
      };
      const generateOptions = { plugins: [plugin], foo: 42 };

      peg.generate(grammar, generateOptions);
    });

    it("keeps the rule map current across passes", () => {
      const plugin = {
        use(config) {
          config.passes.prepare.push(ast => {
            expect(ast.ruleMap.get("remote")).to.equal(ast.rules[3]);
          });
          config.passes.transform.unshift(ast => {
            const target = ast.ruleMap.get("target");
            target.name = "renamed";
            ast.rules[0].expression.name = target.name;
          }, ast => {
            expect(ast.ruleMap.has("target")).to.equal(false);
            expect(ast.ruleMap.get("renamed")).to.equal(ast.rules[1]);
          });
        },
      };

      const ast = peg.generate([
        "import remote from './remote.js'",
        "start = target",
        "target = remote 'a'",
        "unused = 'b'",
      ].join("\n"), { plugins: [plugin], output: "ast", format: "es" });
      expect(ast.ruleMap.has("unused")).to.equal(false);
      expect(ast.ruleMap.size).to.equal(ast.rules.length);
      for (const rule of ast.rules) {
        expect(ast.ruleMap.get(rule.name)).to.equal(rule);
      }
    });

    it("skips the rebuild for passes that preserve the rule map", () => {
      let rebuilds = 0;
      function edit(ast) {
        const map = ast.ruleMap;
        map.clear = () => {
          rebuilds++;
          Map.prototype.clear.call(map);
        };
        const [rule] = peg.parser.parse("added = 'a'").rules;
        ast.addRule(rule);
        ast.renameRule("added", "target");
      }
      edit.preservesRuleMap = true;
      const plugin = {
        use(config) {
          config.passes.prepare.unshift(edit);
        },
      };

      const parser = peg.generate("start = target", { plugins: [plugin] });
      expect(parser.parse("a")).to.equal("a");
      expect(rebuilds).to.equal(0);
    });

    it("can replace parser", () => {
      const plugin = {
        use(config) {
          const parser = peg.generate([
            "start = .* {",
            "  return {",
            "    type: 'grammar',",
            "    imports: [],",
            "    initializer: {",
            "      type: 'initializer',",
            "      code: ['/* included for cover ast2SourceNode in the generate-js pass */'],",
            "    },",
            "    rules: [",
            "      {",
            "        type: 'rule',",
            "        name: 'start',",
            "        expression: { type: 'literal',  value: text(), ignoreCase: false }",
            "      }",
            "    ]",
            "  };",
            "}",
          ].join("\n"));

          config.parser = parser;
        },
      };
      const parser = peg.generate("a", { plugins: [plugin] });

      expect(parser.parse("a")).to.equal("a");
    });

    it("can change compiler passes", () => {
      const plugin = {
        use(config) {
          function pass(ast) {
            ast.code = new SourceNode(
              1, 0, "plugin", "({ parse: function() { return 42; } })"
            );
          }

          config.passes.generate = [pass];
        },
      };
      const parser = peg.generate(grammar, { plugins: [plugin] });

      expect(parser.parse("a")).to.equal(42);
    });

    it("can change list of reserved words", () => {
      const plugin = {
        use(config) {
          config.reservedWords = [];
        },
      };

      expect(() => {
        peg.generate(
          "start = " + peg.RESERVED_WORDS[0] + ":'a'",
          { plugins: [plugin], output: "source" }
        );
      }).to.not.throw();
    });

    it("can change options", () => {
      const grammar = [
        "a = 'x'",
        "b = 'x'",
        "c = 'x'",
      ].join("\n");
      const plugin = {
        use(_config, options) {
          options.allowedStartRules = ["b", "c"];
        },
      };
      const parser = peg.generate(grammar, {
        allowedStartRules: ["a"],
        plugins: [plugin],
      });

      expect(() => { parser.parse("x", { startRule: "a" }); }).to.throw();
      expect(parser.parse("x", { startRule: "b" })).to.equal("x");
      expect(parser.parse("x", { startRule: "c" })).to.equal("x");
    });

    it("can use star for start rules", () => {
      const grammar = [
        "a = 'x'",
        "b = 'x'",
        "c = 'x'",
      ].join("\n");
      const parser = peg.generate(grammar, {
        allowedStartRules: ["*"],
      });
      expect(parser.parse("x", { startRule: "a" })).to.equal("x");
      expect(parser.parse("x", { startRule: "b" })).to.equal("x");
      expect(parser.parse("x", { startRule: "c" })).to.equal("x");
    });

    it("keeps cache keys distinct when a plugin omits rule indexes", () => {
      const plugin = {
        use(config) {
          config.passes.generate.splice(1, 0, ast => {
            ast.rules = ast.rules.map(rule => {
              const copy = { ...rule };
              delete copy.index;
              return copy;
            });
          });
        },
      };
      const parser = peg.generate("start = a / b\na = 'aa'\nb = 'bb'", {
        cache: true,
        plugins: [plugin],
      });

      // A cached failure for a at offset zero must not prevent b from matching.
      expect(parser.parse("bb")).to.equal("bb");
    });

    it("can munge the bytecode", () => {
      // This test demonstrates that plugins can munge the bytecode, but
      // is also here to ensure full coverage in generate-js.js.
      // With the current bytecode generator, compileInputChunkCondition
      // always ensures that skipAccept will be set on any ACCEPT_N with
      // a length greater than one. This means that the line that would
      // normally handle that gets no coverage.
      //
      // We fix that here by inserting an effective no-op (PUSH_CUR_POS, POP)
      // which will prevent compileInputChunkCondition from recognizing the
      // MATCH_STRING_IC .. ACCEPT_N pattern.
      const plugin = {
        use(config) {
          function munge(ast) {
            expect(ast.rules.length).to.equal(2);
            let bc = ast.rules[0].bytecode;
            expect(bc[0]).to.equal(op.MATCH_STRING_IC);
            bc.splice(4, 0, op.PUSH_CURR_POS, op.POP);
            bc[2] += 2;
            bc = ast.rules[1].bytecode;
            expect(bc[0]).to.equal(op.MATCH_STRING);
            expect(bc[4]).to.equal(op.ACCEPT_STRING);
            bc[4] = op.ACCEPT_N;
            bc[5] = 1;
          }

          config.passes.generate.splice(1, 0, munge);
        },
      };
      const parser = peg.generate("one = 'abc'i; two = 'a'", {
        plugins: [plugin],
        output: "source",
        allowedStartRules: ["*"],
      });
      // Lint complained about a long regex, so split and join.
      const matcher = new RegExp([
        /if \(input\.substr\(peg\$currPos, 3\)/,
        /.toLowerCase\(\) === peg\$c0\) \{/,
        /\s*s0 = peg\$currPos;/, // Inserted by the munged bytecode
        /\s*s0 = input\.substr/,
      ].map(r => r.source).join(""));
      expect(parser.search(matcher)).to.be.greaterThan(0);
    });
  });
});
