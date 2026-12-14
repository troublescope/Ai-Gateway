# Reliability Model

ai-gateway separates Tier 1's adaptive account/model state from the Tier 2/3 node state system. Except where explicitly recorded Cloudflare persistence primitives are involved, both are short-lived, best-effort runtime state.

Health and Prometheus diagnostics read generic in-flight counts and cooldown state through the read-only `RuntimeStateStore` projection; Tier 1 quota and model diagnostics retain their own dedicated semantics. Querying an unobserved node returns a default-state projection without creating isolate runtime entries.

## Tier 1 state

Tier 1 state lives only inside the isolate, deliberately scoped:

- **Account scope**: in-flight counts, account cooldowns, rate-limit recovery state, account health.
- **Model scope**: TTFT EWMA, failure/cooldown/half-open state, recovery state.
- **Upstream-model scope**: a cooldown ladder (5s, 20s, 80s, 5m, 20m, 30m) for provider "model not found" responses, so remapping a logical alias never inherits a stale 404; when a model ID keeps returning "not found" (including "no endpoints found for ..."), its retry frequency decays and is forgiven after its first success.
- **Provider + key-slot scope**: adaptive 429 cooldowns for a configured credential, stored per model by default and switched to the whole key when a second model on the same key is also rate-limited. Runtime node IDs are non-sensitive key-slot identifiers; raw credentials never enter adaptive-state keys.
- **Provider + upstream-model scope**: short-term 429 evidence from distinct keys, used as a soft ordering signal only when multiple independent credentials hit the same provider-side model at once.
- **Concurrency scope**: isolate, provider, shared-credential domain, node, and physical model each maintain local in-flight counts and learned soft concurrency caps. Leases record the scopes actually acquired and release them back idempotently, item by item.

Isolate restarts clear this adaptive state. The gateway makes no provider-level consistency claims.

The exception is **cross-isolate sharing of long cooldowns**: credential rejection (401), long-quota-exhaustion 429s (whole key), and 403s escalated to at least five minutes (single model), when their remaining time is at least five minutes, are written to the `tier1-cooldowns:v1` key (a JSON array `{node, model?, until, reason, quota?}`) in `TIER1_AFFINITY` KV. Every isolate reads once at its first Tier 1 request and at most once per five minutes after that (waiting at most ~50ms), adopting entries read without ever shortening a local cooldown; it writes only upon learning new information (an unshared entry, or pushing a shared deadline out by at least five minutes), so a run of failures on one key writes once and cannot exhaust the Workers Free 1,000/day KV write budget; adopted quota cooldowns still take the single recovery probe on expiry. Only these classes are shared because none of them ends early; minute-level rate-limit windows may be woken early by a peer key recovering, so they stay local. Sharing is best-effort: KV is eventually consistent, concurrent writes may lose entries, and the cost of loss is merely one extra failed request as before; a new isolate does not inherit 429 ladder levels.

## Runtime state interface

The Tier 1 adaptive runtime (`reliability/tier1-state.ts`) and the Tier 2/3 node state (`reliability/node-state.ts`) keep deliberately independent implementations and learning signals; they are not unified into a single backend. Upper layers that need state consume the unified `RuntimeStateStore` contract in `src/types/runtime-state.ts` through the projection in `src/reliability/runtime-state-store.ts`:

```text
runtimeStateStoreFor(node) -> { endpoint, account, model }
```

- `EndpointState`: availability, in-flight, cooldown, circuit breaker, health, TTFT/latency EWMA, last-used time.
- `AccountState`: disabled, cooldown, quota window, in-flight.
- `ModelState`: supported?, cooldown, failure state, TTFT EWMA, sample count.

Projections must be honest: fields a backend does not track are `null`, never fabricated (the Tier 1 runtime has no numeric health score and no endpoint-level circuit breaker; Tier 2/3 nodes have no per-account quota). Claim, release, result recording, and quota settlement remain the backend modules' and dispatch funnel's job — this contract is read-only. Redis, Durable Objects, and cross-isolate coordination stay out of scope and the coordination boundary is unchanged.

## Capacity signals

Provider capacity is learned from observed runtime evidence. The node schema has no `limits`, node RPM, or guessed per-node concurrency fields. A removed `limits` field is a hard schema boundary: any node still carrying it is invalid configuration, rejected rather than interpreted. Tier 1 likewise has no hard concurrency cap by default; `max_in_flight` in policy is an optional isolate-local operator guard for known per-account contracts.

Routing uses signals the gateway can actually observe:

