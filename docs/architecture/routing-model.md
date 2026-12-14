# Routing Model

Routing is constrained by four dimensions: **protocol + surface + model + tier**. Native requests enter only runtime nodes whose provider adapter supports the current protocol and surface; converted fallback requests enter the target-protocol pool only after conversion succeeds.

Tier order is a product-level invariant:

```text
Tier 1 → Tier 2
```

Tier 1 is free API Key capacity and the primary daily tier. Tier 2 is the static API Token quota pool and the protected final fallback; membership OAuth subscription tiers and the former Tier 3 are retired, and legacy configuration migrates only through explicit preflight.

OpenAI Chat Completions ↔ Anthropic Messages fallback is evaluated only after native routing is exhausted. OpenAI Responses likewise joins cross-protocol translation after candidate exhaustion (through the normalized IR matrix, sharing the budget with Chat/Messages fallback).

## Model registry, provider registry, and nodes

The Model Registry splits logical-model knowledge into two distinct concepts: catalog facts (capabilities, reasoning strength, modalities) and runtime policy (failover-policy binding, visibility, UI grouping); the flat `AIG_MODELS_CONFIG` operator schema stays unchanged. The provider adapter registry in `src/providers/registry.ts` owns protocol and routable surfaces (plus stream-usage exceptions). Account-level Node Config owns provider name, base URL, logical→upstream model mapping, optional static `priority`, and credential binding; runtime normalization merges these facts into a routable `RuntimeNode`.

Node `limits`, `protocol`, and `surfaces` are not part of the account schema. Provider capacity comes from runtime-observed signals, not operator-guessed RPM/concurrency values.

Credentials bind by **Tier + node id**. Config and Secret shard suffixes are independent partitions.

Static node `priority` matters to Tier 2, while Tier 1 P2C intentionally ignores it. Gateway access groups only authorize logical models; they never affect Tier 1 candidate scoring.

## Client model-spelling resolution

The Known Model Catalog is the sole source of model existence. Functional spelling differences a client may produce count as **aliases** of the same logical catalog entry, not different model identities:

