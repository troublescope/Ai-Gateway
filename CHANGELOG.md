# Changelog

## [Unreleased]

- 新增：可选的 `/admin` 管理页面支持增删、编辑和停用网关访问密钥与提供商路由，使用 D1 保存管理配置。上游凭据仍由私有 Worker 管理。

- Added: The Rust candidate gateway rotates same-model candidates by Tier/priority, writes upstream results back into node cooldown and circuit-breaker state, and rotates equivalent nodes; runtime limits are environment-injected; the production path is unchanged.
- Maintenance: Synced the Rust migration baseline, task status, and merge evidence for PRs #683–#685; the production path is unchanged.
- Maintenance: Recorded merge evidence for PRs #686 and #687 and cleaned the migration worktree; the production path is unchanged.
- Added: The Rust candidate gateway provides per-isolate request counters and Prometheus `/metrics`, with diagnostics groups authorized by access key; the production path is unchanged.
- Maintenance: Added a local microbenchmark for Rust routing plans, recording throughput and latency at 1/32/128 nodes and explicitly noting it does not represent Worker CPU; the production path is unchanged.
- Fixed: The Rust candidate gateway tries native-protocol candidates first, so conversion candidates never overtake native nodes through node-ID ordering or rotation; the production path is unchanged.
- Maintenance: Recorded the P04 protocol-error-envelope batch merge and overall P04 acceptance status; the production path is unchanged.
- Added: The Rust candidate gateway returns protocol-aware error envelopes covering Chat, Responses, and Anthropic status codes, types, and stable error codes, verifying conversion failures never commit partial successes; the production path is unchanged.
- Maintenance: Synced Rust switch-readiness batch merge SHAs and main CI evidence; the production path is unchanged.
- Maintenance: The Rust migration adds a production switch and rollback runbook, pre-switch baseline, WASM checksums, and rollback steps; no production deployment was executed and approval plus credentials are still pending.
- Added: Rust end-to-end checks cover image-generation routing and public route aliases; the contract matrix is now 18 consistent, 2 partial, 2 gaps; the production path is unchanged.
- Added: The Rust candidate edge cache supports writing and replaying safe SSE streams, rejecting tool calls, errors, and streams without terminal events; the production path is unchanged.
- Added: The Rust migration adds a 22-item public contract comparison matrix with local validation, identifying 14 consistent, 4 partial, and 4 gaps; the production path is unchanged.
- Added: The Rust candidate gateway now completes OpenAI Chat → Anthropic tool, tool-choice, and image-input conversion, mapping Anthropic `tool_use` responses to OpenAI `tool_calls`; the production path is unchanged.
- Added: The Rust candidate gateway supports explicitly enabled `x-gateway-cache` edge caching, key-scoped with normalized request keys, rejecting cached errors or tool-call JSON; the production path is unchanged.
- Added: The Rust candidate gateway now fills in cached tokens, TTFT histograms, streaming usage, and upstream-attempt usage writes; the production path is unchanged.
- Added: The Rust candidate gateway supports OpenAI Responses → Chat SSE streaming conversion covering text, function calls, and completion events; the production path is unchanged.
- Added: The Rust candidate gateway supports Anthropic Messages → OpenAI Chat SSE streaming conversion covering text, reasoning text, and tool-call increments; the production path is unchanged.
- Added: The Rust candidate gateway writes hourly D1 core usage statistics covering delivered/upstream tokens, requests, and missing counts; cache and TTFT are still unmigrated; the production path is unchanged.
- Maintenance: Recorded D1 core-usage capture and PR #688 merge evidence; the production path is unchanged.
- Added: The Rust candidate gateway supports `AIG_CORS_ORIGIN` preflight and safe response headers covering OPTIONS, errors, metrics, and upstream responses; the production path is unchanged.
- Added: The Rust candidate gateway supports OpenAI Responses → Chat non-streaming conversion covering tools, images, and structured output; streaming conversion fails closed; the production path is unchanged.
- Added: The Rust candidate gateway supports Anthropic Messages → OpenAI Chat non-streaming conversion covering tools, images, and tool results; streaming conversion fails closed; the production path is unchanged.
- Added: The Rust candidate gateway provides readiness checks, a model catalog, and local `count_tokens` estimation, with the catalog filtered by visibility and access-key allowlists; the production path is unchanged.
- Fixed: The Rust candidate gateway waits for the first meaningful event before committing SSE; empty streams, error envelopes, or timeouts fall through to the next candidate; consumed bytes replay exactly once; the production path is unchanged.
- Maintenance: Rolled back #675's Tier 1 affinity-core merge, restoring a provably-sourced main-branch state (#676); the production TypeScript request path is unchanged.
- Added: The Rust candidate gateway adds a Tier 1 affinity core: remembering the selected node per model and preferring reuse while the candidate stays available, reducing per-model node churn; the production TypeScript request path is unchanged.
- Added: The Rust candidate gateway connects access-key authorization: collecting `AIG_ACCESS_KEY_*` and `AIG_ACCESS_MODELS_*` from the Worker environment and rejecting unauthorized requests by Bearer credential and model allowlist before route planning; the production TypeScript request path is unchanged.
- Fixed: The Rust candidate gateway skips cooling nodes during selection and allows probing-state nodes, avoiding dispatch to circuit-broken candidates; the production TypeScript request path is unchanged.
- Maintenance: Synced the notify-action-worker workflow to the central approved template, adding `merge_group` and `edited` triggers so merge-queue evidence is recognizable by central governance; no product runtime code changes.
- Added: The Rust candidate gateway implements a dynamic retry-budget core: converging retry caps by failure pressure, idle capacity, deadlines, and dispatch amplification, with bounded extensions for independent credential domains; exported through C-ABI; the production TypeScript request path is unchanged.
- Added: The Rust candidate gateway adds a node-state core: cooldown jitter, three-state circuit breakers, and available-slot judgment, exported through C-ABI; the production TypeScript request path is unchanged.
- Maintenance: The Rust candidate gateway's fallback decisions now call the WASM reliability-classification export, rotating by Rust-side action semantics and reading Retry-After as cooldown input; the production TypeScript request path is unchanged.
- Maintenance: Rust reliability-core boolean parameters use the `is_` prefix per central naming rules; serialized fields and TypeScript contracts stay consistent.
- Added: The Rust candidate gateway introduces a reliability core: state-driven failure classification, action and cooldown semantics, failure-domain marks, and bounded retry counts, exported through C-ABI for Worker-side calls; the production TypeScript request path is unchanged.
- Fixed: The Rust candidate gateway enforces request-body caps by bytes rather than characters, validates plan caches against full request content, and unifies provider identity comparison case-insensitively; the production TypeScript request path is unchanged.
- Maintenance: Pinned the ai-gateway central test pack to the action-worker commit including Rust request-ID coverage, zeroing remaining items in the Rust migration baseline; the production TypeScript request path is unchanged.
- Maintenance: Removed the completed unified-gateway-core entry from the Rust migration baseline, record sync only, changing no code or validation results.
- Added: The Rust candidate gateway reads its D1 binding from `env.TOKEN_STATS_DB`, with the database ID deployment-injected rather than hardcoded; availability is verified through a C-ABI export; the production path is unchanged.
- Fixed: The Rust candidate gateway filters candidate nodes by provider wire contracts so unknown providers no longer mistakenly enter Responses and image routes; prebuilt node indexes with configuration overrides; the production path is unchanged.
- Maintenance: The Rust candidate gateway removed its hardcoded request-body character cap in favor of the centralized `Limits.max_body_bytes` config, keeping one source for the Worker-exported cap; tests now run serially for stable global-counter assertions; the production TypeScript request path is unchanged.
- Fixed: The Rust candidate gateway reads request bodies under the centralized byte cap with early limiting, cancelling upstream reads immediately past the cap and returning 413 instead of buffering oversized bodies in full first; the production TypeScript request path is unchanged.
- Fixed: The Rust candidate gateway unifies error envelopes: every error response returns only stable error codes exposed via `x-gateway-error-code`, no longer returning English prose in bodies; the production TypeScript request path is unchanged.
- Maintenance: The Rust candidate gateway passes the raw request body through directly when physical and logical models match and no protocol conversion is needed, avoiding duplicate JSON serialization of large bodies; model rewriting/conversion still takes the original serialization path; the production TypeScript request path is unchanged.
- Maintenance: The Rust candidate gateway reuses route-planning results between `gateway_route_len` and `gateway_route`, planning and JSON-serializing once per request; new counting tests verify this; the production TypeScript request path is unchanged.
- Maintenance: The Rust candidate gateway's real C-ABI path uniformly carries model, protocol, surface, and request-body character count via `RequestDescriptor`, eliminating duplicate field passing; behavior is unchanged and the production TypeScript request path is unaffected.
- Maintenance: Deleted the unused `GatewayCore` prototype in the Rust candidate implementation (which fabricated successful responses) together with its `routing`/`reliability` support modules; the unified gateway core keeps only the real C-ABI routing path; the production TypeScript request path is unchanged.
- Fixed: The Rust candidate gateway rejects requests over 2 million characters before parsing the body, returning the stable 413 error code and avoiding Worker memory exhaustion from oversized bodies; the production TypeScript request path is unchanged.
- Added: The Rust candidate gateway now judges node eligibility with the unified `Protocol`/`Surface` model and completes Anthropic `count_tokens` protocol mapping; native routing-filter behavior is unchanged; the production TypeScript request path is unaffected.
- Added: The Rust WASM candidate gateway performs bounded failover on native non-streaming requests over configured fallback models, bound by per-request `max_attempts` and wall-clock budgets; request bodies are read once, and protocol-conversion and committed-SSE paths are unchanged; the production TypeScript request path is unaffected.
- Fixed: The Rust WASM candidate gateway uses Web Crypto `crypto.randomUUID()` for cross-isolate-unique request IDs while retaining bounded client-provided request IDs; new Rust-side header passthrough tests; the production TypeScript request path is unchanged.
- Fixed: The Rust WASM candidate gateway uses Worker current time for the `created` field when no client timestamp exists, and releases converted-stream state on client cancellation or stream errors, preventing unbounded isolate stream-registry growth; the production TypeScript request path is unchanged.
- Fixed: `check:rust-wasm` removes Windows-unsupported `grep` output filtering, retaining full build, test, and dry-run gates and avoiding false-failure reports.
- Added: The Rust WASM candidate gateway implementation supports configuration injection, policy routing, OpenAI and Anthropic protocol conversion, SSE streaming, and independent validation; the production TypeScript request path is unchanged.
- Added: The P02 Rust WASM candidate gateway implementation covers model routing, policy configuration, OpenAI and Anthropic protocol conversion, and SSE streaming, with independent build and test entry points; the production TypeScript gateway is unchanged.

- Maintenance: Synced T00–T11 acceptance tracking to the post-#642 main SHA and recorded the corresponding Central CI Evidence and Main Write Guard results.

- Fixed: Tier 1 skips whole-pool capacity prediction for candidates that never participated in selection when only one candidate is available; the 256-node local synthetic selection benchmark's wall-clock median dropped ~91%, not representing Cloudflare Worker CPU gains.

- Fixed: Tier 1 multi-candidate selection builds capacity predictions only for relevant quota domains; the 256-node, 2-candidate local synthetic wall-clock median dropped ~85.4%, not representing Cloudflare Worker CPU gains.

- Maintenance: The Tier 1 selection benchmark supports fixed-commit replay and records three paired measurement rounds for reproducible local-overhead comparison.

- Added: Responses SSE lifecycle and interruption-sequence tracking share bounded UTF-8 decoding; raw bytes still pass through, with a new reproducible local stream-tracking benchmark; real Worker gains await measurement.