- live in-flight work is by default a **soft** ordering signal, never a guessed hard cap;
- an explicit positive `max_in_flight` can hard-limit Tier 1 local admission under that policy; unset, `0`, or `null` means uncapped admission;
- real 429 responses produce key-level adaptive cooldown and recovery state;
- provider-reported quota windows (OpenAI/Anthropic rate-limit headers, subscription-window reset hints) land in isolate-local quota state: near-cap accounts are demoted in scoring; exhausted windows gate admission;
- when multiple independent keys hit the same shared capacity limit, provider-model 429 evidence adds bounded soft heat;
- passive TTFT, soft affinity, exploration, circuit-breaker/recovery state, and recent transient failures influence ordering and recovery;
- when live pressure is already high, optional hedge work is suppressed ahead of primary traffic.

`tier1-capacity.ts` projects request counts, token counts, and reset times from rate-limit headers together with short-window success rate, request throughput, and token-throughput observations into quota domains. Duplicate quota evidence from shared credentials merges by conservative remainder, never by addition; unknown quota stays `null` and joins scoring at neutral confidence. The capacity projection provides only bounded soft ordering signals; in `near_limit` state the capacity factor stays neutral and does not demote a key merely for still-usable free quota; when the provider reports zero remaining requests or tokens, existing admission still hard-rejects and is never overridden by prediction. Observations older than five minutes add no confidence, and quota-domain state retains at most 512 domains.

Tier 1 ordering uses quota-domain success rate and successful-request token throughput with independent observation confidence; token-throughput confidence rises only from successful samples having both positive duration and reported token usage. Scoring dedupes by quota domain before computing candidate median throughput, avoiding double-weighting shared-quota groups by node count. Failure probability, throughput differences, and remaining-budget urgency produce only bounded soft penalties, each constrained by its observation confidence; low-confidence candidates and candidates without upstream usage are never punished for speculated speed.

Request-body character count is only a finite complexity proxy: it reaches its weight-adjustment cap at 64,000 characters and never converts to estimated token counts. The signal slightly raises large requests' TTFT/throughput-difference weights. Remaining budget estimates completion time from candidate TTFT and observed successful-request throughput, softly adjusting ordering without excluding candidates early; actual attempt deadlines and hard eligibility conditions stay as they are. All observations come from existing request results, with no in-request remote queries.

Nodes may use the non-sensitive `quota_group` to explicitly express multi-credential shared quota under the same tier/provider/base URL; `physical_model_quota_groups` may declare independent domains, or override node-level domains, per physical model. They only mark operator-known quota boundaries and never infer provider limits. The default remains domains keyed by actually-identical credentials; unknown relations never merge. Request-count leases reserve uniformly inside a domain, confirm upon carrying upstream quota reports, and refund only when the report does not cover them and dispatch never took effect. Physical-model domains stay isolated from each other so one model's exhaustion signal never applies to other models on the same key. All state remains valid only inside the current isolate.

Adaptive concurrency control runs only inside the isolate and makes no per-request KV, D1, or Durable Object calls. Real 429s shrink the corresponding soft cap by model or shared-credential domain; persistently slowing successful samples also trigger shrinkage. After shrinkage, the mechanism waits out a recovery window and adds one concurrency slot per eight stable successes. Unknown capacity generates no guessed initial cap; explicit `max_in_flight` remains an additional local hard cap. The mechanism is not cross-isolate atomic rate limiting.

Gateway access groups authorize logical models and add no Tier 1 scoring factor. `max_in_flight` is deliberately never described as provider-global capacity: multiple Cloudflare isolates may each serve the same account independently. It is a local safety override and cannot replace adaptive 429/cooldown learning.

`AIG_ACCESS_KEY_RPM` is independent. It protects client gateway access keys, not provider/node capacity configuration.

## Quota lease

Provider-reported quota is a forecast, never a fact, and it never replaces reactive mechanisms. This lifecycle extends the existing claim/release slot tokens:

```text
claim -> execute -> settle (at actual usage) -> release
```

