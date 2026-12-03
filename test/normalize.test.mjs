import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalize } from "../src/normalize.mjs";
import { aggregate } from "../src/aggregate.mjs";

const fixture = new URL("./fixtures/summary.json", import.meta.url);
const raw = JSON.parse(await readFile(fixture, "utf8"));
const records = normalize(raw);

test("normalize keeps one record per test path", () => {
  assert.equal(records.length, Object.keys(raw).length);
  assert.deepEqual(records[0], {
    path: Object.keys(raw)[0],
    status: raw[Object.keys(raw)[0]].s,
    passing: raw[Object.keys(raw)[0]].c[0],
    total: raw[Object.keys(raw)[0]].c[1],
    failing: raw[Object.keys(raw)[0]].c[1] - raw[Object.keys(raw)[0]].c[0],
  });
});

test("normalize treats a missing count as zero", () => {
  const [record] = normalize({ "/a.html": { s: "T" } });
  assert.deepEqual(record, {
    path: "/a.html",
    status: "T",
    passing: 0,
    total: 0,
    failing: 0,
  });
});

test("aggregate counts every status and keeps unknown ones visible", () => {
  const summary = aggregate(records);

  assert.equal(summary.fileCount, records.length);
  assert.equal(summary.statusCounts.P, 4);
  assert.equal(summary.statusCounts.O, 5);
  assert.equal(summary.statusCounts.T, 4);
  assert.deepEqual(summary.unknownStatuses, ["X"]);
  assert.equal(
    summary.subtestsPassing,
    records.reduce((sum, record) => sum + record.passing, 0),
  );
  assert.equal(
    summary.subtestsTotal,
    records.reduce((sum, record) => sum + record.total, 0),
  );
});

test("aggregate groups by top-level directory, worst first", () => {
  const summary = aggregate(records);
  const css = summary.directories.find((row) => row.name === "css");

  assert.ok(css, "css directory is present");
  const cssRecords = records.filter((r) => r.path.startsWith("/css/"));
  assert.equal(css.fileCount, cssRecords.length);
  assert.equal(
    css.failingFiles,
    cssRecords.filter((r) => ["F", "E", "T", "C"].includes(r.status)).length,
  );
  assert.ok(summary.directories.length > 1);
  for (let i = 1; i < summary.directories.length; i += 1) {
    assert.ok(
      summary.directories[i - 1].failingSubtests >= summary.directories[i].failingSubtests,
      "directories sort by failing subtests",
    );
  }
});

test("aggregate counts fail, error, timeout and crash as failing files", () => {
  const summary = aggregate(records);
  const failing = records.filter((r) => ["F", "E", "T", "C"].includes(r.status)).length;
  const counted = summary.directories.reduce((sum, row) => sum + row.failingFiles, 0);

  assert.equal(counted, failing);
});

test("aggregate never divides by zero or reports NaN", () => {
  const summary = aggregate([
    { path: "/zero/a.html", status: "O", passing: 0, total: 0, failing: 0 },
    { path: "/zero/b.html", status: "F", passing: 0, total: 0, failing: 0 },
  ]);

  assert.equal(summary.subtestsTotal, 0);
  assert.equal(Number.isNaN(summary.subtestsPassing), false);
  for (const row of summary.directories) {
    assert.equal(Number.isNaN(row.failingSubtests), false);
  }
});

test("aggregate does not count an unknown status as failing", () => {
  const summary = aggregate([
    { path: "/x/a.html", status: "X", passing: 1, total: 4, failing: 3 },
  ]);
  const row = summary.directories.find((entry) => entry.name === "x");

  assert.equal(row.failingFiles, 0);
  assert.equal(summary.unknownStatuses.length, 1);
});
