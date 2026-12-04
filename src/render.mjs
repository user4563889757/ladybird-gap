const number = new Intl.NumberFormat("en-US");

function formatNumber(value) {
  return number.format(value ?? 0);
}

function formatRatio(passing, total) {
  if (!total) {
    return "—";
  }
  return `${((passing / total) * 100).toFixed(2)}%`;
}

const timestampFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? String(value) : timestampFormat.format(date);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function countOf(value, singular) {
  return `${formatNumber(value)} ${value === 1 ? singular : `${singular}s`}`;
}

function formatDelta(value) {
  if (value === undefined || value === null) {
    return { text: "—", className: "flat" };
  }
  if (value === 0) {
    return { text: "no change", className: "flat" };
  }
  return {
    text: `${value > 0 ? "+" : "-"}${formatNumber(Math.abs(value))}`,
    className: value > 0 ? "worse" : "better",
  };
}

function renderTotals(summary) {
  const rows = [
    ["Test files", formatNumber(summary.fileCount)],
    ["Passing files", formatNumber(summary.passingFiles)],
    ["Failing files", formatNumber(summary.failingFiles)],
    ["Errors", formatNumber(summary.statusCounts.E ?? 0)],
    ["Timeouts", formatNumber(summary.statusCounts.T ?? 0)],
    ["Crashes", formatNumber(summary.statusCounts.C ?? 0)],
  ];

  return `<dl class="totals">
${rows
  .map(
    ([label, value, extra]) => `  <div>
    <dt>${escapeHtml(label)}</dt>
    <dd>${escapeHtml(value)}${extra ? ` <span class="ratio">${escapeHtml(extra)}</span>` : ""}</dd>
  </div>`,
  )
  .join("\n")}
</dl>`;
}

function renderDirectories(summary, delta, previousRun) {
  const byName = new Map(delta.map((row) => [row.name, row.delta]));
  const totalFailing = summary.directories.reduce((sum, row) => sum + row.failingSubtests, 0);
  const worst = Math.max(1, ...summary.directories.map((row) => row.failingSubtests));
  const shown = summary.directories.slice(0, 30);
  const rest = summary.directories.slice(30);

  const compare = Boolean(previousRun);
  const rows = shown.map((row) => {
    const change = formatDelta(byName.get(row.name));
    const share = totalFailing ? (row.failingSubtests / totalFailing) * 100 : 0;
    const bar = Math.round((row.failingSubtests / worst) * 100);
    return `      <tr data-directory="${escapeHtml(row.name)}">
        <th scope="row">${escapeHtml(row.name)}</th>
        <td data-label="Failing subtests">
          <span class="figure">${formatNumber(row.failingSubtests)}</span>
          <span class="bar" aria-hidden="true"><span style="width:${bar}%"></span></span>
        </td>
        <td data-label="Share of gap">${share.toFixed(1)}%</td>
        <td data-label="Failing files">${formatNumber(row.failingFiles)}</td>${
          compare
            ? `\n        <td data-label="Change" class="${change.className}">${change.text}</td>`
            : ""
        }
      </tr>`;
  });

  const remainder = rest.length
    ? `  <details class="rest">
    <summary>All ${formatNumber(summary.directories.length)} directories</summary>
    <ul>
${rest
  .map(
    (row) =>
      `      <li><span>${escapeHtml(row.name)}</span><span>${formatNumber(row.failingSubtests)}</span></li>`,
  )
  .join("\n")}
    </ul>
  </details>`
    : "";

  return `<div class="tablewrap">
  <table class="dirs">
    <caption>Top ${formatNumber(shown.length)} of ${formatNumber(summary.directories.length)} directories by failing subtests.${
      compare ? " Change compares with the previous stored run." : ""
    }</caption>
    <thead>
      <tr>
        <th scope="col">Directory</th>
        <th scope="col">Failing subtests</th>
        <th scope="col">Share of gap</th>
        <th scope="col">Failing files</th>${
          compare ? '\n        <th scope="col">Change</th>' : ""
        }
      </tr>
    </thead>
    <tbody>
${rows.join("\n")}
    </tbody>
  </table>
${remainder}
</div>`;
}

