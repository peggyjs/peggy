"use strict";

const chai = require("chai");
const asts = require("../../../lib/compiler/asts");
const parser = require("../../../lib/parser");

const { expect } = chai;

describe("compiler AST utilities", () => {
  it("indexes parsed rules in order and keeps the full grammar location", () => {
    const source = "  a = 'a'\nb = 'b'\na = 'c'  ";
    const ast = parser.parse(source);
    expect(ast.location.start.offset).to.equal(0);
    expect(ast.location.end.offset).to.equal(source.length);
    expect(ast.rules.map(rule => rule.name)).to.eql(["a", "b", "a"]);
    expect(ast.ruleMap.get("a")).to.equal(ast.rules[0]);
    expect(ast.ruleMap.get("b")).to.equal(ast.rules[1]);
  });

  it("promotes a remaining definition when filtering duplicate rules", () => {
    const ast = parser.parse("a = 'a'\na = 'b'\nb = 'c'");
    const [first, second] = ast.rules;
    asts.filterRules(ast, rule => rule !== first);
    expect(ast.ruleMap.get("a")).to.equal(second);
    expect(ast.ruleMap.size).to.equal(2);
  });

  it("indexes the first definition across grammar sources", () => {
    const first = parser.parse("a = 'a'");
    const map = first.ruleMap;
    const second = parser.parse("a = 'b'\nb = 'c'");
    const ast = asts.combine([first, second]);

    expect(ast.ruleMap).to.equal(map);
    expect(map.size).to.equal(2);
    expect(map.get("a")).to.equal(ast.rules[0]);
    expect(map.get("b")).to.equal(ast.rules[2]);
    expect(JSON.parse(JSON.stringify(ast))).not.to.have.property("ruleMap");
  });

  it("updates the same map when editing definitions", () => {
    const ast = parser.parse("a = 'a'");
    const map = ast.ruleMap;
    const [rule] = parser.parse("b = 'b'").rules;

    ast.addRule(rule);
    expect(map.get("b")).to.equal(rule);
    expect(ast.renameRule("b", "c")).to.equal(true);
    expect(rule.name).to.equal("c");
    expect(map.has("b")).to.equal(false);
    expect(map.get("c")).to.equal(rule);
    expect(ast.removeRule("c")).to.equal(true);
    expect(map.has("c")).to.equal(false);
    expect(ast.removeRule("c")).to.equal(false);
    expect(ast.renameRule("c", "d")).to.equal(false);
    expect(ast.rules).to.have.lengthOf(1);
    expect(ast.ruleMap).to.equal(map);
    for (const key of ["addRule", "renameRule", "removeRule", "ruleMap"]) {
      expect(Object.keys(ast)).not.to.include(key);
    }
  });

  it("keeps the first definition when names collide", () => {
    const ast = parser.parse("a = 'a'\nb = 'b'\nb = 'c'");
    const [first, second, third] = ast.rules;
    ast.renameRule("b", "a");
    expect(ast.ruleMap.get("a")).to.equal(first);
    expect(ast.ruleMap.get("b")).to.equal(third);
    ast.removeRule("a");
    expect(ast.ruleMap.get("a")).to.equal(second);
  });

  it("counts a consuming delimiter in a repeated expression", () => {
    const ast = parser.parse("start = ''|2..3, 'a'|");
    const repeated = ast.rules[0].expression;

    expect(asts.alwaysConsumesOnSuccess(ast)(repeated)).to.equal(true);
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
