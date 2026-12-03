import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const cli = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));

const record = (path, status, passing, total) => ({
  path,
  status,
  passing,
  total,
  failing: total - passing,
});

const stored = (revision, createdAt, records) => ({
  run: {
    id: 1,
    revision,
    browserVersion: "1.0-test",
    createdAt,
    resultsUrl: `https://example.test/${revision}.json`,
  },
  records,
});

async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "ladybird-gap-"));
  await mkdir(join(root, "data", "runs"), { recursive: true });
  return root;
}

test("build writes a page for the newest stored run", async () => {
  const root = await workspace();
  await writeFile(
    join(root, "data", "runs", "old.json"),
    JSON.stringify(
      stored("aaaa1111", "2026-12-02T00:00:00Z", [
        record("/css/a.html", "F", 1, 10),
      ]),
    ),
  );
  await writeFile(
    join(root, "data", "runs", "new.json"),
    JSON.stringify(
      stored("bbbb2222", "2026-12-03T00:00:00Z", [
        record("/css/a.html", "F", 1, 10),
        record("/html/b.html", "T", 0, 0),
      ]),
    ),
  );

  const { stdout } = await run(process.execPath, [
    cli,
    "build",
    "--data",
    join(root, "data"),
    "--site",
    join(root, "site"),
  ]);

  const html = await readFile(join(root, "site", "index.html"), "utf8");
  const data = JSON.parse(await readFile(join(root, "site", "index.json"), "utf8"));

  assert.match(stdout, /bbbb2222/);
  assert.match(html, /bbbb2222/);
  assert.match(html, /aaaa1111/);
  assert.equal(data.run.revision, "bbbb2222");
  assert.equal(data.summary.fileCount, 2);
});

test("build fails with a named path when no run is stored", async () => {
  const root = await workspace();

  await assert.rejects(
    () =>
      run(process.execPath, [
        cli,
        "build",
        "--data",
        join(root, "data"),
        "--site",
        join(root, "site"),
      ]),
    (error) => {
      assert.notEqual(error.code, 0);
      assert.ok(error.stderr.includes(join(root, "data", "runs")), error.stderr);
      return true;
    },
  );
});

test("build accepts a single stored run and reports it as the first", async () => {
  const root = await workspace();
  await writeFile(
    join(root, "data", "runs", "only.json"),
    JSON.stringify(stored("cccc3333", "2026-12-03T00:00:00Z", [record("/dom/a.html", "F", 1, 10)])),
  );

  await run(process.execPath, [
    cli,
    "build",
    "--data",
    join(root, "data"),
    "--site",
    join(root, "site"),
  ]);

  const html = await readFile(join(root, "site", "index.html"), "utf8");
  assert.match(html, /first stored run/i);
  assert.doesNotMatch(html, /class="worse"/, "no invented change on the first run");
});