- Maintenance: Updated the T00–T11 optimization acceptance-tracking baseline and recorded the fifth independent offline re-run observation of scoring CPU/heap.
- Added: Tier 1 P2C scoring uses success rate and output-token throughput with independent confidence, with bounded soft ordering adjusted by request-body size and remaining budget; new fixed-seed offline comparisons, results not representing production-traffic gains.

- Added: Tier 1 reserves request output caps within credible token quota and settles at known upstream usage; unknown usage and out-of-order lease feedback keep uncertain/stale-report-rejected state. Capacity prediction distinguishes provider-reported remainders from locally estimated availability and feeds confidence-bearing consumption/recovery trends into existing scoring.

- Fixed: Cleared stale quota-domain report marks after quota-window reset or expiry so newly received account-level quota reports rejoin capacity prediction.

- Maintenance: Remaining-deadline scoring now uses directly observed single-request latency; concurrent-request throughput no longer converts into single-request latency.

- Fixed: The retry budget keeps the 20%/40% baseline caps and independent quota-domain hard caps while dynamically shrinking by failure class, candidate success-rate confidence, remaining free capacity, live retry load, deadlines, and per-request dispatch amplification.

- Fixed: In-request failure domains are marked by the shared classifier separately for Tier-retry credentials, model-family-fallback credentials, and providers; 5xx and stream interruptions join provider priority while Tier-retry credential hard-isolation boundaries are preserved.

- Fixed: Provider Discovery fails closed when a specified historical snapshot is missing, unreadable, or invalid, avoiding silent baseline resets.

- Maintenance: Added T00–T11 acceptance tracking and Tier 1 offline comparison records, clarifying boundaries among synthetic results, central gates, and real-environment evidence; supplemented the operations flow from Provider Discovery to controlled rollback.

- Added: Explicit quota-domain sharing and per-physical-model independent quotas, with domain-level state for Tier 1 request reservation, upstream-report confirmation, and credible Retry-After handling.

- Fixed: The read-only runtime-state projection preserves the existing initial health score without creating node-state entries.

- Maintenance: Health and Prometheus diagnostics share the read-only runtime-state projection; querying unobserved nodes no longer creates Tier 1 or Tier 2 state entries.

- Added: Gateway benchmark tooling supports fixed-load multi-round sampling with redacted JSON reports, verifying build SHA and node scale per round while uncollected Worker/KV/D1 metrics stay unknown.

- Fixed: When a concurrency state domain hits its cap with every slot in flight, untrackable leases are refused, preventing lost release counts after continued execution.

- Added: Tier 1 capacity prediction and per-isolate adaptive concurrency leases, conservatively merging shared-credential quota and verifying unknown, out-of-order, and contradictory quota signals.

- Maintenance: Moved the generic agent policy to the Action Worker central policy (root keeps a short entry) and allowed root `AGENT_CONTEXT.md` to hold repository-specific rules.

- Maintenance: Recorded protocol-preflight dedupe, single-execution conversion, and raw-JSON reuse as current contracts, preserving production-deployment and real-environment acceptance gates.

- Maintenance: Protocol preflight reuses the raw JSON request body within safe size bounds, avoiding second traversals and serializations; beyond range the original serialization path still applies, preserving preflight size limits.

- Maintenance: Tightened exports of module-internal-only helpers in deployment configuration, node shards, and runtime-secret scripts.

- Maintenance: Unified the Operations maintenance Cron configuration and deleted the callerless Provider Discovery directory export.

- Maintenance: Deleted callerless Tier 1 TTFT helper functions, keeping current scoring and baseline implementations.

- Maintenance: Deleted the callerless dashboard TTFT formatting helper, keeping the percentile format used by model status.

- Maintenance: Cleaned callerless internal helper exports in configuration, conversion, and usage storage, preserving contracts the current runtime path uses.

- Maintenance: Removed callerless diagnostic and Tier 1 state helpers and tightened export of module-internal-only helper functions.

- Maintenance: Tightened export of module-private configuration, scheduling, and diagnostic constants, cleaned dead imports, and deleted unused streaming and Responses constants.

- Maintenance: Streaming aggregation reuses one timer within the same absolute deadline, avoiding per-SSE-chunk timer creation and cleanup.

- Maintenance: Dashboard summary and calendar heatmap share one hourly-row read, cutting one D1 query per normal refresh; central contracts synchronously verify four reads and legacy-schema fallback.

- Maintenance: The dashboard folds the 24-hour TTFT histogram into the model-usage and success-evidence scan, avoiding duplicate reads of the model hourly table.

- Maintenance: Dashboard query regression checks use full English descriptions, meeting central engineering-language validation.

- Maintenance: Dashboard combined reads preserve the original model-summary expression, falling back to the original time window on combined-query failure.

- Maintenance: Dashboard model usage and recent/historical success evidence merge into one scan of the model hourly table, with success evidence aggregated by existence to avoid useless counts and legacy-schema independent-evidence fallback preserved; the central test pack is pinned to merged Action Worker query-contract version c085769.

- Maintenance: Gateway internal execution modules directly reference their private implementations, avoiding application-layer detours through `src` forwarding entries.

- Maintenance: Regular D1 usage-batch intervals adjusted to five minutes, preserving first-success immediate commit and 60-second failure retries while lowering written-row consumption under sustained traffic.

- Maintenance: Model fallback first checks the original model's Tier 1 dispatchability, avoiding duplicate load-score computation before actual scheduling.

- Maintenance: Single-candidate model plans enter routing directly, avoiding full Tier 1 node scans and scoring for requests without fallback.

- Maintenance: Access-key model validation reuses GatewayConfig's known model catalog and reuses lowercase indexes across multiple key groups.

- Maintenance: OpenAI Chat, Anthropic, and matrix-synthesized SSE generate events by client pull, reducing pre-built and retained frames on cancellation or slow clients.

- Maintenance: Responses JSON fallback SSE lazily generates event strings, constructing and serializing by downstream demand, reducing temporary data for cancellation and slow-client scenarios.

- Maintenance: Responses JSON fallback SSE encodes frame by frame on client pull and releases unsent events promptly, lowering queued bytes and retained memory on cancellation.

- Maintenance: Responses synthesized SSE reuses a stateless UTF-8 encoder, avoiding duplicate construction per JSON fallback response.

- Maintenance: Bounded upstream-response reads reuse a UTF-8 decoder, reducing duplicate construction during error diagnostics and buffered-response handling.

- Maintenance: SSE assembly, streaming model rewriting, and Anthropic synthesized responses reuse a stateless UTF-8 encoder, reducing duplicate construction across concurrent streams.

- Maintenance: Edge-cache JSON safety checks reuse a UTF-8 decoder, avoiding duplicate construction per cache write.

- Maintenance: Request authentication, scheduling, caching, and private execution reuse a stateless UTF-8 encoder; API-key comparison creates each candidate-digest view only once.

- Maintenance: The same environment reuses the edge-cache HMAC CryptoKey, avoiding repeated key imports per cache request.

- Maintenance: Cache requests reuse the Worker's parsed URL and skip cache-key URL parsing when routing is known.

- Maintenance: The Worker entry reuses parsed URLs, paths, and routes through preflight, avoiding per-request re-parsing and route recognition.

- Fixed: Preserved the credential-preference helper export used by the central test pack, keeping cross-repository regression-contract compatibility.

- Maintenance: Deleted the full-scan Provider preference wrapper superseded by incremental RetryAttemptHistory; buffered-sibling regression now covers the current runtime path.

- Maintenance: Provider failure preference identifies alternate providers and builds exclusion sets within a single candidate scan, reducing duplicate Provider ID derivation on retry paths.

- Maintenance: Attempt-budget counting stops further dispatchability checks once the remaining-attempt cap is reached, preserving Tier 1 expired-cooldown conversion.

- Maintenance: Dashboard model status pre-indexes serving nodes per model, reducing repeated full scans under sparse model catalogs while preserving wildcard reachability.

- Maintenance: Attempt settlement reuses the already-normalized token-usage report, avoiding re-parsing while keeping in-memory statistics, D1 records, and quota settlement consistent.

- Maintenance: Cached the raw-JSON rewritten body used by same-request retries, avoiding repeated model-field parsing and request-string rebuilding.

- Maintenance: Tier 1 candidate eligibility and half-open transitions share account and model state reads, reducing duplicate Map queries during candidate scans.

- Maintenance: Tier 1 eligibility judgments reuse the resolved physical model, reducing node-mapping reads while keeping cooldown keys consistent.

- Maintenance: Tier 1 scoring reuses the in-flight state already read, avoiding affinity-node re-accesses of account state.

- Maintenance: Reused model-fallback reachability results under the same failure-domain state, avoiding duplicate node scans between reserve evaluation and actual rounds.

- Maintenance: Reachability evaluation skips failure-domain nodes directly, avoiding duplicate copying and filtering of Tier arrays.

- Maintenance: Used a selection algorithm for the Tier 1 TTFT median, avoiding full-sample sorts in availability scoring.

- Fixed: Kept the Tier 1 supported-node eligibility check at the request entry, matching the central module-boundary contract.

- Maintenance: Reused model-fallback node-exclusion results under the same failure-domain state, reducing duplicate scans during candidate ordering and reserve computation.

- Maintenance: Skipped Tier 1 candidate preflight when affinity is off or the request lacks a valid session ID, reducing request-irrelevant node scans.

- Maintenance: Cached per-node model and physical routing failure-domain keys, recomputing on credential, model-mapping, or routing-field changes, reducing duplicate serialization during retry scans.

- Maintenance: Reused key-level failure-domain keys cached by current per-node credential identity, avoiding duplicate serialization while correctly responding to identity changes.

- Maintenance: Cached shared-credential node identity strings, recomputing on identity-field changes, reducing duplicate serialization during retries and failure-domain handling.

- Maintenance: Merged case-insensitive matching and target scanning for model-family fallback probing, reducing configuration traversal and intermediate arrays.

- Maintenance: Cached case-insensitive indexes per model catalog, reusing model-resolution and authorization-query results.

- Maintenance: Tier 1 boolean dispatchability checks stop further eligibility computation after the first candidate found, while preserving cooldown-to-half-open transitions.

- Maintenance: Tier 1 P2C candidate scoring reuses 429 heat factors by provider and upstream model, avoiding duplicate cleanup of identical rate-limit state.

- Maintenance: Exact hits in authorization catalogs query the Set directly, keeping case-insensitive fallback while reducing model-catalog scans.

- Maintenance: Reused read-only fallback plans isolated by model catalog, configuration, target model, and attempt caps, avoiding per-inference rebuilds; node state and scheduling still compute live.

- Maintenance: Cached read-only available-model sets per known model catalog and Access Key allowlist, avoiding per-request filtering, sorting, and copying; distinct allowlists stay isolated.

- Maintenance: Cached GatewayConfig vision-input candidate nodes, avoiding per-image-request provider-capability filtering; per-request model-compatibility and reachability judgments are unchanged.

- Maintenance: Cached GatewayConfig's known-model set, avoiding per-inference rescans of node models and configuration catalogs; model authorization still runs per request.

- Maintenance: Reused the GatewayConfig RuntimeNode index, removing per-inference Map rebuilds; node mappings and scheduling results are unchanged.

- Maintenance: Shared-cooldown prewarming traverses Tier 1 nodes directly, removing per-request ID array mapping; KV refresh windows and duplicate-node behavior are unchanged.

- Maintenance: Usage buffers reuse zero buckets without TTFT, creating bucket arrays only for delivered events with both a model and a valid first-token latency.

- Maintenance: Usage accumulation reuses field lists and merges TTFT buckets by index loop, avoiding duplicate key-array construction and callbacks.

- Maintenance: Usage-buffer accumulation reuses event data, copying only on first aggregation, reducing high-frequency statistics-path object allocation while preserving input isolation.

