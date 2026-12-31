// @ts-check
"use strict";

const asts = require("../asts");
const visitor = require("../visitor");

/** @type {PEG.PassFunction} */
function reportInfiniteRepetition(ast, _options, session) {
  const consumes = asts.alwaysConsumesOnSuccess(ast);

  // Check nested repetitions even when a preceding expression guarantees
  // consumption and the consumption checker can skip the rest of a sequence.
  /** @param {PEG.ast.Suffixed} node */
  function checkRepetition(node) {
    // eslint-disable-next-line no-use-before-define -- Recursive visitor.
    check(node.expression);
    if (!consumes(node.expression)) {
      session.error(
        "Possible infinite loop when parsing (repetition used with an expression that may not consume any input)",
        node.location
      );
    }
  }

  const check = visitor.build({
    zero_or_more: checkRepetition,
    one_or_more: checkRepetition,

    /** @param {PEG.ast.Repeated} node */
    repeated(node) {
      // Delimiters are visited first to retain diagnostic order.
      if (node.delimiter) {
        check(node.delimiter);
      }
      check(node.expression);

      if (consumes(node.expression)
          || (node.delimiter && consumes(node.delimiter))) {
        return;
      }

      if (node.max.value === null) {
        session.error(
          "Possible infinite loop when parsing (unbounded range repetition used with an expression that may not consume any input)",
          node.location
        );
      } else {
        const min = node.min || node.max;
        session.warning(
          min.type === "constant" && node.max.type === "constant"
            ? `An expression may not consume any input and may always match ${node.max.value} times`
            : "An expression may not consume any input and may always match with a maximum repetition count",
          node.location
        );
      }
    },
  });

  check(ast);
}

module.exports = reportInfiniteRepetition;
