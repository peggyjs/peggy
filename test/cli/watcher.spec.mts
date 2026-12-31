// This is typescript so that it only runs in node contexts, not on the web

import Watcher from "../../bin/watcher.js";
import fs from "fs";
import os from "os";
import path from "path";

const testFile = import.meta.filename;

function sleep(intervals: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, Watcher.interval * intervals);
  });
}

describe("watches files", () => {
  it("is safe to close twice", async () => {
    const w = new Watcher(testFile);
    await w.close();
    await w.close();
  });

  it("ignores directory change targets", async () => {
    const w = new Watcher(path.dirname(testFile));
    let changed = false;
    w.on("change", () => { changed = true; });
    await new Promise<void>(
      resolve => { setTimeout(resolve, Watcher.interval * 0.25); }
    );
    await w.close();

    expect(changed).toBe(false);
  });

  it("handles errors", () => {
    const w = new Watcher(testFile);
    const p = new Promise<void>(resolve => {
      w.on("error", () => {
        resolve();
      });
    });
    w.watchers[0].emit("error", new Error("Fake error"));
    return p;
  });

  it("debounces", done => {
    let count = 0;
    const fn = testFile;
    const base = path.basename(fn);
    const w = new Watcher(fn);
    w.on("change", () => count++);
    w.watchers[0].emit("change", "rename", base + "_ANOTHER");
    w.watchers[0].emit("change", "rename", base);
    setTimeout(() => {
      w.watchers[0].emit("change", "rename", base);
    }, Watcher.interval * 0.25);
    setTimeout(() => {
      expect(count).toBe(1);
      w.watchers[0].emit("change", "rename", base);
      setTimeout(() => {
        expect(count).toBe(2);
        w.close().then(done);
      }, Watcher.interval * 5);
    }, Watcher.interval * 5);
  });

  describe("with temporary files", () => {
    let dir = "";
    let first = "";
    let second = "";

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), "peggy-watcher-"));
      first = path.join(dir, "first.peggy");
      second = path.join(dir, "second.peggy");
      fs.writeFileSync(first, "old");
      fs.writeFileSync(second, "old");
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true });
    });

    it("does not miss the last of several changes", async () => {
      const w = new Watcher(first, second);
      let seen: string[] = [];
      w.on("change", () => {
        seen = [first, second].map(fn => fs.readFileSync(fn, "utf8"));
      });
      await sleep(5);
      expect(seen).toEqual(["old", "old"]);

      fs.writeFileSync(first, "");
      w.watchers[0].emit("change", "change", "first.peggy");
      await sleep(0.25);
      fs.writeFileSync(first, "new");
      w.watchers[0].emit("change", "change", "first.peggy");
      await sleep(0.25);
      fs.writeFileSync(second, "new");
      w.watchers[0].emit("change", "change", "second.peggy");
      await sleep(5);
      expect(seen).toEqual(["new", "new"]);
      await w.close();
    });

    it("skips changed files that no longer exist", async () => {
      const w = new Watcher(first, second);
      const changed: string[] = [];
      await sleep(5);
      w.on("change", fn => changed.push(fn));

      fs.rmSync(first);
      w.watchers[0].emit("change", "rename", "first.peggy");
      w.watchers[0].emit("change", "change", "second.peggy");
      await sleep(5);
      expect(changed).toEqual([second]);
      await w.close();
    });

    it("does not report a change after closing", async () => {
      const w = new Watcher(first);
      let count = 0;
      w.on("change", () => count++);
      w.pending.add(first);
      const notified = w.notify();
      await w.close();
      await notified;
      expect(count).toBe(0);
    });
  });

  it("closes after an error", done => {
    let count = 0;
    const fn = testFile;
    const base = path.basename(fn);
    const w = new Watcher(fn);
    w.on("change", () => count++);
    w.on("error", () => {
      // Ignored
    });
    const firstWatcher = w.watchers[0];
    // Emits error, then closes.  w.timeout = ERROR
    firstWatcher.emit("error", new Error("Fake error"));
    setTimeout(() => {
      // Simulate an out-of-order file change while multiple watchers are
      // closing.
      firstWatcher.emit("change", "rename", base);
    }, Watcher.interval * 0.25);
    setTimeout(() => {
      expect(count).toBe(0);
      done();
    }, Watcher.interval * 0.5);
  });
});