- Maintenance: Shared-cooldown prewarming skips empty Promise batches while nodes remain in their refresh window, lowering inference hot-path task allocation.

- Maintenance: The Tier 1 affinity candidate index is reused for P2C sampling, removing duplicate linear lookups over the same candidate pool; sampling and routing results are unchanged.

- Maintenance: Tier 2 boolean dispatchability checks return early on the first candidate hit; exact-count paths are unchanged.

- Maintenance: Tier 1 model-availability scoring reuses rate-limit heat factors by provider and upstream model, avoiding repeated traversals of identical state tables during candidate scans; scores are unchanged.

- Maintenance: Tier 1 affinity eligibility ends scanning once two routable nodes are found, keeping existing affinity-read thresholds.

- Maintenance: Shared-cooldown prewarming reuses per-node refresh state to suppress duplicate KV reads, removing redundant dedupe sets and spread arrays; duplicate nodes still read exactly once.

- Maintenance: Tier 1 TTFT medians sort sample arrays in place, removing copy arrays from baseline computation; median results are unchanged.

- Maintenance: Failure-domain filtering shares read-only empty results and reuses per-request exclusion sets, reducing set allocation during round scoring and budget checks while preserving failure-isolation scopes.

- Maintenance: Request scheduling directly consumes fallback rounds and lazily iterates future candidates, removing plan cloning, future-candidate concatenation, and set-spread intermediate arrays while preserving candidate, budget, and round semantics.

- Maintenance: Auto model-family inference uses intersection counts and direct result filling instead of spread/filter/map, preserving the three-slot mirror threshold, candidate order, and Air exclusion rules.

- Maintenance: Model-fallback plans directly allocate inferred budgets and build recheck rounds, removing caps, authorization-key, and candidate-filter mapping intermediate arrays while preserving budget and recheck order.

- Maintenance: Model-fallback budgets build results in a single traversal, removing visible-round slices, default budget arrays, and second mappings; budget allocation order is unchanged.

- Maintenance: Request-model capability filtering is now a single sequential traversal, removing map/filter intermediate arrays while preserving capability judgments and model order.

- Maintenance: Request plans directly fill model families, node indexes, and future fallback lists, removing flatten/map, node-pair arrays, and slice intermediate arrays while preserving model merging and fallback order.

- Maintenance: Model-fallback planning reuses configuration indexes and failure-type sets, avoiding duplicate catalog scans and per-attempt set construction; fallback order and budget contracts are unchanged.

- Maintenance: Authorization results reuse the configuration's read-only model allowlist, avoiding whole-set copies per request.

- Maintenance: Model-catalog normalization uses sequential traversal with incremental dedupe, removing per-build concatenation and mapping arrays while preserving canonical names and catalog order.
- Maintenance: Retry-budget judgments reuse the per-request node index, avoiding linear node-list scans per retry; independent-key judgment is unchanged.

- Maintenance: Tier 1 node scoring reuses single model-state reads, avoiding duplicate state-map queries per candidate; scoring factors and routing choices are unchanged.

- Maintenance: Each model-fallback round builds the remaining-candidate list once, reusing it for untried-model judgments and both retry-budget computations.

- Maintenance: Multi-model and protocol fallbacks share the per-request node index, avoiding node-map rebuilds on every entry into the retry scheduling loop.

- Maintenance: Retry history incrementally books credential and provider indexes, avoiding per-round re-traversal of past dispatch records and credential-key recomputation.

- Maintenance: The scheduling retry loop incrementally consumes only new dispatch records, reusing dispatched records and credential-level failed-node lists and avoiding per-retry filtering and mapping of history; failure isolation and fallback order are preserved.

- Maintenance: Route-reachability queries no longer pass unused catalog parameters; execution centers reuse physical models resolved during route validation, avoiding Generation's second catalog scan, and callerless Tier 1 capacity helpers are cleaned up; existing scheduling-function parameter contracts are preserved.

- Maintenance: Retry-candidate evaluation reuses the in-request node index, Tier 1 scoring and model plans reuse computed results, reducing duplicate mapping, sorting, and configuration reads while preserving existing routing, retry, and quota semantics.

- Maintenance: Unified maintained repository guidance into Simplified Chinese and fixed command code blocks, protocol headings, and metadata labels in the docs.

- Maintenance: Removed the duplicate trunk-push CI dispatch; trunk CI is uniformly dispatched by the central Intake scheduling triggered through the shared notification bridge, keeping the manual entry.

- Fixed: Enabled Gateway hot-path protection by default: normal authentication skips duplicate failure-fingerprint hashing and lazily loads the diagnostics module; explicit `AIG_HOT_PATH_GUARDS=false` rolls back, with credential verification and rate-limit semantics unchanged.
- Fixed: Node-state cleanup no longer evicts nodes still in cooldown, open-breaker, half-open, or consecutive-failure states, avoiding forgotten breaker evidence reclassifying failed nodes as healthy.

- Added: The performance baseline optionally collects streaming usage; with complete coverage it reports successful tokens/s, with incomplete coverage it separately reports known-usage throughput preserving unknown values, never estimating missing tokens and never changing the production request path.

- Fixed: The successful-tokens/physical-dispatch denominator now includes failed requests' physical dispatches; incomplete usage or dispatch evidence suppresses full-efficiency values while preserving known paired-sample diagnostics.

- Fixed: Normalized the full token/physical-dispatch expression per central Biome 2.6.9 formatting, eliminating this feature's format-gate error.

- Maintenance: Moved performance-baseline usage and dispatch-efficiency regression into the Action Worker central test pack, updated the pinned test-pack SHA, and deleted the local duplicate assertion entry.

- Fixed: Tier 1 concurrency-quota reports deduct only in-flight leases not yet covered by upstream reports; once a report arrives, settle/release no longer double-deducts or refunds, preventing concurrent streaming interruptions and cancellations from wrongly returning consumed quota.

- Fixed: Tier 1 slot claiming and eligibility filtering uniformly interpret `max_in_flight=0` as unlimited, avoiding zero-value configurations making nodes unable to take work; positive concurrency caps are unchanged.

- Fixed: Tier 1 ordinary retry-budget exhaustion no longer terminates the whole two-tier schedule early; Tier 2's independent-credential recovery channel is still checked, marking requests exhausted only when no tier obtains a retry slot, preserving the original 20%/40% budget caps.

- Fixed: Hedge immediately releases its newly taken retry slot when no qualified alternate node is found or admission contention fails, preserving the primary request's original slot and existing budget caps and avoiding invalid occupancy blocking other healthy recovery chances.

- Fixed: Tier 1 shared-cooldown read throttling uniformly uses the caller-supplied time base, avoiding five-minute refresh-boundary drift from mixing test and system clocks.

- Fixed: Model-family availability evaluation reuses the same candidate pool's TTFT median and performs the existing half-open transition before eligibility judgment, avoiding duplicate sorts and misselection of models with in-flight probes; existing scoring and concurrency limits are preserved.

- Fixed: OpenAI and Anthropic quota headers reject blank and invalid balances, choosing reset times by the actually exhausted request or token dimension, avoiding wrongly prolonging free-node downtime or prematurely restoring it; real upstream rate limits and existing quota contracts are preserved.

- Fixed: Tier 1 cleans expired windows before writing new quota reports, avoiding inheritance of old-window zero request balances into new windows idling recovered nodes; valid quota limits and in-flight reservations are preserved.

- Fixed: The shared SSE parser skips duplicate whole-line scans triggered by newline-free fresh chunks, preserving existing line and event size limits, chunk splicing, and EOF behavior; extended existing transport regression.

- Fixed: Lazily releases isolate-local failure state once every auth-failure window has expired, letting normal requests under hot-path protection resume skipping extra rate-limit fingerprint computation; valid windows, auth verification, and retry hints are preserved with no added storage or timers.

- Added: Bounded performance-baseline collection in authorized test environments, distinguishing valid responses, SSE first output and interruptions, HTTP errors, dispatch evidence, and version verification; no production request path or release-gate changes.

- Fixed: Native JSON with a matching first field now skips the last-field scan; private execution-center requests reuse single UTF-8 encode results and byte lengths, preserving model-rewrite fallback, body, and auth contracts.

- Maintenance: Updated Biome from 2.6.4 to 2.6.9, syncing the central engineering dependency baseline and lockfile.

- Maintenance: Synced the central development-branch conventions: revision only through `main` PRs now, never enabling `dev` without authorization, repository-specific constraints preserved.

- Maintenance: Unified agent base conventions and branch instructions, preserving repository-specific development constraints.

- Maintenance: Streamlined agent conventions, referencing central rules while preserving product-specific constraints.

- Maintenance: Aligned central Node.js, TypeScript, and Biome version declarations, automatically syncing only npm lockfile root metadata with the resolved dependency graph unchanged.

- Maintenance: Clarified that non-empty Git commit bodies must use Chinese.

- Maintenance: Unified the agent-rules entry and organized related documentation references.

- Maintenance: Updated AI Gateway's pinned central test-pack SHA to action-worker `04eff97` (verified through main-branch CI and governance), no longer referencing historical red-X commit `fa56c21`; historical failure conclusions are preserved verbatim and the complete suite still runs on the new SHA.

- Fixed: Private Inference Center shared-credential grouping no longer caches expirable Secret relations; keys re-infer in real time after rotation to avoid erroneous cooldown sharing; the consolidated regression test pack is pinned to action-worker merge commit `fa56c21`, covering SSE backpressure cancellation, same-key failure isolation, and auto model-family switching.

- Fixed: After 429 rate limits, header or first-event timeouts, and upstream 504s, nodes sharing the same credential in the current request are excluded by key; cross-model and cross-protocol fallbacks keep independent key selection, reducing futile retries.

- Fixed: Unconfigured auto model-family fallback allows only Air switching to other same-family tiers, blocking Pro/Max/Ultra auto-fallback to Air; explicit per-model `fallback` declarations (including empty-array disable) still take precedence over auto-inference.

- Fixed: With no model fallback configured, same-family candidates are auto-discovered from three-plus mirrored trailing names in the authorized model catalog, switching one-way only within the namespace under the existing per-request attempt and time budgets; explicit fallback configuration still takes precedence.

- Fixed: After the first valid SSE event passes, pre-buffering replays chunk by chunk on downstream read demand instead of one-shot enqueueing, avoiding memory-peak amplification for slow clients and concurrent streams; original event judgments, cancellation, and ordering are preserved.

- Fixed: Pinned the AI Gateway central test pack to action-worker merge commit `caccfa3`, enabling Cloudflare bulk Secret synchronization, receipt completeness, and fail-closed regression without loosening existing deployment gates.

- Fixed: Cloudflare Worker runtime Secrets now update in one bulk write per Worker, verifying complete write receipts with bounded read-only rechecks and avoiding per-item updates causing binding-state inconsistency across versions; verification failures still block production release.

- Fixed: Tier 1 shared-cooldown KV is stored and read per node shard, isolating per-node writes from five-minute read throttling, timeout backoff, and retry state; gateway requests load by configured nodes, with the central test pack pinned to the gate-passing action-worker merge SHA.

- Fixed: Tier 1 shared-cooldown KV read failures or timeouts retry after 15-second backoff, discarding late results from expired generations and avoiding isolates adopting stale cooldowns.
- Fixed: Request-body admission rejects single requests over the 32 MiB pool budget; over-limit single requests return 413, and serialized caches clear after large-stream commit; the matrix-stream first-event guard responds to hedge cancellation.
- Fixed: Model-statistics retention cleanup records errors and continues remaining maintenance on failure, avoiding unrelated cleanup failures aborting Cron maintenance runs.

- Fixed: When `waitUntil` background-task registration fails, edge-cache and shared-cooldown writes are instead awaited by the current request, avoiding Workers aborting unregistered tasks after request end; regression validates the lifecycle fallback with suspended writes.

