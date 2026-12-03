# PRODUCT

## What it is

`ladybird-gap` reads a Ladybird Web Platform Test run and publishes a ranked
worklist as a static page. It runs from a checkout, writes `site/index.html`,
and needs no server, account, or key.

## Who it is for

A developer who wants to help Ladybird but cannot edit its tree, because the
project accepts no outside pull requests. They can still report bugs, write
reductions, and fix engine behaviour on their own fork. This page tells them
where a fix pays off most.

## The job

Answer, in under a minute: which directory gaps are largest, which failing
files probably share one cause, which files time out or crash, and what
changed since the last run.

## Success

The reader picks a cluster, opens the first file, and knows what to read next.
They do not have to scan 127,550 rows on wpt.fyi.

## Non-goals

No issue filing, no page reduction, no multi-browser comparison, no accounts,
no tracking, no client-side JavaScript.

## Mode

Operate. The visitor is in a task: scanning numbers and choosing where to
start. Familiarity, density, and precision outrank expression.

## Constraints

Static output, self-contained, readable without JavaScript. System fonts are
acceptable. One accent colour; semantic colour only for change. Every number
links back to the wpt.fyi run it came from.
