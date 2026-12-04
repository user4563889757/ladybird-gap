# ladybird-gap

Rank Ladybird's Web Platform Test results into a worklist you can act on.

Ladybird does not accept pull requests from non-maintainers, but it does ask for
bug reports, reduced test cases, and standards work. This tool answers the
question that comes first: where does a fix pay off most?

It reads the latest Ladybird run from [wpt.fyi](https://wpt.fyi), groups failing
tests that probably share a cause, and writes one static page.

## What the page shows

- Run totals: files, passing, failing, errors, timeouts, crashes, and the
  subtest pass ratio.
- The largest directory gaps, with the change since the previous stored run.
- Clusters of failing files whose names share a directory and stem. A cluster
  is a hint that one missing feature sits behind many tests.
- Timeouts and crashes, listed in full up to 200 of each. These are usually
  single-engine bugs and the cheapest place to start.

## Requirements

Node 22 or newer. No dependencies, no account, no key.

## Use

```sh
node src/cli.mjs fetch   # download the newest Ladybird run into data/runs/
node src/cli.mjs build   # write site/index.html and site/index.json
node src/cli.mjs all     # both
```

`fetch` stores the normalized run under `data/runs/<revision>.json` and the raw
summary under `data/cache/`, which is gitignored. `build` always uses the newest
stored run and compares it with the one before it.

Flags: `--data DIR` and `--site DIR` change the two directories.

## What it reads

The wpt.fyi runs API, filtered to `product=ladybird`, then the `summary_v2`
file for the newest run. That file is a JSON object keyed by test path, with a
status letter and a `[passing, total]` subtest count. The URL ends in
`.json.gz` but the body is plain JSON.

Statuses are passed through unchanged: `P` and `O` are harness passes, `S`
skips, `PF` is a precondition failure, `F` fails, `E` errors, `T` times out, `C`
crashes. `O` means the harness finished; the file can still contain failing
subtests,
so a file counts as failing when it has any failing subtest or a harness status
of `F`, `E`, `T`, or `C`. Any letter outside that set is reported in
`index.json` under `unknownStatuses` rather than guessed at.

## How ranking works

Directories sort by failing subtests. A file counts as failing when it has any
failing subtest or a harness status of `F`, `E`, `T`, or `C`; an `O` file with
partial failures therefore counts. Clusters group failing files by the first
two path segments and the filename stem after removing variants (`.any.js`,
`.https.html`, `.tentative`) and numeric suffixes (`-001`). A cluster needs at
least 20 failing subtests, or at least two files, to appear.

The ranking is a reading aid, not a diagnosis. A cluster can join two unrelated
bugs that happen to share a prefix.

## Tests

```sh
node --test
```

Tests use recorded fixtures and never touch the network. The fixtures come from
the 2026-12-03 Ladybird run.

## Not affiliated

This is an independent project. It is not affiliated with the Ladybird Browser
Initiative or the Web Platform Tests project. Test results come from wpt.fyi.

## Hosting

`site/` is plain static files. Serve it from any static host, or from a tunnel
while you evaluate it. Nothing in the page calls out to another origin.

## Limits

- One product only. Multi-browser comparison ("passes in Chrome and Firefox,
  fails in Ladybird") is not implemented.
- History is whatever is stored locally. There is no database.
- The page caps the directory table at 30 rows, clusters at 40, and the timeout
  and crash lists at 200 entries each. `index.json` holds every directory and
  cluster; the full per-file set is in `data/runs/<revision>.json`.