function renderClusters(clusters) {
  if (!clusters.length) {
    return `<p class="empty">No cluster crosses the threshold in this run. The directory table is the whole list.</p>`;
  }

  const shown = clusters.slice(0, 40);
  const items = shown.map((cluster) => {
    const files = cluster.files
      .slice(0, 20)
      .map((file) => `<li><code>${escapeHtml(file)}</code></li>`)
      .join("");
    const more =
      cluster.files.length > 20
        ? `<li class="more">and ${formatNumber(cluster.files.length - 20)} more</li>`
        : "";
    return `    <li data-cluster="${escapeHtml(cluster.key)}">
      <div class="cluster-head">
        <span class="cluster-label">${escapeHtml(cluster.label)}</span>
        <span class="cluster-score">${countOf(cluster.failingSubtests, "subtest")} · ${countOf(cluster.failingFiles, "file")}</span>
      </div>
      <details>
        <summary>Show files</summary>
        <ul class="files">${files}${more}</ul>
      </details>
    </li>`;
  });

  const rest =
    clusters.length > shown.length
      ? `<p class="note">Showing the 40 largest of ${formatNumber(clusters.length)} clusters. The JSON file holds all of them.</p>`
      : "";

  return `<ol class="clusters">
${items.join("\n")}
  </ol>
  ${rest}`;
}

function renderProblems(records) {
  const group = (status) => records.filter((record) => record.status === status);
  const timeouts = group("T");
  const crashes = group("C");

  const list = (items) => {
    if (!items.length) {
      return `<p class="empty">None in this run.</p>`;
    }
    const shown = items.slice(0, 200);
    return `<ul class="paths">${shown
      .map((record) => `<li><code>${escapeHtml(record.path)}</code></li>`)
      .join("")}</ul>${
      items.length > shown.length
        ? `<p class="note">First 200 of ${formatNumber(items.length)}. The stored run file holds the rest.</p>`
        : ""
    }`;
  };

  return `<div class="problems">
    <section>
      <h3>Timeouts <span>${formatNumber(timeouts.length)}</span></h3>
      <p class="lede">Usually one missing API or one wait loop. Start here when you want a small, contained fix.</p>
      ${list(timeouts)}
    </section>
    <section>
      <h3>Crashes <span>${formatNumber(crashes.length)}</span></h3>
      <p class="lede">Each crash is a single-engine bug. Run it under a debugger before reading the test.</p>
      ${list(crashes)}
    </section>
  </div>`;
}

