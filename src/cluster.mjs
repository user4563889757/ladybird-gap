import { isFailing } from "./aggregate.mjs";

const VARIANT_TOKENS = new Set([
  "any",
  "window",
  "worker",
  "sharedworker",
  "serviceworker",
  "https",
  "http",
  "sub",
  "tentative",
  "js",
  "mjs",
  "html",
  "htm",
  "xhtml",
  "svg",
  "xml",
  "json",
  "txt",
  "py",
  "php",
  "rb",
]);

function stripQuery(path) {
  return path.split("?")[0].split("#")[0];
}

/**
 * Filename without harness variants or numeric suffixes:
 * `foo-001.html`, `foo.any.js`, `foo.https.html` all become `foo`.
 */
function stemOf(path) {
  const clean = stripQuery(path);
  const base = clean.slice(clean.lastIndexOf("/") + 1);
  const tokens = base.split(".");
  while (tokens.length > 1 && VARIANT_TOKENS.has(tokens.at(-1).toLowerCase())) {
    tokens.pop();
  }
  const stem = tokens.join(".").replace(/[-_]\d+$/, "");
  return stem || base;
}

function directoryOf(path) {
  const segments = stripQuery(path).split("/").filter(Boolean);
  const directories = segments.slice(0, -1);
  if (directories.length === 0) {
    return "(root)";
  }
  return directories.slice(0, 2).join("/");
}

/**
 * Group failing test files that probably share a cause.
 *
 * @param {Array<{ path: string, status: string, failing: number }>} records
 * @param {{ minFailing?: number }} [options]
 */
export function clusterFailures(records, { minFailing = 20 } = {}) {
  const groups = new Map();

  for (const record of records) {
    if (!isFailing(record)) {
      continue;
    }

    const directory = directoryOf(record.path);
    const stem = stemOf(record.path);
    const key = `${directory}/${stem}`;

    let cluster = groups.get(key);
    if (!cluster) {
      cluster = {
        key,
        directory,
        label: `${directory} / ${stem}`,
        files: [],
        failingFiles: 0,
        failingSubtests: 0,
      };
      groups.set(key, cluster);
    }

    cluster.files.push(record.path);
    cluster.failingFiles += 1;
    cluster.failingSubtests += record.failing;
  }

  return [...groups.values()]
    .filter((cluster) => cluster.failingSubtests >= minFailing || cluster.failingFiles >= 2)
    .sort(
      (a, b) =>
        b.failingSubtests - a.failingSubtests ||
        b.failingFiles - a.failingFiles ||
        a.key.localeCompare(b.key),
    );
}

export { stemOf, directoryOf };
