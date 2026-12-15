"use strict";

const visitor = require("../visitor");

// Checks that a label used as a repetition boundary (for example `n` in
// `"a"|n|` or `"a"|n..m|`) is defined and in scope at that point.
//
// A boundary label is resolved to the stack slot of the matching label by the
// bytecode generator. When no such label is in scope the reference silently
// resolved to a count of zero instead of being reported, so an expression like
// `"a"|n|` (with no `n` label) compiled to a parser that matched zero
// repetitions. This pass rejects such grammars with a proper error.
function reportUndefinedLabels(ast, _options, session) {
  function cloneEnv(env) {
    const clone = {};

    Object.keys(env).forEach(name => {
      clone[name] = env[name];
    });

    return clone;
  }

  function checkExpressionWithClonedEnv(node, env) {
    // eslint-disable-next-line no-use-before-define -- Mutual recursion
    check(node.expression, cloneEnv(env));
  }

  function checkBoundary(boundary, env) {
    if (
      boundary
      && boundary.type === "variable"
      && !Object.prototype.hasOwnProperty.call(env, boundary.value)
    ) {
      session.error(
        `Label "${boundary.value}" is not defined`,
        boundary.location
      );
    }
  }

  const check = visitor.build({
    rule(node) {
      check(node.expression, {});
    },

    choice(node, env) {
      node.alternatives.forEach(alternative => {
        check(alternative, cloneEnv(env));
      });
    },

    action: checkExpressionWithClonedEnv,

    labeled(node, env) {
      check(node.expression, env);

      if (node.label) {
        env[node.label] = node.labelLocation;
      }
    },

    text: checkExpressionWithClonedEnv,
    simple_and: checkExpressionWithClonedEnv,
    simple_not: checkExpressionWithClonedEnv,
    optional: checkExpressionWithClonedEnv,
    zero_or_more: checkExpressionWithClonedEnv,
    one_or_more: checkExpressionWithClonedEnv,
    repeated(node, env) {
      // Boundaries are evaluated in the scope surrounding the repetition, so
      // they are checked before descending into the (freshly scoped) body.
      checkBoundary(node.min, env);
      checkBoundary(node.max, env);

      if (node.delimiter) {
        check(node.delimiter, cloneEnv(env));
      }

      check(node.expression, cloneEnv(env));
    },
    group: checkExpressionWithClonedEnv,
  });

  check(ast);
}

module.exports = reportUndefinedLabels;