- **Unknown quota stays unknown.** Providers reporting no remainder/cap receive no fabricated capacity or capacity confidence; admission continues to rely on the existing reactive 429 and cooldown paths. `reportedRemainingRequests` / `reportedRemainingTokens` in the capacity projection reflect only upstream reports; `estimatedAvailableRequests` / `estimatedAvailableTokens` deduct not-yet-confirmed local reservations. Known quota is never rewritten into a new provider report value by a local lease.
- **Reservation and settlement.** When a quota domain reports an absolute request balance, every claim reserves one slot; with a credible output cap (Responses `max_output_tokens`, Anthropic `max_tokens`, Chat Completions `max_completion_tokens`/`max_tokens`) and known token remainder, a claim also reserves that cap. With known token remainder but no credible output cap, a domain allows only one unsettled request, avoiding treating unknown token consumption as zero. Pre-dispatch failures return this reservation; dispatched requests do not refund request quota. Once a report arrives, settle/release neither double-deduct nor refund; with real usage, settle at usage; when the dispatch outcome is unclear and no token report exists, mark token quota uncertain until an updated report or window reset. Stale-lease feedback cannot overwrite newer leases' reports. Settle and release are both idempotent.
- **Classification.** When a reported window tail is at most 10% of the reported cap (or an absolute tail of ≤1 without a cap), the account is marked `near_limit`, recorded as quota state only, without demoting Tier 1 scores for low remaining quota. An account at zero remainder with a known reset time is marked `exhausted_until`, blocking eligibility and returning the window wait as Retry-After; on expiry it auto-recovers to unknown quota until the next report. Admission and new-report writes both clean expired windows first; even a token-balance-only new report never inherits the old window's zero request balance. Unexpired restrictions, new reports' zero balances, and existing in-flight reservations remain valid. Protocol quota headers accept only non-negative safe-integer balances; when only one dimension is explicitly exhausted, use that dimension's reset time; when both are exhausted, the later of the known reset times. A missing reset time for a single exhausted dimension is never substituted by the other dimension's time; existing unknown-window and upstream-429 handling still applies.
- **Subscription windows** keep their existing advisory semantics: entitlement-reset markers extend rate-limit cooldowns as before, and additionally mark the window exhausted until reset time, so eligibility gating and reservation counters reflect window boundaries.
- **Hedge** is a real upstream dispatch: every twin request claims and reserves its own slot, and losing twins release theirs.
- Consumption and recovery rates are estimated from quota-report changes, combined with request-usage observations to estimate time-to-exhaustion and sustainable token throughput. With insufficient sample confidence no trend term applies; with sufficient confidence it joins existing Tier 1 scoring as a bounded factor, with no parallel scheduling engine. Deadline scoring uses single-request direct latency observations and never treats inverse concurrent-request throughput as single-request latency.
- Quota state, like all Tier 1 reliability state, is isolate-local best-effort data; `recordTier1QuotaReport` is its sole production writer. Concurrent reports deduct only other requests not yet covered by upstream reports, and stream interruptions and client cancellations never wrongly return requests the provider already counted. Tier 1 state adds no per-request remote calls.

## 413 handling

When a `413` cites a token cap ("Request too large ... tokens per minute (TPM): Limit 6000, Requested 9000"), the conclusion targets **that request**, not that key: smaller requests on the same key can still succeed. It rotates to other nodes like a `400`, imposes no cooldown on the key, and records the smallest rejected request body by `(key, logical model)` in characters. For the next ten minutes, larger requests skip that key rather than paying a certainly-rejected attempt; smaller requests still use it. One later request probes to discover a raised limit. A `413` carrying `Retry-After` is time-based throttling and is still handled as rate limiting; an ordinary request-body-size `413` terminates the request directly.

## 429 handling

429 is a transient capacity signal. Tier 1 keeps the remaining credential pool usable while learning its own recovery interval on the affected key.

For a `(provider, key-slot)` with no stronger explicit recovery signal, the adaptive ladder is:

```text
15s -> 30s -> 1m -> 2m -> 5m -> 10m -> 20m -> 30m
```

The top level is deliberately 30 minutes: a recovered key returns to the pool within half an hour at most, and a long outage costs roughly one probe per 30 minutes. `AIG_RATE_LIMIT_STEPS_MS` (comma-separated milliseconds, e.g. `15000,30000,60000,300000`) replaces the ladder; missing or malformed values keep the default.

429 classification looks only at protocol signals (response headers and response-body wording), never branches on provider names. Evidence is tiered by strength, strongest first:

1. **Explicit time spans**: body text naming daily, per day, per hour, hourly, weekly, `N-hour` (such as "5-hour limit" or the Chinese equivalent below), credits, balance, plan limit, usage limit, or the Chinese quota terms `额度`, `积分`, `每日`, `每周`, `套餐` (listed literally because the classifier matches these Chinese strings) — stating how long the limit lasts classifies as long-quota;
2. **Explicit minute units**: per minute, per second, rpm, tpm, `每分钟` (Chinese "per minute", matched literally) — a short-window limit;
3. **Generic wording**: quota/`额度`/`配额`/`限额` (Chinese quota wording, matched literally) and billing state only that some limit was touched; "Too many requests", rate limit, and concurrency state throttling.