- Maintenance: A completion deadline was added to the edge-cache background-task regression so unstarted tasks fail fast; assertions describe Node mock behavior only.

- Maintenance: A completion deadline was added to the Tier 1 shared-cooldown background-task regression, with assertions explicitly covering only best-effort execution in the Node mock, not Cloudflare lifecycle guarantees.

- Maintenance: Tidied state resets in the shared-cooldown background-registration-failure regression, avoiding redundant global-state cleanup.

- Maintenance: Added offline regression that Tier 1 shared cooldowns still complete KV persistence when background-task registration fails.

- Fixed: Edge-cache background-task registration failures no longer throw into requests; offline regression added proving cache writes still complete.

- Maintenance: Added regression proving request-body references release after large-request streaming commit while small requests keep retry data.

- Fixed: When upstream D1 is unavailable, the Gateway usage buffer is capped at 1,000 events with over-limit drops reported by metrics, avoiding unbounded queue growth; offline failure regression added.

- Fixed: Free Tier 1 429 heat statistics dedupe by shared-credential group, avoiding identical quota being mistaken for multiple independent keys; existing scheduling factors, 90-second decay, and success recovery are preserved.

- Fixed: On an upstream 400 explicitly stating context over-limit, equivalent physical models on the same provider are avoided; on a 410 explicitly stating model decommissioning, only the model mapping cools down, and unknown 410s merely dodge physical routing within the request.

- Fixed: Large-request timeout budgets reserve time for at least one feasible failover; after timeouts, independent providers are preferred, preserving same-provider fallback and small-request existing policies.

- Fixed: Gateway and private execution centers read large request bodies with incremental UTF-8 decoding, reducing duplicate byte-buffer copies; existing byte-size and concurrency-admission checks are preserved.

- Fixed: Deleted text-model auto visual delegation and recognition-text injection, preserving native vision passthrough; image requests hitting text-only models return 400, and legacy `vision_delegate` configuration is merely ignored.

- Fixed: Perception Center visual delegation adjusts the recognition deadline by remaining request time, reserving budget for later text inference; visual sub-requests allow at most three attempts with no hedging, selecting low thinking by node capability and distinguishing 504/429/503/413 errors, with offline regression; ordinary text models and production deployment are unchanged.

- Fixed: Upstream HTTP 410 no longer directly terminates requests with explicit client thinking levels; within existing attempt and time budgets, dead routes switch to other nodes while illegal-request termination semantics are preserved.

- Fixed: Cross-protocol fallback reuses the validated request body, caches necessary JSON serialization per request, and merges concurrent conversion preflights, avoiding duplicate computation without enlarging retry budgets.

- Fixed: Cross OpenAI Chat, Responses, and Anthropic Messages conversion preserves explicit thinking-off intent, avoiding Anthropic `thinking.disabled` being overridden by `output_config.effort` or lost in cross-protocol sending; six-direction regression completed.

- Added: Default High thinking intent with cross-protocol elastic adaptation; explicit Off and client levels take precedence, unknown node capability keeps native requests, no forced fixed 24k thinking budget, no High-based shrinking of free-node fallback pools, with model-capability metadata provided.

- Fixed: Text-model images delegate through authorized vision nodes to the Perception Center, completing Anthropic Messages image input, model-capability declarations, and cross-protocol regression; missing authorized vision nodes or private bindings fail explicitly and images are never sent to text-only providers.

- Added: Tier 1 session affinity prefers the generic session header, with other session headers compatible through configurable aliases; Claude Code default compatibility, protocol conversion, and error handling are preserved.

- Maintenance: Added an offline equivalence-regression matrix for OpenCode, DSH, and Responses 422/429/503/504 failure recovery into central CI, executing no real upstream requests.

- Fixed: A 503's retryable header is explicitly decided by recovery conditions and cannot be claimed retryable merely from the 503 status, keeping all three client-protocol error contracts consistent. Simultaneously, explicit upstream Retry-After now feeds free Tier 1 model cooldowns, avoiding premature same-key retries.

- Fixed: Upstream 503s containing explicit Retry-After apply matching cooldowns to failed nodes; without wait hints the existing 5xx policy is kept, with regression tests added.

- Maintenance: Slimmed duplicate explanatory headings in the local development-configuration example, keeping every valid configuration line and protocol example unchanged.

- Maintenance: Unified changelog and governance file paths, extracting shared validation tasks for merge and deployment without changing validation order.

- Maintenance: Updated the pinned Action Worker SHA for AI Gateway's central test pack, incorporating merged test-comment cleanup; all test assertions and runtime contracts are unchanged.

- Maintenance: Cleaned two invalid source comments retained only to match test-text assertions, preserving actual deployment validation and module-export checks.

- Maintenance: Deleted deprecated local development-configuration comment samples and invalid explanations; valid configuration, licenses, protected CI templates, and necessary tool instructions are preserved.

- Maintenance: Converged 403 duplicate MIT/SPDX and Fongap Labs copyright file headers across owned source and migration scripts into the repository-root LICENSE unified declaration; third-party declarations, tool instructions, and original business logic are preserved.

- Maintenance: Second cleanup batch removed redundant comments from `src`, scripts, and Wrangler configuration, tidying post-deletion formatting with execution logic unchanged.

- Maintenance: Cleaned redundant comments and deprecated code comments across AI Gateway source, tests, and configuration; legal declarations, necessary compiler directives, and protected central CI templates are preserved, with no business-behavior changes.

- Fixed: Free Workers streaming-lifecycle observation no longer parses every chunk in full for routine `finish_reason:null` / `usage:null`; streaming model rewriting reuses decoded UTF-8 strings, with large-chunk-count and Unicode regression tests added.
- Fixed: Cross-protocol live streams no longer borrow buffered-object deadlines; private-center response-header timeouts still keep allocated long-prefill budgets, and unknown outcomes never re-dispatch nodes.
- Fixed: Code model-family fallback preferentially honors cross-request cooldown waits and `Retry-After`, maintaining original 503 compatibility and preserving only necessary slimmed timeout diagnostics on delayed retries.
- Fixed: Native large request bodies' top-level model and usage fields prefer conservative, fallible JSON fast-rewriting, avoiding re-serialization of million-character messages; same-family fallback reuses raw request data while preserving post-stream-commit memory release.
- Maintenance: Supplemented Free Workers runtime-parameter recommendations and rollback notes without auto-modifying Action Worker deployment variables, Secrets, or production configuration.

- Fixed: Without explicit header-timeout settings, native and cross-protocol streaming requests' first-byte waits reuse the existing first-output timeout budget, avoiding premature disconnection at the default 15 seconds when free-inference nodes generate first tokens slowly; explicit overrides, total request budgets, and model-fallback windows are preserved, with offline contract regression added.

- Fixed: Reserved reasonable result-return time at Gateway/private-center timeout boundaries, recording internal wait durations and failure stages for unknown execution results, with 504 and short-window offline regression; upstream retry and deployment policies are unchanged.

- Maintenance: Locked the AI Gateway central test-pack SHA to the formal Action Worker release that revoked dev/Beta deployment logic and passed CI.


- Maintenance: Revoked the 2026-11-15 dev/Beta deployment experiment logic, restoring `main` formal release and central CI; original historical change records and unrelated fixes are preserved.

- Maintenance: Added a local anonymized retry report and synthetic-data regression for DSH JSONL logs, counting free-Worker 1102s, failure classes, and wait times without submitting raw session data.

- Added: Five-Worker Beta purely-offline resource preflight, pinning independent Workers/internal bindings, requiring dedicated D1 and KV IDs distinct from formal releases, and rejecting Secrets, Cron, public routes, and remote writes; no Cloudflare Beta instance is configured or deployed yet.

- Fixed: Free-model request key-exclusion policy distinguishes account-level from model-level failures: 401s and confirmed account-level 429s ban cross-model reuse; 422s, model-level 429s, and similar cases prefer independent-key switching and allow bounded attempts at other usable models when no other key exists, adding no deployment resources.

- Added: ai-gateway-beta manually binds the `dev` environment; production scripts reject Beta; central contracts support old and new manifests while still requiring production manual deployment and independent credentials, creating no Beta instance.

- Fixed: Free Workers' native same-name model mappings no longer re-serialize verified large requests in JSON, directly reusing raw request text to cut Code long-context CPU and memory overhead, with raw-byte regression added.

- Maintenance: Added Chat, Responses, and Anthropic three-protocol error and committed-stream SSE interruption contract tests into central merge and deployment validation, limiting raw upstream failure-cause leakage.

- Fixed: AI Gateway final error messages uniformly become single-line summaries led by the error status code, with ordinary responses no longer attaching full failover objects; retry timing, request identifiers, and aggregate failure classes stay in response headers, and diagnostic detail returns only when explicitly enabled.

- Fixed: Gateway preserves minimal machine-readable failure classification when mixed rate limits and header timeouts defer retries, staying compatible with clients that drop retry response headers; full diagnostics still never enter ordinary error bodies.

- Fixed: Updated AI Gateway's central test-pack trusted-SHA lock to the gate-passing Action Worker version, compatible with status-code-led single-line errors and legacy Gateway contracts.

- Fixed: Cached successful protocol-conversion preflight results within a single request, avoiding repeated identical-protocol center RPCs on Code-Max family switches; cross-request model capability and failure conclusions are never cached.

- Fixed: Gateway failure retries claim retry resources only after selecting a different key, separating ordinary failures from independent failure-domain controlled-recovery budgets; rejected retries release already-reserved Tier 1 resources, avoiding healthy same-Worker requests giving up too early.
- Fixed: Recovery concurrency is held only during actual dispatch and released on dispatch completion, avoiding consecutive model fallbacks occupying recovery slots for the whole request lifetime.

- Fixed: Gateway per-request failure fallback preferentially selects not-yet-tried independent credentials, avoiding different nodes repeatedly colliding with the same explicit key; without other independent credentials the existing bounded scheduling fallback is preserved.

- Fixed: Free-key failover excludes only shared credentials that genuinely executed and failed in this request, never falling back to reusing the same failed key; pre-dispatch rejections do not affect credential selection.

- Fixed: Gateway request bodies count dynamically by actually received bytes into the memory budget, avoiding Code long-context requests without Content-Length being misrejected by 20MB placeholders or 512KB chunk limits; 32MB concurrency memory protection and 413/503 classification are preserved.

- Added: Cross-protocol response objects and streaming envelopes are converted once by an independent Protocol Center, with Inference forwarding physical responses verbatim through the v8 private contract; native passthrough, upstream/downstream error classification, usage settlement, and production-default legacy bindings are maintained.

- Maintenance: Unified source ownership of inference response conversion and streaming envelopes, extracting a public Protocol Core while keeping existing Inference external protocols, streaming budgets, usage settlement, and execution behavior unchanged, preparing for an independent Protocol Center takeover of responses.

- Added: Cross-protocol requests may convert once through the private Protocol Center before Inference execution, with native protocols passing through; v7 converted tickets, duplicate-conversion prevention, and end-to-end tool/streaming contract tests added; production default does not switch.

- Added: Independent private Protocol Center preflight entry, six-direction protocol contracts, and CI build verification, preserving the legacy Inference chain when unbound and forbidding accidental production switches.

- Fixed: Code large-context requests with fallback models add existing prefill-time allowance by request-body size to the first model's switch-wait cap; independent-fallback-model retry windows are preserved, and short-request default 45-second caps are unchanged.

- Fixed: Code-Max requests mixing one node-level 422 with rate limits and timeouts are no longer misjudged as a wholly non-retryable transient-failure group; illegal client requests stay non-retryable, with regression tests added.

