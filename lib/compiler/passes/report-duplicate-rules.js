"use strict";

const visitor = require("../visitor");

// Checks that each rule is defined only once.
function reportDuplicateRules(ast, _options, session) {
  const check = visitor.build({
    rule(node) {
      const original = ast.ruleMap.get(node.name);
      if (original !== node) {
        session.error(
          `Rule "${node.name}" is already defined`,
          node.nameLocation,
          [{
            message: "Original rule location",
            location: original.nameLocation,
          }]
        );
      }
    },
  });

  check(ast);
}

module.exports = reportDuplicateRules;