When a span and minute units both appear (for example a plan listing all its limits at once), the provider's explicit wait decides: over 90 seconds is long-quota, everything else (including no wait hint) is short-window. Biasing toward the window class is deliberate: misjudging a daily limit as a window costs only a wasted probe every few minutes on the window ladder (capped at five minutes); misjudging a minute limit as long-quota idles a key that recovers in a minute for tens of minutes. Generic quota wording with an explicit wait of at most 90 seconds classifies as short-window (for example Gemini's "You exceeded your current quota ... PerMinute ... retry in 28s" is minute-level throttling despite using the word quota); without a wait hint it still classifies as long-quota. "exhausted" proves only that some limit ran out and is the weakest long-quota hint, adopted only after minute units are excluded. With no informative wording, an explicit wait hint (`Retry-After` header, or body text such as "try again in …" or a zoned "resets at 2026-10-20T15:00:00Z") classifies by magnitude — at most 90 seconds can only be a short window, ten minutes or more only long quota; with neither, it stays unclassified and behavior matches history exactly.

The explicit-wait ceiling is decided by the request's current tier: short-window and unclassified still cap `Retry-After` at ten minutes, preventing a bad upstream header from taking a node offline for long. Tier 1 can recognize upstream long-quota hints, but its long cooldowns cap at 30 minutes (`TIER1_QUOTA_COOLDOWN_MAX_MS`), after which controlled recovery probes verify real availability. Tier 2, the static API Token final-fallback pool, caps ordinary `Retry-After` cooldowns at ten minutes; no membership-subscription reset hint extends cooldowns on any execution path, and no Tier 3 compatible scheduling exists.

Classification decides two things:

- **Short-window** uses a gentle ladder capped at five minutes, because minute-level windows roll over and clear themselves, and long blocking merely wastes free capacity:

```text
15s -> 30s -> 45s -> 1m -> 1.5m -> 2m -> 3m -> 5m
```

  `AIG_RATE_LIMIT_WINDOW_STEPS_MS` replaces this ladder; missing or malformed values keep the built-in window ladder.

- **Long-quota** uses the long-quota ladder, starting at five minutes and widening to the whole key on its first such 429. That window never self-recovers before reset, and every failed probe wastes a request, so the ladder is longer than the window ladder; but it runs only to 30 minutes, so one probe per half hour costs one request, while longer cooldowns would strand recovered keys outside the pool and, through shared cooldowns, make every isolate give up on them:

```text
5m -> 10m -> 20m -> 30m
```

  `AIG_RATE_LIMIT_QUOTA_STEPS_MS` replaces this ladder (operator-written longer ladders are used verbatim); missing or malformed values keep the built-in ladder. Any real success clears it, so a key whose window reset early rejoins the pool at the next probe.
- **Unclassified** keeps the default ladder above (15s -> … -> 30m).

Tier 1 behavior:

- adaptive cooldown scope is `(provider, key-slot)`; a key never puts a whole provider or a logical model into cooldown;
- **the 429 is attributed to the model that received it.** Other models served by the same key stay in the pool. Only when a second distinct model on the same key is rate-limited within 60 seconds (or the key already sits above its account ladder) does the cooldown widen to the whole key. Long-quota 429s are the exception: they are account-level shared quota by nature, so the first 429 widens to the whole key, preventing every model from climbing its own ladder and repeatedly punching through the same pool. Each scope keeps its own ladder;
- the ladder escalates only when a recovery request still receives 429 after the previous cooldown expires;
- extra 429s from already in-flight requests inside the same cooldown neither advance the stage nor restart the timer;
- the provider's own wait time (`Retry-After` header, otherwise the wait stated in error text such as "try again in 7s") is adopted verbatim for the first two failures, because the provider knows its window better than a blind ladder; from the third failure it only raises the ladder's floor, so a provider persistently claiming "1s" while still exhausted still gets backoff;
- the classification above decides which ladder applies: long-quota uses the long-quota ladder over the whole key, short-window the gentle ladder capped at five minutes, unclassified the default ladder and regular scope rules. **Window class never escalates to long-quota**: per-minute limits are shared by many isolates and clients, so consecutive failed probes prove only that others just filled the window, not that it is a long quota; only long-quota evidence in the response itself (daily, credits, N-hour wording, or an explicit wait of at least ten minutes) enters the long-quota ladder;
- when one key of a provider recovers, peer keys still cooling beyond one minute are released early (same plan, usually the same window); every key must still pass the regular single recovery probe for admission; a failed probe returns it to its previous schedule without escalation. Peers in long-quota cooldown are **not** released early: hour-level and day-level windows belong to their own credentials, and another key recovering from minute-level throttling does not mean its window reset, so early release would merely eat one 429;
- 429 creates no logical-model-level cooldown; keys serving the same logical model remain available;
- one or two distinct keys hitting 429 does not change provider-model ordering;
- within the evidence window, three or more distinct keys hitting 429 on the same `(provider, upstream model)` adds only a soft group penalty; remaining keys stay available;
- after the cooldown ends, the first real admission is that key's controlled recovery request;
- one real successful recovery clears the corresponding 429 state and resets the adaptive ladder;
- when a key is blocked, routing rotates to other available capacity.

