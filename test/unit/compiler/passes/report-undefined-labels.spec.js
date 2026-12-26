"use strict";

const chai = require("chai");
const helpers = require("./helpers");
const pass = require("../../../../lib/compiler/passes/report-undefined-labels");

chai.use(helpers);

const expect = chai.expect;

describe("compiler pass |reportUndefinedLabels|", () => {
  describe("in a repetition boundary", () => {
    it("reports an undefined label used as a count", () => {
      expect(pass).to.reportError("start = 'a'|n|", {
        message: "Label \"n\" is not defined",
        location: {
          source: undefined,
          start: { offset: 12, line: 1, column: 13 },
          end: { offset: 13, line: 1, column: 14 },
        },
      });
    });

    it("reports an undefined label used as a minimum", () => {
      expect(pass).to.reportError("start = 'a'|n..3|");
    });

    it("reports an undefined label used as a maximum", () => {
      expect(pass).to.reportError("start = 'a'|1..m|");
    });

    it("reports an undefined label used with a delimiter", () => {
      expect(pass).to.reportError("start = 'a'|n.., ','|");
    });

    it("reports a label that is only defined after the repetition", () => {
      expect(pass).to.reportError("start = 'a'|n| n:'1'");
    });

    it("reports a label defined in a sibling subexpression", () => {
      expect(pass).to.reportError("start = (n:'1') 'a'|n|");
      expect(pass).to.reportError("start = (n:'1' / m:'2') 'a'|n|");
    });

    it("reports a label defined in another rule", () => {
      expect(pass).to.reportError("start = 'a'|n|\nother = n:'1'");
    });
  });

  describe("accepts a boundary label that is in scope", () => {
    it("defined by a preceding element of the same sequence", () => {
      expect(pass).to.not.reportError("start = n:'1' 'a'|n|");
      expect(pass).to.not.reportError("start = lo:'1' hi:'2' 'a'|lo..hi|");
      expect(pass).to.not.reportError("start = n:'1' 'a'|n, ','|");
    });

    it("visible inside a nested subexpression", () => {
      expect(pass).to.not.reportError("start = n:'1' ('a'|n|)");
      expect(pass).to.not.reportError("start = n:'1' ('a'|n|)?");
    });
  });

  describe("ignores non-variable boundaries", () => {
    it("accepts constant boundaries", () => {
      expect(pass).to.not.reportError("start = 'a'|2..4|");
      expect(pass).to.not.reportError("start = 'a'|3|");
    });

    it("accepts code-block boundaries", () => {
      expect(pass).to.not.reportError("start = 'a'|{ return 2; }|");
      expect(pass).to.not.reportError("start = 'a'|1..{ return 2; }|");
    });
  });
});
