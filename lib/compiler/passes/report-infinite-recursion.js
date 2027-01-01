"use strict";

const asts = require("../asts");
const visitor = require("../visitor");

// Reports left recursion in the grammar, which prevents infinite recursion in
// the generated parser.
//
// Both direct and indirect recursion is detected. The pass also correctly
// reports cases like this:
//
//   start = "a"? start
//
// In general, if a rule reference can be reached without consuming any input,
// it can lead to left recursion.
function reportInfiniteRecursion(ast, _options, session) {
  // Active path in traversal order for left recursion diagnostics.
  const activeRules = new Set();
  // Array with rule_refs for diagnostic
  const backtraceRefs = [];
  const seen = new Set();
  const consumes = asts.alwaysConsumesOnSuccess(ast);

  const check = visitor.build({
    rule(node) {
      if ((session.errors > 0) || seen.has(node.name)) {
        return;
      }
      seen.add(node.name);

      activeRules.add(node.name);
      check(node.expression);
      activeRules.delete(node.name);
    },

    sequence(node) {
      if (session.errors > 0) {
        return;
      }
      node.elements.every(element => {
        check(element);
        if (session.errors > 0) {
          return false;
        }
        return !consumes(element);
      });
    },

    repeated(node) {
      if (session.errors > 0) {
        return;
      }
      check(node.expression);
      if (session.errors > 0) {
        return;
      }

      // If an expression does not consume input then recursion
      // over delimiter is possible
      if (
        node.delimiter
        && !consumes(node.expression)
      ) {
        check(node.delimiter);
      }
    },

    rule_ref(node) {
      if (session.errors > 0) {
        return;
      }

      backtraceRefs.push(node);

      const rule = ast.ruleMap.get(node.name);

      if (activeRules.has(node.name)) {
        session.error(
          "Possible infinite loop when parsing (left recursion: "
            + [...activeRules, node.name].join(" -> ")
            + ")",
          rule.nameLocation,
          backtraceRefs.map((ref, i, a) => ({
            message: i + 1 !== a.length
              ? `Step ${i + 1}: call of the rule "${ref.name}" without input consumption`
              : `Step ${i + 1}: calls itself without input consumption - left recursion`,
            location: ref.location,
          }))
        );

        // Because we enter into recursion we should break it
        return;
      }

      // Because we run all checks in one stage, some rules could be missing - this check
      // executed in parallel
      if (rule) {
        check(rule);
      }
      backtraceRefs.pop();
    },
  });

  check(ast);
}

module.exports = reportInfiniteRecursion;
