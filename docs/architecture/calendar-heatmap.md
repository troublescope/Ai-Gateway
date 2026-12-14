# Calendar Heatmap Abstraction

> The dashboard heatmap is a single component with two modes. Both modes share the same date, weekday, month, and data-processing logic, but compute their time range differently. The two must never be mixed.

## The two modes

| Mode | Time range | Columns | Year padding | Use |
|---|---|---|---|---|
| `rolling-52-weeks` | Current week + previous 51 weeks | Exactly **52** columns | N/A — future dates of the current week only | Recent activity (default) |
| `calendar-year` | Jan 1 to Dec 31 of a given year | Computed dynamically (52 / 53 / 54) | Layout placeholders at year start/end | Historical year review |

## Shared parts

- **`HeatmapDay`**: the structure of each cell. Every cell carries `date` (YYYY-MM-DD, the business key), `value` (number or `null`), `weekIndex`, and `weekdayIndex`, plus two marker fields, `inRange` / `isFuture`, which distinguish "no business data here" from "no activity".

- **Monday is the first day of the week.** Monday = 0, Sunday = 6, converted internally as `(Date.getDay() + 6) % 7`, because `Date.prototype.getDay()` gives Sunday = 0.

- **Display timezone (UTC+8).** The whole module runs in the display timezone; mixing UTC and local-time calculations shifts dates, weekdays, and month positions. There is exactly one place converting UTC milliseconds to a YYYY-MM-DD string (`isoDayUtc8` in `src/dashboard/heatmap.ts`).

- **Month labels.** Each label anchors to the **week column containing the 1st of that month**, not to the column whose Monday falls in that month. That way, "Sep" still lands in the correct column when a month starts mid-week. Labels belong to date semantics: the renderer **never** drops a label at the left or right edge (for example, September anchored to the last rolling column) — layout problems are solved in CSS.

- **Shared week-column layout.** The `.months` row and the `.heatmap` grid use the **same** CSS grid week tracks (the caller inlines the `--week-count` variable; both rules use `grid-template-columns:repeat(var(--week-count, 52), 1fr)`). Tracks are `1fr`, so the heatmap fills the content width (cells stretch, height stays 10px); therefore a label's inline `grid-column` lands exactly on its week column. `display:flex` with `justify-content:space-between` would silently ignore that anchoring and is prohibited by contract.

- **Cells carry their position.** Every rendered cell carries `data-week` / `data-weekday` and sets its inline `grid-column` / `grid-row` position explicitly from the `HeatmapDay` itself. Layout never depends on DOM order or `grid-auto-flow`, so the 52 / 53 / 54-column grids all use one renderer. CSS distinguishes three visual states: a genuinely zero-activity day (level-0 background), a future date (`data-future="1"`, left blank), and out-of-range padding (`data-inrange="0"`, nearly transparent).

- **Look up data by date, not position.** The renderer reads the `daily` Map by the cell's `date` key. Business data must never be looked up by visual position.

## Usage-metric semantics

The heatmap's data structure deliberately mixes two metrics, because it answers two different public questions:

```ts
Map<string, { total: number, requests: number }>
```

- `total` is physical upstream token consumption reported by upstreams. When an upstream reports usage, retries, protocol/model fallbacks, and hedge work still count toward token consumption.
- `requests` is **successfully delivered requests**. Internal retry/fallback/hedge dispatches do not themselves increase the public "requests" count.
- The per-model usage breakdown may show physical upstream call counts separately in tooltips. That physical-attempt dimension must not replace the heatmap/public request count.
- Missing upstream token usage is recorded separately and is never estimated just to make the heatmap look complete.

The reader in `src/observability/token-usage-store/upstream-queries.ts` implements this split: token fields come from `upstream_total_tokens`, while the request count of the activity series comes from delivered `requests`.

## Token-data freshness contract

The heatmap's business-data sources are deliberately split by freshness:

