const RUNS_URL = "https://wpt.fyi/api/runs";

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(`request failed with status ${response.status}: ${url}`);
  }
  return response.json();
}

/**
 * List recent Ladybird runs, newest first.
 *
 * @param {{ maxCount?: number, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<Array<{ id: number, revision: string, browserVersion: string, createdAt: string, resultsUrl: string }>>}
 */
export async function listRuns({ maxCount = 5, fetchImpl = fetch } = {}) {
  const url = `${RUNS_URL}?product=ladybird&max-count=${maxCount}`;
  const raw = await getJson(url, fetchImpl);
  if (!Array.isArray(raw)) {
    throw new Error(`expected a list of runs from ${url}`);
  }
  return raw.map((run) => ({
    id: run.id,
    revision: run.revision,
    browserVersion: run.browser_version,
    createdAt: run.created_at,
    resultsUrl: run.results_url,
  }));
}

/**
 * Download one run's summary. The URL ends in .json.gz but the body is
 * plain JSON, so it is parsed directly.
 *
 * @param {{ resultsUrl: string }} run
 * @param {{ fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<Record<string, { s: string, c: [number, number] }>>}
 */
export async function fetchSummary(run, { fetchImpl = fetch } = {}) {
  return getJson(run.resultsUrl, fetchImpl);
}
