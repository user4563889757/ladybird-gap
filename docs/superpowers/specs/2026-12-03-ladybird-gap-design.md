# ladybird-gap — design

Status: approved 2026-12-03 ("go ahead").

## Intent

Ladybird's onboarding points new contributors at `wpt.fyi/results/?product=ladybird`.
That page shows per-directory results but does not rank work, group failures by
cause, or diff two runs for a single product. With 127,550 test files in the
2026-12-03 run (8,211 failing, 2,262 erroring, 961 timing out, 35 crashing), the
page is a wall of red with no entry point.

`ladybird-gap` turns a Ladybird WPT run into a ranked worklist: which directory
gaps are largest, which failing files share a cause, which timeouts and crashes
are single-bug candidates, and what changed since the previous run.

## Why this and not a reducer

A page reducer is the most-needed tool by Ladybird's own words (`ISSUES.md`:
a reduced test case is "the single-most important thing you can provide"), but
it needs a working Ladybird build, a differential predicate, and a WebDriver
harness before it produces any value. This tool needs only HTTPS and JSON, so
every increment ships and every check runs in seconds. The reducer remains a
later, separate project.

## Goals

- Fetch the latest Ladybird run from wpt.fyi and store a normalized copy.
- Report per-directory pass rate, failing subtests, and delta against the
  previous stored run.
- Cluster failing files by likely shared cause and rank clusters by subtests
  recoverable per fix.
- Surface timeouts and crashes separately, because a timeout or crash is usually
  one engine bug rather than many.
- Emit a static `site/index.html` and `site/index.json`. No server, no keys,
  no build step beyond Node.

## Non-goals

- Editing, filing, or commenting on Ladybird issues.
- Reproducing or reducing pages.
- Multi-browser comparison ("passes in Chrome but not Ladybird"). The wpt.fyi
  search API makes this possible later; it is not in v1.
- Trend history beyond one previous run in v1.
- Per-subtest detail. The summary_v2 file gives counts per test file, which is
  enough for ranking.

## Anti-goals

- A dashboard that needs a database, a server, or credentials.
- A ranking that a maintainer would call wrong because it counts a hundred
  subtests of one missing dictionary as a hundred separate opportunities.
- A page that hides its inputs: every number links back to the wpt.fyi run it
  came from.

## Constraints

- Ladybird accepts no outside pull requests, so nothing here targets their tree.
- Token budget is small and daily. Work must decompose into sessions that each
  end with a working command.
- Zero cost: public wpt.fyi data, free static hosting, no accounts.
- No dependencies. Node 26 is installed; `node:test` covers testing.

## Approaches considered

1. **wpt.fyi scraper in the browser.** Renders the real UI, no API drift.
   Rejected: brittle, slow, and cannot aggregate 127k files.
2. **Thin wrapper over wpt.fyi's search API.** Rejected as v1: the search API
   answers per-test questions, but the value here is the ranking and clustering,
   which still has to be computed. v1 reads summary files directly and can adopt
   the search API later for the multi-browser filter.
3. **Summary-file pipeline plus static site.** Pick the latest Ladybird run,
   download `summary_v2.json`, aggregate and cluster locally, write JSON and
   HTML. Chosen: deterministic, offline after fetch, testable with fixtures,
   and every stage is a separate small script.

## Data

- `GET https://wpt.fyi/api/runs?product=ladybird&max-count=5` returns runs,
  newest first, each with `revision`, `created_at`, `results_url`.
- `results_url` returns a JSON object keyed by test path:
  `{ "<path>": { "s": "<status>", "c": [passingSubtests, totalSubtests] } }`.
- Statuses: `P` pass (testharness), `O` OK (reftest), `F` fail, `E` error,
  `T` timeout, `C` crash, `S` skip, `PF` precondition failed.
- Despite the `.json.gz` name, the body is plain JSON; do not gunzip.
- Files with `totalSubtests == 0` must not count as failures by ratio.

## Parts

- `src/wpt.mjs` — run listing and summary download.
- `src/normalize.mjs` — raw summary to a compact record set.
- `src/aggregate.mjs` — totals, per-directory rows, status counts.
- `src/cluster.mjs` — group failing files by directory and filename stem; score
  by failing subtests and file count.
- `src/diff.mjs` — per-directory delta between two records.
- `src/render.mjs` — `index.json` and `index.html`.
- `src/cli.mjs` — `fetch`, `build`, `all`.
- `test/` — `node:test`, fixtures recorded from a real run, no network in tests.

## Ranking rule

A cluster's score is the number of failing subtests it holds. Clusters are
grouped by the first two path segments plus the filename stem with numeric and
variant suffixes removed (`foo-001.html`, `foo.any.js` → `foo`). A cluster of one
file is still listed when it has more than 20 failing subtests.

## Risks

- wpt.fyi changes the summary format. Mitigation: one normalize stage, fixtures
  pin the expected shape, `fetch` records the raw file under `data/cache/`.
- The newest run is a partial or filtered run. Mitigation: store `created_at`
  and revision, and show both on the page.
- Clustering by filename is heuristic. Mitigation: label it as a hint, keep the
  file list one click away.

## Left to the builder

Layout of the page, cluster label wording, and whether to add a sparkline once
two runs are stored.
