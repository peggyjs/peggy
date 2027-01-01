"use strict";

const visitor = require("./visitor");

/**
 * Combine two things, each of which might be an array, into a single value,
 * in the order [...a, ...b].
 *
 * @template T
 * @param {T | T[]} a
 * @param {T | T[]} b
 * @returns {T | T[]}
 */
function combinePossibleArrays(a, b) {
  // First might be an array, second will not.  Either might be null.
  if (!(a && b)) {
    return a || b;
  }
  const aa = Array.isArray(a) ? a : [a];
  aa.push(b);
  return aa;
}

function indexRules(ast) {
  ast.ruleMap.clear();
  for (const rule of ast.rules) {
    // Keep the first definition for duplicate rule diagnostics.
    if (!ast.ruleMap.has(rule.name)) {
      ast.ruleMap.set(rule.name, rule);
    }
  }
}

function addRule(rule) {
  this.rules.push(rule);
  if (!this.ruleMap.has(rule.name)) {
    this.ruleMap.set(rule.name, rule);
  }
}

function removeRule(name) {
  const rule = this.ruleMap.get(name);
  if (!rule) {
    return false;
  }
  this.rules.splice(this.rules.indexOf(rule), 1);
  this.ruleMap.delete(name);
  // A duplicate definition may now be the first one.
  if (this.rules.length !== this.ruleMap.size) {
    indexRules(this);
  }
  return true;
}

function renameRule(oldName, newName) {
  const rule = this.ruleMap.get(oldName);
  if (!rule) {
    return false;
  }
  rule.name = newName;
  this.ruleMap.delete(oldName);
  this.ruleMap.set(newName, rule);
  if (this.rules.length !== this.ruleMap.size) {
    indexRules(this);
  }
  return true;
}

// AST utilities.
const asts = {
  /** Attach the rule API without changing the serialized grammar. */
  initRuleMap(ast) {
    if (!ast.ruleMap) {
      Object.defineProperty(ast, "ruleMap", { value: new Map() });
    }
    if (!ast.addRule) {
      Object.defineProperties(ast, {
        addRule: { value: addRule },
        removeRule: { value: removeRule },
        renameRule: { value: renameRule },
      });
    }
    return ast;
  },

  /** Custom parsers and plugins may supply an unindexed or edited grammar. */
  refreshRuleMap(ast) {
    asts.initRuleMap(ast);
    indexRules(ast);
    return ast;
  },

  /** Remove rules in one pass instead of splicing the array for each rule. */
  filterRules(ast, keep) {
    ast.rules = ast.rules.filter(rule => {
      if (keep(rule)) {
        return true;
      }
      ast.ruleMap.delete(rule.name);
      return false;
    });
    if (ast.rules.length !== ast.ruleMap.size) {
      indexRules(ast);
    }
  },

  /**
   * Reuse consumption results while checking an unchanged grammar.
   * @param {PEG.ast.Grammar} ast
   */
  alwaysConsumesOnSuccess(ast) {
    const results = new Map();

    function consumesTrue()  { return true;  }
    function consumesFalse() { return false; }

    /**
     * Memoize consumption information per node.
     *
     * @param {PEG.ast.AllNodes} node
     * @returns {boolean | undefined}
     */
    function consumes(node) {
      if (!results.has(node)) {
        // Break cycles while left recursion is still being checked.
        results.set(node, undefined);
        // eslint-disable-next-line no-use-before-define -- Recursive visitor.
        results.set(node, visit(node));
      }
      return results.get(node);
    }

    const visit = visitor.build({
      choice(node) {
        return node.alternatives.every(consumes);
      },

      sequence(node) {
        return node.elements.some(consumes);
      },

      simple_and: consumesFalse,
      simple_not: consumesFalse,
      optional: consumesFalse,
      zero_or_more: consumesFalse,
      one_or_more(node) {
        return consumes(node.expression);
      },
      repeated(node) {
        // If minimum is `null` it is equals to maximum (parsed from `|exact|` syntax)
        const min = node.min ? node.min : node.max;

        // If the low boundary is variable then it can be zero.
        // Expression, repeated zero times, does not consume any input
        // but always matched - so it does not always consumes on success
        if (min.type !== "constant" || min.value === 0) {
          return false;
        }
        if (consumes(node.expression)) {
          return true;
        }
        // |node.delimiter| used only when |node.expression| match at least two times
        // The first `if` filtered out all non-constant minimums, so at this point
        // |min.value| is always a constant
        if (min.value > 1 && node.delimiter && consumes(node.delimiter)) {
          return true;
        }

        return false;
      },
      semantic_and: consumesFalse,
      semantic_not: consumesFalse,

      rule_ref(node) {
        const rule = ast.ruleMap.get(node.name);

        // Because we run all checks in one stage, some rules could be missing.
        // Checking for missing rules could be executed in parallel to this check
        return rule ? consumes(rule) : undefined;
      },

      // No way to know for external rules.
      library_ref: consumesFalse,

      literal(node) {
        return node.value !== "";
      },

      class: consumesTrue,
      any: consumesTrue,
    });

    return consumes;
  },

  combine(grammars) {
    return grammars.reduce((combined, ast) => {
      combined.imports = combined.imports.concat(ast.imports);
      combined.topLevelInitializer = combinePossibleArrays(
        combined.topLevelInitializer,
        ast.topLevelInitializer
      );
      combined.initializer = combinePossibleArrays(
        combined.initializer,
        ast.initializer
      );
      if (!combined.addRule) {
        asts.refreshRuleMap(combined);
      }
      for (const rule of ast.rules) {
        combined.addRule(rule);
      }
      return combined;
    });
  },
};

module.exports = asts;
