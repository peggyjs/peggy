"use strict";

module.exports = {
  "collectCoverage": true,
  "coverageReporters": ["lcov", "text"],
  "coveragePathIgnorePatterns": [
    "<rootDir>/node_modules/",
    "<rootDir>/test",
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