- **Today and the six preceding UTC+8 calendar days** are rebuilt from `token_usage_hourly` on every dashboard read. As long as hourly data is retained it is authoritative, so a stale daily cron snapshot cannot make yesterday's token total drop after midnight.
- **Older dates** come from `token_usage_daily`, the materialized long-term history used by the 52-week view.
- **Days before the seventh never overwrite with hourly data.** Hourly retention is a rolling seven-day window, so that day's early-morning data may already have been cleaned up; using it could underestimate a complete historical day.
- If the daily table is unavailable or empty, the reader falls back to all retained hourly history. If the hourly overlay fails while daily history exists, the dashboard degrades to the materialized snapshot instead of failing the whole block.

This boundary lets the recent window self-heal while keeping historical totals stable after hourly retention expires.

## Parts the two modes do not share

| Concern | `rolling-52-weeks` | `calendar-year` |
|---|---|---|
| Range start | `currentWeekStart - 51 weeks` | `YYYY-01-01` |
| Range end | `currentWeekStart + 6 days` | `YYYY-12-31` |
| Year-padding cells | N/A | Present (previous December / next January) |
| Future-date cells | Present (rest of current week) | Present (rest of current year) |
| `inRange` semantics | `iso >= rangeStartIso` | `iso >= rangeStart && iso <= rangeEnd` |
| `isFuture` semantics | `iso > today` | `iso > today` (meaningful only within range) |
| Column count | Exactly 52 | Derived (depends on year layout) |
| Month labels | Every month start in the window | Exactly 12 (1..12) |

## Three cell states — never merge them

The two booleans are independent:

| `inRange` | `isFuture` | Meaning | `value` |
|---|---|---|---|
| `true` | `false` | Active day | Business value (or `0`) |
| `true` | `true` | In range but after today | `null` |
| `false` | (N/A) | Layout padding | `null` |

Do not render all of these states as `value = 0`. Zero is a real value (no activity that day). `null` means "by design, we have no business data for this day" — it keeps the cell visually blank and does not interfere with maximum/level computation.

## API

```ts
buildCalendarHeatmap({
  mode: 'rolling-52-weeks' | 'calendar-year',
  today: number | Date,                  // UTC milliseconds or a Date instance
  year?: number,                          // required for `calendar-year` mode
  data?: Map<string, { total: number, requests: number }>,
  valueKey?: 'total' | 'requests',
}): {
  weeks: HeatmapDay[][],                  // [weekIndex][weekdayIndex]
  monthLabels: { year, month, weekIndex }[],
  rangeStart: 'YYYY-MM-DD',
  rangeEnd: 'YYYY-MM-DD',
  mode,
}
```

The renderer (`src/dashboard/heatmap-view.ts`) is the single source of truth for HTML output. It emits one `<i class="cell" ...>` per day with `data-week`, `data-weekday`, explicit inline `grid-column` / `grid-row` positions, `data-level`, `data-date`, `data-future`, `data-inrange`, `data-tooltip`, and `aria-label` attributes. The dashboard tooltip layer and CSS hook in through these attributes without touching date/weekday logic. Month labels render as `<span style="grid-column:N">Sep</span>` — a real grid position inside the shared `.months` week tracks.

## Tests

Tests live in the central test pack; heatmap-related tests have been merged into `action-worker:tests/packs/ai-gateway/dashboard-test.mjs`:

- Utility-function contract (formerly the `calendar-heatmap-test.mjs` section): rolling-52-weeks, calendar-year (including exact column counts for 54-column years), month-label anchoring, month boundaries, leap years, UTC+8 day boundaries, in-range/out-of-range/future/historical boundaries.
- HTML-output contract (formerly the `calendar-heatmap-view-test.mjs` section): cell counts, level quantization, future-cell tooltips, explicit cell positions, right-edge label retention, attribute sets.
- C01–C15 normative table (formerly the `calendar-heatmap-contract-test.mjs` section): 52 columns, Monday-first, YYYY-MM-DD keys, future ≠ zero, monthStart anchoring, no edge loss, exact calendar-year column counts, padding/future/historical semantics, UTC+8 boundaries, renderer/builder column agreement, shared `--week-count` CSS grid.

The "364 cells / 12 month labels" adapter contract is preserved through the thin `buildHeatmap` adapter; related tests are in `action-worker:tests/packs/ai-gateway/usage-accounting-test.mjs`.
