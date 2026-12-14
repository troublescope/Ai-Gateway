# Source Migration Log and Current Worker Boundaries

## Current four-compute-Worker architecture

- `apps/gateway`: public request authentication, model authorization, quota, two-tier scheduling, routing, and failure recovery; it does not execute provider inference directly.
- `apps/inference`: private inference execution and protocol conversion; retains the existing full model pool for legacy-Gateway compatibility, with provider credentials only in the private Worker.
- `apps/perception`: private image-request entry; accepts only explicitly vision-cataloged models and providers supporting image input, reusing the shared executor. The P3 source migration has closed out: both private entries import `packages/execution-core/native.ts` and `packages/execution-core/response.ts` directly. The former `apps/inference/execution.ts` and `apps/inference/response.ts` compatibility-forwarding files are deleted; module boundaries strictly forbid any cross-app source reference, and the Perception → Inference exemption is gone. The shared executor owns request admission, conversion, and the single physical provider call; the Gateway exclusively owns Tier scheduling, failure recovery, and settlement; original model scheduling, streaming responses, and private-auth contracts are preserved. This state represents source-architecture acceptance only; production deployment and live service health still need independent verification.
- `apps/generation`: private generation capability; holds only the provider credentials its execution needs.
- `operations`: independent scheduled-maintenance entry, using the shared `TOKEN_STATS_DB`, with no public `fetch` route and no provider credentials.
- `packages/contracts`, `packages/provider-kit`, `packages/transport`, `packages/observability`: neutral cross-Worker contracts and infrastructure.