When every key serving a logical model sits in a temporary cooldown, the gateway reports the earliest real recovery time. No additional model-level block is stacked on top of key-level cooldowns.

Success rate is never used as a positive routing reward. Recovery is driven by direct failure/rate-limit evidence and real requests thereafter.

## Heat protection

Tier 1 heat is deliberately soft and bounded by default:

- live in-flight pressure can weaken affinity and demote busy candidates, but never hard-blocks primary traffic unless the operator explicitly configured `max_in_flight`;
- Tier 1 hedge candidates must satisfy concurrency pressure `< 0.75`;
- provider-model 429 evidence window: `90s`;
- 1–2 distinct rate-limited keys: factor `1.00`;
- 3 distinct rate-limited keys: factor `1.15`;
- 4+ distinct rate-limited keys: factor `1.35`;
- repeated 429s from the same key count once inside the evidence window;
- every real success removes at most one most-recent 429 observation from a distinct key.

Provider-model heat is keyed by the provider-facing model, not the gateway's logical alias. It never changes eligibility, attempt budgets, account cooldowns, affinity storage, or Tier 2/3 behavior. When a heated group is the only available capacity, Tier 1 still dispatches to it unless an explicit local admission cap is saturated.

## Passive TTFT

TTFT is recorded per `(account, logical model)` from a real upstream attempt to the first meaningful model output.

- initial state is unobserved;
- the first observation initializes the value;
- later observations use EWMA alpha `0.25`;
- an extreme sample is bounded relative to the current EWMA, while consecutive extreme samples may reveal sustained performance degradation;
- no active background probing exists.

When a hedge loser is cancelled because its peer committed, the outcome is neutral and must not pollute TTFT or failure state.

## Retry budget

Continuing to retry a slowing or failing upstream (timeouts, 5xx, dropped connections, empty replies, non-JSON replies), and issuing hedge twins, are speculative extra load. When many requests sit in that state at once, each walks the whole key pool and pushes still-healthy keys into rate limits. Every isolate therefore bounds such work:

- a request occupies at most one retry slot, from its first speculative retry (or hedge, or final same-node retry) until it leaves the pre-commit stage;
- the ordinary channel baselines at 20% of in-processing requests; the independent-credential recovery channel baselines at 40% and may extend by the number of currently dispatchable independent **quota domains**, adding at most 8 slots. Both channels keep an isolate hard floor of at least 3 slots. Dynamic policy only shrinks these baselines and never exceeds them or the per-request `max_attempts`;
- every speculative retry computes a budget-shrink factor from failure class, target quota-domain success rate and its observation confidence, estimated available quota, current retry occupancy, remaining request deadline, and physical dispatches already made by that request. Without credible success-rate/quota observations no metrics are fabricated; quota-domain counts dedupe by `quotaDomainId`. All signals come from current isolate-local state, with no per-request remote state calls;
- with no slots left, the current candidate is not dispatched; the scheduler still checks later tiers, allowing independent credentials the 40% recovery channel. Only when no configurable tier successfully obtains a recovery slot is the request marked retry-budget-exhausted and later model fallback stopped; a rejected hedge lets the primary request run alone as usual; when no qualified twin node is found or admission contention fails, the hedge's newly taken slot is released immediately, keeping the primary's earlier retry slot;
- rotating to another key for 429s, auth rejections, invalid requests, or missing models is normal in-pool rotation, outside this budget;
- a stream that has committed its first meaningful output is never retried, so the budget never affects post-commit streams; platform responses with unclear upstream execution also never transparently re-dispatch, preventing duplicate delivery;
- the budget is isolate-local best-effort state, and `/metrics`' `gateway_retry_budget_retrying` and `gateway_retry_budget_denied_total` reflect its occupancy and denial counts.

