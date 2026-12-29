"use strict";

module.exports = {
  "collectCoverage": true,
  "coverageReporters": ["lcov", "text"],
  // These are globs relative to the root, so they work in any checkout path.
  // In coveragePathIgnorePatterns, Jest treats the path as part of a regex.
  "collectCoverageFrom": [
    "bin/**/*.{js,mjs}",
    "lib/**/*.js",
  ],
  "roots": [
    "<rootDir>/test",
  ],
  "testMatch": [
    "**/*.spec.js",
    "**/*.spec.ts",
    "**/*.spec.mts",
    "**/*.test-d.ts",
  ],
  "transform": {
    "^.+\\.(?:m)?ts$": ["ts-jest", {
      "useESM": true,
      "tsconfig": "test/tsconfig.jest.json",
    }],
  },
  "extensionsToTreatAsEsm": [".ts", ".mts"],
  "testTimeout": 20000,
};