const STYLES = `
:root {
  color-scheme: light;
  --paper: #f4f5f6;
  --surface: #ffffff;
  --ink: #191a1d;
  --muted: #5b5c64;
  --rule: #dcdfe3;
  --accent: #2c4a86;
  --accent-soft: #dfe5f1;
  --better: #1d6a45;
  --worse: #a03221;
  --radius: 4px;
  --sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, "SFMono-Regular", "Cascadia Mono", Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font: 16px/1.5 var(--sans);
  border-top: 3px solid var(--accent);
}
::selection { background: var(--accent-soft); color: var(--ink); }
a { color: var(--accent); text-underline-offset: 0.18em; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 2px; }
code { font-family: var(--mono); font-size: 0.86em; }
.skip { position: absolute; left: -9999px; }
.skip:focus { left: 1rem; top: 1rem; background: var(--surface); padding: 0.5rem 0.75rem; z-index: 2; }
.wrap { max-width: 1180px; margin: 0 auto; padding: 0 1.5rem; }

.masthead { padding: 2.25rem 0 1.25rem; border-bottom: 1px solid var(--rule); }
.masthead h1 { margin: 0; font-size: 1.5rem; line-height: 1.2; letter-spacing: -0.015em; }
.runline { margin: 0.4rem 0 0; color: var(--muted); font-size: 0.875rem; }
.runline code { color: var(--ink); }
.subtests { margin: 0.55rem 0 0; color: var(--muted); font-size: 0.875rem; font-variant-numeric: tabular-nums; }
.subtests strong { color: var(--ink); font-size: 1.0625rem; font-weight: 650; letter-spacing: -0.01em; }

main { padding: 1.75rem 0 3rem; }
section { margin-top: 2.25rem; }
section:first-of-type { margin-top: 0; }
h2 { margin: 0 0 0.35rem; font-size: 0.8125rem; font-weight: 650; letter-spacing: 0.09em; text-transform: uppercase; color: var(--muted); }
h3 { margin: 0; font-size: 1.0625rem; font-weight: 650; letter-spacing: -0.01em; }
h3 span { color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; }
.lede { margin: 0.3rem 0 1rem; color: var(--muted); font-size: 0.9375rem; max-width: 62ch; }

.totals {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0;
  margin: 0;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
}
.totals div { padding: 0.85rem 1rem; border-left: 1px solid var(--rule); }
.totals div:first-child { border-left: 0; }
.totals dt { color: var(--muted); font-size: 0.75rem; letter-spacing: 0.05em; text-transform: uppercase; }
.totals dd { margin: 0.15rem 0 0; font-size: 1.125rem; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.totals .ratio { display: block; color: var(--muted); font-size: 0.8125rem; font-weight: 400; }

.cols { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 2.5rem; margin-top: 2.5rem; align-items: start; }
.cols > section { margin-top: 0; }

.tablewrap { padding: 0.6rem; background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius); overflow: hidden; }
table { width: 100%; border-collapse: collapse; }
caption { text-align: left; padding: 0 0.4rem 0.7rem; color: var(--muted); font-size: 0.8125rem; border-bottom: 1px solid var(--rule); }
th, td { padding: 0.55rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
thead th { font-size: 0.75rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); border-bottom: 1px solid var(--rule); }
thead th:first-child, tbody th { text-align: left; }
tbody th { font-weight: 550; }
tbody tr + tr th, tbody tr + tr td { border-top: 1px solid var(--rule); }
tbody tr:hover { background: #fcfbf8; }
.figure { display: inline-block; min-width: 4.2em; }
.bar { display: block; height: 3px; margin-top: 0.35rem; background: var(--accent-soft); border-radius: 2px; overflow: hidden; }
.bar > span { display: block; height: 100%; background: var(--accent); }
.better { color: var(--better); }
.worse { color: var(--worse); }
.flat { color: var(--muted); }

.rest { border-top: 1px solid var(--rule); }
.rest > summary { padding: 0.6rem 0.4rem; font-size: 0.8125rem; }
.rest ul { list-style: none; margin: 0; padding: 0 0.4rem 0.75rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.1rem 1.5rem; }
.rest li { display: flex; justify-content: space-between; gap: 0.75rem; padding: 0.3rem 0; font-size: 0.8125rem; border-bottom: 1px dotted var(--rule); }
.rest li span:last-child { color: var(--muted); font-variant-numeric: tabular-nums; }

.clusters { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius); }
.clusters > li { padding: 0.7rem 0.9rem; }
.clusters > li + li { border-top: 1px solid var(--rule); }
.cluster-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.25rem 1rem; }
.cluster-label { font-weight: 550; font-family: var(--mono); font-size: 0.8125rem; overflow-wrap: anywhere; }
.cluster-score { color: var(--muted); font-size: 0.8125rem; white-space: nowrap; font-variant-numeric: tabular-nums; }
details { margin-top: 0.3rem; }
summary { cursor: pointer; color: var(--muted); font-size: 0.8125rem; }
summary:hover { color: var(--ink); }
.files, .paths { margin: 0.4rem 0 0; padding-left: 1.1rem; }
.files li, .paths li { margin: 0.15rem 0; overflow-wrap: anywhere; }
.files li::marker, .paths li::marker { color: var(--muted); }
.more, .note { color: var(--muted); font-size: 0.8125rem; }
.note { margin: 0.6rem 0 0; }
.empty { color: var(--muted); font-size: 0.9375rem; margin: 0; }

.problems { display: grid; grid-template-columns: 1fr 1fr; gap: 2.5rem; margin-top: 2.5rem; }
.paths { max-height: 22rem; overflow: auto; }

footer { border-top: 1px solid var(--rule); padding: 1.25rem 0 2.5rem; color: var(--muted); font-size: 0.8125rem; }
footer p { margin: 0.25rem 0; max-width: 70ch; overflow-wrap: anywhere; }

@media (max-width: 900px) {
  .totals { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .totals div { border-left: 0; }
  .totals div:not(:nth-child(3n + 1)) { border-left: 1px solid var(--rule); }
  .totals div:nth-child(n + 4) { border-top: 1px solid var(--rule); }
  .cols, .problems { grid-template-columns: 1fr; gap: 2rem; }
}
@media (max-width: 620px) {
  .wrap { padding: 0 1rem; }
  .totals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .totals div { border-left: 0; }
  .totals div:nth-child(even) { border-left: 1px solid var(--rule); }
  .totals div:nth-child(n + 3) { border-top: 1px solid var(--rule); }
  thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  caption { display: block; width: 100%; border-bottom: 1px solid var(--rule); }
  table, tbody, tr, th, td { display: block; width: 100%; }
  tbody tr { padding: 0.6rem 0; }
  tbody tr + tr { border-top: 1px solid var(--rule); }
  tbody th, td { padding: 0.15rem 0.4rem; text-align: left; }
  tbody th { font-size: 1rem; }
  td::before { content: attr(data-label); display: inline-block; min-width: 9rem; color: var(--muted); font-size: 0.8125rem; }
  .bar { max-width: 16rem; }
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; }
}
`;