## Oversized buffered replies

Non-streaming replies buffer at most 2 MB (`MAX_BUFFERED_REPLY_BYTES`). Replies past the cap are never parsed from a truncated prefix, nor regenerated on another node (that would just double-bill): the request ends with 502 `upstream_reply_too_large` advising `stream:true`, and the node is not punished.

## Cooldown and half-open recovery

Transient timeouts/server failures use a conservative circuit-breaker recovery policy. Rate-limit recovery uses the independent provider+key adaptive cooldowns described above.

- transient timeout/server failures accumulate and can open the circuit breaker;
- an expired circuit breaker/cooldown is reconsidered only when a real request evaluates that node/model;
- half-open state admits only constrained real probe requests: Tier 1 counts in-flight requests per (account, logical model), with only one probe in flight at a time for the same model; other models' traffic on the same key does not block this probe, otherwise busy shared-key traffic would keep a broken model from recovering;
- two consecutive successful observations in half-open state restore normal circuit-breaker state (one success proves the node can answer, two prove the answer was not a fluke);
- counted failures in half-open state reopen the breaker;
- 429 recovery uses key-level adaptive cooldowns, not transient-failure breaker backoff.

Auth failures are attributed by status code:

- **401** (credential rejected): account-scope cooldown `AIG_AUTH_FAILURE_COOLDOWN_MS`, isolating the bad credential without disabling unrelated keys.
- **403** (credential valid, but this request rejected — policy, content moderation, region, or model permission, for example): Tier 1 charges it only to the receiving model; other models on the same key are unaffected. The first 403 does not cool down, it only rotates; each later 403 after the previous cooldown expires escalates along `60s -> 10m -> AIG_AUTH_FAILURE_COOLDOWN_MS`, no level exceeding that variable. One real success clears the ladder. A rejected request thus never takes a whole free key offline for an hour, while a truly dead key pays only a few extra probes. Tier 2/3 keep credential cooldowns.

## Failure classification

`src/reliability/classify.ts` owns the closed failure vocabulary. Response parsers/assemblers never choose reliability semantics themselves: they throw typed processing reasons (`deadline`, `malformed`, `too_large`, `truncated`, `empty`, `terminal`), which `classifyPostHeadersFailure()` then maps into the existing failure vocabulary. Matching on error-message strings is not part of that boundary.

| Class | Typical cause | Request action | Reliability effect |
| --- | --- | --- | --- |
| `rate_limit` | HTTP 429 | rotate / key-level cooldown | excluded from circuit breaker |
| `auth` | HTTP 401/403 | rotate / 401 credential cooldown, 403 model-level ladder on Tier 1 | excluded from circuit breaker |
| `client` | invalid-request 4xx; provider-specific 400 counts as "this node/account cannot take this request" | rotate (no shared cooldown); stop when the request itself is invalid | neutral to upstream reliability |
| `model_missing` | model-form 404 | rotate / model-mapping cooldown | excluded from circuit breaker |
| `endpoint_not_found` | non-model-form 404 | rotate / short node cooldown | excluded from circuit breaker |
| `server` | upstream 5xx, typed terminal response events | rotate | counts toward circuit breaker |
| `network` | network failure | rotate | counts toward circuit breaker |
| `headers_timeout` | no upstream response headers within the deadline | rotate | counts toward circuit breaker |
| `first_event_timeout` | first meaningful output or pre-commit assembly misses the absolute attempt deadline | rotate | counts toward circuit breaker |
| `stream_interrupted` | protocol stream truncated or completion semantics unmet | rotate pre-commit / record interruption post-commit | counts toward circuit breaker |
| `client_abort` | client cancellation | stop / neutral | neutral |
| `invalid_base_url` | invalid upstream URL found before dispatch | rotate, not charged to budget | neutral / excluded from circuit breaker |
| `upstream_200_non_json_body` | HTTP 200 with malformed or oversized protocol body | rotate / short cooldown | counts toward circuit breaker |
| `upstream_200_no_meaningful_output` | structurally valid HTTP 200 without meaningful model output | rotate / short cooldown | counts toward circuit breaker |
| `cancelled_after_peer_commit` | hedge loser cancelled after the winner committed | neutral | neutral |
| `unknown` | guarded fallback catch | caller's rotation decision | conservative handling |

