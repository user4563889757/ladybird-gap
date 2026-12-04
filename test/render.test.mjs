import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "../src/render.mjs";

const run = {
  id: 1,
  revision: "d4717eda0c",
  browserVersion: "1.0-7fbc63f59b1",
  createdAt: "2026-12-03T19:30:06Z",
  resultsUrl: "https://example.test/summary_v2.json.gz",
};

const summary = {
  fileCount: 127550,
  passingFiles: 103653,
  failingFiles: 21840,
  statusCounts: { P: 23691, O: 92308, F: 8211, E: 2262, T: 961, C: 35, S: 81, PF: 1 },
  subtestsPassing: 2181754,
  subtestsTotal: 2254258,
  directories: [
    {
      name: "css",
      fileCount: 15283,
      failingFiles: 15283,
      subtestsPassing: 184276,
      subtestsTotal: 197783,
      failingSubtests: 13507,
    },
    {
      name: "html",
      fileCount: 9908,
      failingFiles: 9908,
      subtestsPassing: 151622,
      subtestsTotal: 159942,
      failingSubtests: 8320,
    },
  ],
  unknownStatuses: [],
};

const clusters = [
  {
    key: "webnn/ops/relu",
    directory: "webnn/ops",
    label: "webnn/ops / relu",
    files: ["/webnn/ops/relu-1.html", "/webnn/ops/relu-2.html"],
    failingFiles: 2,
    failingSubtests: 860,
  },
];

const delta = [
  { name: "css", before: 14000, after: 13507, delta: -493 },
  { name: "webnn", before: 0, after: 5455, delta: 5455 },
];

const previousRun = { revision: "abcdef1234", createdAt: "2026-12-02T19:30:00Z" };

function renderFixture(overrides = {}) {
  return render({
    run,
    summary,
    clusters,
    delta,
    previousRun,
    generatedAt: "2026-12-03T20:00:00Z",
    ...overrides,
  });
}

test("the page names the run it was built from", () => {
  const { html } = renderFixture();
  assert.match(html, /d4717eda0c/);
  assert.match(html, /1\.0-7fbc63f59b1/);
  assert.ok(html.includes(run.resultsUrl), "links to the wpt.fyi summary");
});

test("the page reports the subtest ratio to two decimals", () => {
  const { html } = renderFixture();
  assert.match(html, /96\.78%/);
  assert.match(html, /2,181,754/);
  assert.match(html, /2,254,258/);
});

test("the page has one row per directory and one entry per cluster", () => {
  const { html } = renderFixture();
  assert.equal((html.match(/data-directory="/g) ?? []).length, 2);
  assert.match(html, /data-cluster="webnn\/ops\/relu"/);
  assert.match(html, /13,507/);
});

test("the page shows the previous run when there is one", () => {
  const { html } = renderFixture();
  assert.match(html, /abcdef1234/);
});

test("timestamps are formatted for reading, not echoed raw", () => {
  const { html } = renderFixture();
  assert.match(html, /3 Dec 2026/);
  assert.doesNotMatch(html, /2026-12-03T19:30:06Z/);
});

test("the page omits the delta column cleanly with no previous run", () => {
  const { html } = renderFixture({ previousRun: null, delta: [] });
  assert.doesNotMatch(html, /abcdef1234/);
  assert.match(html, /first stored run/i);
  assert.doesNotMatch(html, /<th scope="col">Change<\/th>/);
});

test("file counts read as singular when there is one file", () => {
  const one = {
    key: "webnn / op",
    label: "webnn / op",
    directory: "webnn",
    stem: "op",
    failingFiles: 1,
    failingSubtests: 40,
    files: ["/webnn/op-1.html"],
  };
  const { html } = renderFixture({ clusters: [one] });
  assert.match(html, /40 subtests · 1 file/);
  assert.doesNotMatch(html, /1 files/);
});

test("the directory table caps at thirty rows and keeps the rest reachable", () => {
  const many = {
    ...summary,
    directories: Array.from({ length: 35 }, (_, index) => ({
      ...summary.directories[0],
      name: `dir${index}`,
      failingSubtests: 100 - index,
    })),
  };
  const { html } = renderFixture({ summary: many });

  assert.equal((html.match(/data-directory="/g) ?? []).length, 30);
  assert.match(html, /All 35 directories/);
  assert.match(html, /dir34/);
});

test("the serialised data round-trips through JSON", () => {
  const { json } = renderFixture();
  const parsed = JSON.parse(json);
  assert.equal(parsed.run.revision, run.revision);
  assert.equal(parsed.summary.subtestsTotal, summary.subtestsTotal);
  assert.equal(parsed.clusters[0].failingSubtests, 860);
  assert.equal(parsed.delta[1].delta, 5455);
});

test("the page escapes paths instead of embedding raw markup", () => {
  const { html } = renderFixture({
    clusters: [
      {
        ...clusters[0],
        files: ['/x/<script>alert("x")</script>-1.html'],
      },
    ],
  });

  assert.ok(!html.includes("<script"), "no script element is emitted");
  assert.match(html, /&lt;script&gt;/);
});

test("the page says it is independent", () => {
  const { html } = renderFixture();
  assert.match(html, /Not affiliated with the Ladybird Browser Initiative/);
});

test("the page stays self-contained", () => {
  const { html } = renderFixture();
  assert.ok(!/<link[^>]+href="https?:/.test(html), "no remote stylesheet");
  assert.ok(!/<img/.test(html), "no images");
});
