#!/usr/bin/env node
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { listRuns, fetchSummary } from "./wpt.mjs";
import { normalize } from "./normalize.mjs";
import { aggregate } from "./aggregate.mjs";
import { clusterFailures } from "./cluster.mjs";
import { diffDirectories } from "./diff.mjs";
import { render } from "./render.mjs";

function parseFlags(argv) {
  const flags = { data: "data", site: "site" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--data" || arg === "--site") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error(`${arg} needs a path`);
      }
      flags[arg.slice(2)] = value;
      index += 1;
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  return { data: resolve(flags.data), site: resolve(flags.site) };
}

async function readStoredRuns(dataDir) {
  const runsDir = join(dataDir, "runs");
  let names;
  try {
    names = await readdir(runsDir);
  } catch {
    throw new Error(`no stored runs in ${runsDir}; run "fetch" first`);
  }

  const files = names.filter((name) => name.endsWith(".json"));
  if (!files.length) {
    throw new Error(`no stored runs in ${runsDir}; run "fetch" first`);
  }

  const stored = [];
  for (const name of files) {
    stored.push(JSON.parse(await readFile(join(runsDir, name), "utf8")));
  }
  return stored.sort(
    (a, b) => new Date(b.run.createdAt) - new Date(a.run.createdAt),
  );
}

async function fetchCommand({ dataDir }) {
  const runs = await listRuns({ maxCount: 3 });
  if (!runs.length) {
    throw new Error("wpt.fyi returned no Ladybird runs");
  }

  const latest = runs[0];
  const target = join(dataDir, "runs", `${latest.revision}.json`);

  try {
    await readFile(target);
    console.log(`${latest.revision} is already stored`);
    return;
  } catch {
    // Not stored yet; download it.
  }

  const summary = await fetchSummary(latest);
  const records = normalize(summary);

  await mkdir(join(dataDir, "runs"), { recursive: true });
  await mkdir(join(dataDir, "cache"), { recursive: true });
  await writeFile(join(dataDir, "cache", `${latest.revision}.json`), JSON.stringify(summary));
  await writeFile(target, JSON.stringify({ run: latest, records }));

  console.log(
    `stored ${latest.revision}: ${records.length} files from ${latest.resultsUrl}`,
  );
}

async function buildCommand({ dataDir, siteDir }) {
  const stored = await readStoredRuns(dataDir);
  const current = stored[0];
  const previous = stored[1] ?? null;

  const summary = aggregate(current.records);
  const clusters = clusterFailures(current.records);
  const delta = previous
    ? diffDirectories(aggregate(previous.records), summary)
    : [];

  const { html, json } = render({
    run: current.run,
    summary,
    clusters,
    delta,
    previousRun: previous?.run ?? null,
    generatedAt: new Date().toISOString(),
    records: current.records,
  });

  await mkdir(siteDir, { recursive: true });
  await writeFile(join(siteDir, "index.html"), html);
  await writeFile(join(siteDir, "index.json"), json);

  console.log(
    `built ${current.run.revision}: ${summary.fileCount} files, ${clusters.length} clusters → ${join(siteDir, "index.html")}`,
  );
}

const [command, ...argv] = process.argv.slice(2);

try {
  const flags = parseFlags(argv);
  if (command === "fetch") {
    await fetchCommand({ dataDir: flags.data });
  } else if (command === "build") {
    await buildCommand({ dataDir: flags.data, siteDir: flags.site });
  } else if (command === "all") {
    await fetchCommand({ dataDir: flags.data });
    await buildCommand({ dataDir: flags.data, siteDir: flags.site });
  } else {
    console.error("usage: node src/cli.mjs <fetch|build|all> [--data DIR] [--site DIR]");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
