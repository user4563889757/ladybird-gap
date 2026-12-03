/**
 * Compare failing-subtest totals per directory between two summaries.
 *
 * @param {{ directories: Array<{ name: string, failingSubtests: number }> } | null} previous
 * @param {{ directories: Array<{ name: string, failingSubtests: number }> }} current
 * @returns {Array<{ name: string, before: number, after: number, delta: number }>}
 */
export function diffDirectories(previous, current) {
  const before = new Map(
    (previous?.directories ?? []).map((row) => [row.name, row.failingSubtests]),
  );
  const after = new Map(current.directories.map((row) => [row.name, row.failingSubtests]));
  const names = new Set([...before.keys(), ...after.keys()]);

  return [...names]
    .map((name) => {
      const start = before.get(name) ?? 0;
      const end = after.get(name) ?? 0;
      return { name, before: start, after: end, delta: end - start };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.name.localeCompare(b.name));
}