- Fixed: When NVIDIA and similar upstreams use 404 to mean a physical model is unauthorized or missing, only that key's physical model is isolated without implicating other keys; common optional-parameter 422 compatibility recognition and offline regression extended.

- Fixed: Logical-model switching excludes the same physical model interface that already failed in this request, avoiding cross-key duplicate dispatches while preserving other compatible routes.

- Maintenance: Converged the private inference center's cross-protocol request conversion into an independent stateless adapter module, preserving native passthrough and high-risk semantic-loss interception.

- Added: Support for associating inference and vision nodes sharing keys via non-sensitive credential-group identifiers, propagating rate-limit cooldowns by account and physical model separately.

- Fixed: Unknown upstream 422 errors switch to different physical routes within the bounded request budget, avoiding repeated attempts at identical model interfaces while preserving direct termination of illegal requests.

- Fixed: Tier 1 node candidates and delayed-recovery capacity uniformly check explicit physical model mappings, forbidding empty-mapping nodes visible only in logical catalogs from entering scheduling; legitimate same-name mappings remain usable, with regression tests completed.

- Fixed: Responses streaming first-output judgment now supports complete tool calls and output-completion events; valid completed output is no longer misjudged as first-event timeout, while pure lifecycle events remain ignored.

- Fixed: Cross-protocol conversion to Responses no longer auto-imposes a 1024-token output cap on code requests without specified maxima; explicit client caps stay unchanged.

- Fixed: Code/Responses requests' physical API surfaces may be configured per node, no longer default-injecting streaming usage parameters; cross-protocol routing refuses silent loss on session continuation, encrypted reasoning, or non-equivalently-convertible tool history.

- Fixed: Logical model aliases are forbidden from being sent upstream directly; inference, perception, and image generation uniformly require explicit physical model mappings, rejecting unconfigured mappings (legitimate same-name mappings allowed), with offline regression added.

- Fixed: Code-model upstream 422s returned as structured error codes or FastAPI field validation accurately identify model, endpoint, and optional-parameter incompatibility and switch keys; genuinely malformed requests keep stopping. Cross-key regression and on-demand real-protocol acceptance extended, reporting Chat, Responses, tool, reasoning, and streaming results separately.

- Fixed: When the private inference center dispatched an upstream request but returned an invalid Matrix object or encapsulated stream, the Gateway now terminates directly and settles as one physical request, avoiding misrecorded non-dispatches, under-billing, or transparent retries; boundary and integration regression completed.

- Fixed: When a Cloudflare private-center call fails with uncertain upstream execution outcome, neutral settlement applies and duplicate dispatches stop, avoiding wrongly punished provider keys, duplicate quota deductions, and Worker-failure amplification.

- Added: Health diagnostics now provide passive success and failure evidence by node, physical model, and surface over the last fifteen minutes, with no added storage requests.

- Fixed: Cross-protocol conversion isolates encrypted reasoning and unsigned thinking blocks across different providers and rejects corrupted tool-call JSON; Anthropic PDF and tool-result attachments are preserved with non-PDF silent loss forbidden, completing request, object, and streaming regression tests.

- Fixed: Distinguished node-configuration availability from success evidence, corrected the statistics clock, and supplemented model-protocol acceptance.

- Fixed: Cross-model fallback inherits already-failed keys, avoiding same-request re-hits on the same account; explicit reasoning-capability mismatches filter early, and invalid requests are distinguished from upstream protocol-incompatible 400/422 errors, with offline regression tests completed.

- Added: Real Gateway acceptance SHA locking with local redacted JSON reports, structured traces for text, vision, generation, and failover checks; fully offline report verification appended, reading no production secrets.

- Fixed: The D1 buffer adds an earliest-uncommitted-event backlog-duration metric including in-flight write batches, preserving original queueing times after failure recovery; regression tests added, no added D1/KV requests.

- Maintenance: Corrected the README to the five-Worker layout (four compute Workers plus independent Operations), completed the perception center, and clarified real-upstream acceptance versus offline CI differences and safe operating conditions.

- Fixed: Free-plan D1 budget docs now use the real 60-second refresh interval and 500-event threshold, correcting sustained-traffic row-write estimates; clarifying timers do not guarantee persistence, with source-and-budget automatic-consistency tests added.

- Fixed: D1 batch writes whose statement results explicitly mark failure — even without thrown errors — now count the whole batch as uncommitted and restore the statistics buffer, avoiding misrecorded success and written rows.

- Fixed: Text-inference raw-JSON passthrough avoids extra request-object spreading; image generation with unchanged models reuses the raw request body; model fallback no longer repeatedly scans the same image input; three-center security validation and protocol-conversion behavior are unchanged.

- Fixed: The D1 usage buffer adds read-only batch results, real written-row, and pending-persistence metrics, distinguishing missing metadata from write failures and verifying failed refills add no reads or writes.

- Fixed: Cloudflare free-resource protection disabling affinity writes now synchronously skips invalid KV reads and session hashing; streamlined Tier 1 affinity P2C sampling and duplicate scoring, preserving explicit enablement and failure-cooldown semantics.

- Fixed: Real image-recognition acceptance now uses random-color image challenges with answer verification, blocking false positives that merely return non-empty text without recognizing the image.

- Maintenance: Real HTTPS Gateway acceptance adds Responses image recognition through Perception and correctly recognizes PNG, JPEG, WebP, and GIF drawing results; offline return-format regression added.

- Fixed: Tier 1 429s and 503s prefer switching to other available keys; with no remaining compatible nodes, stop immediately instead of retrying the same key to fill maximum attempts.

- Fixed: Removed 503 rejection by isolate-concurrent-request count alone; legacy configuration variables stay compatible without hard thresholds, while request-body byte protection and retry budgets continue to apply.

- Fixed: Removed the default Worker-instance concurrency hard limit, preserving request-body and retry-budget protection; Tier 1-only deployments need no Tier 2 configuration, and temporary-model-unavailability 422s may fall back to other compatible nodes.


- Added: Inline Responses `input_image` may recognize images through Omni and return to the original model, preserving native Responses returns; unsupported `file_id` images are rejected.

- Fixed: Chat drawing results output PNG, JPEG, WebP, or GIF by the image's real format and reject invalid image data, avoiding wrong display and duplicate charges.

- Fixed: Successful requests mark failover only when confirmed upstream failure records exist, excluding pre-dispatch skips and Hedge cancellations.

- Added: AGENT chat requests may declare `generate_image` selecting `tool_choice:auto`, letting the text model decide on image generation while actual generation stays singly executed by the Generation Center.

- Maintenance: Added 503, 422 cross-model and cross-Tier fallback validation, providing anonymous dispatch counts and fallback evidence in genuinely-recovered success responses.

- Maintenance: Added real text, Omni recognition, Perception delegation, failover, and explicit image-generation acceptance scripts for deployed Gateways; paid requests are off by default.

- Fixed: Image-bearing requests first exclude vision-unsupported providers; models explicitly not supporting tools or streaming skip before dispatch, no longer repeatedly trying incompatible nodes.

- Added: Chat may explicitly select the `generate_image` tool under AGENT authorization, generating images through the Generation Center and returning ordinary or streaming replies.

- Fixed: HTTP 422s explicitly returning `endpoint_not_found` are handled as endpoint failures, skipping equivalent failure addresses within the same request; other illegal-request 422s still stop immediately.

- Added: `vision_delegate` may be configured explicitly via `AIG_MODELS_CONFIG`, letting text-only models first recognize images through Omni via Perception before the original model answers; authentication and the original fallback chain are preserved.

- Maintenance: Completed end-to-end contract tests from Gateway through the private Generation Center to a mock image provider, checking authorization isolation, image-model routing, and single paid dispatch without calling real upstreams.

- Fixed: Upstreams explicitly returning model-or-endpoint-unavailable 422s try other usable nodes as key-and-physical-model-local failures; invalid-body 422s keep stopping immediately, preventing futile retries.

- Fixed: After an upstream explicitly returns endpoint-missing (404), the same request skips duplicate-key dispatches to the same Tier, provider address, protocol, request type, and physical model; other upstreams, models, and paid-resource fallbacks are preserved, with 404-versus-429 distinguishing regression tests added.

- Fixed: Non-streaming requests with untried fallback models likewise obey the existing 45-second single-model switch cap; without fallback models the original full wait window is preserved, avoiding timeouts consuming the whole failover budget.

- Fixed: Image requests with no usable vision provider in configuration now return an explicit `gateway_image_provider_unsupported` before dispatch, consuming no provider calls; offline regression added for the real Perception center execution path, physical model mapping, and authentication isolation.

- Fixed: In-model failover now keeps only the most recent still-valid Tier 1 same-node retry eligibility; later 429s, Tier 2 failures, or pre-dispatch rejections immediately clear the stale candidate, reducing futile dispatches.

- Fixed: Compatible model fallbacks hitting both rate limits and header timeouts now forbid immediate whole-request client repeats, preserving pure-rate-limit retry and Retry-After semantics.

- Fixed: Image requests fall back only to models explicitly declaring vision support; with no legal fallback model, zero dispatches return 400, avoiding futile requests.

- Fixed: 422, failure-exhaustion, and timeout errors now add anonymous cross-model switch and Tier1/Tier2 dispatch summaries, explicitly distinguishing real provider dispatches from undispatched rejections; actual-model attribution completed while avoiding logs leaking keys, node IDs, or physical models.

- Fixed: Tier 1 failure attribution, 429 model-level cooldowns, TTFT, success-clearing, and retry candidates now record by the actually dispatched model of this attempt; avoiding fallback-path state-name desyncs mistakenly cooling the original request model.

- Fixed: For consecutive 5xx/network/timeout failures on the same key+model, a second failure adds a short cooldown of at least 15 seconds within a 90-second window and a third adds at least 30 seconds of circuit breaking; success clears them without implicating other keys/models or existing 429 policies. Terminal 422 responses gain non-sensitive historical failure-class counts.

- Fixed: Tier 1 long-cooldown shared-KV write failures are no longer misrecorded as synchronized; retries happen only on later real requests after 60-second backoff, avoiding persistent desync or repeated KV-write-quota exhaustion from transient faults.

- Fixed: Free keys with remaining quota are no longer additionally demoted 20% in P2C selection weight for `near_limit` state, preserving definite-exhaustion, cooldown, request-reservation, and concurrency-admission rules.

- Fixed: Simultaneous short rate-limit and generic quota wording now prefer short-window identification, preserving existing long-quota and Retry-After semantics; TTFT new nodes adopt conservative dual-sample confidence, ensuring timely escape from badly degrading affinity nodes.

- Fixed: With `AIG_COST_GUARDS` on, the unconfigured D1 model-detail sampling default becomes 1%, preserving globally accurate statistics and explicit `AIG_TOKEN_D1_SAMPLE_PCT` overrides.

- Maintenance: Added on-demand private-center real-time connectivity probes to authenticated `/health`, covering all three centers' Service Bindings and key matching without executing provider requests or adding deployment variables.

- Maintenance: Added read-only Service Binding and authentication joint-contract checks for the three private centers; Inference and Generation check private health endpoints, while Perception validates the rejection path with an invalid execution contract, ensuring no provider requests.

- Maintenance: Added account-layer availability for free Tier 1 nodes and shared-cooldown KV read/write counters; all read-only isolate-local statistics with no extra KV/D1 calls.

- Maintenance: Completed P3 private-execution architecture cleanup: both centers directly depend on the neutral executor, cross-app exemptions and redundant forwarding files deleted, error-consistency regression supplemented.

- Maintenance: Moved the complete executor and error responses shared by private inference and perception into the neutral package, preserving legacy pure-forwarding entries and unified export identity, with boundary regression added.

- Maintenance: Converged execution configuration, HTTP boundaries, and protocol-transport implementations into shared packages, preserving legacy module export identities with boundary and regression checks added.