- Claude Code writes official context-length markers into model strings (for example `Code-Ultra[1m]`, the same model's 1M-token variant); clients also differ in casing (such as `Code-Max` versus `code-max` in configuration).
- Preflight resolves the client spelling onto the configured catalog entry before authorization and routing: strip `[number m]`-form context-length markers and fold casing onto the configured spelling. Access-group allowlist matching is likewise case-tolerant.
- Resolution **never** invents models absent from the catalog: a name missing from the catalog or that key's allowlist still takes the original fail-closed path (unknown model 404, unauthorized key 403), and the boundary judgment never loosens.
- The resolved catalog spelling runs through fallback planning and scheduling and comes from the known catalog, so fallback and family semantics never change from spelling differences.
- When the same logical model in `AIG_MODELS_CONFIG` and each node's `models` differs only by case, it merges into one catalog entry: canonical spelling prefers `AIG_MODELS_CONFIG`'s form, otherwise the first-seen form; each node's `models` keys are rewritten to the canonical spelling. A node mapping both forms to different upstreams counts as configuration ambiguity and is excluded.

## Logical model-family fallback

Logical-model fallback is independent of protocol fallback. Protocol fallback changes the wire protocol/surface of the same logical model; family fallback changes the logical model itself while preserving the client routing and request model identity.

Family members prefer an explicitly declared `fallback` in `AIG_MODELS_CONFIG`. When the request model declares no `fallback`, runtime tries only to auto-recognize a paired mirrored naming family from the current **authorized logical model catalog**: at least two distinct namespaces (for example a root namespace and a prefixed namespace) must contain at least three identical trailing identifiers, and the request model must belong to those matching identifiers. Only siblings inside the request model's own namespace are selected; it never jumps across namespaces. The algorithm contains no concrete logical-model, provider, key, or node name constants. A single namespace, isolated model, or name unable to form a clear mirror keeps single-model behavior, avoiding unbounded fuzzy matching. Auto-fallback runs one round only; every candidate stays under the same per-request budget and capability-verification constraints and never circles back to retry the original model. An explicit `fallback: []` stops auto-inference.

When `fallback` is explicitly set, the original `fallback_mode` semantics hold (`one_way`: never return to the original model; `recheck`: round two may re-examine the original model); without it, reverse edges decide recheck behavior. Runtime auto-inference never generates a round two. Auto-recognized same-family Air may serve only as the request source falling back to other same-family tiers, and Pro/Max/Ultra tiers never auto-fall-back to Air (including the Code namespace). That is the **default direction without explicit configuration**; when an explicit `fallback` exists for the current request model, configured candidates and order govern completely, and explicit `fallback: []` disables model-family fallback.

```json
{
  "alpha": { "policy": "coding", "fallback": ["beta", "gamma"], "fallback_mode": "recheck" },
  "beta": { "policy": "coding", "fallback": ["gamma"] },
  "gamma": { "policy": "coding", "fallback": [] },
  "fast": {
    "policy": "coding",
    "fallback": ["alpha", "beta", "gamma"],
    "fallback_mode": "one_way",
    "fallback_attempt_caps": [3, 1, 1, 1]
  }
}
```

`fallback_attempt_caps` is optional, declaring per `[request model, ...fallback]` the maximum attempts for each model in round one; it must be a positive-integer array. Unconfigured, the generic "cover first, then deepen" algorithm applies; under a six-attempt budget a bidirectional recheckable three-model plan naturally yields `3/2/1`, a one-way four-model plan `3/1/1/1`. All quotas remain under the uniform `max_attempts` ceiling and configuration can never expand the request budget.

Check existing configuration before upgrading: models that previously relied on the `Air` name alone for one-way fallback, or that wanted recheck without a reverse edge, need an explicit `fallback_mode`. No hidden special branches are maintained for legacy names.

Selection rule: the client-requested model executes by default. As long as it can currently take work (at least one node not in cooldown, circuit-broken, or quota-exhausted, and below the policy's `max_in_flight` cap), it always executes. When unavailable or busy, pick among same-family siblings the currently idlest one — the same scoring P2C uses, lowest score wins. Ties keep the table order above. Table order decides tie-breaks only and is no longer a fixed execution order.

Switching is invisible to the client: on success the response `model` remains the client-requested model name, with no error or switch notice. Only when every candidate fails does an error return.

The same generic inference rules apply to all models; no concrete model or provider allowlists are built in. Similar prefixes/suffixes alone do not establish a family; at least three trailing identifiers repeated across namespaces are required. Candidates that cannot form a mirror family, are capability-incompatible, routing-unreachable, or access-control-forbidden are never dispatched. That structural inference still does not guarantee equal model quality; production use must be verified with real success-rate and output-quality regression.

`max_attempts` is the request-wide hard ceiling, and family planning never raises it. Round-one family allocation spreads horizontally first, then deepens vertically. A compatible family gains at most one bounded round-two evaluation, using only the same request's remaining budget.

Every model-evaluation round first runs native Tier 1 → Tier 2 routing, then, when configured, supported cross-protocol fallback for the same effective model. A model switch never creates new logical attempts, dispatches, hedges, or wall-clock budgets.

A model-form 404 isolates the failed node/model mapping. An authorized compatible same-tier model may still be tried within the same request budget.

Family retry planning is failure-domain aware: aliases configured on the same node/account resolving to the same upstream model share one in-request failure domain. Once exhausted, that domain neither consumes extra logical attempts through aliases nor reserves fake wall-clock escape time for future requests; the sole exception is the plan-exhausted [last same-key retry](#last-same-key-retry).

All-transient failures with an exhausted bounded family plan are retryable; that means the request plan is spent, not that every account in the deployment is proven unavailable.

## Tier 1: Eligibility → Affinity → P2C

Tier 1 has no independent attempt cap. It uses the request-level budget, optional explicit per-tier caps, current dispatchability, and the wall-clock failover budget.

```text
Eligibility
   ↓
Soft session affinity
   ↓
P2C sampling
   ↓
Bounded-score comparison
   ↓
Live in-flight recording
   ↓
Real upstream request
   ↓
Passive TTFT / failure-state update
```

There is no whole-pool latency ranking. Model-family availability evaluation uses the same half-open state transitions and eligibility judgments as real dispatch; for the same qualified candidate set it computes the TTFT median once, changing neither scoring weights nor candidate order.

### Eligibility

A Tier 1 node must:

- be `tier-1`;
- match protocol and surface;
- serve the requested logical model;
- not be disabled, and not be inside an active account/model/upstream-model cooldown;
- not be blocked by this model's half-open single-probe state (in-flight requests of other models on the same key do not count);
- satisfy an operator-explicit positive `max_in_flight` cap when configured.

Heat protection shapes ordering only and never turns the last healthy candidate into an artificial hard failure.

### Soft session affinity

Clients may provide `x-session-id` (8–128 characters). Without it, the gateway uses Claude Code's automatic `x-claude-code-session-id`: constant across a session, so a conversation's rounds tend to the same key and hit upstream prompt caches more easily. The gateway hashes the session ID first, then stores the Tier 1 account binding in `TIER1_AFFINITY`.

Affinity is a scoring bias, not sticky routing. It cannot bypass eligibility, cooldown, or health state.

Reading affinity never slows the request: bindings this isolate already knows are used directly, still used after 5 seconds with one background (`waitUntil`) refresh, and concurrent same-session requests share that one read so later requests never wait on KV; when this isolate first meets a session, the KV read waits at most ~50ms, timing out as no binding (which also never overwrites it), while a late result still lands in the isolate cache for the next request. Known bindings live 30 minutes in the isolate (matching the KV TTL); "no binding" is trusted only within 5 seconds. KV read failures (for example a daily read-quota breach) equally count as unknown binding: no bias, no cache write, no overwrite, never turning into one write per request. With fewer than two Tier 1 keys able to serve the request there is nothing to choose, the session header is ignored, and KV is neither read nor written.

### P2C scoring

With multiple candidates, Tier 1 samples two distinct available accounts and picks the lower bounded score. Scoring signals include:

- per-account/model passive TTFT;
- success rate from recent success/failure observations, plus output-token throughput with independent sample confidence;
- request-body character count as a finite proxy for request complexity, and the current attempt's remaining wall-clock budget;
- current in-flight pressure;
- half-open recovery state;
- soft affinity;
- exploration for unobserved nodes;
- provider + upstream-model multi-key rate-limit heat.

Success rate and output throughput are only bounded, confidence-weighted ordering signals. Unknown observations stay neutral; budget headroom softly adjusts scores from candidate TTFT and successful-request latency estimates, while hard deadlines and candidate eligibility remain with the existing request loop and admission logic. Request-body character count only lightly adjusts TTFT and throughput weights and never derives token counts. Access-key group names are authorization categories, not scheduler-priority categories.

### Passive TTFT

TTFT is learned only from real requests. Unknown nodes remain usable and receive bounded exploration chances. Tier 1 runs no background latency probing.

## Tier 1 heat protection

Tier 1 spreads load using observable runtime facts instead of guessed provider quotas.

### Live in-flight pressure

Current in-flight work is a soft ordering signal: with n in-flight requests on a key, its score is (n + 1)× its idle score, a "latency × in-flight" balancer. The bounded TTFT factor still sends more traffic to faster keys, but no key monopolizes everything merely for being fast; instead load shares with idle peers proportional to speed, avoiding driving a single free key into rate limits. With no alternative, a busy key remains usable.

### Provider-model rate-limit heat

Within a short window, rate-limit evidence from different keys aggregates isolate-locally by `(provider, upstream model)`. It affects ordering only: it creates no provider-level cooldown and never removes the last healthy candidate.

When some providers signal throughput limits with non-429 status codes and the error body explicitly identifies rate/throughput quota, reliability classification normalizes it. Ordinary client-load errors keep their client-error semantics.

### Affinity decay and hedge gating

As live pressure or heat rises, affinity preference decays toward neutral. Tier 1's hedge twin requests are optional latency-optimization work that yields to primary traffic when remaining capacity is low.

### Deliberate limits

Tier 1 adds none of:

- unbounded success-rate rewards or unobserved-evidence hard eliminations;
- access-group priority weighting;
- guessed dynamic provider concurrency caps;
- cross-isolate global coordination;
- extra capacity fields;
- hard removal of the last healthy primary candidate.

## Tier 2 API Token fallback

Tier 2 uses its own `node-state.ts` reliability model and the existing selector. They may consider static priority, active-request load, health/circuit-breaker state, cooldown, and latency preference.

Tier 2 does not consume Tier 1's TTFT, affinity, or provider-model heat state.

Its product role stays narrow and explicit: Tier 2 is a paid fallback using static API Tokens only. Do not copy Tier 1 mechanisms into it without measured demand.

## Attempt allocation

There is exactly one cross-tier allocation model.

`max_attempts` is the request-wide logical-attempt ceiling. `tier_attempts` may explicitly cap attempts per tier. For each model/protocol evaluation round:

1. a tier with no dispatchable candidate is allocated zero;
2. explicit `tier_attempts` caps apply first; explicitly zero disables the tier;
3. budget permitting, the remaining dispatchable tiers each receive a baseline of one attempt in strict Tier 1 → Tier 2 order;
4. all remaining attempts go to the first adjustable, dispatchable tier.

Candidate counts affect selection **inside a tier only** and never re-allocate request budget away from a higher tier.

The current schema has no `budget_split`, weighted allocation, or alternate cross-tier budget mode.

Model-family and protocol fallback share the same hard `max_attempts` and wall-clock boundary.

### Last same-key retry

Within one request, each node is excluded after one failure by default. With a single Tier 1 key that makes `max_attempts` meaningless: one transient 5xx becomes a 502 directly. So after the whole request plan (native, protocol fallback, model family) is exhausted, the gateway retries the key of the **most recent Tier 1 transient failure** exactly **once**. All conditions must hold:

- the failure class is `server`, `network`, `headers_timeout`, `first_event_timeout`, or `stream_interrupted`, on a native attempt (not a post-conversion attempt);
- logical attempts remain (`max_attempts` stays the hard ceiling);
- the remaining wall-clock budget exceeds what that failure itself consumed;
- the key remains schedulable (never when its circuit breaker is open, for example).

429, 401/403, 400, and other client errors never trigger this retry. At most one retry per request.

## Failover budget

`AIG_FAILOVER_BUDGET_MS` bounds the whole request's wall clock; the default is 60 seconds. Protocol fallback and model-family fallback gain no new clock.

The attempt allocator reserves bounded escape time for later request-plan opportunities instead of averaging the whole budget. Surviving candidates and reachable compatible family rounds both join that reserve computation. Known duplicate failure domains are excluded from future reserve planning.

Silent upstreams during family switching: for streaming requests, while untried sibling models remain, each hop's response-header wait and first-valid-output wait cap at 45 seconds; beyond that, abort and switch to the next idlest model. The last untried model's header wait is no longer bounded by `headers_timeout_ms`, only by the remaining request budget. Non-streaming requests are unaffected by this cap: their headers arrive only after generation completes, so the wait window is the whole attempt window.

Every physical dispatch receives an absolute attempt deadline. Header waiting, first meaningful output, response assembly, and bounded non-2xx diagnostic body reads all complete inside it. Hedge twin requests inherit the primary logical attempt's deadline.

## Hedge

When the current logical attempt has not committed before the configured delay, reactive hedging launches a twin request. `AIG_HEDGE_DELAY_MS` defaults to 3 seconds; 0 disables.

Three seconds is only a floor for short conversations. Large prompts (see the reliability model) or primary nodes with naturally long TTFT would exceed 3 seconds on nearly every request and duplicate-send to a second key every time: upstream load doubles, healthy requests wastefully burn rate-limit headroom, and 429s get pushed up in return. So without an explicit configured delay, the built-in delay takes the maximum of: twice the primary node's TTFT EWMA, the request-body-size allowance, and a 10-second floor for non-streaming replies, with the adaptive part capped at 20 seconds. Delays explicitly set via `AIG_HEDGE_DELAY_MS` or policy `hedge.delay_ms` are used verbatim, without adaptation.

- The twin request belongs to the same logical attempt;
- it consumes one physical dispatch but no second logical-attempt slot;
- it uses the same protocol and surface as the primary request;
- a loser cancelled after the peer committed is a neutral outcome;
- real timeouts/server failures still count as genuine failures;
- Tier 1 twins must additionally pass the remaining-capacity gate.

## Capacity signals

Node-level configured RPM/concurrency limits are not in schema. Active routing uses:

- live in-flight pressure;
- real rate-limit evidence and `Retry-After`;
- provider-model multi-key heat;
- circuit-breaker state and counted transient failures;
- passive TTFT;
- explicit positive `max_in_flight` only when the operator knows the real account contract.

`AIG_ACCESS_KEY_RPM` is independent, protecting client access keys; it does not represent provider/node capacity configuration.

See the [reliability model](reliability-model.md) for failure classification, cooldown, recovery, and stream-lifecycle ownership.

## Shared-credential nodes

Node `key_group` is an optional non-sensitive operator-declared identifier. It affects only the quota failure domain within the same tier/provider/base_url and never replaces the existing `Tier + node id` Secret binding; different groups never cross-cool. Undeclared behaves exactly as before. Real upstream models and protocols are still selected by existing model mappings and node surfaces; group names never represent model capability or extra quota.

`quota_group` and `physical_model_quota_groups` are independent quota-domain declarations: the former can explicitly share account quota across distinct credentials, the latter can assign a quota domain per physical model. Configure only when the operator can confirm from the provider contract; identical identifiers share quota reservation only within the same tier/provider/base URL scope. Unconfigured, quota relations are never inferred from key names, model names, or similar configuration.
