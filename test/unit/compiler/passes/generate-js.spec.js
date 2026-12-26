// @ts-check
"use strict";

const chai = require("chai");
const peg = require("../../../../lib/peg");
const pass = require("../../../../lib/compiler/passes/generate-js");

const { expect } = chai;
/**
 * @typedef {import("../../../../lib/peg")} PEG
 */

describe("compiler pass |generateJS|", () => {
  describe("coverage", () => {
  /** @type {PEG.ast.Grammar} */
    const ast = {
      type: "grammar",
      imports: [],
      rules: [],
      location: {
        source: "",
        start: { line:1, column:1, offset:0 },
        end: { line:1, column:1, offset:0 },
      },
    };
    const options
      = /** @type {PEG.SourceBuildOptions<PEG.SourceOutputs>} */({});

    it("throws unless various grammar fields are set", () => {
      expect(
        () => pass(ast, options)
      ).to.throw(Error, "generateJS: generate bytecode was not called.");
      ast.literals = [];
      expect(
        () => pass({ ...ast, literals:[] }, options)
      ).to.throw(Error, "generateJS: generate bytecode was not called.");
      ast.locations = [];
      expect(
        () => pass({ ...ast, literals:[] }, options)
      ).to.throw(Error, "generateJS: generate bytecode was not called.");
      ast.classes = [];
      expect(
        () => pass({ ...ast, literals:[] }, options)
      ).to.throw(Error, "generateJS: generate bytecode was not called.");
      ast.expectations = [];
      expect(
        () => pass({ ...ast, literals:[] }, options)
      ).to.throw(Error, "generateJS: generate bytecode was not called.");
      ast.functions = [];
      expect(
        () => pass({ ...ast, literals:[] }, options)
      ).to.throw(Error, "generateJS: generate bytecode was not called.");
      ast.importedNames = [];
      expect(
        () => pass(ast, options)
      ).to.throw(Error, "generateJS: options.allowedStartRules was not set.");
      options.allowedStartRules = ["start"];
      expect(
        () => pass(ast, options)
      ).to.not.throw();
    });
  });

  it("re-indents actions with one-line template literals", () => {
    const source = peg.generate([
      "start = 'a' {",
      "  const x = `x`;",
      "  return x;",
      "}",
    ].join("\n"), { output: "source" });

    expect(source).to.include("{\n    const x = `x`;\n    return x;\n  }");
  });
});