- Maintenance: Moved 10 Matrix codecs into neutral modules with legacy paths forwarding purely, preserving streaming contracts and export identities, with boundary regression tests added.

- Maintenance: Extracted the single upstream physical attempt shared by Inference and Perception into the neutral transport module, preserving existing 502/504/499 responses and attempted/undispatched marks plus timeout/cancellation semantics, with offline Mock regression; no Tier scheduling or deployment changes.

- Maintenance: Split out protocol mappings and provider request-header allowlists shared by inference and perception; isolation tests added, physical execution and scheduling semantics unchanged.

- Fixed: Compatible model fallbacks hitting both 429 and header timeouts now preserve the actual shortest cooldown wait computed from explicit fallback configuration, no longer fixed-returning 1 second merely for terminal 504 classification; mixed-fault and pure-timeout regression tests added.

- Maintenance: Changed the private inference center v6 buffered-timeout test to a controlled clock, triggering the deadline only after confirming upstream dispatch and avoiding CI-load-flake 502/504 race misreports; strict 504 error-type assertions are kept.

- Fixed: Model fallback now schedules by the explicit fallback graph with optional `fallback_mode`/`fallback_attempt_caps`, no longer inferring strategy from model names, family sizes, or fixed 3/2/1 arrays; per-request attempt/wall-clock caps and two-level resource priority order are preserved, with configuration validation and regression tests added.

- Fixed: Regression against legacy/v0.1.5 scheduling semantics: non-streaming requests restore the complete single-attempt header-wait window; network failures, header timeouts, and center execution timeouts rejoin in-budget node rotation; explicit model fallbacks restore corresponding second-round rechecks and attempt quotas by bidirectional or one-way relations. Two-level resources, private centers, and image-generation anti-duplicate-execution boundaries are still preserved.

- Maintenance: Split the Tier 1 state machine into singleton state store, cooldown decision, quota, and diagnostics internal modules; original exports forward compatibly from `tier1-state.ts`, preserving 429, half-open probe, and quota semantics, with state-sharing regression tests added.

- Fixed: Unified Gateway and private-center execution stages and error serialization; distinguishing Service Binding uncertain failures from missing centers, blocking automatic replay of unknown-outcome attempted upstream requests while preserving safe rotation on confirmed non-dispatch, with regression tests added.

- Fixed: Private centers now run upstream-header and buffered-conversion deadlines separately, leaving error-return room so slow providers are no longer misreported as unavailable centers.

- Fixed: Gateway releases inherit still-needed keys by name, leaving legacy subscription and provider shards in historical versions, and verify the real key inventory after release.

- Fixed: Gateway deployment uses one protected environment's flat provider-key shards, verifying node coverage before release and distributing by node ID to private centers.

- Fixed: Records the Gateway rollback version directly through Cloudflare before release, solving upgrade blockages when legacy health endpoints return 401 or lack release annotations.

- Fixed: Included legacy Gateway health-endpoint compatibility and 503 rejection conditions in central regression tests.

- Fixed: On first removal of health keys, uses the Cloudflare release identity to complete the legacy Gateway rollback baseline, avoiding legacy 401s blocking new-version releases.

- Fixed: Removed the independent deployment health credential; release and rollback now use the public readiness endpoint returning only minimal status, with full diagnostics still authenticated by access group.

- Fixed: Google Gemini-compatible chat endpoints support vision input; central routing regression contracts synced.

- Fixed: Unified normalized image provider IDs and supplemented private-center release-preflight node-eligibility reasons; empty-center releases continue to be blocked.

- Added: Model-name decoupling, supporting explicit fallback and Fast/Normal/Deep three-tier policies.

- Fixed: Built-in `chat` and `coding` policies maximize Tier 1's bounded attempt budget and sync central deployment streaming/non-streaming caps, avoiding 3-attempt admission limits prematurely turning to Tier 2.

- Fixed: Built-in `chat` and `coding` scheduling policies, so single-environment deployments no longer need manual configuration of those two policies.

- Fixed: Uniformly verifies the three private centers before deployment, reporting missing custom policies and executable nodes; built-in policies need no duplicate configuration.

- Fixed: Auto-synchronizes authentication keys for four Workers from the single `ai-gateway-ops` environment while preserving original deployment gates.

- Added: Independent Perception private binding, execution entry, and release verification for explicit vision image requests; production publication not enabled.

- Fixed: Three Workers uniformly use the existing source deployment service: publish private centers and check keys first, then switch the Gateway.

- Fixed: Private inference and generation centers now explicitly verify model policies, service inventories, and corresponding credential ownership before release, blocking main-gateway switches on incomplete configuration.

- Fixed: Four-Worker online inventory failures now output redacted interface stages, HTTP statuses, and fixed error classifications for locating read permissions.

- Fixed: Online read-only checks verify the build SHAs declared by the four Workers match the protected release plan, rejecting missing entries and drift.

- Fixed: Four-Worker online inventory cross-verifies against the three-phase release plan, blocking evidence-free production switches.

- Maintenance: Preserved the legacy Cron pure-forwarding entry and corrected ownership notes for the conversion layer and compatibility exports.

- Fixed: Four-Worker release preflight rejects placing access keys, health keys, HMAC keys, and provider API credentials into ordinary variables, with negative tests added.

- Fixed: Removed a migration-preflight test assertion mistakenly treating Provider URLs as sensitive information; credential and upstream-model-mapping checks are preserved.

- Fixed: Updated the central AI Gateway test pack to the contract version supporting Chinese policy descriptions, preserving legacy policy rejection rules.

- Fixed: Updated stale OAuth, cache-key, and model-catalog descriptions.

- Fixed: Validated Cloudflare pagination completeness, Secret redaction, and Cron ownership.

- Fixed: Gateway deployment records the exact Cloudflare version; failed rollbacks verify identity and public health; production not switched.

- Fixed: Disabled Gateway deployments reject successful exits, preventing unreleased changes from recording production success; real exit-code verification preserved.

- Maintenance: README and architecture overview explain the four-Worker boundaries, distinguishing offline contracts from production status.

- Fixed: stream-guard JSON fallback error; single-settlement and TTFT/latency acceptance supplemented.
- Added: Operations D1 idempotency contract and four-Worker rollback order; production not switched.

- Added: Read-only Cloudflare four-Worker inventory checking routes, deployments, bindings, D1/KV, Secret names, and Cron; Mock-verified with no production access.

- Added: Two-tier migration preflight reuses runtime model/policy validation, outputting mapping fingerprints and legacy budget conflicts without model names or credential values.

- Added: Four-Worker unified release preflight checking same-source SHA, Secret ownership, shared D1, single-Cron ordering, and approval isolation; offline checks deploy nothing.

- Added: Operations Cron remote-ownership verification with independent approval activation and revocation entries; no production execution.

- Fixed: Gateway deployment admission tightens dual-center bindings, D1/KV, and Cron ownership, blocking plaintext-secret variables.

- Fixed: Independent Generation/Operations Worker deployment admission and single-Cron protection; no production publication.

- Fixed: Gateway Matrix accepts only private-center objects and encapsulated streams, deleting local response conversion; no deployment.

- Added: Legacy membership-subscription execution source anti-reflux validation into merge and deployment gates; no production changes.

- Fixed: v3 Matrix objects are uniformly converted by the private center, with the gateway rejecting unmarked fallbacks; no deployment changes.

- Added: Matrix JSON fallback generates SSE frames from the private inference center, with the Gateway only validating and settling.

- Added: Private inference center v6 non-streaming Matrix SSE object collection and quota-budget contract, with the Gateway rejecting unmarked responses' fallback to local conversion; no deployment changes.

- Fixed: Gateway deployment admission requires dual private-center bindings, forbidding public gateways from continuing to hold Provider Token Secret shards.

- Added: Four-Worker offline release-topology gates verifying same SHA, private dual centers, credential isolation, D1 consistency, and zero dual Crons; production resources untouched.

- Added: Private image-generation center offline deployment-configuration preparation and fail-closed contracts, with no production deployment included.

- Added: Offline-generated Operations three-phase switch configurations, ensuring non-overlapping Crons over a shared D1.
- Maintenance: Keeps the Gateway's original Cron before switching, with Operations reading only non-sensitive deployment configuration.

- Added: Independent Operations Worker preparatory entry and dual-Cron-forbidding switch gates.
- Maintenance: Scheduled maintenance refuses to execute without a bound independent D1, and the production Cron does not switch yet.

- Added: Gateway cross-protocol fallback forcibly calls private-center preflight, removing the local-conversion bypass.
- Maintenance: Extracted protocol-pair judgment into a shared contract processing no request bodies.

- Maintenance: Paused automatic production deployment before two-tier configuration and private-center acceptance, preserving central gates.

- Added: Tier scheduling converged to a free pool and an API Token pool; legacy three-tier configuration must migrate first.
- Maintenance: Private centers and deployment planning reject legacy Tier 3; Secrets are never auto-deleted.

- Added: Read-only configuration migration preflight for the two Tiers, preserving static Tokens, isolating membership OAuth, and blocking credential and retry-policy ambiguities; actual routing, Secrets, and deployments unchanged.
- Added: Migration-preflight redaction and conflict contracts into merge and deployment static gates.

- Maintenance: Tier 1 cross-isolate long-cooldown KV synchronization ownership reassigns to the Gateway, with the legacy module serving only pure compatibility exports, avoiding duplicate caches and write states.
- Fixed: Tier 2/3 policy modules connect directly to the Gateway-owned selector, completing #308's internal call dependency direction.

- Maintenance: Tier 2/3 dynamic candidate selectors moved into the Gateway's sole source ownership; legacy entries serve only as compatibility exports.
- Maintenance: Request eligibility validation and hedge selection connect directly to the Gateway; protocol, load, health, TTFT, cooldown, and LRU decisions are unchanged.

- Maintenance: Tier 1 session affinity and candidate selection moved into sole Gateway ownership.
- Maintenance: KV caching, circuit breaking, P2C scoring, and hedge-candidate semantics are preserved.

- Maintenance: Inference and generation private-center request dispatch adapters moved into the Gateway.
- Maintenance: Legacy paths are compatibility-only, preserving cancellation, quota, billing, and fail-closed semantics.

- Maintenance: Request-attempt selectors and hedge scheduling reassign to the Gateway's sole implementation.
- Maintenance: Private-center dispatch, shared deadlines, and hedge-loser neutral settlement are preserved.

- Maintenance: Failure settlement, rotation, and adaptive 429 results consolidate into the Gateway's sole module.
- Maintenance: Original paths serve only as compatibility exports, preserving billing and retry terminal behavior.

- Maintenance: The success-response dispatcher consolidated into the Gateway, with legacy entries keeping only compatibility exports.
- Maintenance: Four response-handler classes share success-dispatch types, maintaining the commit-diversion contract.

- Maintenance: Native-stream success responses and first-event commits reassign to the Gateway's single owner.
- Maintenance: Stream interruption, cancellation, Token/TTFT, and terminal contracts are preserved.

- Maintenance: Physical-attempt billing and stream statistics reassign to the Gateway's single owner.
- Maintenance: Object, matrix, stream, and error terminals share exactly-once settlement state.

- Maintenance: Non-streaming response assembly reassigns to the Gateway, with legacy paths keeping only compatibility exports.
- Maintenance: Success-response dispatch connects directly to the new implementation, preserving billing, error classification, and terminal contracts.

- Maintenance: OpenAI and Anthropic native transport semantics moved into neutral Transport, with legacy imports compatibility-only.
- Maintenance: Upstream auth headers, paths, and valid-response judgments keep identical contracts.

- Maintenance: Provider quota-signal parsing and protocol types moved into neutral Contracts.
- Maintenance: Inference and Generation directly use shared implementations, with legacy paths keeping only compatibility exports.

