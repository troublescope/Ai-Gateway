# Troubleshooting

Gather evidence at the failure boundary: configuration validation, CI job/step, the public `/health/ready` build identifier, authenticated `/health` diagnostics, redacted gateway logs, and aggregated failure diagnostics. Do not rotate or rewrite unrelated configuration before locating the failing layer.

## Configuration failures

### Gateway is `unconfigured`

Check:

- at least one `AIG_ACCESS_KEY_{AIR,PRO,MAX,ULTRA,AGENT}` Secret is configured;
- the corresponding `AIG_ACCESS_MODELS_<GROUP>` Variable exists and is non-empty;
- at least one `AIG_TIER{1,2}_NODES_XX` Variable exists;
- available nodes hold credentials in the same tier's `AIG_TIER{1,2}_CREDENTIALS_XX` Secret.

A group key whose model allowlist is empty deliberately grants zero models.

### Gateway is `degraded` or `invalid`

Configuration errors split into two classes — partial degradation allowed, and whole-gateway must-fail-closed:

- **`degraded` (capacity reduced, still serving)**: usable nodes exist, but some nodes are excluded for missing credentials, cross-tier misplaced shards, duplicate IDs, invalid JSON, or unsupported models/protocols. Diagnostics record each item; deployment preflight still judges per the existing controlled rules and never treats runtime degradation as deployment acceptance.
- **`invalid` (service stopped)**: no usable node exists, **or unmigrated legacy `AIG_TIER3_*`, membership OAuth nodes/variables, or `tier3` policy budget/hedge configuration exists**. Such migration errors must fail closed as a whole and must not continue on remaining capacity after merely dropping the offending nodes. Both `/health/ready` and detailed `/health` return 503 at that point, and inference requests must never be sent upstream.

Authenticated `/health`'s `diagnostics` is the investigation checklist. Public `/health/ready` reports only readiness and degradation, exposing no investigation detail. As long as any configuration error exists, deployment preflight refuses launch — even with `AIG_ALLOW_DEGRADED=true` set (that variable passes only the "nodes excluded, capacity reduced" case).

### `No AIG_TIER{1,2}_NODES_XX GitHub Variable is configured.`

Add at least one valid Tier configuration shard containing a node-bearing JSON array. The suffix is only a shard number.

Current account-level node schema:

```text
required: id, provider, base_url, models
optional: priority
```

`protocol`, `surfaces`, `limits`, credentials, and unknown fields are rejected. Protocols and routable surfaces come from the provider adapter registry (`src/providers/registry.ts`).

### Node credentials missing

Credentials bind by Tier + node id. They need not share the Config shard's suffix and may live in Secret shards.

Example:

```text
AIG_TIER1_NODES_03 contains node "nvidia-01"
AIG_TIER1_CREDENTIALS_01 may contain {"nvidia-01":"..."}
```

With a mismatched tier, that credential is invalid for the node.

### `AIG_MODELS_CONFIG` / `AIG_POLICIES_CONFIG` invalid

These auxiliary configurations validate fail-fast. Check JSON format errors, unknown fields, invalid values, and model→policy references pointing at nonexistent policy names.

Run:

```bash
npm run config:check -- --tier1 <tier1-nodes.json> --secrets <secrets.json>
npm run validate:merge
```

## Deployment failures

### Preflight failure

Fix per the specific missing Variable/Secret the job names. Do not add unrelated placeholder values to push preflight through. If the error is `configuration is degraded (...)`, declared nodes were excluded; fix that node's credentials, fields, or URL, or explicitly set `AIG_ALLOW_DEGRADED=true` to accept reduced capacity.

### D1 migration failure

When a required migration fails, the Worker is not deployed. Check the migration error first; never bypass migration execution order.

### Worker deployed successfully but verification failed

