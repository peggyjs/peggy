"use strict";

module.exports = {
  "collectCoverage": true,
  "coverageReporters": ["lcov", "text"],
  // These are globs relative to the root, so they work in any checkout path.
  // In coveragePathIgnorePatterns, Jest treats the path as part of a regex.
  "collectCoverageFrom": [
    "bin/**/*.js",
    "lib/**/*.js",
  ],
  "roots": [
    "<rootDir>/test",
  ],
  "testMatch": [
    "**/*.spec.js",
    "**/*.spec.ts",
    "**/*.test-d.ts",
  ],
  "transform": {
    "^.+\\.ts$": ["ts-jest", { "tsconfig":"test/tsconfig.json" }],
  },
  "testTimeout": 20000,
};