/**
 * @param {{
 *   run: object,
 *   summary: object,
 *   clusters: Array<object>,
 *   delta: Array<object>,
 *   previousRun: object | null,
 *   generatedAt: string,
 *   records?: Array<object>,
 * }} input
 */
export function render({
  run,
  summary,
  clusters,
  delta,
  previousRun,
  generatedAt,
  records = [],
}) {
  const generatedLabel = formatTimestamp(generatedAt);

  const previous = previousRun
    ? `Previous run <code>${escapeHtml(previousRun.revision)}</code> from ${escapeHtml(formatTimestamp(previousRun.createdAt))}.`
    : "This is the first stored run, so there is no change column yet.";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ladybird WPT gaps — ${escapeHtml(run.revision)}</title>
<style>${STYLES}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="masthead">
  <div class="wrap">
    <h1>Ladybird WPT gaps</h1>
    <p class="runline">
      Run <a href="${escapeHtml(run.resultsUrl)}"><code>${escapeHtml(run.revision)}</code></a>
      · Ladybird <code>${escapeHtml(run.browserVersion)}</code>
      · ${escapeHtml(formatTimestamp(run.createdAt))}
    </p>
    <p class="subtests">Subtests: ${formatNumber(summary.subtestsPassing)} of ${formatNumber(summary.subtestsTotal)} pass (<strong>${formatRatio(summary.subtestsPassing, summary.subtestsTotal)}</strong>).</p>
  </div>
</header>
<main id="main">
  <div class="wrap">
    <section aria-labelledby="totals-heading">
      <h2 id="totals-heading">This run</h2>
      ${renderTotals(summary)}
    </section>

    <div class="cols">
      <section aria-labelledby="dirs-heading">
        <h2 id="dirs-heading">Where the gap is</h2>
        <p class="lede">Largest failing-subtest counts first. A directory is worth reading when its count is high and its file count is low: that is one cause behind many tests.</p>
        ${renderDirectories(summary, delta, previousRun)}
      </section>

      <section aria-labelledby="clusters-heading">
        <h2 id="clusters-heading">Likely single causes</h2>
        <p class="lede">Failing files grouped by directory and filename stem. Treat a cluster as a hint, not a diagnosis.</p>
        ${renderClusters(clusters)}
      </section>
    </div>

    <section aria-labelledby="problems-heading">
      <h2 id="problems-heading">High-signal failures</h2>
      ${renderProblems(records)}
    </section>
  </div>
</main>
<footer>
  <div class="wrap">
    <p>Built ${escapeHtml(generatedLabel)} from the wpt.fyi summary for this run. ${previous}</p>
    <p>Clusters group failing files whose names share a directory and stem after removing variants and numeric suffixes. Status letters come from wpt.fyi unchanged; anything outside the known set is listed as unknown in the JSON.</p>
    <p>Source: <a href="${escapeHtml(run.resultsUrl)}">${escapeHtml(run.resultsUrl)}</a></p>
    <p>Independent project. Not affiliated with the Ladybird Browser Initiative or the Web Platform Tests project.</p>
  </div>
</footer>
</body>
</html>
`;

  const json = JSON.stringify(
    { run, previousRun, generatedAt, summary, clusters, delta },
    null,
    2,
  );

  return { html, json };
}
