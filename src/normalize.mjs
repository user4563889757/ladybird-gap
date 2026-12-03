/**
 * Turn a wpt.fyi summary into flat records.
 *
 * The summary is keyed by test path and holds `{ s: status, c: [pass, total] }`.
 *
 * @param {Record<string, { s: string, c?: [number, number] }>} raw
 * @returns {Array<{ path: string, status: string, passing: number, total: number, failing: number }>}
 */
export function normalize(raw) {
  const records = [];
  for (const [path, entry] of Object.entries(raw)) {
    const passing = entry.c?.[0] ?? 0;
    const total = entry.c?.[1] ?? 0;
    records.push({
      path,
      status: entry.s,
      passing,
      total,
      failing: Math.max(0, total - passing),
    });
  }
  return records;
}
