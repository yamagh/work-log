# Architecture Review — 2026-12-06

## Scope
Full-mode run over the work-log SPA (plain HTML + `app.js`, no build). Executed as 5
iteration cycles, each fixing one recurring friction and committing separately.

## Baseline (before changes)
- No test infrastructure, no package.json; verification was manual (`node --check`).
- `app.js` (~795 lines) mixed pure logic with DOM/state; duplicated helpers
  (`parseTime` vs `parseTimeFull`, inline weekday arrays, repeated
  focus/scroll-after-render pattern).

## Completed iterations (all committed on `main`)
| # | Change | Commit |
|---|--------|--------|
| 1 | Extracted pure time/date/format helpers into `lib/time.js`; unified `parseTime`/`parseTimeFull` (via `allowEndOfDay`); removed duplicated inline weekday arrays | `d89b16e` |
| 2 | Extracted localStorage persistence into `lib/store.js` (records, prefs, table-wide, timeline range) | `d0bffc5` |
| 3 | Extracted aggregation logic (`byDuration`, `totals`, `daySummary`, `daysInRange`, `ganttBars` + lane assignment, tick generators) into `lib/aggregate.js` | `4888a0d` |
| 4 | Deduplicated focus/scroll-after-render pattern into `focusCell`/`scrollRowIntoView` helpers | `15a6a17` |
| 5 | Extracted `escapeHtml`/`hashStr`/`colorForValue`/`uid` into `lib/util.js` | `a215939` |

## Verification
- `node --test test/` → 27 tests pass (time, store, aggregate, util).
- `node --check app.js` clean; classic scripts + `module.exports` shim keep file:// usage working.

## Follow-ups / remaining friction
- `app.js` remains a single ~700-line rendering/state file. A further split
  (list rendering / aggregation rendering / events) is possible but was not
  done: no concrete recurring friction remains beyond size, and the pure logic
  is now testable.
- No lint/format tooling; tests are node:test only.
- No ADR needed: no prior ADR conflicts; no deletions of existing behavior.

## Final Summary
5 iterations completed, all committed. No further recurring issues found; stopping.
