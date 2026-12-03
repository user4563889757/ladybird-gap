# ladybird-gap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a Ladybird WPT run into a ranked worklist and a static page.

**Architecture:** A dependency-free Node ESM pipeline. `wpt.mjs` talks to wpt.fyi and returns plain objects. `normalize`, `aggregate`, `cluster`, and `diff` are pure functions over those objects. `render` turns their output into `site/index.html` and `site/index.json`. `cli` wires the stages. Tests use recorded fixtures and never touch the network.

**Tech Stack:** Node 26, ESM, `node:test`, `node:assert`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-03-ladybird-gap-design.md`

## Global Constraints

- No runtime dependencies. Only `node:` builtins.
- No network in tests. Fixtures are recorded from the real 2026-12-03 run.
- The summary body is plain JSON even though the URL ends in `.json.gz`. Never gunzip it.
- A test file's `c` field is `[passingSubtests, totalSubtests]`. Never divide by a zero total.
- Statuses: `P` and `O` pass, `S` skip, `PF` precondition failed, `F` fail, `E` error, `T` timeout, `C` crash. An unknown letter is neither pass nor fail and must be reported, not guessed.
- Second person, present tense in user-facing copy. No marketing adjectives.
- Conventional Commits, one concern each.

## Review Focus

- A 14 MB summary parses without rewriting every record into a new object graph. Keep pass-through fields, do not clone.
- A run whose newest entry is partial or filtered still renders, with its revision and timestamp shown.
- A failing file with `total == 0` never produces `NaN` or counts as a pass.
- An unknown status letter appears in a visible bucket instead of disappearing.
- An empty or unreachable run list exits non-zero with a message that names the URL.

---

### Task 1: wpt.fyi client

**Files:**
- Create: `package.json`, `src/wpt.mjs`, `test/wpt.test.mjs`, `test/fixtures/runs.json`
- Test: `test/wpt.test.mjs`

**Interfaces:**
- Produces: `listRuns({ maxCount = 5, fetchImpl = fetch } = {}) -> Promise<Run[]>`, `fetchSummary(run, { fetchImpl = fetch } = {}) -> Promise<object>`
- `Run = { id, revision, browserVersion, createdAt, resultsUrl }`

- [ ] **Step 1: Record the fixture.** Save a trimmed `api/runs?product=ladybird&max-count=3` response to `test/fixtures/runs.json`, keeping `id`, `browser_version`, `revision`, `created_at`, `results_url`.
- [ ] **Step 2: Write failing tests.** `listRuns` returns runs newest first and maps the five fields; a non-200 response rejects with the status and URL in the message.
- [ ] **Step 3: Run `node --test test/wpt.test.mjs`.** Expect failure: module not found.
- [ ] **Step 4: Implement `src/wpt.mjs`** with `fetchImpl` injection so tests pass a stub.
- [ ] **Step 5: Run the test.** Expect pass.
- [ ] **Step 6: Commit** `feat: fetch ladybird wpt runs`.

### Task 2: normalize and aggregate

**Files:**
- Create: `src/normalize.mjs`, `src/aggregate.mjs`, `test/normalize.test.mjs`, `test/aggregate.test.mjs`, `test/fixtures/summary.json`
- Test: `test/normalize.test.mjs`, `test/aggregate.test.mjs`

**Interfaces:**
- Produces: `normalize(raw) -> FileRecord[]`, `aggregate(records) -> Summary`
- `FileRecord = { path, status, passing, total, failing }`
- `Summary = { fileCount, statusCounts, subtestsPassing, subtestsTotal, directories: DirRow[], unknownStatuses: string[] }`
- `DirRow = { name, fileCount, failingFiles, subtestsPassing, subtestsTotal, failingSubtests }`

- [ ] **Step 1: Fixture.** `test/fixtures/summary.json` holds ~40 real entries covering `P`, `O`, `F`, `E`, `T`, `C`, `S`, a zero-total file, and one unknown status `X`.
- [ ] **Step 2: Failing tests.** `normalize` computes `failing = total - passing`; `aggregate` counts `P` and `O` as passing files, groups by top-level directory, puts `X` in `unknownStatuses`, and returns `subtestsTotal` without NaN.
- [ ] **Step 3: Implement** both modules as pure functions.
- [ ] **Step 4: Run tests.** Expect pass.
- [ ] **Step 5: Commit** `feat: aggregate wpt results by directory`.

### Task 3: clustering

**Files:**
- Create: `src/cluster.mjs`, `test/cluster.test.mjs`
- Test: `test/cluster.test.mjs`

**Interfaces:**
- Produces: `clusterFailures(records, { minFailing = 20 } = {}) -> Cluster[]`
- `Cluster = { key, directory, label, files: string[], failingFiles, failingSubtests }`

- [ ] **Step 1: Failing tests.** `foo-001.html` and `foo-002.html` in `/webnn/ops/` share a key; a `?query` variant shares it; a cluster below `minFailing` with one file is dropped; a cluster with two files is kept even below the threshold; results sort by `failingSubtests` then `failingFiles`.
- [ ] **Step 2: Implement** stem stripping (query, `.any.js`, `.window.js`, `.https.html`, trailing `-NNN`) and grouping by first two segments plus stem.
- [ ] **Step 3: Run tests.** Expect pass.
- [ ] **Step 4: Commit** `feat: cluster failing tests by likely cause`.

### Task 4: run-to-run diff

**Files:**
- Create: `src/diff.mjs`, `test/diff.test.mjs`
- Test: `test/diff.test.mjs`

**Interfaces:**
- Produces: `diffDirectories(previous, current) -> DirDelta[]`, `DirDelta = { name, before, after, delta }`, where `before` and `after` are failing subtests. Directories present in only one side use `0` for the other.

- [ ] **Step 1: Failing tests.** A directory that drops from 100 to 40 failing subtests yields `delta: -60`; a new directory yields `before: 0`; a removed directory yields `after: 0`; output sorts by absolute delta.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Run tests.** Expect pass.
- [ ] **Step 4: Commit** `feat: diff directories between runs`.

### Task 5: static page

**Files:**
- Create: `src/render.mjs`, `test/render.test.mjs`
- Test: `test/render.test.mjs`

**Interfaces:**
- Produces: `render({ run, summary, clusters, delta, previousRun, generatedAt }) -> { html, json }`

- [ ] **Step 1: Failing tests.** The HTML contains the revision, the subtest ratio formatted to two decimals, one row per top directory, and the revision of the previous run when present; `json` round-trips through `JSON.parse` and holds the same numbers; HTML escapes a `<script>` in a test path.
- [ ] **Step 2: Implement** a single self-contained document: inline CSS, system font stack, no external requests, no JS required.
- [ ] **Step 3: Run tests.** Expect pass.
- [ ] **Step 4: Commit** `feat: render the worklist page`.

### Task 6: CLI and real run

**Files:**
- Create: `src/cli.mjs`, `README.md`
- Modify: `package.json` (add `bin` and `scripts`)
- Test: `test/cli.test.mjs`

**Interfaces:**
- Produces: `node src/cli.mjs fetch`, `node src/cli.mjs build`, `node src/cli.mjs all`.
- `data/runs/<revision>.json` holds `{ run, records }`; `data/cache/` is gitignored.

- [ ] **Step 1: Failing test.** `build` over two stored fixtures writes `site/index.html` and `site/index.json` into a temp dir; with no stored runs it exits non-zero and names the missing directory.
- [ ] **Step 2: Implement** the three commands with `--data` and `--site` overrides.
- [ ] **Step 3: Run the suite.** `node --test` — expect all pass.
- [ ] **Step 4: Run `node src/cli.mjs all` against the live API.** Confirm the page reports `2,181,754 / 2,254,258` subtests and lists `css`, `html`, `webnn` as the largest gaps.
- [ ] **Step 5: Take a screenshot of `site/index.html`** and check the layout at 1280 and 390 wide.
- [ ] **Step 6: Commit** `feat: add fetch and build commands`.
