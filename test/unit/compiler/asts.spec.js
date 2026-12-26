"use strict";

const chai = require("chai");
const asts = require("../../../lib/compiler/asts");
const parser = require("../../../lib/parser");

const { expect } = chai;

describe("compiler AST utilities", () => {
  it("counts a consuming delimiter in a repeated expression", () => {
    const ast = parser.parse("start = ''|2..3, 'a'|");
    const repeated = ast.rules[0].expression;

    expect(asts.alwaysConsumesOnSuccess(ast, repeated)).to.equal(true);
  });

  it("combines array initializers", () => {
    const combined = asts.combine([
      { topLevelInitializer: ["first"], initializer: ["one"], rules: [] },
      { topLevelInitializer: "second", initializer: "two", rules: [] },
    ]);

    expect(combined.topLevelInitializer).to.deep.equal(["first", "second"]);
    expect(combined.initializer).to.deep.equal(["one", "two"]);
  });
});
