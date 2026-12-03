import { test } from "node:test";
import assert from "node:assert/strict";
import { clusterFailures } from "../src/cluster.mjs";

const record = (path, failing = 10, status = "F") => ({
  path,
  status,
  passing: 100 - failing,
  total: 100,
  failing,
});

test("numeric suffixes of the same test share a cluster", () => {
  const clusters = clusterFailures([
    record("/webnn/ops/foo-001.html", 30),
    record("/webnn/ops/foo-002.html", 30),
  ]);

  assert.equal(clusters.length, 1);
  assert.deepEqual(clusters[0].files.sort(), [
    "/webnn/ops/foo-001.html",
    "/webnn/ops/foo-002.html",
  ]);
  assert.equal(clusters[0].failingSubtests, 60);
  assert.equal(clusters[0].failingFiles, 2);
});

test("query variants and harness suffixes share a cluster", () => {
  const clusters = clusterFailures([
    record("/css/grid/align.any.html", 40),
    record("/css/grid/align.any.js", 40),
    record("/css/grid/align.any.html?variant=a", 40),
  ]);

  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].failingFiles, 3);
});

test("a lone file below the threshold is dropped", () => {
  assert.deepEqual(clusterFailures([record("/dom/a.html", 5)]), []);
});

test("a lone file above the threshold is kept", () => {
  const clusters = clusterFailures([record("/dom/a.html", 50)]);
  assert.equal(clusters.length, 1);
});

test("two files are kept even below the threshold", () => {
  const clusters = clusterFailures([
    record("/dom/a-1.html", 1),
    record("/dom/a-2.html", 1),
  ]);
  assert.equal(clusters.length, 1);
});

test("passing files never enter a cluster", () => {
  const clusters = clusterFailures([
    { ...record("/dom/a-1.html", 0, "P"), failing: 0 },
    { ...record("/dom/a-2.html", 0, "P"), failing: 0 },
  ]);
  assert.deepEqual(clusters, []);
});

test("an OK file with failing subtests enters a cluster", () => {
  const clusters = clusterFailures([
    { path: "/webnn/ops/a-1.html", status: "O", passing: 2, total: 12, failing: 10 },
    { path: "/webnn/ops/a-2.html", status: "O", passing: 1, total: 11, failing: 10 },
  ]);

  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].failingSubtests, 20);
});

test("clusters sort by failing subtests then file count", () => {
  const clusters = clusterFailures([
    record("/a/x-1.html", 10),
    record("/a/x-2.html", 10),
    record("/b/y-1.html", 90),
    record("/c/z-1.html", 5),
    record("/c/z-2.html", 5),
    record("/c/z-3.html", 5),
  ]);

  assert.deepEqual(
    clusters.map((cluster) => cluster.key),
    ["b/y", "a/x", "c/z"],
  );
});