The workflow attempts Worker rollback. Inspect separately the `Verify deployed gateway` step, the rollback step, and the post-rollback verification step in the deployment workflow (executed by Action Worker's deployment workflow).

Public `/health/ready` exposes the deployed commit SHA in the `build` field; production verification compares that value against the deployment-workflow-selected commit. Detailed `/health` still requires an authorized access key.

If post-rollback verification also fails, the previous Worker may itself be unhealthy, or external configuration/upstream state has changed. Stop automatic retries and inspect deployed build and configuration evidence.

### Docs-only changes not deployed

When the triggering `main` commit changes only Markdown files and/or `docs/**`, that is expected behavior. The deployment gate deliberately skips docs-only changes with no Worker deployment.

## Edge-cache secret isolation

`x-gateway-cache: true` is only the client's active cache choice and never relaxes identity isolation. Edge cache uses only the dedicated `AIG_EDGE_CACHE_HMAC_KEY` Cloudflare Secret (at least 32 characters) to generate irreversible client-identity fingerprints; that key must never be written to GitHub Variables, node JSON, or public responses.

If the key is missing or too short, caching safely disables with no `x-gateway-cache-status: MISS/HIT` produced, and inference requests still take the normal execution path. The legacy membership encryption variable `AIG_TOKEN_ENCRYPTION_KEY` is retired and must not be restored as a cache key. To formally enable caching, create the new Secret, verify Worker binding and request isolation, then switch — all in a **separately approved deployment operation**; historical Secrets are never auto-copied or deleted.

## Runtime HTTP failures

### 400 / other client-class 4xx

Current failure classification treats terminal invalid-request 4xx as `client` and stops that logical request. The gateway does not claim compatibility classification for every provider-specific 400 and does not auto-rotate for every such error.

Check:

- whether the selected upstream truly supports the request field;
- whether the request took the native path or conversion-fallback path;
- structured-output/tool-field and provider wire-protocol compatibility;
- redacted upstream error text when available.

Never assume a 400 means the key itself is unhealthy.

### 429 Too Many Requests

Tier 1 learns from real upstream rate-limit evidence rather than configured node RPM guesses.

Check:

- the `Retry-After` value when the provider returned one;
- whether the affected credential sits in key-level adaptive cooldown/recovery;
- whether multiple independent keys under the same `(provider, upstream model)` are generating provider-model heat;
- current isolate-local in-flight pressure;
- whether multiple Worker isolates/PoPs share the same upstream account/key;
- the optional policy `max_in_flight` only when you deliberately configured a known per-account local safety cap.

Tier 1 cooldown scope is limited to the affected provider/key-slot; it never deliberately disables a whole provider or logical model. Provider-model heat is a bounded ordering signal, not a global cooldown.

There is no node `limits.rpm`, `rpm_mode`, or guessed Provider-global concurrency contract in the current schema.

### 502 Bad Gateway

Use failure diagnostics to judge which main class of problem applies:

- `server`
- `network`
- `headers_timeout`
- `first_event_timeout`
- `stream_interrupted`
- `model_missing`
- `endpoint_not_found`
- conversion failure / unsupported fallback semantics

Converted fallbacks still return the original client's error envelope.

### 503 Service Unavailable

Common causes:

- gateway configuration invalid or unconfigured;
- every matching protocol/surface/model candidate temporarily unavailable;
- the per-request logical attempt plan exhausted after retryable failures;
- an explicit local `max_in_flight` cap on the relevant Tier 1 policy already full;
- no authorized compatible family fallback remains within the same request budget.

Use authenticated `/health` and redacted runtime diagnostics. A retryable family-exhaustion 503 does not prove every account in the deployment was tested or globally unavailable.

### 504 Gateway Timeout

The per-request `AIG_FAILOVER_BUDGET_MS` is exhausted, or no safe attempt remains within the wall-clock budget. Before enlarging the budget, check upstream header/first-event latency, attempted failure domains, and fallback/hedge activity.

The three most common causes:

- **Long non-streaming generation**: with no response headers until generation ends upstream, header waiting is the whole generation. The gateway uses the attempt window rather than `AIG_UPSTREAM_HEADER_TIMEOUT_MS` for non-streaming requests; if the client can switch to streaming (`stream: true`), the first-event guard surfaces failures earlier still.
- **Large prompts**: the longer the context, the slower upstream prefill. Past 50,000 body characters the gateway already auto-relaxes budgets and timeouts; when `failure_kinds` still centers on `headers_timeout` / `first_event_timeout`, consider relaxing this model alone via policy `headers_timeout_ms`, `first_event_timeout_ms`, and `failover_budget_ms`.
- **Hedge sending twins too early**: `hedge:` log lines on every request mean the built-in 3-second delay is too short for this load. Check whether `AIG_HEDGE_DELAY_MS` was explicitly set (explicit values do not adapt), or set the model's policy `hedge.enabled` to `false`.

A budget-exhausted 504, and a 502 where every attempt was merely a transient failure (timeouts, 5xx, 429s), carry no `x-should-retry: false`: nothing reached the client, resending duplicates no tool calls, and cooldown state steers retries toward recovered capacity, so clients such as Claude Code and the OpenAI SDK auto-retry. A 502 containing non-transient failures (upstream request refusal, missing model, unsupported protocol conversion) still carries `x-should-retry: false`.

## Model problems

### Model not listed or unavailable

Check logical model names against node `models` mappings and optional `AIG_MODELS_CONFIG`. Provider-facing model IDs may differ from gateway logical aliases.

Model-form upstream 404s use a short cooldown targeted at that upstream model; after remapping they must not permanently pollute the logical alias.

### Claude Code / Anthropic Messages fallback problems

Native Anthropic routing requires the node's `provider` to resolve to the Anthropic provider adapter. When native candidates are exhausted and fallback is enabled, the request may convert to OpenAI Chat.

With no Anthropic node in the deployment at all, every Claude Code request takes this fallback path. Every Claude Code request carries optional server-tool definitions such as advisor and tool search; while ordinary function tools remain in the request, those definitions are dropped (diagnosed `provider_native_tool_definition`) and the request sends normally. Still returning 502 `conversion_not_supported` (reasons in server logs' `fallback_conversion_skipped`) covers: a tool surface consisting entirely of server tools (e.g. a web-search-only subrequest), `tool_choice` forcing a server tool, requests carrying `mcp_servers` or `container`, and history containing `web_search` `server_tool_use` blocks.

Claude Code attaches `safeguards` at the request top level in auto-permission mode for Anthropic servers to inspect dangerous tool calls. Non-Anthropic upstreams cannot perform this check, so when the model has no Anthropic node the gateway returns 400 `unsupported_request_field` naming the field in `error.details.unsupported_fields` rather than 502; Claude Code removes the field on receipt and automatically resends. If you still see 502 `conversion_not_supported`, first confirm the deployment version (`/health` `build`) includes this behavior.

Claude Code also uses a small model (Haiku family by default) for background requests such as titles and summaries. The gateway routes only models in the known model catalog, so set `ANTHROPIC_DEFAULT_HAIKU_MODEL` (or `ANTHROPIC_SMALL_FAST_MODEL`) to a gateway-configured model, otherwise those requests return 404 `Model not found for this key.`.

Claude Code's startup prompt `Model "Code-Max" isn't recognized · context assumed to be 200k tokens` appears because it does not recognize the gateway's logical model name and must assume a 200k context, deciding automatic conversation compression on that basis. That is a client prompt unrelated to the gateway; requests still process normally. Set `CLAUDE_CODE_MAX_CONTEXT_TOKENS` in Claude Code's `settings.json` `env` to the real context window of the upstream model behind that logical model and the prompt disappears, with auto-compression following the real window. One logical model may route to multiple upstream models; take the smallest window among them, otherwise conversations may exceed some upstream's cap and be refused before compression.

The conversion bridge deliberately omits full Anthropic-semantics emulation. Features such as thinking history/controls, context-management controls, provider-native tools, and some tool hints may degrade or be refused. For debugging, conversion diagnostics expose fixed categories without request content.

### OpenAI Responses problems

Native Responses routing requires the node's `provider` to resolve to the OpenAI provider adapter (`provider: "openai"`). When native candidates are exhausted, Responses clients may also fall back to Chat or Messages upstreams (translated through the normalized IR matrix; clients still receive the Responses protocol).

Confirm:

- Node Config uses `provider: "openai"`;
- `base_url` points at the expected OpenAI endpoint;
- logical model mappings resolve to a model supporting `/v1/responses`;
- credentials are bound to that node in the same tier.

Never add node-level `protocol` or `surfaces` fields; the current node schema rejects them. When another provider needs native Responses support, its provider adapter must be explicitly modified.

### Structured-output fallback

Conversion strategy is conservative:

- native JSON Schema is used only with explicit native-capability evidence;
- synthetic Tool mode additionally needs a response-side unpacking adapter;
- unknown target capability uses Prompt emulation.

The current generic runtime fallback path therefore defaults unknown targets to Prompt rather than force-sending an unsupported `response_format`.

## Tier 1 routing diagnostics

The fastest key does not guarantee the most traffic. Tier 1 deliberately balances passive TTFT against live pressure and failure evidence.

When a previously preferred affinity key receives less traffic, check:

- whether its current in-flight pressure is high;
- whether provider-model rate-limit heat is punishing that group;
- whether its affinity advantage has weakened as pressure/heat rose;
- whether it sits in cooldown/recovery/half-open state;
- whether an explicit local `max_in_flight` cap is full;
- whether hedge remaining-capacity gating excludes it from optional twin requests.

Access-key groups (`AIR/PRO/MAX/ULTRA/AGENT`) authorize models only; they assign no Tier 1 scheduler priority.

## Dashboard / usage diagnostics

The public dashboard deliberately uses different counters for different questions:

- token totals: real physical upstream token usage, including retry/fallback/hedge work when the upstream reported usage;
- public request counts: successfully delivered requests, so internal retry/fallback/hedge attempts never inflate the count;
- model-usage tool tips: physical upstream call counts for model-usage breakdowns;
- model-status `samples`: successfully delivered requests that recorded TTFT samples in the recent window.

Never divide aggregate physical token usage by upstream attempt counts and compare the result directly against public successful-request counts or TTFT sample counts; they answer different questions.

## Streaming failures

### Header timeout

No upstream response headers arrived before `AIG_UPSTREAM_HEADER_TIMEOUT_MS`. Check network and provider response speed.

### First-event timeout

Headers arrived, but no meaningful protocol-specific output appeared before the current attempt deadline. `AIG_FIRST_EVENT_TIMEOUT_MS` stays bound by the same request/attempt wall-clock budget; lifecycle-only SSE may not commit a response.

### Stream interruption

A stream may commit successfully and then be truncated. After commit, the gateway never transparently replays the request to another provider, because repeating partial output is unsafe.

## Safe evidence collection

Never include real credentials, complete authorization headers, private upstream URLs, prompts/request bodies, or user data in Issues or public log samples. See [SECURITY.md](../../SECURITY.md).
