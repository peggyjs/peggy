"use strict";

const visitor = require("../visitor");

//
// Compiler pass to ensure the following are enforced:
//
//   - plucking can not be done with an action block
//
function reportIncorrectPlucking(ast, _options, session) {
  const check = visitor.build({
    action(node) {
      // Only the plucks of the sequence the action block is attached to
      // conflict with it.  Plucks nested deeper, for example in parentheses,
      // belong to their own sequence.
      if (node.expression.type === "sequence") {
        node.expression.elements.forEach(element => {
          if (element.type === "labeled" && element.pick) {
            session.error(
              "\"@\" cannot be used with an action block",
              element.labelLocation,
              [{
                message: "Action block location",
                location: node.codeLocation,
              }]
            );
          }
        });
      }

      check(node.expression);
    },
  });

  check(ast);
}

module.exports = reportIncorrectPlucking;
