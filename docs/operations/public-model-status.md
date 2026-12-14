# Public Model Status

The status shown on the public dashboard is a **read-only service projection**. It is not the same thing as isolate-local scheduling state and must never become a routing input.

## Two distinct concepts

### Runtime availability

`src/runtime/availability.ts` summarizes what the current Worker isolate knows about candidate availability: Tier 1 observation/cooldown state, plus Tier 2 reliability state.

Scheduler and reliability logic may use these runtime states.

### Public model status

`src/runtime/model-status.ts` combines current runtime availability with persisted recent-success evidence so the public page does not falsely mark every model "unobserved" after an isolate restart.

Data flow is one-way:

```text
Runtime state + D1 observability
            ↓
Public model status
            ↓
Dashboard HTML
```

Public model status never feeds back into Scheduler, Reliability, Transport, Protocol, Conversion, Hedge, Cooldown, or Failover.

## Dashboard display allowlist

`AIG_DASHBOARD_MODELS` is an optional, non-secret Worker **text variable** controlling which logical models display individually on the public dashboard.

Example:

```text
AIG_DASHBOARD_MODELS=Code-Ultra,Code-Max,Code-Pro,Ultra,Max,Pro,Air
```

Rules:

- unset or empty → show the full public model catalog;
- set → show only matching public models in **model status**;
- matching is case-insensitive with surrounding whitespace trimmed;
- logical models keep their official casing in the UI;
- unknown names are ignored and never generate fake rows;
- duplicates are removed;
- CSV order in the configuration is the model-status display order.

This variable affects display only. It **never** changes `/v1/models`, the model registry, access-key allowlists, routing, model-family fallback, health judgment, D1 collection, or aggregated token/request totals. In the **model usage** panel it controls which logical models may appear as named rows; usage outside the allowlist rolls up into "Other" without removal from totals. Existing `AIG_MODELS_CONFIG` visibility rules apply first, so this allowlist cannot re-expose models hidden by registered configuration.

## Statuses

The public status currently has five states:

| Status | UI label | Meaning |
| --- | --- | --- |
| `available` | Available | At least one current path is usable, or success evidence within 24 hours supports a fresh/unobserved isolate |
| `fluctuating` | Degraded | All current candidates are explicitly marked unavailable, but the model has success evidence within 24 hours |
| `no_recent` | No recent records | No currently-usable path and no success records within 24 hours, but success records exist in the 7-day retained history |
| `no_record` | No records | The model is configured/published, but no success evidence exists in the retained statistics window |
| `down` | Down | No servable candidate exists, or every servable candidate is explicitly marked unavailable, with no recent success evidence |

When persisted recent-success records prove a model has been serving, a cold isolate with no local Tier 1 TTFT samples must never be misjudged as a global outage.

## Success evidence

The persisted-evidence path reuses the token-usage store under `src/observability/token-usage-store.ts` and its submodules. The model-status projection queries **successfully delivered request** evidence per model directly from the existing D1 aggregates instead of building a second health database.

Two time windows are used:

- recent evidence: 24 hours;
- historical evidence: the 7-day retention window (per model).

A per-model row satisfying `requests > 0` means at least one real request was successfully delivered in that time bucket. Upstream retries, fallbacks, and hedge attempts themselves never produce public success evidence.

Success evidence and TTFT samples are unaffected by `AIG_TOKEN_D1_SAMPLE_PCT`; that variable controls only model-level token and physical-attempt detail. When there are no recent write failures, the first successful delivery immediately triggers the current isolate's commit attempt; later events batch by default on five-minute windows; accumulating 500 events can trigger early, and an aggregate read after the window expires can also commit pending batches. D1 write failures keep a 60-second retry backoff. Uncommitted batches can still be lost on isolate reclamation; old data is never backfilled.

## TTFT display

The dashboard also shows per-model TTFT aggregates for the same last-24-hours window:

- `P50` requires at least 5 successful TTFT samples;
- `P95` requires at least 20 successful TTFT samples;
- `samples` is `successful_ttft_count` (successfully delivered requests that recorded a TTFT sample).

TTFT is presented as bucket boundaries rather than fabricated precise values. The open-ended last bucket renders as `>=10s`.

These aggregates are display and observability data only. They never feed back from D1 into candidate scoring, nor replace the Tier 1 isolate-local passive TTFT the scheduler uses.

## D1 failure behavior

As a display feature, public status fails open:

- no D1 binding → continue with runtime evidence only;
- D1 read failure → continue without persisted evidence;
- empty recent-evidence query → never fabricate success;
- TTFT query failure → keep the model row and status, rendering missing TTFT values;
- when TTFT is unqueryable, value tooltips say statistics are unavailable rather than claiming no samples;
- display-layer failures must never break the request-routing hot path.

D1 problems must never automatically mark every model available or unavailable.

## Privacy boundary

The public projection exposes only the model-level aggregate service facts the dashboard needs: logical model id, public status, bucketed P50/P95, sample counts, and aggregated usage views.

The following must never be exposed:

- node ids;
- provider/tier/protocol/surface internals;
- upstream base URLs or credentials;
- internal cooldown/failure reasons;
- per-node/per-account TTFT or scheduler state;
- request bodies or user data.

The public-status contract exists to serve display, not operator troubleshooting.

## Performance boundary

Recent model evidence and TTFT aggregates load as shared dashboard query/cache inputs rather than one database query per node/model. Public status always stays outside the scheduler hot path.

## Source files

- `src/runtime/availability.ts` — isolate-local availability projection.
- `src/runtime/model-status.ts` — public five-state judgment logic.
- `src/dashboard/model-status-view.ts` — dashboard allowlist, P50/P95/sample-count rendering.
- `src/observability/token-usage-store.ts` and `src/observability/token-usage-store/` — persisted success/TTFT/usage access.
- Dashboard-related modules — display only.

Any future status signal intended to influence routing must be designed as an independent reliability feature and must never quietly reuse this public projection.