Client-class failures are neutral to upstream reliability: no circuit-breaker entry, no key cooldown. A provider-specific 400 proves only "this upstream cannot take this request" — it may be that provider's parameter dialect rather than an invalid request — so routing may keep trying other candidates (no shared cooldown, no node penalty), while inherently-invalid-request statuses such as 413/415/422 terminate the logical request directly. Clients ultimately see the gateway's terminal state (usually 502 on candidate exhaustion), and failure classification is observable via `x-gateway-failure-kinds`.

## Tier 2/3

Tier 2/3 use `node-state.ts` to manage active requests, health/circuit-breaker state, cooldowns, and selection inputs. Active requests are a soft ordering signal. No node-level RPM or configured concurrency admission gating exists.

## Model-family attempt budget

`max_attempts` is the request-wide **hard ceiling**. Model-family fallback shares that budget and never raises it internally.

For a three-member family, round one spreads horizontally first, then deepens vertically:

```text
max_attempts=1  requested model only
max_attempts=2  requested model + first same-tier model
max_attempts=3  1 / 1 / 1
max_attempts=4  2 / 1 / 1
max_attempts=5  3 / 1 / 1
max_attempts>=6 3 / 2 / 1, then bounded recheck only within leftover budget
```

`Air` follows the same hard ceiling on the one-way `Air -> Pro -> Max -> Ultra` chain. Family-fallback candidates are also intersected with the authenticated gateway key's model scope; internal fallback cannot widen the caller's authorization.

Every native attempt, protocol fallback, family fallback, and bounded recheck shares one logical attempt counter and the whole request's wall-clock budget. In-request failure-domain dedupe prevents same-tier aliases resolving to the same "credential + provider-side model" from repeatedly consuming that budget.

When such a bounded family plan ends on transient failures alone, the returned retryable 503 signals **attempt-budget** exhaustion; it does not prove every compatible account in the deployment was tested or is unavailable.

## Timeout budget

`AIG_FAILOVER_BUDGET_MS` is the request-level wall-clock ceiling for transparent recovery. The policy-level `first_event_timeout_ms` must not exceed that request budget. Per-attempt header and first-event waits always stay bound by the remaining request deadline and attempt deadline.

The live allocator is reserve-aware rather than averaging. The current attempt may use the remaining request budget minus escape time reserved for later request-plan opportunities. With ample budget, each later opportunity reserves at most `MIN_FAILOVER_RESERVE_MS=5000`; under tight budget, reserves shrink progressively toward an even share so later candidates are not starved.

Opportunity counts are request-level: they combine currently dispatchable attempts in the current round with reachable later model-family rounds. Consumed duplicate failure domains are removed from future reserve planning; reserves are recomputed after the native round ends and before protocol fallback.

One physical upstream attempt owns exactly one absolute deadline. Header waiting, first meaningful output, successful JSON/SSE assembly, and non-2xx diagnostic body reads share that deadline. Hedge twins inherit the primary logical attempt's deadline and never gain a new wall-clock window.

Policy therefore cannot claim a first-event wait longer than the whole request's wall clock; invalid configuration combinations are rejected rather than silently behaving inconsistently with configuration.

### Adapting to request-body size

Prefill time grows with prompt length; when coding agents like Claude Code send hundreds of thousands of characters of context, even a healthy upstream takes tens of seconds to emit its first token. Timeouts tuned for short conversations call such an upstream failed, rotate to an equally slow next node, and finally end in 504. So past 50,000 request-body characters, every additional 25,000 characters adds one second (capped at 45 seconds) to each of:

