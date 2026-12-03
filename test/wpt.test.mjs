import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { listRuns, fetchSummary } from "../src/wpt.mjs";

const fixture = new URL("./fixtures/runs.json", import.meta.url);

function stubFetch(payload, { status = 200 } = {}) {
  const calls = [];
  const impl = async (url) => {
    calls.push(String(url));
    return {
      ok: status >= 200 && status < 300,
      status,
      url: String(url),
      async json() {
        return payload;
      },
      async text() {
        return JSON.stringify(payload);
      },
    };
  };
  impl.calls = calls;
  return impl;
}

test("listRuns maps the fields the pipeline uses", async () => {
  const raw = JSON.parse(await readFile(fixture, "utf8"));
  const runs = await listRuns({ fetchImpl: stubFetch(raw) });

  assert.equal(runs.length, raw.length);
  assert.deepEqual(Object.keys(runs[0]).sort(), [
    "browserVersion",
    "createdAt",
    "id",
    "resultsUrl",
    "revision",
  ]);
  assert.equal(runs[0].revision, raw[0].revision);
  assert.equal(runs[0].resultsUrl, raw[0].results_url);
  assert.equal(runs[0].browserVersion, raw[0].browser_version);
  assert.equal(runs[0].createdAt, raw[0].created_at);
});

test("listRuns asks wpt.fyi for ladybird runs newest first", async () => {
  const impl = stubFetch([]);
  await listRuns({ fetchImpl: impl, maxCount: 7 });

  assert.equal(impl.calls.length, 1);
  const url = new URL(impl.calls[0]);
  assert.equal(url.origin + url.pathname, "https://wpt.fyi/api/runs");
  assert.equal(url.searchParams.get("product"), "ladybird");
  assert.equal(url.searchParams.get("max-count"), "7");
});

test("listRuns rejects with the status and URL when wpt.fyi fails", async () => {
  const url = "https://wpt.fyi/api/runs?product=ladybird&max-count=5";
  await assert.rejects(
    () => listRuns({ fetchImpl: stubFetch({}, { status: 503 }) }),
    (error) => {
      assert.match(error.message, /503/);
      assert.ok(error.message.includes(url), error.message);
      return true;
    },
  );
});

test("fetchSummary returns the parsed summary for a run", async () => {
  const summary = { "/css/a.html": { s: "P", c: [1, 1] } };
  const impl = stubFetch(summary);
  const run = { resultsUrl: "https://example.test/summary_v2.json.gz" };

  assert.deepEqual(await fetchSummary(run, { fetchImpl: impl }), summary);
  assert.equal(impl.calls[0], run.resultsUrl);
});
