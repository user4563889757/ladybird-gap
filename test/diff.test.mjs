import { test } from "node:test";
import assert from "node:assert/strict";
import { diffDirectories } from "../src/diff.mjs";

const summary = (rows) => ({
  directories: Object.entries(rows).map(([name, failingSubtests]) => ({
    name,
    failingSubtests,
  })),
});

test("a directory that improves reports a negative delta", () => {
  const [delta] = diffDirectories(summary({ css: 100 }), summary({ css: 40 }));
  assert.deepEqual(delta, { name: "css", before: 100, after: 40, delta: -60 });
});

test("a regression reports a positive delta", () => {
  const [delta] = diffDirectories(summary({ html: 10 }), summary({ html: 35 }));
  assert.equal(delta.delta, 25);
});

test("a directory only in the current run starts from zero", () => {
  const rows = diffDirectories(summary({}), summary({ webnn: 500 }));
  assert.deepEqual(rows, [{ name: "webnn", before: 0, after: 500, delta: 500 }]);
});

test("a directory only in the previous run ends at zero", () => {
  const rows = diffDirectories(summary({ webnn: 500 }), summary({}));
  assert.deepEqual(rows, [{ name: "webnn", before: 500, after: 0, delta: -500 }]);
});

test("rows sort by the size of the change, not its sign", () => {
  const rows = diffDirectories(
    summary({ a: 100, b: 100, c: 100 }),
    summary({ a: 50, b: 240, c: 99 }),
  );
  assert.deepEqual(
    rows.map((row) => row.name),
    ["b", "a", "c"],
  );
});

test("no previous run means every directory is new", () => {
  const rows = diffDirectories(null, summary({ css: 12 }));
  assert.deepEqual(rows, [{ name: "css", before: 0, after: 12, delta: 12 }]);
});