- the request-level wall-clock budget `AIG_FAILOVER_BUDGET_MS` (added at preflight; the policy's own `failover_budget_ms` applies likewise);
- response-header waiting (`AIG_UPSTREAM_HEADER_TIMEOUT_MS` or policy `headers_timeout_ms`);
- first-event waiting (`AIG_FIRST_EVENT_TIMEOUT_MS` or policy `first_event_timeout_ms`).

The increment relaxes ceilings only and never changes the composition of the attempt's absolute deadline: header, first-event, and body reads still share one deadline. The protocol-fallback stage reuses the client request body's size, so translated Claude Code requests gain the same allowance.

### Non-streaming (buffered) replies

Non-streaming upstream replies emit no response headers until generation completes, so for them "waiting for headers" means "waiting for the whole generation". Applying a streaming-oriented 15-second header timeout would time out every non-streaming completion over 15 seconds on every node and end in 504 after exhausting all nodes. Buffered replies therefore replace the header timeout with the attempt window (bounded by the request budget and attempt deadline); streaming requests, requests translated through the IR matrix (upstream forced to streaming), and Chat requests with `AIG_HAS_STREAM_GUARD` enabled still use the header timeout.

Private Inference and Perception centers separate the Gateway's Service Binding wait ceiling from provider header deadlines. A center first ends its provider header wait and returns the explicit timeout result to the Gateway, which only then reaches its own ceiling; conversions needing buffering inside a center likewise leave room before the attempt deadline to return the error. A timeout before provider headers arrive may try other nodes under existing scheduling rules. When the provider has responded but buffered conversion exhausts the budget, a non-retryable 504 is returned because the provider may already have processed the request. A Service Binding that itself yields no result uses the separate `gateway_inference_center_timeout` error.

## Streaming lifecycle

The first-event guard defines the transparent-failover boundary:

- before meaningful model output is committed, a failed attempt may rotate within the shared request budget;
- role-only, lifecycle-only, or empty increments do not count as meaningful output;
- after meaningful output commits, transparent replay/failover is unsafe and never attempted.

Streams returned by the first-event guard are client-pulled: upstream reads continue only as the client reads, so a slow client never makes the isolate buffer the whole reply.

Real upstream streams and live converted streams are tracked by the node layer's `trackStreamResponse` / `makeNodeStreamTrack` paths. That owner records node success/interruption, releases Tier 1 slots, and settles the outer client request exactly once.

Gateway-synthesized SSE streams differ: the upstream already returned a complete JSON object, so no live node-stream tracker exists. The synthesis helper marks the response with an internal lifecycle header; the outer `trackClientResponse` consumes and strips that marker, forwards the body, and settles success, failure, or cancellation at EOF/error/cancel. Real plain SSE passes through the outer layer verbatim to avoid stacking pull wrappers.

For synthesized streams, upstream/node success is recorded before synthesis; only the client-side request lifecycle stays open until the synthesized body ends. Tier 1 in-flight slots remain held until response headers, first output, and any live upstream stream finish.

Commit semantics still vary by protocol; see [protocol-model.md](protocol-model.md).

## Protocol-fallback safety

Cross-protocol fallback covers all pairs among the three protocol surfaces: OpenAI Chat Completions <-> Anthropic Messages via a direct bridge, paths involving OpenAI Responses via the normalized IR matrix. They share one budget/attempt/hedge semantics.

Conversion fidelity is not treated as binary success/failure. `exact` and `portable` conversions may proceed. `degraded` conversions proceed only when the loss is superficial or was explicitly judged safe. When a conversion would discard high-risk semantic state (provider-native tool state/history, thinking history, context-management semantics, or tool-result error meaning, for example), that fallback is rejected before dispatch.

This design would rather return a retryable failure than an HTTP success whose meaning changed materially in transit.

## Circuit-breaker behavior

Transient failures drive the circuit-breaker/cooldown model; rate limiting, auth failures, client errors, model-mapping errors, and hedge competition losers are each distinct states.

This design deliberately distinguishes "this credential is temporarily limited", "this model mapping is missing", "this endpoint has a problem", and "this upstream is temporarily failing". Merging them into one generic failure counter would waste pool capacity needlessly.

### In-request failure-domain classification

`classifyRequestFailureDomains` uniformly computes Tier-retry credential domains, model-family-fallback credential domains, and Provider domains for every dispatched result. Pre-dispatch results never enter failure history; attempt recording and candidate selection still dedupe by node ID. The three scopes consume the same classification result, preventing failure-type lists scattered along scheduling paths from drifting.

Tier-retry hard credential isolation covers 401, 504, rate limiting, header timeouts, and first-event timeouts. Non-504 5xx, network errors, and stream interruptions are recorded as Provider failures; when another provider is available, that provider is preferred, and when the pool has none, independent credentials of the same provider may still be tried. Provider failure IDs include the tier, so Tier 1 failures never isolate same-named providers in Tier 2.

Model-family fallback adds same-key protection for dispatched auth, server, network, header-timeout, first-event-timeout, and stream-interrupted failures, and also inherits Tier-retry credential domains. That protection applies only to this request's model-family fallback; long cooldowns still propagate by account level or same upstream physical model, never widening to other models or keys. Quota domains are maintained by the independent `quotaDomainId`, never guessing shared relations from key or provider names.