- Maintenance: Per-request speculative-retry budgets reassign to the Gateway; legacy paths keep only compatibility exports.
- Maintenance: Unified retry-slot counting across the request entry and Tier loop, preserving original thresholds and fallback contracts.

- Maintenance: Private-center quota-signal validation moved into Gateway-owned reliability modules.
- Maintenance: Legacy quota-parsing paths keep only compatibility exports, preserving length, integer, and signal-source limits.

- Maintenance: Image-input validation moved into shared Contracts, reusable by Gateway and Generation Center.
- Maintenance: Legacy image-validation paths serve only as compatibility exports, preserving input limits and error contracts.

- Maintenance: Tier 2 subscription credential resolution, refresh singleflight, and CAS calls belong to the inference center, with legacy `src/oauth/resolve.ts` compatibility-only.
- Maintenance: Inference-center physical execution entries connect directly to owned credential resolution, changing no OAuth Token Store, D1, Token rotation, provider configuration, or request behavior.

- Maintenance: OAuth AES-GCM credential encryption/decryption and the D1 Token Store actual source moved into `packages/oauth/`, with legacy imports compatibility-only.
- Maintenance: Gateway OAuth management routes and Token-refresh resolution now call the shared sole owner directly; AAD, CAS, fail-closed, and original data contracts are preserved.

- Maintenance: OAuth admin authorization, callback, and paste-code HTTP routes reassign to Gateway-owned modules, with preflight entries connecting directly to new implementations.
- Maintenance: Legacy `src/oauth/routes.ts` serves only as a compatibility export; token encryption, D1 storage, refresh, authorization codes, and auth rules are unchanged.

- Maintenance: Matrix protocol-conversion Gateway-side success-response termination handling moved into `apps/gateway/attempt/success-matrix.ts`, with legacy paths compatibility-only.
- Maintenance: The unified success-response dispatcher calls the new module directly, migrating source-file assertions to the real source while preserving delivered-token, frame-stream decoding, and budget-termination original contracts.

- Maintenance: Image-generation successful-result handling moved into the Gateway-owned Attempt module, with legacy paths serving only as compatibility exports.
- Maintenance: Success-response dispatch calls the new image-result ownership directly, preserving non-idempotent terminals, cancellation, and billing contracts.

- Maintenance: Large-request body release, buffered-response judgment, and over-limit response termination moved into Gateway-owned attempt modules.
- Maintenance: Physical-attempt usage settlement stays in its original location for central-regression compatibility, with legacy paths forwarding only for the three new ownerships.

- Maintenance: Gateway terminal error responses and public response-header handling moved into app-owned response layers.
- Maintenance: Legacy response paths keep only compatibility exports, with main attempts and orchestration depending directly on new implementations.
- Maintenance: Model-family fallback planning and Tier attempt-budget policies consolidated into Gateway-owned directories.
- Maintenance: Legacy fallback and Tier policy paths keep only compatibility exports and call gates.
- Maintenance: Gateway authentication, routing, and model-authorization implementations moved into its own policy modules.
- Maintenance: Edge cache and route-feasibility implementations reassign to the Gateway, with legacy paths keeping only compatibility exports.
- Maintenance: The private inference stream-frame decoder moved into the Gateway transport layer.
- Maintenance: The original stream-decoding path keeps only compatibility exports.
- Maintenance: Independent packaging of the Gateway, Inference, and Generation apps joined the gates.
- Maintenance: The inference preflight client reassigned to the Gateway transport layer, with legacy paths keeping only compatibility exports.
- Maintenance: Operations gained independent-packaging dry-run acceptance without production bindings.
- Maintenance: Independent-packaging gates joined central merge validation.
- Maintenance: Basic D1 usage statistics modules moved into the neutral Usage Store, with scheduled aggregation owned by Operations.
- Maintenance: Legacy observability modules serve only as compatibility exports, locking cross-app dependency directions.
- Maintenance: Scheduled-statistics aggregation and retention cleanup consolidated into Operations.
- Maintenance: The original Token-statistics retention path keeps only compatibility exports.
- Maintenance: Shared Runtime and D1 types uniformly belong to neutral Contracts.
- Maintenance: Apps and Operations no longer reference legacy Runtime type definitions.
- Maintenance: The Gateway private-center call client moved into `apps/gateway/transport/`.

- Maintenance: Legacy client paths keep only compatibility exports, with runtime directly depending on the new ownership.

- Fixed: Private centers safely skip nodes excluded for invalid credentials, with the Gateway continuing healthy candidates.

- Added: Independent Operations scheduled-maintenance entry, with Gateway and the original Cloudflare entry composing only calls.

- Added: Gateway inference executes only through the private center, removing legacy provider-direct connections and key-parsing branches.

- Fixed: Inference center and Gateway unify the 20 MiB body default cap and controlled configuration.
- Fixed: Dual-ended independent memory admission, with capacity rejections preserving retryable-503 and unbilled semantics.

- Added: `/health` permission filtering regression without provider static keys, plus Tier 1 session affinity and Analytics centralized execution contracts.

- Added: Private inference center regression for Tier 1 single-key keep-alive and bounded 403/429/400/5xx retries, plus reliability-tuning center contracts.

- Added: Brand-new logical-model configuration-driven routing, private-center physical execution, and model-catalog zero-execution regression.

- Fixed: When the private inference center cancels requests with a 499 response, the Gateway no longer misclassifies them as center 503 unavailable.

- Added: Conversion-fallback legacy black-box contracts comprehensively connected to the private inference center, including cross-protocol fallback, tools, first-event timeouts, cancellation, and hedging.

- Added: Private inference center contract regression for Groq ITPM 413 local rejection followed by Tier 2 fallback.

- Added: Private inference center regression coverage for request-execution ownership, cross-model timeout fallback, error-body timeouts, and synthesized-SSE cancellation.

- Added: Private-center equivalence regression for model-family client authorization isolation and Max→Pro fallback.

- Added: Private-center regression coverage for 429 model/account scopes and 413 request sizes.

- Added: Private-center stress regression coverage for concurrency bursts, Tier 2 fallback, 429 storms, recovery probes, and SSE cancellation.

- Added: Central regression coverage for Codex Responses, SSE, tool calls, and failure boundaries.

- Added: Private-center black-box regression coverage for Claude Messages, SSE, and tool fallback.

- Added: Keyless center-mode regression coverage for deadlines and subscription switches.

- Fixed: Central Responses regression now distinguishes private conversion-preflight from provider physical-execution counts.

- Added: Private-center regression coverage for Responses 429/503/400 and unknown-model terminal diagnostics.
- Fixed: Syntax error from the central protocol-matrix test's duplicate Inference Center entry import.

- Added: Private-center regression coverage for model-family 429 tier-by-tier fallback and physical failure-domain isolation.

- Added: Private-center regression coverage for native protocols, cross-protocol matrices, disabled fallback, and Hedge.

- Added: Keyless centralized regression coverage for authentication, configuration verification, and read-only interfaces.

- Added: Central regression coverage for concurrency, Tier 2 fallback, header isolation, D1, and edge caching.

- Added: Private-center regression coverage for 404/400, abnormal 200 responses, and total deadlines.

- Fixed: Private inference center OAuth pre-execution failures preserve neutral rotation, while unknown center errors stay safely rejected.

- Added: Central regression coverage for OAuth decryption, missing-credential rejection, Anthropic authentication, and Refresh.

- Added: Private-center regression coverage for three-tier fallback, 429 cooldowns, and Hedge contention.

- Added: Centralized regression coverage for inference streaming first events, replay prohibition, and occupancy release.

- Added: Inference Center central regression coverage for Anthropic SSE and cross-protocol conversion.

- Added: Inference Center central regression coverage for native inference and same-Tier failover switching.

- Fixed: With centers enabled, the Gateway no longer reads or parses legacy provider credential shards.

- Added: Center mode lets the Gateway plan nodes keylessly while private centers continue strictly validating credentials.

- Fixed: After Inference Center enablement, missing bindings forbid direct provider connections.

- Added: Image generation executes only through the private Generation Center; legacy Gateway-direct image implementations deleted, missing centers safely return 503; legacy inference direct access still awaits demolition.

- Added: Inference v5 budgeted streaming contract with center execution, private stop events, and Gateway neutral settlement; budget-free streams continue on v4.

- Added: Inference v4 actually takes over streaming response conversion without conversion budgets enabled, with the Gateway preserving first-event and usage settlement after unframing.

- Added: Private SSE framing channel isolating converted data, raw usage, and budget events; traffic not yet switched.

- Added: Private inference-center preflight replaces complete request-conversion preflight when the Gateway has a bound center.

- Added: Non-streaming cross-protocol response objects convert through the Inference v3 contract; the Gateway preserves physical-usage accounting.

- Added: Inference v2 contract executes cross-protocol request conversion, with native calls still v1-compatible.

- Added: Matrix SSE codecs and collection execution belong to the inference center, with the legacy Pipeline compatibility-only.

- Added: SSE scanning, deadlines, stream forwarding, and internal markers moved into shared Transport, with legacy entries compatible.

- Added: Matrix response-object parsing and three-protocol rendering belong to the inference center, preserving usage and compatibility exports.

- Added: The Matrix request-conversion core belongs to the inference center, with compatibility exports preserving six-group protocol-conversion behavior.

- Added: Responses object and SSE codecs belong to the inference center, with the event constructor in the shared conversion core.


- Added: Anthropic object conversion and SSE codecs belong to the inference center, with legacy-path compatibility exports.


- Added: Chat converters and SSE codecs belong to the Inference Center, with legacy paths keeping a single compatibility export.


- Added: Extracted conversion IR, budget, diagnostics, and validation cores, with legacy paths keeping only compatibility exports.

- Added: Isolated legacy provider-direct execution, with the Gateway retaining only execution selection and accounting.

- Added: Node configuration adopts lightweight provider protocol and subscription-address descriptors, no longer directly referencing execution adapters.
- Added: Provider-descriptor versus all built-in adapters' protocol, usage, and subscription-address consistency tests.


- Added: Image-routing capability now uses credential-free shared declarations, with the Gateway no longer directly executing provider adapters.
- Added: Image-capability versus three provider-adapter classes' model, size, and input-validation consistency tests.


- Added: The Gateway directly owns cross-protocol fallback orchestration and unified attempt budgets, with legacy `src/request/fallback.ts` keeping only compatibility exports and IR body-conversion semantics temporarily unchanged.


- Maintenance: Brought apps, packages, and operations entirely under unified Biome code style and static gates, avoiding loss of automated checks after moving out of `src`.

- Added: Inference and generation centers separated private HTTP validation entries, single physical upstream executions, and error envelopes, forbidding capability centers from assuming Tier scheduling.
- Added: Inference-center local single-attempt contract tests covering authentication rejection, model mapping, key isolation, and network-failure classification.


- Added: Moved actual request-processing and authentication preflight implementations into the Gateway app directory, with legacy `src` paths becoming compatibility exports and existing external APIs preserved.

- Added: Migrated the actual Tier 1/2/3 single execution loop from the request handler to a Gateway-dedicated scheduling module, with architecture gates preventing duplicate implementations.

- Added: Split the request entry and periodic usage maintenance into independent Gateway and Operations modules, preserving the original Cloudflare scheduled entry.
- Added: Standard-HTTP Mock verification of inference and generation centers' single calls, internal credential isolation, and safe failure on missing bindings.

- Added: Unified inference/generation-center execution contracts, internal authentication, execution-ticket validation, and dependency-boundary automatic gates.
- Added: Split the real runtime entries of Gateway, Inference, and Generation into the apps directory, preserving original-path compatibility entries and current deployment configuration.

