const KNOWN_STATUSES = ["P", "O", "F", "E", "T", "C", "S", "PF"];
const PASSING_STATUSES = new Set(["P", "O"]);
const FAILING_STATUSES = new Set(["F", "E", "T", "C"]);

function topLevelDirectory(path) {
  const [first] = path.split("/").filter(Boolean);
  return first ?? "(root)";
}

/**
 * @param {Array<{ path: string, status: string, passing: number, total: number, failing: number }>} records
 */
export function aggregate(records) {
  const statusCounts = Object.fromEntries(KNOWN_STATUSES.map((status) => [status, 0]));
  const unknownStatuses = new Set();
  const directories = new Map();

  let subtestsPassing = 0;
  let subtestsTotal = 0;

  for (const record of records) {
    if (KNOWN_STATUSES.includes(record.status)) {
      statusCounts[record.status] += 1;
    } else {
      unknownStatuses.add(record.status);
      statusCounts[record.status] = (statusCounts[record.status] ?? 0) + 1;
    }

    subtestsPassing += record.passing;
    subtestsTotal += record.total;

    const name = topLevelDirectory(record.path);
    let row = directories.get(name);
    if (!row) {
      row = {
        name,
        fileCount: 0,
        failingFiles: 0,
        subtestsPassing: 0,
        subtestsTotal: 0,
        failingSubtests: 0,
      };
      directories.set(name, row);
    }

    row.fileCount += 1;
    row.subtestsPassing += record.passing;
    row.subtestsTotal += record.total;
    row.failingSubtests += record.failing;
    if (FAILING_STATUSES.has(record.status)) {
      row.failingFiles += 1;
    }
  }

  const rows = [...directories.values()].sort(
    (a, b) => b.failingSubtests - a.failingSubtests || a.name.localeCompare(b.name),
  );

  return {
    fileCount: records.length,
    statusCounts,
    subtestsPassing,
    subtestsTotal,
    directories: rows,
    unknownStatuses: [...unknownStatuses],
  };
}

export { PASSING_STATUSES, FAILING_STATUSES, KNOWN_STATUSES };
