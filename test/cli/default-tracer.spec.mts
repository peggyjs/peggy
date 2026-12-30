// This isn't a CLI test, but it was moved here so that the reliance on
// node:process would not pollute the brower-only tests.

import * as peggy from "../../lib/peg.js";
import { env, stdout } from "node:process";

describe("default tracer", () => {
  const grammar = [
    "start = a / b",
    "a = 'a'i",
    "b = 'b'",
  ].join("\n");
  const parser = peggy.generate(grammar, { trace: true });
  const isTTY = Object.getOwnPropertyDescriptor(stdout, "isTTY");
  const colorKeys = ["FORCE_COLOR", "NO_COLOR"];
  const savedEnv = { ...env };

  beforeEach(() => {
    for (const key of colorKeys) {
      Reflect.deleteProperty(env, key);
    }
    stdout.isTTY = false;
  });

  afterEach(() => {
    for (const key of colorKeys) {
      if (key in savedEnv) {
        env[key] = savedEnv[key];
      } else {
        Reflect.deleteProperty(env, key);
      }
    }
    if (isTTY) {
      Object.defineProperty(stdout, "isTTY", isTTY);
    } else {
      Reflect.deleteProperty(stdout, "isTTY");
    }
  });

  function traceLines(input: string, target = parser): unknown[][] {
    const calls: unknown[][] = [];
    const { log } = console;
    console.log = (...args): void => { calls.push(args); };
    try {
      target.parse(input);
      return calls;
    } finally {
      console.log = log;
    }
  }

  const RED = "\x1b[31m";
  const GREEN = "\x1b[32m";
  const CYAN = "\x1b[36m";
  const RESET = "\x1b[0m";
  const colored = [
    [`1:1-1:1 ${CYAN}rule.enter${RESET} start`],
    [`1:1-1:1 ${CYAN}rule.enter${RESET}   a`],
    [`1:1-1:1 ${RED}rule.fail ${RESET}   a`],
    [`1:1-1:1 ${CYAN}rule.enter${RESET}   b`],
    [`1:1-1:2 ${GREEN}rule.match${RESET}   b`],
    [`1:1-1:2 ${GREEN}rule.match${RESET} start`],
  ];
  const plain = [
    ["1:1-1:1 rule.enter start"],
    ["1:1-1:1 rule.enter   a"],
    ["1:1-1:1 rule.fail    a"],
    ["1:1-1:1 rule.enter   b"],
    ["1:1-1:2 rule.match   b"],
    ["1:1-1:2 rule.match start"],
  ];

  it("colorizes output when stdout is a TTY", () => {
    stdout.isTTY = true;
    expect(traceLines("b")).toEqual(colored);
  });

  it("does not colorize when NO_COLOR is set", () => {
    stdout.isTTY = true;
    env.NO_COLOR = "1";
    expect(traceLines("b")).toEqual(plain);
  });

  it("colorizes when FORCE_COLOR is set", () => {
    env.FORCE_COLOR = "1";
    expect(traceLines("b")).toEqual(colored);
  });

  it("does not colorize when FORCE_COLOR is 0", () => {
    stdout.isTTY = true;
    env.FORCE_COLOR = "0";
    expect(traceLines("b")).toEqual(plain);
  });

  it("does not colorize when process is not defined", () => {
    stdout.isTTY = true;
    env.FORCE_COLOR = "1";
    const source = peggy.generate(grammar, { trace: true, output: "source", format: "bare" });
    // eslint-disable-next-line no-new-func
    const browserParser = new Function("process", `return (\n${source}\n);`)();
    expect(traceLines("b", browserParser)).toEqual(plain);
  });

  it("traces using console.log", () => {
    expect(traceLines("b")).toEqual(plain);
  });
});