- Maintenance: Declared a unified local Pre-flight check reusing Action Worker central contract tooling, introducing no independent gates.

- Fixed [security]: Runtime now rejects weak deployment health keys or keys shared with user access groups, preventing misconfiguration from breaking permission isolation; stale AGENT alias notes removed simultaneously.

- Added: Ordinary code deployments no longer upload runtime secrets, instead inventorying Cloudflare Worker Secret names while preserving remote secret values.
- Added: A dedicated deployment health-check credential verifies the online build SHA and node availability, rolling back on failure.

- Fixed: Unified the AI Gateway root deployment manifest and deleted the legacy inference-center product manifest conflicting with Action Worker product-discovery rules.

- Added: Private inference center independently controlled deployment product, adopting minimized key packing and defaulting to no automatic deployment or main-gateway traffic switching.
- Added: Private image-generation center independent execution and conversion results, with the gateway forwarding by controlled binding and forbidding unknown-outcome retries.

- Fixed: Native chat and Anthropic streaming cancel redundant Responses sequence decoding and legacy event-diagnostic copying, preserving terminal states, usage, and streaming-failure handling.
- Fixed: Added native SSE byte-fidelity, usage-settlement, abnormal-EOF, and Responses interruption-sequence regression checks into central merge and deployment gates.

- Added: Main gateway supports explicit private inference center wiring, single executions, and safe failure without automatic direct-provider fallback.
- Fixed [security]: Forced dedicated high-entropy key checks before private-binding enablement, restricting deployment targets while preserving quota hints.

- Added: Private inference center supports independent builds, single-node native execution, subscription authentication, and internal contract validation.

- Maintenance: Pinned the central test pack containing image-generation authentication, provider-protocol, and response-conversion tests.

- Added: Backend image-generation entry supporting OpenAI, Gemini, and Cloudflare native image adapters.
- Fixed: Image-only models are forbidden from chat-protocol requests, eliminating futile text scheduling.
- Fixed: Image generation disables hedging and uncertain retries, adopting streaming passthrough with bounded conversion.


- Fixed: Cross-protocol fallback is compatible with the standard `stream_options.include_usage`, rejecting illegal values without mis-killing normal Claude calls.
- Fixed: Authentication unavailability, missing upstream models, and unsupported protocol conversion return explicit, non-blindly-retryable error codes.
- Fixed: Streaming passthrough automatically uses the controlled SSE path when model-alias rewriting is needed, avoiding physical model name leakage.

- Added: Connected Claude, Codex, and Google subscription adapters, supporting OAuth authorization, refresh, and model diagnostics.
- Added: Unified bidirectional conversion and streaming error handling across Chat, Messages, and Responses.
- Added: Supported cross-protocol conversion of DeepSeek reasoning content and Claude extended thinking.
- Added: Supported cross-protocol conversion budgets limiting output, event, and tool-argument resource consumption.
- Added: Optional non-streaming protocol conversion directly connecting upstream object responses, reducing futile stream parsing.
- Added: Optional streaming byte-by-byte passthrough with first-event prefix caps, lowering stream-processing CPU.
- Added: Optional request-concurrency admission limiting per-isolate in-flight requests and request-body budgets.
- Added: Optional hot-path protection reducing duplicate authentication hashing, diagnostics-module loading, and affinity-read latency.
- Added: Optional cost protection adjusting affinity-write, usage-persistence, cache, and logging default overheads.
- Added: Tier 1 supports reserving and settling request capacity by quota window without fabricating unknown quota.
- Added: Tier 1 supports cross-isolate shared long cooldowns with single recovery-probe capability.
- Added: Claude Code session affinity with same-isolate binding caches, reducing duplicate KV reads.
- Added: Supported cross-isolate upstream-attempt analytics, collecting nothing when the dataset is unconfigured.
- Added: Edge cache supports explicit enablement and authorization isolation, with cache contents bound to requests and credentials.
- Added: The public dashboard aggregates model status and token usage, supporting build-source links.
- Added: Subscription nodes discover upstream models, with static routing configuration remaining the sole authorization source.
- Fixed [breaking, security]: Health and metrics endpoints default to advanced key groups only, with explicitly configurable allowed groups.
- Fixed [breaking, security]: New subscription OAuth integration must configure an administrator key group, otherwise authorization is rejected.
- Fixed [security]: Auth-failure requests are independently rate-limited; successful requests consume no failure-attempt budget.
- Fixed [security]: Edge cache closes when no token-encryption key is configured, no longer using fixed fingerprints.
- Fixed [security]: OAuth flow state is atomically claimed, avoiding concurrent redemption of the same authorization code.
- Fixed [security]: Subscription token encryption binds node, provider, and field, with legacy data still readable.
- Fixed [security]: Gateway caches distinguish callers, protocols, and request contents, blocking cross-client data leakage.
- Fixed [security]: Console and deployment logs no longer output credential fragments, sensitive statistics, or request contents.
- Fixed [security]: Secret scanning covers GitHub, Slack, npm, and similar credentials plus high-entropy tokens.
- Fixed [security]: Pinned test-pack source commits, with secret files strictly owner-readable.
- Fixed [security]: Scheduling and hedge randomness use secure random sources, fixing risky regexes and scan warnings.
- Fixed: Request bodies are memory-budget protected, with oversized requests rejected before reading and chunked uploads bounded by explicit caps.
- Fixed: Configuration errors isolate only affected nodes, with deployments failing closed by default when required resources are missing.
- Fixed: Streaming concurrency slots persist to response end, with abnormal EOFs and incomplete events counted as failures.
- Fixed: Cache hits correctly release in-flight request slots, with cancellation and interruption states settled accurately.
- Fixed: Non-streaming responses past safety caps now error explicitly instead of regenerating and double-billing.
- Fixed: A single Tier 1 403 affects only its corresponding model; repeated failures widen cooldowns per policy.
- Fixed: Tier 1 429 cooldowns classify by window or long quota, avoiding wrongly idling usable keys.
- Fixed [migration]: Window-class 429 cooldowns cap at five minutes, with legacy shared cooldowns cleanable on demand after upgrade.
- Fixed: Long-quota default cooldowns cap at thirty minutes, with real recovery confirmed by one probe.
- Fixed: Tier 1 model circuit-breaker half-open probes are no longer blocked by other-model traffic on the same key.
- Fixed: Quota leases release on cancellation, with usage and real upstream attempts settled exactly once.
- Fixed: Purely transient upstream errors may continue trying while budget remains; terminal errors never wrongly retry.
- Fixed: Per-request tier budgets prefer usable capacity, avoiding idle backup nodes.
- Fixed: Production default attempt caps no longer unintentionally compress model policies; explicit settings still take precedence.
- Fixed: Model-family fallback prefers the original model, selecting the idlest same-family sibling when busy.
- Fixed: Streaming requests bound single waits while sibling models remain, with the last using remaining budget.
- Fixed: Corrected model-name casing, context-suffix, and family-tier parsing without cross-family fallback.
- Fixed: Long prompts, extended thinking, and non-streaming completions no longer misjudge failures from short timeouts.
- Fixed: Protocol conversion preserves tool calls, reasoning, PDFs, and valid usage without duplicating event delivery.
- Fixed: Refused unconvertible server tools safely while preserving ordinary tool protocol fallback.
- Fixed: Normalized gateway paths, fixing duplicate version prefixes and OAuth form-submission issues.
- Fixed: Usage persistence preferentially saves complete model statistics, allowing explicit sampling-ratio settings.
- Fixed: The dashboard distinguishes actual upstream calls from successful deliveries and displays data gaps with update times.
- Fixed: Model-status first-token latency is no longer affected by token-detail sampling.
- Fixed: D1 writes batch-merge per isolate, rolling back increments on failure to allow later re-commit.
- Fixed: The dashboard removed the verbose upstream-accounting banner, keeping necessary statistics.
- Fixed: Production deployment uses valid domains and required credential mappings, avoiding accidental variable deletion failures.
- Maintenance: Central continuous integration and deployment are uniformly controlled and source-verified by Action Worker.
- Maintenance: Pinned static-analysis, type-checking, and secret-scanning steps, forbidding gate weakening through PRs.
- Maintenance: Streamlined redundant scripts, architecture notes, and log output, preserving current runtime contracts.
- Maintenance: Routing, reliability, and protocol capabilities are owned by their sole adapters or policy modules.
- Maintenance: The main path reduces duplicate serialization, logging, and reads; retries and hedges stay under explicit budgets.
- Maintenance: Deployment configuration provides free-resource-constrained defaults, with explicit operator settings taking precedence.
- Maintenance: Public routing and subscription-mode historical configuration migrations follow current contracts.
- Maintenance: Pinned regression assertions for Code large-context prefill-time compensation, single-attempt windows, staged header and first-event timeouts, and later-fallback reserve budgets, preventing optimization rounds from reintroducing premature timeouts.
- Fixed: SSE protocol conversion now pulls upstream data by downstream read demand, avoiding continued reads and converted-result backlogs when weak-network clients block; terminal events, exception handling, and upstream cancellation propagation are preserved, with slow-consumer regression tests added.
- Maintenance: Deployment configuration and model discovery uniformly reuse the node-JSON Chinese-punctuation normalization function, preserving original deployment-tool export paths, with regression tests guaranteeing quoted text and escape characters are never misaltered.
- Fixed: Model-family fallback failure logs accurately record the logical and physical models of that dispatch, while also recording single-attempt reserved time windows; Code-Max-style model-fallback diagnostic regression tests added.
- Fixed: Key RPM and auth-failure fingerprint tracking tables use access-ordered constant-time single-item eviction instead of repeatedly scanning 5,000 records over limit; 60-second rate-limit windows, 5,000-item capacity, and active failure records are preserved, with high-cardinality regression tests added.
- Maintenance: Converged the 20 repeated D1 positional-parameter bindings in daily/weekly token statistics into a typed field list, with all-field daily/weekly aggregation comparison tests added, keeping existing accounting calibers and SQL table structures unchanged.
- Maintenance: Supplemented the SSE backpressure stress contract verifying 256 consecutive data frames never read early under slow consumers, complete multi-event ordering inside single upstream chunks, correct cross-chunk UTF-8, and over-long SSE line rejection per existing size protection; runtime scheduling is unchanged.
- Maintenance: Pinned cross-protocol-fallback native-tool-semantics protection contracts, ensuring preflight returns only redacted diagnostics, the private inference center independently rejects high-risk tool loss without calling providers, while requests preserving portable function tools proceed.
- Added: Internal W3C Trace Context established for every Gateway physical attempt, threading Inference, Perception, Generation, and Provider child Spans; raw client trace headers never pass through directly, sampling and external export stay off by default, with cross-center correlation and anti-forgery regression tests added.
- Added: Cloudflare native-tracing custom Spans cover the Gateway and three private centers; explicitly enabled through deployment-side sampling ratios and optional OpenTelemetry targets, keeping existing log behavior unset, with sampling/export configuration never entering Worker runtime variables, plus type, isolation, and cross-center regression tests.
- Maintenance: D1 upstream token summaries parallel-read cumulative and hourly window data after write-buffer flush, preserving legacy-schema fallback and error-return semantics; independent-query concurrency, cache metrics, historical compatibility, and failure regression added into merge/deployment CI gates.
- Maintenance: Gateway high-frequency successful-dispatch and failure/model-fallback diagnostic logs lazily concatenate by current output level, skipping string construction without debug enabled; original log contents, failure records, upstream statistics, retry policies, and custom Logger compatibility are preserved, with merge/deployment-level regression tests added.
- Maintenance: Perception private Worker execution-entry ownership converges into apps/perception, unifying production and build configurations; `src/perception` keeps a compatibility thin proxy, and the original RuntimeStateStore regression contract is not deleted, preventing architecture cleanup from disturbing Action Worker central CI.