Runtime currently has only Tier 1 → Tier 2; membership OAuth execution and Tier 3 are both retired. Beyond the four compute Workers, Operations remains an independent statistics Worker; the read-only online inventory covers five Workers in total. See the [architecture overview](overview.md), [capability Worker boundaries](edge-capability-boundaries.md), and [configuration manual](../operations/configuration.md) for current source responsibilities. See the [Issue #350 implementation notes](../operations/perception-center-deployment.md) for Perception source scope and the production boundary; Issue #310 retains the original migration acceptance history.

## Historical-record note

The sections below preserve per-batch source-migration records from their implementation time, including already-outdated "pending migration" statements and Tier 3, OAuth, and module-status wording; these records serve traceability only and are not evidence of current architecture, current TODOs, or production status. Production deployment, Secrets, Cron, D1/KV, and health state must be verified separately against read-only inventory and runtime evidence.

## Source static quality gates

Biome covers `src/**/*.ts`, `apps/**/*.ts`, `packages/**/*.ts`, and `operations/**/*.ts`; strict TypeScript type checking covers the same runtime code. `check:boundaries` verifies these source directories cannot be omitted by future configuration.

## Phase-one constraints already in place

`packages/contracts/execution.ts` unifies versions, surface protocols, execution-ticket fields, response results, and usage-event types; the inference/generation centers and their clients uniformly use this file instead of implementing authentication and header validation separately.

`npm run check:boundaries` rejects shared packages reverse-depending on `src` / `apps`, and rejects apps importing another app's source directly. During refactoring the old `src` implementations still exist, so the Gateway cannot be claimed independent on that basis.

## Migrated runtime entries

Runtime entries now live at `apps/gateway/index.ts`, `apps/inference/index.ts`, `apps/perception/index.ts`, and `apps/generation/index.ts`; the original `src/index.ts` and similar paths remain as stable forwarding entries. Wrangler build configuration is dry-run-only for independence; this PR triggers no production deployment.

## Request and authentication control-plane ownership

The Gateway app directly owns `apps/gateway/request-handler.ts` and `apps/gateway/preflight.ts`, responsible for entry authentication, model authorization, request orchestration, family fallback, and the unified per-request scheduling budget. `src/request/handler.ts` and `src/request/preflight.ts` became compatibility exports for existing tests and legacy internal references to migrate gradually. They still use other policy/configuration utilities inside `src/` at this stage; provider/protocol-conversion extraction is not claimed complete.

## Capability-center physical-execution responsibilities

`apps/inference/index.ts`, `apps/perception/index.ts`, and `apps/generation/index.ts` provide private execution entries; Inference and Perception share the reviewed single-inference executor, and Generation uses its own executor. Centers implement no Tier scheduling, cross-node retry, or hedging; Perception re-validates image structure, catalog vision declarations, and Provider Profiles before upstream calls. Centers' internal business logic still needs continued extraction from shared `src/` dependencies.

## Provider static routing descriptors

`packages/contracts/provider-profiles.ts` provides only credential-free routing metadata: provider protocol, surfaces, streaming-usage capability, and Tier 2 default upstream addresses. The Gateway configuration parser reads this module, avoiding direct calls to the real Provider Adapters in `src/providers/registry.ts`. `scripts/check-provider-profiles.mjs` verifies every built-in and unknown provider against actual adapter semantics one by one. OAuth default constants and the legacy direct path may still indirectly reference the registry through other modules, so the Gateway cannot yet be claimed free of provider code.

## Image-capability catalog and execution-permission boundary

`packages/contracts/image-capabilities.ts` contains only pure capability declarations and preliminary credential-free eligibility judgments, importing no concrete Provider Adapter. Gateway preflight uses these lightweight descriptors only to filter routing candidates; the Generation Center independently re-validates real Provider Adapters, nodes, model mappings, and upstream URLs. `scripts/check-image-capabilities.mjs` cross-checks supported sizes, mappings, and illegal combinations against three real image adapters, preventing declaration drift. This does not mean provider imports in other Gateway configuration modules are all cleared.

## Generation Center exclusively owns image execution (converged in this batch)

Gateway image requests now **unconditionally delegate** to `dispatchGenerationAttempt`, no longer depending on `AIG_GENERATION_ACTIVE` or whether a Service Binding pre-exists. A missing private-center binding/authentication returns 503 explicitly and never falls into the legacy provider-direct path. The legacy `legacy-provider-dispatch.ts` image adapters, direct requests, and image exception handling are deleted; the remaining legacy direct path serves only inference paths whose test migration is incomplete. Central image-generation tests use a real private Generation Center in-memory binding to simulate physical provider requests; static boundary checks prevent future regression. This round changed no deployment or production secrets; enabling this source version requires a working private Generation Center.

## Legacy provider-execution path isolation (inference part still pending deletion)

`src/request/attempt/dispatch.ts` has converged to single-attempt accounting and capability-center selection; the URL, OAuth, provider-private-key, physical-fetch, error-response, and subscription-wire-protocol handling formerly mixed into that file moved into the dedicated `src/request/attempt/legacy-provider-dispatch.ts`. `attempt-mode.ts` keeps a single buffering-judgment implementation. New boundary checks stop the scheduling layer from re-importing Provider/OAuth.

**Note: this is still source-level isolation, not deletion of the legacy execution path.** Environments without a bound inference center still use the inference compatibility branch; image generation has completely left the legacy path. The next stage must migrate the inference central contract tests, then delete the remaining inference direct path and its key dependencies. No production deployment configuration changes here.

## Pure protocol-conversion core extracted

`packages/conversion-core` independently maintains canonical IR, conversion budgets, diagnostics results, input validation, and diagnostic collectors. It depends on no Gateway, Provider Adapter, Cloudflare, or `src/` runtime implementation. Legacy `src/conversion/` entries keep only compatibility exports, ensuring converter class identity and legacy call paths stay unchanged. Independent contract tests verify all exports keep identical references, avoiding two sets of budget and conversion error types.

**Stage limit**: this step only extracts the pure conversion core; it does not move actual request-body and streaming-matrix execution out of the Gateway. Protocol conversion and stream handling must subsequently move into the Inference Center and the legacy direct compatibility path must be deleted.

## Inference-center converter migration: Chat

The Chat object converter and Chat SSE codec are now held by `apps/inference/conversion/chat.ts` and `chat-stream.ts`, depending on the neutral `packages/conversion-core`; legacy `src/conversion/matrix/chat*.ts` keep only re-exports, preventing two parsers or conversion error types. `check:inference-chat-codec` checks negative field validation, stream events, and class identity together.

**Still a source-ownership migration**: Gateway fallback and response conversion still call these codecs through compatibility exports; the next stage must move the Anthropic/Responses codecs and complete request-body/SSE conversion execution into the Inference Center, then eliminate the Gateway's runtime dependency on conversion implementations.

## Inference-center converter migration: Anthropic

The Anthropic Messages object parser and SSE codec moved into `apps/inference/conversion/anthropic*.ts`, depending directly on `packages/conversion-core` and this center's Chat converter. Legacy `src/conversion/matrix/anthropic*.ts` provide only compatibility exports of the original functions and classes. Beyond central contracts, independent model-field validation, SSE termination, and identity-consistency tests were added.

**Stage limit**: Responses and the full Matrix Pipeline still use the legacy directory; the Gateway still executes protocol conversion through compatibility exports, pending migration of the execution call boundary once all codecs stabilize.

## Inference-center converter migration: Responses

The Responses object conversion and SSE codec implementation are held by `apps/inference/conversion/responses*.ts`. The native Responses SSE event constructor moved as a pure module to `packages/conversion-core/responses-events.ts`, shareable by Gateway and inference center with the same class and event format. All legacy paths provide only compatibility exports of the same implementation, with new negative-field-validation, terminal-state, and sequence-format contract tests.

**Stage limit**: although Chat, Anthropic, and Responses protocol-codec sources all belong to the inference center now, the Gateway still executes Matrix Pipeline request/response conversion through legacy exports. The next stage must truly move its execution logic and streaming boundaries into the inference center.

## Matrix request-conversion execution entry

The six Chat, Anthropic, and Responses request-protocol conversions are now uniquely implemented by `apps/inference/conversion/request.ts`; `src/conversion/matrix/pipeline.ts` keeps the original function identity through compatibility exports, and original Gateway routing is unchanged for now. `check:inference-matrix-request` verifies the six directed conversions, default forced streaming, explicit non-streaming preference, and safe failure on unsupported fields. Module-boundary gates reject legacy implementation reflux.

Still to migrate: response-object conversion and SSE reading, usage-settlement boundaries, and genuinely executing protocol conversion in the Inference Center over the internal network. Source-ownership migration must not be equated with a call-path switch between production Workers.

## Matrix response-object conversion

`apps/inference/conversion/response.ts` now holds parsing of native provider response objects into IR and rendering of IR into Chat, Anthropic, and Responses protocol objects. The original `pipeline.ts` still executes passive compatibility calls through the same function set, avoiding duplicate implementation. Compatibility-function-identity and text/usage-shape tests were added; `check:boundaries` forbids reintroducing the legacy implementation.

Remaining: Matrix SSE reading/encoding, first-event/interruption boundaries, and usage settlement still sit in the legacy execution path; no real requests or center service bindings changed.

## Shared SSE transport primitives migrated

Stream scanning, stream forwarding, read deadlines, and synthesized-stream internal markers are now uniquely held by `packages/transport`. Legacy `src/stream/guard.ts` still holds first-event commit, replay, and failure-recovery boundaries, importing only the SSE scanner from the neutral module. Legacy `src/conversion/sse.ts` keeps only compatibility exports. This lets the inference center later take over the Matrix SSE stream pipeline without reverse-importing the Gateway's stream guard.

## Matrix SSE stream-conversion ownership

`apps/inference/conversion/stream.ts` uniquely holds Matrix SSE decoding/encoding, non-streaming object collection, conversion-budget termination, and synthesized SSE responses; it depends only on neutral `packages/transport`, `packages/conversion-core`, and this center's codecs. Legacy `src/conversion/matrix/pipeline.ts` keeps only compatibility exports of the same Request, Response, and Stream implementations. Central contracts plus local identity/terminal/synthesized-event tests cover the original call paths.

The Gateway continues to hold the original first-event pre-commit, cross-node failover, routing authorization, and usage settlement. **Note: real intra-Worker execution still needs migration** — this PR must not be read as the gateway request hot path no longer running conversion implementations.

## v2 inference-center real request conversion (migration stage)

Cross-protocol inference uses internal execution contract **v2**: new source-protocol `x-aig-input-surface` and optional `x-aig-conversion-prefer-nonstream`. Native inference and generation calls keep using v1. The center strictly validates contract version, source/target protocols, node/model, expiry, and center key: a legacy v1 center rejects v2 requests, preventing the raw client body from being mistakenly sent upstream. So if deployment is needed later, **the v2-supporting center must release first, then the v2-using Gateway**; this change touches source only.

The Gateway's `runFallbackChain` continues independent conversion-feasibility and high-risk semantic-loss preflight, maintaining "conversion failure consumes no physical attempt" and unchanged Tier/Failover; what is actually transmitted to the Inference Center is the original client-protocol body, and the center, after validating the request, completes conversion with the unique `convertMatrixRequest`, then does physical model mapping and the provider request. Both share the conservative degradation boundary in `packages/conversion-core/fidelity-policy.ts`.

The center still returns the target provider's native response; the Gateway's existing `success-matrix` owns reverse response conversion, first-event commit, and usage settlement; **those responsibilities have not yet sunk**. Gateway conversion-preflight execution dependencies must later be removed, capability declarations and preflight contracts that leak no body text provided, and the legacy direct provider path deleted. No deployment bindings or production Secrets changed here.

## v3 non-streaming response-object conversion sunk

New internal execution contract **v3**: only for cross-protocol `inputSurface` with `preferNonstream=true` where the client requests neither streaming nor pseudo-streaming does the request ticket add `x-aig-return-object: true`. Native v1, v2 request conversion, and SSE stream forwarding keep their original behavior; a legacy center receiving v3 rejects it, forbidding silently treating the new message as v2.

When the upstream successfully returns a JSON object with real text/tool calls, the Inference Center converts target protocol → client protocol **inside the center** using `replyFromNativeObject` and `replyToObject`, returning a private envelope `{kind, response, upstreamUsage}` marked `x-aig-response-format: translated-object-v1`. On receiving the trusted center envelope, the Gateway outputs the client response directly and settles the physical ledger by `upstreamUsage`, without second decoding/re-encoding the object. Empty replies and malformed formats still classify through the legacy success layer; real SSE continues passing through to the Gateway's first-event guard and Matrix stream handling.

Note: this batch sinks **successful non-streaming object responses**, not all SSE. The center still does not own Gateway logical-request scheduling, first-event commit, failure fallback, rate limiting, or settlement transactions. Streaming response conversion and protocol-compatibility preflight must be migrated independently, and the legacy direct provider execution deleted only after equivalence tests. Deployment must **upgrade the v3-supporting Inference Center first, then the Gateway**; this PR triggers no deployment or key updates.

## Gateway request-conversion preflight delegation (center bound)

A Gateway bound to `AIG_INFERENCE_SERVICE` calls `/internal/conversion/preflight` before cross-protocol fallback (independent version 1, reusing center high-entropy auth, 1.5s cap, validating UUID and Deadline). The center read-parses the client body and runs Matrix request conversion; the response **contains only fixed fidelity/diagnostics/structuredOutput or refused field names**, returning no prompts, messages, tool arguments, converted bodies, and touching no Provider or OAuth credentials.

The Gateway continues rejecting high-risk semantic loss and arranging Tier selection from diagnostics; the center owns no retry, Hedge, 429, node-weight, or physical-attempt budget. Center refusal or connection failure returns an explicit 503 and **cannot fall back to local Gateway conversion or provider-direct execution**, and is not charged as a physical attempt. This endpoint must deploy with the center first, then the Gateway delegation call. Gateway cross-protocol fallback no longer executes request-body conversion locally; a missing center binding, invalid credential, or unavailable preflight fails closed directly with no physical provider request triggered. The Gateway's historical matrix response SSE/IR handling still needs independent sinking and does not equal a fully slimmed gateway.

A newly added independent internal preflight call (cross-protocol fallback stage only) needs later latency/consumption observation; it is not proof of production deployment acceptance or performance improvement. SSE streaming-response sinking and complete removal of the legacy direct path remain unfinished.

## Next stage: Inference private streaming framing channel (not yet switched)

`packages/contracts/inference-stream-frames.ts` provides runtime-neutral versioned binary stream framing: client SSE bytes (chunks), raw provider usage (usage), conversion-budget stop reasons (budget), and the complete terminal flag (done) are independently encoded within the same private transport. The decoder supports chunk boundaries, total-size limits, illegal-frame rejection, terminal-integrity validation, and cancellation propagation upward, never treating usage/budget raw payloads as client SSE.

`apps/inference/conversion/framed-stream.ts` can already call the real Matrix SSE codecs and generate private framed streams; `src/inference/inference-stream-client.ts` only unframes streams passing internal response-format and content-type validation, providing raw-usage and budget-event callbacks. New local contract tests verify Chat→Anthropic SSE conversion, independent physical usage, budget stops, corrupted/truncated/forged frame rejection, and cancellation propagation. Architecture checks forbid passing protocol-internal usage through directly.

**No v1/v2/v3 execution contracts have changed yet, and the Gateway does not use this format on production requests.** The next batch must first define v4 capability negotiation, upstream first-event pre-commit and failover boundaries, neutral settlement on budget stops, raw-usage exactly-once, and hard rejection of unmarked/unknown versions, before truly enabling center streaming-response conversion. Formal operation still requires center-before-Gateway upgrade; private frames must never be issued without a Gateway deframer.

## v4 inference streaming execution batched in (no-conversion-budget path)

The private inference center now accepts, under contract v4, explicit `x-aig-return-stream: true` with an authorized display model name (`x-aig-display-model`), strictly accepting only **cross-protocol + stream=true + no non-streaming preference**. v1/v2/v3 may not carry these fields; a legacy center not recognizing v4 hard-rejects, preventing the private binary protocol from being mistaken for public SSE. The center executes genuine Matrix streaming conversion and returns the `inference-framed-v1` private stream, with data, provider physical usage, and terminal state encoded separately. When the upstream returns native JSON instead of SSE, legacy object fallback handling is kept and no framing marker is fabricated.

The Gateway currently requests v4 only when bound to a center, the client truly requests SSE, and `conversionBudget=false`; all streaming requests with `AIG_CONVERSION_BUDGET` enabled still take v2's existing Gateway conversion path, awaiting budget-neutral-settlement equivalence verification. The Gateway strictly validates and unframes the private framing **before first-event checks**, basing first-output judgment on the client protocol rather than the provider target protocol; usage reaches the existing single ledger of `observeUpstreamAttemptUsage` / `recordTokens` through a private callback without re-decoding client data. Cancellation, timeouts, first-event failure, and conversion-data settlement remain managed by the original Gateway guard and stream-tracking layers. The center holds no Tier/Hedge/429 or client-billing authority.

**Deployment order must be a v4-supporting Inference Center first, then the v4-requesting Gateway.** This batch changes source only and verifies with local mock providers; no deployment was triggered. Later batches will support conversion-budget frames and budget-neutral settlement; then evaluate fully retiring v2 stream conversion and the legacy direct path when no center is bound.

## v5 cross-center conversion budget: center executes, Gateway settles

When the budget is on and the client requires SSE, the Gateway uses `ExecutionContract v5`: besides v4's source/target protocols and public model, it sends a strictly validated mode (`error`/`truncate`) and five bounded budgets via `x-aig-stream-budget`. Legacy v4 forbids that header and a legacy center cannot accept v5, preventing silent budget bypass. Budget-free streams still use v4; native v1/v2 and non-streaming v3 are unchanged.

The Inference Center configures the unique `openMatrixStream` budget Tracker from this ticket. On over-limit, the center produces the same protocol error fragment or short reply as the original Gateway and independently sends the budget-stop reason on the private transport frame. After unframing, the Gateway continues the original first-event judgment, raw provider-usage observation, and one-time settlement: `error` mode ends neutrally without double-counting delivery or node failure; `truncate` mode is a successful normal short reply. Budget frames cannot enter public SSE.

Rolling-upgrade order must be **center first, then Gateway**; this change touches source and gates only, changing no deployment, Secrets, Service Bindings, or production routing. The Gateway's legacy direct provider execution path and duplicate conversion implementation dependencies must still be cleared later.

## Gateway control-plane fallback orchestration

`apps/gateway/fallback.ts` owns cross-protocol target traversal, semantic-loss rejection, unified wall-clock/attempt budgets, and shared Tier policy. Legacy `src/request/fallback.ts` keeps only test/compatibility exports; the Gateway request handler uses its own modules directly. This stage has not yet sunk body conversion: `convertMatrixRequest` and response SSE/IR handling still execute through `src/conversion/` in the Gateway request chain, and a directory move must not be misreported as execution-plane isolation. Capability centers should later own preflight, conversion, and physical attempts, with the Gateway's runtime calls into body converters removed.

## Single Tier execution loop

`apps/gateway/tier-loop.ts` owns the actual Tier 1/2/3 physical-attempt scheduling formerly in `src/request/handler.ts`, using existing policy selectors, per-request logical budgets, and the Hedge module. This round migrates location only and changes no scheduling algorithm. Existing `src/request/tier-loop.ts` continues to provide pure helpers such as Tier allocation; no second scheduler is created. The transitional reference in `src/request/handler.ts` will be eliminated as request-processing modules fully migrate.

## Operations entry split

`apps/gateway/index.ts` handles user requests only; `operations/maintenance/usage.ts` owns scheduled statistics maintenance. `src/index.ts` composes both as the current Cloudflare entry, preserving existing cron behavior; the maintenance task becomes an independent deployment unit only later. New standard-HTTP mock call tests need no real Cloudflare Service Binding.

## Node metadata and provider-credential isolation (this batch's source)

On candidate nodes explicitly belonging to capability centers, the Gateway parses only public node metadata and no longer requires or retains static provider credentials:

- Inference Center already has a private Service Binding, or the controlled activation marker `AIG_INFERENCE_ACTIVE=true`;
- image providers supporting only `images_generations` (image requests are already forced through the Generation Center).

When the Gateway has explicitly enabled the Inference Center, even if legacy `AIG_TIER*_CREDENTIALS_*` remains in the runtime environment, only shard names are enumerated and values are neither read nor parsed; expired keys and bad JSON never enter the credential map in public-gateway memory. The legacy inference path without an enabled Inference Center still needs credential parsing until final retirement.

The private Inference/Generation Centers' `loadExecutionConfig` still strictly requires static credentials and must not relax center key validation merely because the public Gateway can plan keylessly. The legacy direct path without an enabled inference center still must provide real credentials; this batch reads, moves, copies, or deletes no production Secret and changes no production deployment. Only the next stage may, through a controlled plan, remove remaining provider credentials and OAuth execution dependencies from the Gateway runtime inventory.

## Central inference end-to-end regression: native and failover, batch one

Central Action Worker black-box integration tests now execute the native OpenAI Chat success path and the same-Tier 503→healthy-node switch path through the real private `handleInferenceCenterRequest`; the Gateway holds only node metadata and center authentication, with physical provider credentials only in the center test environment. Request identity, upstream mapping, physical access counts, auth-header isolation, and client-hidden topology are continuously verified. The test pack references fixed SHAs for auditability and regression.

**Migration boundary**: this represents real-center contract regression coverage for two execution paths only; other central inference tests still use unbound-center direct mocks, so `legacy-provider-dispatch.ts` cannot be deleted on this basis. Later batches continue migrating by OAuth, streaming, cross-protocol conversion, error/quota, and hedge categories, removing the legacy implementation only after equivalence is confirmed. This batch changes no runtime or production deployment.

## Central inference end-to-end regression: protocols and SSE, batch two

The central test pack now switches five existing black-box scenarios — Anthropic Messages native non-streaming and SSE, Messages → Chat conversion, Responses native execution, Responses → Chat conversion — to the real private `handleInferenceCenterRequest`. Each verifies internal center-call counts while preserving external model names, SSE lifecycles, cross-protocol objects, physical upstream paths, and auth-isolation assertions. These scenarios' provider static keys no longer remain in the Gateway test environment.

Batch one covered native Chat and same-Tier failover; batch two covers the above protocol and streaming scenarios. **Other unmigrated central tests still allow the legacy direct path**, so overall retirement must not be declared from this; OAuth/subscription, complex SSE interruption and response errors, hedging, and traffic quotas still need center coverage before the legacy path is deleted.

## Central streaming commit-boundary regression: batch three

Central Action Worker black-box regression has moved three real SSE execution boundaries to the private Inference Center: a role-only first event does not constitute an effective commit and may still switch to a same-Tier healthy node; after meaningful text is produced, even an upstream Reader failure cannot transparently replay to a second node; Tier 1 inFlight occupancy persists through a streaming session and zeroes after the terminal frame settles. All these tests run through the real private execution entry, and the Gateway owns none of these provider credentials.

This batch adds equivalence regression evidence and changes no current runtime; complex cross-protocol streaming budget interruption, OAuth subscriptions, quotas, and hedging still depend on further migration, and **the legacy inference direct path must not be deleted yet**. This batch only locks the central test pack and involves no production deployment.

## Central scheduling, 429, and hedge regression: batch four

Central Action Worker black-box integration tests further route four existing Gateway scheduling paths through the real private Inference Center: strict ordered Tier 1→Tier 2→Tier 3 fallback; 429 same-Tier model-level cooldown then switching to an available node; during cooldown a second request returns 429 carrying Retry-After with no second center physical execution; during Hedge contention both competing attempts execute through the center, with the loser keeping neutral health state.

Verification continues to cover the Gateway holding no provider static keys, center physical execution counts, actual per-Tier call order, cooldown metrics, and hedge settlement. **This is only migration of existing regression coverage, not deletion of all provider-direct calls**: complex streaming budget interruption, subscription OAuth, quota-settlement variants, protocol-conversion failures, and other legacy tests still await migration. All production routing and deployments are unchanged.

## Subscription OAuth execution regression: batch five

Central Action Worker OAuth black-box tests migrate four paths to the real private Inference Center: Tier 2 OpenAI Token decryption and Bearer dispatch, tokenless safe rejection, Anthropic Bearer rather than x-api-key, and D1 update plus upstream execution after an OAuth Refresh Grant.

The execution tests delete `AIG_TOKEN_ENCRYPTION_KEY` from the Gateway environment before issuing client requests; the private center separately holds the decryption key, OAuth provider configuration, and Token D1 binding. Verification covers the private `/internal/execute` call, provider auth headers, no physical access without a token, and ciphertext persistence after refresh; the Gateway's OAuth authorization/callback configuration and admin entry still need separate migration review.

This batch also fixes the center path's subscription pre-execution semantic gap: the Inference Center reports `x-aig-result: skipped` with an exact `x-aig-error-kind` only when the OAuth Token is missing, the subscription adapter is unavailable or rejects the request, and **no physical provider call has yet been issued**. The Gateway performs unbilled, neutral rotation only for `auth: oauth` nodes and three controlled status/error-code combinations; ordinary center exceptions, unknown causes, and forged skipped states on non-subscription nodes still fail closed, forbidding silent bypass around the center to direct connections. The legacy exhaustion 502 semantics for missing tokens are restored by the center and never touch the provider.

This completes limited OAuth execution-semantics correction, but does not mean OAuth admin endpoints or all legacy provider-direct dependencies are deleted. **`legacy-provider-dispatch.ts` must not be deleted on this basis**; remaining complex errors, subscription expiry, and streaming conversion still need equivalence tests. This batch changes no production configuration, keys, or deployment.

## Central error classification and deadline regression: batch six

The central Action Worker gateway-client black-box tests add five real Inference Center paths: 404 model_missing affects only the corresponding model mapping while other models on the same node stay normal; client 400 rotates boundedly to a same-Tier provider key; HTTP 200 with non-JSON content exercises error classification, node penalty, and rotation; HTTP 200 JSON embedding an error object is not misread as success; after the wall-clock deadline no second private center execution request is issued and 504 returns.

These tests verify each `/internal/execute` private-call count, physical provider call order, node health state, and model-level isolation. The Gateway retains only center authentication and node metadata, no longer holding these cases' provider keys. **This batch is only batch-six equivalence testing and does not equal deletion of the legacy execution path**; caching, OAuth admin endpoints, complex protocol streams, other failure branches, and full central acceptance still need item-by-item confirmation. This batch involves no production deployment.

## Central concurrency, admission, and cache regression: batch seven

Action Worker black-box integration tests now migrate six Gateway scheduling/traffic boundaries to the real Inference Center: a single healthy Tier 1 node's concurrency occupancy must not hard-reject a second request; a stale `QUOTA_RATE_LIMITER` binding must not execute provider admission; a busy Tier 2 remains the last capacity after Tier 1 failure; upstream provider requests must not carry client Cookies, forwarding headers, or internal center authentication; Gateway D1 write failures are observation-only anomalies and must not interrupt already-successful center executions; an edge-cache MISS enters the center exactly once and a HIT triggers no second private execution.

This batch synchronously verifies center physical execution counts, upstream credential isolation, concurrency-occupancy release, health state, and Cache MISS/HIT external behavior. The Gateway retains no provider static credentials for these requests.

Central admission must still run mandatory secret scanning and GitHub Actions static analysis; validators may download only from official release assets and must verify fixed SHA-256s. Network download failures must not bypass security gates; scanning must be restored and full CI re-run. **What this batch completes is further equivalence migration of the integration-test portion; other central test suites and configuration compatibility still need review, so legacy provider-direct deletion cannot be declared directly.** No production deployment or binding changes.

## Central authentication, configuration, and read-only interface regression: batch eight

Eight no-inference-execution paths in the central Action Worker integration tests now use a center-enabled test environment without provider credentials on the Gateway: missing/wrong client keys are rejected; removed node fields constitute strict Schema errors; with protocol fallback disabled no private conversion preflight is triggered; health checks and the public model list read only node metadata; the build version identifier is controlled and removed legacy version entries stay 404.

Besides preserving original client status codes, diagnostics, and response contracts, these tests assert a **zero private Inference Center call count**, preventing auth failures, configuration errors, or read-only interfaces from accidentally triggering real inference. By now the existing black-box cases in the central `integration-test.mjs` have all entered private-center mode, but that does not mean all other central sub-test packs have completed migration; the legacy Gateway provider-direct path must still retire per whole-repo test-dependency, protocol, and entry audits. This batch changes no runtime or deployment configuration.

## Central cross-protocol and fallback matrix regression: batch nine

In the Action Worker `protocol-fallback-test.mjs`, the protocol-matrix test group now wholly uses the private Inference Center: Chat, Messages, and Responses native provider selection; same-surface failure switching; controlled cross-protocol matrices for Responses→Messages, Chat→Messages, and Messages→Chat; safe rejection after fallback is disabled; Hedge using only the same protocol surface; no execution initiated on invalid node Schemas; and the client logical model ID unpolluted by upstream physical IDs.

This test group also verifies the Gateway side holds no provider static credentials and internal calls carry no external client auth headers; per case it requires the private `/internal/execute` physical execution count to strictly equal the mock provider network access count, with conversion preflights not counted as physical executions. Source-level legacy provider-direct modules still exist; other independent test suites and special behaviors under legacy paths continue under boundary review. This batch changes no production runtime, bindings, or deployment.

## Central model-family and physical failure-domain regression: batch ten

The Action Worker model-family contract tests now execute the Code-Ultra→Max→Pro and Audit-Ultra→Max→Pro 429 all-transient failure sequences through the real private Inference Center, preserving the original Retry-After, failure kinds, external 503 returns, and physical model mappings. Three center `/internal/execute` calls per model family; the Gateway reads no static provider keys.

The model failure-domain contract verifies that the same physical model referenced by multiple logical aliases is not unboundedly re-called; different physical models under the same account each have independent failure domains; different provider accounts mapping the same model retry independently. It preserves the original 2/4/3 physical-access counts and Gateway attempt/dispatch/failure_kinds counts, adding identical center physical-execution counts and client-credential-isolation assertions.

**This batch only improves real-center regression coverage and deletes no legacy direct branches in source.** Next, remaining central suites and module dependencies complete a zero-out review, and production Gateway slimming proceeds only once no legacy execution is needed. No production bindings, keys, or deployments changed.

## Central Responses error-diagnosis regression: batch eleven

The central `protocol-fallback-test.mjs` Responses terminal-state diagnostics have migrated to the private Inference Center: after a 429's first physical execution the model cools down and a second request must not retry the center; the sole fallback retry after a 503 physical failure still happens entirely in the center; a 400 upstream error returns controlled client information without leaking raw provider errors; unknown models are refused directly by the Gateway with zero center physical executions. Original `x-gateway-error-code`, attempts, dispatches, failure_kinds, and Responses protocol JSON error objects are preserved.

The batch-ten initial test pack once hit a CI module syntax error from a duplicate center-entry import during merging. The batch-eleven central test pack removes the duplicate import, ensuring the whole suite loads normally in Node while retaining all model-family and physical failure-domain assertions. This work is still regression coverage and does not substitute for full acceptance of legacy provider source dependencies.

Eleventh-batch full regression additionally confirms: the Responses protocol's private `/internal/conversion/preflight` and `/internal/execute` are two distinct internal call kinds, and preflight issues no physical provider request. Central tests strictly allow only these two known paths and count provider physical dispatches only on `/internal/execute`; during 429 cooldown preflight may occur but the provider must not be re-accessed. All of this is included in the fixed-SHA regression contract.

## Central client admission and subscription switch regression: batch twelve

The central Action Worker `client-budget-test.mjs` and `subscription-switch-test.mjs` now run in an environment with the Inference Center enabled and no static provider credentials on the Gateway. Client-expired, illegal, or duplicate-deadline rejections, legal deadlines constraining the Gateway's total budget, the OAuth admin disable switch, subscription-node Health metadata, and truth-value parsing keep original status codes and response contracts, checking item by item that private center execution counts are strictly zero.

These are admission/configuration tests where no physical inference should occur. Pure-function unit tests for stream completion and edge-cache encoding need no artificially introduced private Service Binding and should keep verifying at their original responsibility boundaries. Legacy Gateway inference provider-direct source is still not deleted; remaining real request cases, direct interfaces, and deployment modes must be checked first before source-level retirement. This batch only updates immutable test-pack references and documentation, forbidding production deployment.

## Claude Code Messages native and fallback contract: batch thirteen

The central Action Worker `claude-contract-test.mjs`'s 24 real Gateway client black-box contracts now connect to the private Inference Center: Anthropic Messages native non-streaming and SSE, thinking and tool blocks, tool call/result passing, client authentication, 400/429/5xx, first-event and truncation handling, and Claude Code → OpenAI Chat metadata, cache_control, tool-call mapping, and unconvertible-semantics rejection.

The test private center owns provider static credentials; the Gateway holds only node metadata and the internal Service Binding. Each regression forcibly aligns private `/internal/execute` call counts with real provider network access counts; independent conversion preflights are not counted as physical calls, and Gateway client Authorization headers must not enter center upstream requests. Earlier protocol and general SSE central contracts continue to be retained.

This proves only that the Claude Messages test suite has completed center-equivalence migration. Codex Responses and other real Gateway request tests, OAuth admin endpoints, runtime legacy provider-direct code, and deployment selectors still need separate cleanup; this batch executes no production deployment.

## Codex Responses native and streaming contract: batch fourteen

The central Action Worker `codex-contract-test.mjs` has switched 19 real Gateway client black-box regressions to the private Inference Center: Responses native non-streaming and SSE, reasoning, tool calls and function-argument increments, different fallback rules before and after first-event commit, 401/429/5xx, Responses diagnostic headers, and tool/context passthrough.

Tests hold provider static keys in an independent center; the Gateway connects only node metadata, the private Service Binding, and center authentication. Tests verify per-case cumulative counts independently that `/internal/execute` counts equal real upstream provider physical call counts, avoiding missed earlier-stage attempts when a mock upstream is reset within the same case; conversion preflights do not count as physical executions. Client authentication cannot leak through internal requests. This migration preserves original client SSE, model identity, and tool-shape assertions.

This batch does not mean legacy provider-direct source is deleted. Centralization of remaining real network tests, final dependency scanning, runtime legacy-path removal, and deployment-selector adjustments still need independent completion; this batch involves no production deployment.

## Central stress, concurrency, and cancellation contract: batch fifteen

The central Action Worker `stress-test.mjs`'s 9 Gateway black-box stress and fault-injection contract groups have migrated to the real private Inference Center: Tier 1 concurrency bursts, P2C soft load, explicit max_in_flight limits, Tier 2 fallback after Tier 1 exhaustion, 429 rate-limit-storm cooldowns, half-open single-probe recovery, post-SSE-commit client cancellation, wall-clock total-budget deadlines, and state release under mixed transient errors.

The independent center test environment holds per-Tier provider credentials, and the Gateway side deletes all three tiers' static keys; each test requires real provider network request counts to match private `/internal/execute` counts, with preflights tallied separately. Original response codes, concurrency occupancy, node health, Tier 1 inFlight, cancellation, and anti-leak assertions are all preserved. **This represents test-equivalence coverage of the stress contract, not completion of source-level retirement of legacy execution branches.** The next stage must audit not-yet-migrated real Gateway tests, strictly forbid centerless physical dispatch, and independently evaluate the protected legacy deployment mode; this batch deploys nothing.

## Central 429 model-scope and 413 size contract: batch sixteen

The Action Worker `rate-limit-strategy-test.mjs` contracts — 429 cooldown ladders, quota-text parsing, model/account-level failure scopes, small-request availability after large-request 413s, model-missing recovery, and so on — keep their original algorithm assertions; among them, real Gateway request paths now use an independent private Inference Center. Provider credentials live only in the center test environment, and the Gateway deletes the legacy `AIG_TIER1_CREDENTIALS_01` and schedules physical execution through the internal Service Binding.

Each case uses incremental counts to check that private `/internal/execute` matches real provider network call counts, with conversion preflights counted separately; internal RPC carries no client auth headers. **What this batch completes is the 429/413 central regression migration; legacy direct source is not yet deleted.** Next, remaining real Gateway client contracts must be migrated, then the direct bypass removed from entry and execution selectors, and production configuration/deployment-switch approval completed separately. This batch changed no Runtime or deployment.

## Central model-family authorization and fallback contract: batch eighteen

Two end-to-end convergence contracts in the central Action Worker `reliability-suite-test.mjs` that formerly used Gateway-direct provider mocks now execute through the real private Inference Center: an Air-only client may call only authorized Air nodes and must not unauthorizedly degrade to Pro/Max even after two upstream 503s; a Max client may fall back from Max to Pro per policy, but the logical model in the client response remains Max.

In both tests, the Gateway environment deletes static provider keys, the center environment independently holds credentials but receives no client Access Key; center RPC carries no external auth headers, and both native provider physical attempts must have corresponding `/internal/execute` requests. Existing authorization isolation, upstream actual-model ordering, and response assertions are preserved.

Together with this test pack's hot-path buffering, Retry Budget, and streaming-stability tests, this batch further reduces regression coverage depending on the legacy Gateway direct mode. **But legacy execution modules and mode selectors still exist; test migration must not be regarded as production source being fully split.** Next, all not-yet-centralized real network tests must be investigated, unreferenced legacy direct branches deleted, and source-boundary gates strengthened; this batch triggers no deployment.

## Central request-execution ownership contract: batch nineteen

Central Action Worker [#1530](https://github.com/fongap-labs/action-worker/pull/1530) passed static analysis, naming, security, contracts, private sandbox, and validate-merge, and merged into immutable test-pack SHA `17077173f114241ca0172cebe41bd120371f7ea8`. Its `request-execution-test.mjs` real Gateway client request-execution contracts now uniformly run through private `handleInferenceCenterRequest`; the center independently owns per-Tier provider credentials, and the Gateway holds only node metadata, client authentication, and private center authentication.

Original assertions are preserved: same-family model fallback after Responses first-event stalls, node rotation after non-200 error-body stalls, buffered JSON synthesized SSE, and request-statistics assertions after normal completion/client cancellation. Each newly added real provider network request count corresponds one-to-one with private `/internal/execute` counts; conversion preflights do not count as physical attempts, and internal requests must not carry client Authorization or x-api-key.

**This batch completes only the central regression migration of request-execution ownership; `legacy-provider-dispatch.ts`, legacy execution-mode selectors, and OAuth admin code are not yet deleted.** Continue migrating uncentralized real network contracts, independently verify that source deletion introduces no implicit direct connection when no center is configured, and run full gates before merging. This batch changes no Gateway Runtime, production Secrets, Service Bindings, or deployment.

## Central Groq ITPM 413 fallback contract: batch twenty

Action Worker [#1531](https://github.com/fongap-labs/action-worker/pull/1531) passed static analysis, naming, security, central contracts, sandbox, and validate-merge, merging commit `66fca480ad5c0177b4dd7f93e8036c01ce39ad32`. The central `cooldown-quota-test.mjs` real Gateway requests now execute through private `handleInferenceCenterRequest`, with Tier 1 Groq provider and Tier 2 fallback provider credentials existing only in the center environment.

Preserved: an upstream 413 (ITPM per-request quota overrun) applies no whole-node cooldown, allows switching to the next Tier 2 candidate, external success replies, and original physical call ordering; simultaneously verifying that every provider physical request is initiated by exactly one private `/internal/execute`, internal RPC cannot forward client auth headers, and the Gateway carries no static provider credentials. The original pure-function 413 classification contract is unchanged.

**This batch only adds center-execution equivalence regression and changes no runtime or production configuration.** Remaining legacy Gateway provider-direct code and non-center tests still need item-by-item investigation; runtime branches must not be deleted before completion, and no deployment is executed.

## Central cross-protocol conversion legacy contract: batch twenty-one

Action Worker [#1532](https://github.com/fongap-labs/action-worker/pull/1532) passed static analysis, naming, security, contracts, private sandbox, and validate-merge, merging into the immutable test pack `94708203061ca4bc13394319d7594b587de7b4e2`. All real Gateway request contracts in the central `conversion-test.mjs` now complete provider access through the `handleInferenceCenterRequest` private center, covering Anthropic Messages / OpenAI Chat / Responses native and cross-protocol conversion, plus 529/429/5xx fallback, tool calls, first-event timeouts, Hedge, cancellation, and SSE return behavior.

Original client response shapes, statuses, provider call ordering, and time-budget assertions are all preserved; newly added is one-to-one verification per black-box case that private `/internal/execute` physical call counts equal real provider `fetch` counts, with conversion preflights not counted as physical attempts. The Gateway test environment deletes static provider Secrets and centers independently hold credentials; center RPC allows only known private paths and does not propagate client auth headers. Pure-function conversion tests keep their original acceptance duties.

First-round central Linux full regression discovered a real centralization semantic difference: when a client actively cancels during execution, the legacy direct path returns 499, but when the private center ends the RPC with a 499 Response (rather than throwing), the Gateway's `inference-dispatch.ts` misclassifies the response missing `x-aig-result: dispatched` as 503. The post-center-RPC-return handling path now re-checks Hedge cancellation and client cancellation in priority order, preserving 499 and neutral failure classification; only confirmed-physical executions settle undelivered attempts. Original client 499 assertions were not loosened and must pass on the full central suite at the fixed final HEAD.

**Besides central equivalence regression, this batch also contains an explicit Gateway Runtime client-cancellation classification fix; it changes no production Secrets, Service Bindings, or deployments.** Other central suites' legacy direct mocks and source references must still be audited before deleting `legacy-provider-dispatch.ts` and legacy execution-mode selectors; test-pack migration must not be misreported as runtime retirement.

## New model-configuration-driving and catalog contract: batch twenty-two

Action Worker [#1533](https://github.com/fongap-labs/action-worker/pull/1533) passed static analysis, naming, security, contracts, private sandbox, and validate-merge, merging into the immutable test pack `00b1131ddc350188b281073e0a8e4d0f2e6445fe`. The central `model-catalog-test.mjs`'s brand-new logical model Brand-New → upstream gpt-brand-new real client request now runs through private `handleInferenceCenterRequest` execution, still requiring no change to Gateway model-routing source. Original client JSON content and `/v1/models` tool-capability/reasoning-strength metadata assertions are unchanged.

New strict assertions add one `/internal/execute` per real provider network call, the Gateway holding no static provider keys, and center-internal authentication isolated from external client headers. Model-catalog read-only queries must keep center physical calls and conversion preflights at zero increment, forbidding metadata interfaces from triggering billed requests.

**This batch only updates the test-pack reference and acceptance records, changing no Gateway Runtime, Secrets, Service Bindings, or deployments.** Legacy direct source awaits deletion only after full-suite dependency zero-out.

## Tier 1 keep-alive and reliability tuning contract: batch twenty-three

Central Action Worker [#1534](https://github.com/fongap-labs/action-worker/pull/1534) migrated reliability tuning's real Gateway requests to the private inference center, covering five-hour-quota-type 429 tiered cooldowns, minute-level rate limiting, Tier 3 Retry-After, buffered/streaming/large-Prompt timeouts and Hedge windows, and Claude Code Messages→Chat optional-tool and non-degradable-semantics rejections. Original client status codes, cooldown states, and request-deadline assertions are unchanged.

Central Action Worker [#1535](https://github.com/fongap-labs/action-worker/pull/1535) migrated five real-request groups inside `tier1-capacity-test.mjs`: continued service after same-key 403s, one constrained retry for single-key 5xx, no retry past limits, no erroneous same-key retries for 429/403/400, and limited recovery after all-node transient failures. Real provider physical fetches must correspond one-to-one with private `/internal/execute` calls; the Gateway carries no static provider Secrets, and internal RPC restricts paths and auth headers.

Both central PRs passed all gates; this batch locks the latest immutable SHA `ffa5c274cd0ded7158e38934e6de7dc6a45b720f`, with AI Gateway then re-running central Linux full-suite, Security, CI Evidence, PR Governance, and validate-merge acceptance. **This batch changes no runtime or deployment configuration.** Legacy configuration-semantics tests (credential conflicts, invalid shards, deployment preflight, etc.) still retain their original configuration environments, and the full Tier 1 capacity suite has not completed centralization; `legacy-provider-dispatch.ts` cannot be deleted or legacy direct access declared retired on that basis.

## Keyless health interface and session-affinity contract: batch twenty-four

Central Action Worker [#1536](https://github.com/fongap-labs/action-worker/pull/1536) migrated three client contracts in `health-visibility-test.mjs` to a provider-static-key-free environment with the Inference Center explicitly enabled: AIR clients see only allowed model nodes, PRO clients keep full-node visibility, and unauthorized requests are refused with 401; all `/health` read-only requests must guarantee zero private-center physical execution and conversion preflight. That PR re-passed all gates after Action Worker baseline updates and merged as `0fb160de1677a9b0abec9fac99c3d65136de914c`.

Central Action Worker [#1537](https://github.com/fongap-labs/action-worker/pull/1537) migrated six real Gateway request groups in `tier1-capacity-test.mjs` to the private center: single-key requests with no excess KV affinity reads/writes, KV timeouts and errors not slowing requests or fabricating writes, Claude Code session-ID recognition, each real provider attempt precisely associated with an Analytics event, and Analytics failures not affecting successful requests. Original KV-count, response-status, timing, and event-field assertions are preserved; newly added is one-to-one correspondence checks of private `/internal/execute` against real provider requests. Unmigrated cases such as configuration/key conflicts and large-request budgets remain separately retained.

This batch locks the central immutable test pack `0fb160de1677a9b0abec9fac99c3d65136de914c`, which must pass AI Gateway final-HEAD full Linux, Security, CI Evidence, PR Governance, and validate-merge acceptance. **Only the test-pack reference and documentation change; production Runtime, Secrets, Service Bindings, and deployments are unchanged; remaining legacy Gateway provider-direct code and execution selectors are not yet retired.**

## Gateway inference-center forced switch: source-retirement gate

This source change removes `src/request/attempt/legacy-provider-dispatch.ts` and deletes the inference legacy execution-mode selector. All inference attempts unconditionally take the private `dispatchInferenceAttempt`; a missing or invalid Service Binding allows only a controlled 503 with no provider call, rather than silently direct-connecting on legacy Secrets.

`loadGatewayConfig` no longer parses any `AIG_TIER*_CREDENTIALS_*` values for the public Gateway, even when a legacy deployment still injects keys or the private center is not yet configured; only capability centers' `loadExecutionConfig` strictly reads upstream keys. Legacy static-configuration validation tests still assuming the Gateway owns provider credentials must migrate to capability-center validation and must not relax center key review to chase-green.

Central Action Worker [#1539](https://github.com/fongap-labs/action-worker/pull/1539) integrated Tier 1 shared cooldowns, Claude Code high-risk fields, and center-equivalence contracts for 17/19 MiB large requests, and Action Worker [#1540](https://github.com/fongap-labs/action-worker/pull/1540) moved 17 remaining OAuth/subscription upstream execution contracts into the private center. The combined central test pack is fixed at `138f30ad8143d795702b63495f4edfa79ec59c11`. This source-retirement change must fully pass central Linux, Security, CI Evidence, PR Governance, and validate-merge at final HEAD before merging. **No production Secrets, Service Bindings, deployments, or releases change.**

Central Action Worker [#1541](https://github.com/fongap-labs/action-worker/pull/1541) further switched real architecture black-box requests to the private center, assigned provider-credential-conflict judgment to `loadExecutionConfig`, and maintained two-stage source-switch budget validation. The latest immutable central pack is `9f980005ae776ef5f3676b675b765966787aa783`; AG's current HEAD must use that SHA to pass complete Linux/Security/CI Evidence/PR Governance/validate-merge before the legacy executor may retire. The legacy Gateway under no mode may hold provider keys directly or call upstreams; differences between legacy center parameters and current centers, when they appear, must be fixed in the real center rather than by loosening protocol assertions.

## Operations source entry made independent (no deployment switch)

`operations/index.ts` formally owns the scheduled-maintenance `scheduled` entry, calling `operations/maintenance/usage.ts` directly; `src/index.ts` retains only Cloudflare `fetch`/`scheduled` compatibility composition, and public `apps/gateway/index.ts` assumes no scheduled-maintenance duties. Static architecture boundary gates forcibly check the delegation relationships among the three files, preventing statistics maintenance from re-entering the request hot path.

This change alters no existing `wrangler.jsonc`, Cron times, D1 bindings, production Secrets, deployments, or releases. **An independent entry does not equal independent Operations deployment or independent whole-app builds**: its `src/observability` dependencies must still be isolated and an independent build contract established.

### Safe rotation after private centers exclude invalid nodes

Central regression found: with the Gateway parsing only public metadata, a center may exclude candidates over node credential conflicts. The center must return, for missing nodes that never entered physical execution, the exact `404 / center_route_unavailable / x-aig-result: skipped` signal; the Gateway accepts only that complete combination for unbilled, neutral rotation, continuing to try other candidates passing center key validation. Other unknown center errors continue failing closed and cannot trigger legacy provider-direct execution. Existing central `tier1-capacity-test.mjs` must verify bad nodes are excluded and good nodes still return 200.

## Operations scheduled-usage-maintenance implementation ownership

`operations/maintenance/retention.ts` now exclusively implements scheduled usage maintenance, hour/day/week and model-retention cleanup, and safe delayed deletion on aggregation failure. The Cron entry calls this implementation directly through `operations/index.ts` → `operations/maintenance/usage.ts`; original `src/observability/token-usage-store/retention.ts` serves only as a compatibility export, and existing statistics APIs and central test entries are unchanged. Architecture gates forbid restoring dual cleanup implementations and preserve the existing Flush → aggregate → cleanup order.

This change only alters maintenance source responsibility ownership; it changes no D1 tables, Cron times, persistence semantics, or deployments. **Operations is not yet fully independently built**: statistics buffers, keys, and aggregation persistence utilities still depend on `src/observability/` and need continued extraction per the established migration task.

## Gateway private-capability-center call client ownership

Transport implementations of `src/inference/inference-client-request.ts` and `src/generation/generation-client-request.ts` moved to `apps/gateway/transport/`; the Gateway's inference and image-generation execution layers directly reference the new locations; legacy paths keep only single-line exports, maintaining compatibility for existing contract callers. Standard HTTP Request/Response, Service Binding authentication, client-token isolation, deadlines, and signal passthrough keep their original contracts. Central `check:transport` simultaneously verifies source ownership and private-request behavior. **This item is responsibility/source migration and involves neither capability-center physical execution implementations nor production-deployment adjustments.**

## Neutral runtime type contracts: app decoupling

`packages/contracts/cloudflare.ts` now owns D1 structural types, and `packages/contracts/runtime.ts` owns shared environment and execution-context types. Gateway, Inference, Generation, and Operations import these neutral types directly instead of depending on legacy `src/types/` implementations. Original `src/types/cloudflare.ts` and `src/types/runtime.ts` provide only compatibility type-only re-exports, keeping existing callers type-compatible without introducing runtime code.

`check:boundaries` now also traverses `operations/`, forbidding apps and Operations from re-importing legacy Runtime types, forbidding Operations from reverse-depending on other apps, and requiring the three apps plus Operations entries to directly reference neutral contracts. This advances source/type dependency decoupling but **does not mean Operations is independently packaged**; statistics persistence implementations still depend on `src/observability/`, and independent builds must continue to be migrated and verified. Production configuration, keys, and deployments are unchanged.

## Usage-persistence neutral modules and Operations aggregation

D1 token-usage time buckets, keys and retention constants, SQL increment statements, and per-isolate statistics buffers now live in `packages/usage-store/{time-buckets,keys,statements,buffer}.ts`, shared by Gateway request statistics and Operations scheduled maintenance. The hour→day and day→week aggregation implementations belong to `operations/maintenance/aggregation.ts`, called directly by the existing `retention.ts`; corresponding legacy `src/observability/` paths all become re-exports, preserving external API compatibility.

`check:boundaries` now forbids Operations from reverse-importing any `src/` or other app, realizing the static dependency closure `operations/ → packages/`; neutral packages must not reference `src/` or `apps/`. Legacy paths must not restore second copies of D1 buffers, SQL, and aggregation.

This item changes no D1 table structure, merge-buffer timing, UTC/UTC+8 statistics calibers, Cron triggers, failure fallback, or cleanup order. It completes source ownership only; **independent deployment and whole-repo per-service build contracts still await verification**; production configuration and deployments are untouched.

## Operations independent build contract

`wrangler.operations-build.jsonc` is an isolated configuration for source-packaging verification only, with entry `operations/index.ts`, configuring no production Worker, Service Binding, Token, D1, KV, external route, or Cron. Merge gates forcibly run `npm run check:operations` (Wrangler `deploy --dry-run`) plus the configuration security contract; it builds temporary artifacts only and publishes or switches no service.

This moves Operations from an independent source directory into **individually packageable** acceptance. Without configured production-environment bindings, a successful dry-run must not be treated as completed production deployment, D1 binding, or Cron migration. Current deployment is still carried by `wrangler.jsonc` and the legacy composed entry; independent production scheduled tasks must not be enabled at this stage.

## Three-app independent builds and preflight client ownership

`wrangler.gateway-build.jsonc`, `wrangler.inference-build.jsonc`, and `wrangler.generation-build.jsonc` dry-run independently via Wrangler from `apps/gateway/index.ts`, `apps/inference/index.ts`, and `apps/generation/index.ts` respectively. They contain no routes, Service Bindings, Cron, D1, KV, keys, or production-environment inheritance and do not replace the existing deployment manifests. `npm run check:apps` joins merge, pre-deployment, and local build acceptance.

The private conversion-preflight client implementation moved from `src/inference/inference-preflight-client.ts` into `apps/gateway/transport/inference-preflight-client.ts`; Gateway fallback logic directly depends on its own module; legacy paths provide only compatibility exports. Conversion behavior, private authentication, timeouts, cancellation, and fail-closed semantics are unchanged, and actual conversion remains executed by the Inference Center.

This stage confirms **the three apps can serve as independent packaging entries**; it does not mean module dependencies are all cleared — especially `src/request/`, OAuth, and observability still await further migration. Production `wrangler*.jsonc`, Cloudflare Secrets, Cron, routes, and Service Bindings are unchanged, and no deployment is executed.

## Gateway private inference stream-decoding ownership

`apps/gateway/transport/inference-stream-client.ts` is the sole implementation of the internal inference stream-frame decoder, referenced directly by the Gateway response logic in `apps/gateway/attempt/success-matrix.ts`. Original `src/inference/inference-stream-client.ts` keeps only compatibility exports. Central frame-stream mock contracts directly cover the new runtime code, and architecture gates prevent the legacy location from restoring an independent implementation.

Production configuration and service invocation methods are unchanged; private stream frames must be decoded through the shared contract `unframeInferenceStream` before entering Gateway first-event protection and client stream output, and physical provider usage continues under existing settlement boundaries.

## Gateway public-request policy and edge-cache ownership

`apps/gateway/policy/` exclusively owns authentication, path detection, model authorization, and routing-feasibility judgment implementations; `apps/gateway/cache/edge-cache.ts` exclusively owns edge caching for public requests. The Gateway's `index.ts`, `preflight.ts`, `request-handler.ts`, and `tier-loop.ts` import these app-internal modules directly, with caching using in-app authentication functions directly, avoiding accidental introduction of second auth or cache states.

Original `src/request/{auth,router,model-authz,route-feasibility,edge-cache}.ts` serve only as `export *` compatibility layers. Architecture gates check single code ownership, entry direct dependencies, and no duplicate implementations. Existing client authentication and model authorization, routing, cache-key isolation, and streaming-cache fail-closed contracts all remain unchanged.

This completes one substantial batch of Gateway main-request-path source migration, **without meaning `src/request/` is fully emptied**: model fallback, error handling, attempt/execution, and observability modules remain; OAuth management-path ownership still needs convergence. Production Wrangler, Secrets, quotas, Service Bindings, routes, and deployments are unchanged.

## Gateway model-fallback and Tier-scheduling policy ownership

`apps/gateway/policy/model-fallback.ts` owns model families, prefix isolation, Air-only-upward fallback, capacity-first selection, and bounded-recheck planning; `apps/gateway/scheduling/tier-policy.ts` owns Tier 1→2→3 scheduling priorities, explicit tier attempt caps, per-request used-budget deduction, and bounded release of unused budget. The Gateway's `preflight`, `request-handler`, `fallback`, and `tier-loop` call these app-owned policies directly, introducing no second scheduler across services.

Original `src/request/model-fallback.ts` and `src/request/tier-loop.ts` keep only compatibility exports. Central module gates require existing budget/quota hard boundaries and unique implementations to persist; all interfaces and actual run orders are unchanged.

This item completes source ownership of model-family fallback and Tier-selection policy only; response settlement and result handling in `src/request/attempt/`, error responses, statistics, and OAuth compatibility dependencies are not yet fully migrated, so overall architecture must not be reported complete. Production deployment, Secrets, Cron, and Service Bindings are unchanged.

## Gateway terminal-error and response-handling source ownership

`apps/gateway/response/errors.ts` uniformly owns client error bodies (OpenAI Chat/Responses, Anthropic Messages), error codes, topology protection, `Retry-After`, and other failure semantics; `apps/gateway/response/response-helpers.ts` uniformly owns CORS, upstream response-header filtering, stream-interruption fragments, and mapped model names. Original `src/request/errors.ts` and `src/request/response-helpers.ts` keep only compatibility exports and **no longer own actual runtime implementations**.

Request preflight, request handling, fallback, and Tier loops inside `apps/gateway/`, together with inference, generation, and streaming-result handling logic still in `src/request/attempt/`, directly reference Gateway-owned response implementations. Module-boundary gates lock this dependency direction, unique code ownership, protocol formats, and upstream-topology privacy, avoiding duplicate error-code paths from migration. Request status codes, retry windows, billing, and key management keep their original semantics.

This item is part of cleaning up the Gateway's legacy request directory and **does not represent completed attempt-execution ownership migration in `src/request/attempt/`**; attempt handling and observability boundaries still need convergence. No production configuration, deployment, or Service Binding changes.

## Gateway attempt-helper module source ownership

`apps/gateway/attempt/body-release.ts` uniformly handles request-body release after large-request streaming commit; `apps/gateway/attempt/attempt-mode.ts` uniformly decides upstream buffering modes; `apps/gateway/attempt/oversize.ts` uniformly handles over-limit response termination. Legacy `src/request/attempt/{body-release,attempt-mode,oversize}.ts` serve only as compatibility exports, with the hot path directly depending on Gateway-owned code, fixed by architecture gates.

Physical-attempt usage and stream statistics are now uniquely implemented by `apps/gateway/attempt/observability.ts`; `src/request/attempt/observability.ts` serves only as a compatibility export. Central test packs were upgraded under explicit maintainer authorization, with duplicate settlement implementations forbidden. Hedging, per-request selectors, and Inference/Generation private-center dispatch adapters have all been migrated back to the Gateway; legacy entries keep only compatibility exports. No production Secret, Wrangler, Cron, D1, Service Binding, deployment, or release changes.

## Gateway successful-response handling implementation ownership

The complete runtime implementation of original `src/request/attempt/success-image.ts` moved to `apps/gateway/attempt/success-image.ts`, with the legacy path serving only as a compatibility export; the unified dispatcher `apps/gateway/attempt/success.ts` calls the new ownership directly. Image generation's non-idempotent terminal states, cancellation, response formats, and accounting behavior keep their original contracts.

Native `success-stream.ts`'s first-event commit, stream lifecycle, and interruption handling all belong to `apps/gateway/attempt/success-stream.ts` now, with the original directory serving only compatibility exports; the central test pack locked the upgraded version while preserving original behavior assertions. Matrix-conversion successful-response termination implementation moved into `apps/gateway/attempt/success-matrix.ts`; original `src/request/attempt/success-matrix.ts` is only a compatibility export, the `success.ts` dispatcher directly references the Gateway-owned implementation, and all original private-frame-stream decoding, physical-usage settlement, budget-termination, and error-response assertions now inspect the real new path. The explicitly authorized central test pack was changed to inspect the real owner while preserving original behavior assertions. Objects, physical-attempt observation, terminal settlement, hedging, dispatch, and Inference/Generation dispatch adapters have all been migrated back to the Gateway; centers' physical provider execution remains independent of the Gateway. No production configuration or deployment changes.

## Gateway OAuth management route ownership

Actual HTTP routes for OAuth subscription management (`/oauth/start`, `/oauth/callback`, `/oauth/paste`, etc.) moved from `src/oauth/routes.ts` into `apps/gateway/oauth/routes.ts`; the public Gateway's `apps/gateway/preflight.ts` calls the new implementation directly. Legacy `src/oauth/routes.ts` keeps only compatibility exports. Gateway routes directly call its own `policy/auth.ts`, preserving existing security semantics: form-credential authorization, PKCE, one-time state consumption, and closable management entries.

This batch does not migrate `src/oauth/crypto.ts`, `token-store.ts`, `resolve.ts`, or `provider-configs.ts`: token decryption, D1 persistence, and subscription refresh still involve the private inference center and shared configuration parsing and must migrate separately by center ownership. Encryption keys, access control, Token storage structures, Cloudflare Secrets, Wrangler, D1 schema, Service Bindings, and deployments are unchanged.

## Gateway Tier 1 scheduling ownership

Tier 1 session-affinity KV caching, short-term circuit breaking, and P2C candidate selection belong to `apps/gateway/scheduling/tier1-affinity.ts` and `apps/gateway/scheduling/tier1-scheduler.ts` respectively. Legacy `src/scheduler/` files keep only compatibility exports, avoiding dual caches or scheduling state. Gateway request entries, Tier loops, and hedge execution connect directly to the true owners; the scoring implementation `src/scheduler/tier1-scoring.ts` temporarily maintains the central source static contract and migrates separately later.

This batch changes no KV lifetimes, breaker thresholds, upstream selection, or failure fallback and involves no production deployment.

## Gateway Tier 2/3 selector ownership

Tier 2/3 protocol and surface hard gates, model eligibility, instant availability, candidate scoring, slot claiming, and contention avoidance are singly implemented by `apps/gateway/scheduling/scheduler.ts`. `src/scheduler/scheduler.ts` keeps only compatibility exports; legacy tests and legacy module calls obtain identical function identities; `apps/gateway/request-handler.ts` and `apps/gateway/attempt/hedge.ts` call the new Gateway owner directly.

This round changes only source ownership and changes no Tier 2/3 priorities, active-request ordering, health/TTFT and LRU comparisons, cooldowns/breakers, model/protocol support, or hedge candidate behavior. Node reliability state temporarily still reuses `src/reliability/node-state.ts` and converges gradually later; no center private execution, production configuration, or deployment is involved.

## Gateway cross-isolate Tier 1 cooldown-sharing ownership

`apps/gateway/reliability/tier1-shared-cooldowns.ts` holds the sole KV-synchronization implementation for Tier 1 long cooldowns, including isolate-known records, five-minute refreshes, 50ms read timeouts, single-writer merging, and dirty-data continuation flushes after completion. `src/reliability/tier1-shared-cooldowns.ts` serves only as a compatibility export for original tests and callers; Gateway request entries and failure terminals call the true owner directly, avoiding second caches, cooldown states, or KV-write contention. Underlying model breakers/quotas still use the same implementation in `src/reliability/tier1-state.ts`, and this round changed no cooldown judgments.

Simultaneously fixes a Tier 2/3 migration #308 omission: `apps/gateway/scheduling/tier-policy.ts` directly reads selection points and candidate counts from the local `scheduler.ts` instead of forwarding through legacy `src/scheduler/scheduler.ts`. Architecture gates verify unique implementation, stateless legacy paths, KV time budgets, and actual call directions; existing central Tier 1 capacity/cooldown tests still inspect the same object through the original re-export. No Action Worker test packs, gates, pins, Secrets, D1, Wrangler, or production deployments were modified.

## Historical pending-migration list (superseded by later changes)

The following items record plans at the time only and are not current TODOs:

1. Continue migrating each app's internal execution source from `src/` into its own directory, then build independently and separate environment configuration types.
2. Route Gateway physical inference uniformly through the private center; continue moving away non-execution OAuth management and Provider configuration compatibility dependencies.
3. Have the inference center own bidirectional protocol conversion, stream handling, and physical upstream usage; the Gateway only boundedly checks first events.
4. Establish a real perception center for already-existing multimodal understanding without manufacturing functionless services; the generation center continues improving non-idempotent boundaries.
5. Independent operations and observability handling; add local HTTP Mock contract tests; delete legacy entry paths and exceptions. See Issue #310 for current completion status and unverified production items.

## Acceptance principles

Every batch must pass TypeScript, Biome, central-contract negative cases, and central Action Worker gates; any runtime-compatibility change requires a comparison test against current source behavior. This stage modifies no production Secrets, changes no routing or deployment entries, and auto-publishes nothing.
