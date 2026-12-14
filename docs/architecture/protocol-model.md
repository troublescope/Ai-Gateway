# Protocol Model

ai-gateway supports two protocol families: OpenAI and Anthropic. Account-level Node Config does **not** declare protocols or routable surfaces. Runtime derives them from the provider adapter through `src/providers/registry.ts`, then schedules by the normalized runtime `protocol + surface + model` triple.

Current provider protocol configuration:

- `provider: "anthropic"` → Anthropic protocol, `messages` surface;
- `provider: "openai"` → OpenAI protocol, `chat_completions` and `responses` surfaces;
- every other provider name → OpenAI-compatible protocol, `chat_completions` surface.

No node-level `protocol` or `surfaces` overrides exist. When a provider needs a different wire-protocol contract, change the Provider Profile rather than restating transport structure in account records.

Subscription backends may use private wire protocols (for example Google Code Assist's `v1internal` `generateContent`). Subscription adapters declaring `wire` handle conversion to and from their nodes' native protocol inside `src/subscription/` and the dispatch layer; the gateway's two native protocol families and the generic transport/conversion layers stay unchanged. Private wire protocols never leak into non-subscription traffic.

## Native surfaces

| Client path | Protocol | Native upstream path |
| --- | --- | --- |
| `/v1/chat/completions` | OpenAI Chat Completions | `/v1/chat/completions` |
| `/v1/responses` | OpenAI Responses | `/v1/responses` |
| `/v1/messages` | Anthropic Messages | `/v1/messages` |
| `/v1/messages/count_tokens` | Anthropic-compatible local tool endpoint | returns a local approximate count unless disabled |

After configuration normalization, every `RuntimeNode` carries the protocol and surface derived from its provider profile. The scheduler filters by protocol + surface + model before selecting a node; these normalized runtime fields are not user-configurable node JSON fields.

## Native first

The three protocol surfaces (OpenAI Chat Completions, OpenAI Responses, Anthropic Messages) always try native nodes first. Cross-protocol conversion begins only after the native candidate pool is exhausted and that route is enabled.

The built-in fallback chain (six directed paths):

```json
{
  "anthropic:messages": ["openai:chat_completions", "openai:responses"],
  "openai:chat_completions": ["anthropic:messages", "openai:responses"],
  "openai:responses": ["anthropic:messages", "openai:chat_completions"]
}
```

`AIG_PROTOCOL_FALLBACKS=disable` disables conversion fallback. An explicit JSON mapping overrides the built-in chain. Responses ↔ Chat and Responses ↔ Messages fallback go through the normalized IR matrix (below) and share the same fidelity diagnostics and budget contract as Chat ↔ Messages fallback.

Fallback never resets the request. Native attempts and conversion fallbacks share one `max_attempts`, tier-attempt counts, dispatch caps, and the `AIG_FAILOVER_BUDGET_MS` wall-clock budget. Hedge twins are chosen only from the current protocol/surface pool; cross-protocol hedging is not allowed.

## Conversion boundary

The `src/conversion/` bridge has two layers:

- Direct adapter: OpenAI Chat Completions ↔ Anthropic Messages (the historical path, semantic literal translation).
- Normalized IR matrix: `src/conversion/matrix/`, pivoting on an internal canonical IR and covering all six directed paths (every pair among the three surfaces). The matrix shares unified request/response/streaming/error semantics across conversion backends and reuses the same fidelity diagnostics.

Conversion is semantic translation and can be lossy. The result wrapper in `src/conversion/result.ts` reports this explicitly:

```ts
type ConversionResult = {
  body: Record<string, unknown>;
  fidelity: 'exact' | 'portable' | 'degraded';
  diagnostics: readonly ConversionDiagnostic[];
  structuredOutput?: { strategy: 'native' | 'tool' | 'prompt' };
};
```

Cross-protocol encrypted or signed reasoning history is provider-proprietary data: OpenAI Responses' `encrypted_content` cannot replay as Anthropic `redacted_thinking`, and vice versa. Reasoning summaries without verifiable signatures likewise cannot be constructed as Anthropic `thinking` blocks. The conversion matrix drops these non-portable parts, records non-sensitive diagnostics, and preserves later text and function-tool history; native-protocol requests never pass through this conversion.

For PDF documents, conversion to Anthropic Messages uses its native base64 document block, including PDFs inside tool results. Other document types that cannot be expressed safely must be rejected before upstream dispatch rather than silently dropping attachments.

### Fidelity

| Fidelity | Meaning |
| --- | --- |
| `exact` | no semantic mapping, emulation, defaulting, or dropping recorded |
| `portable` | semantics mapped to the target representation with no known loss recorded |
| `degraded` | at least one feature was dropped, emulated, or defaulted |

Diagnostics use fixed categories such as `mapped`, `dropped`, `emulated`, and `defaulted`. Diagnostics must never contain request text, prompts, schemas, credentials, private tool names, or other client-controlled sensitive values.

### High-risk loss (fallback rejection)

Cross-protocol fallback inspects diagnostics after conversion. When a dropped feature would change the semantics of the request the upstream actually receives, that fallback target is rejected instead of being sent degraded. The current high-risk set:

- `provider_native_tool`: the requested tool surface consists entirely of server tools (such as `web_search`) or carries `mcp_servers` / `container`, with no equivalent representation in the target protocol; dropping it means the request is no longer the original request; forcing a server tool via `tool_choice` likewise rejects directly;
- `provider_native_tool_history`: server tool calls and results in history.

The following dropped features do not reject fallback; they only degrade fidelity and keep diagnostics:

- `provider_native_tool_definition`: when a request also carries portable function tools, accompanying server-tool definitions (advisor, tool search, `web_search`, etc.) are dropped. Every Claude Code request lists such optional server tools alongside its own function tools; the target model merely lacks one capability — it is never told these tools exist and they are never disguised as functions;

- `tool_result_error_marker`: tool-result failure markers have no Chat field; the failure text remains in the tool-result content;
- `context_management`: a client-side context-editing hint only (such as cleaning old tool results) that changes no message content.

## Structured output

Structured-output conversion follows a conservative capability order:

```text
Native JSON Schema
        ↓ when explicitly known to be unsupported/unavailable
Synthetic Tool
        ↓ only when request-side support and response-side unpacking are both proven
Prompt emulation
```

Rules:

- `native` requires explicit evidence the target wire protocol accepts native JSON Schema.
- `tool` requires both synthetic-tool-output support and a response adapter able to unpack the retained tool into the structured result the client expects.
- Existing client tool/tool-choice contracts are never overridden by synthetic-tool emulation.
- OpenAI `strict:false` schemas are never quietly tightened into strict Anthropic native schemas.
- For unknown target capability, use `prompt` rather than guessing provider compatibility.

The current runtime fallback path never passes per-node structured-output capability evidence into the conversion wrapper, so unknown targets stay on the conservative Prompt strategy by default. Native and Tool strategies are capability primitives and do not mean every configured provider uses them automatically.

## `OpenAI Chat` to `Anthropic Messages` conversion

The converter supports the portable subset gateway Chat fallback needs, including ordinary messages, function tools/calls/results, image-URL mapping within converter-supported scope, stop controls, and common generation parameters.

Anthropic requires `max_tokens`; when an OpenAI Chat fallback request omits it, the converter applies its current safe default and reports it as a `defaulted` fidelity note rather than hiding the semantic choice.

OpenAI system/developer semantics may need mapping or emulation because Anthropic uses a top-level system. Unsupported request semantics fail the conversion rather than being quietly invented.

## `Anthropic Messages` to `OpenAI Chat` conversion

Portable function tools and tool call/result history are mapped when representable. Anthropic-proprietary controls or history generic Chat cannot safely represent may be dropped or emulated, surfaced through fidelity diagnostics.

Examples that may cause semantic degradation include Anthropic thinking controls/history, context-management controls, provider-native tools, tool hints, parallel-tool controls, and mid-conversation system instructions.

The following Anthropic-proprietary inputs do not reject fallback: `thinking.type:"adaptive"` (no fixed budget; strength still maps via `output_config.effort`), `thinking.display`, `type:"custom"` tools (plain function tools), `cache_control` on content blocks; `service_tier`, `speed`, and `inference_geo` affect only Anthropic's serving path and are dropped with a `request_hints: dropped` diagnostic. `container` is a server-side code-execution tool, dropped as `provider_native_tool` under the high-risk rule.

Anthropic `document` blocks: inline base64 documents map to a Chat `file` part or a Responses `input_file` part (in user messages and tool results alike), plain-text sources become text (`emulated`); URL and content sources have no portable inline form and fail conversion rather than guessing. `tool_reference` in tool results is represented as a text placeholder (`emulated`), and `citations` on content blocks are ignored.

## Response and streaming conversion

Fallback covers both request and response directions. Converted upstream responses return in the **client's original protocol envelope**.

Streaming adapters translate supported events incrementally. The first-event guard still owns the commit boundary: before the first meaningful client-visible output commits, failover is safe; after commit, transparent failover is deliberately never attempted.

OpenAI Chat upstream completion boundary: after `finish_reason`, trailing usage frames (`include_usage`) or `[DONE]` seal the stream, so token counts reaching the client are real values; an upstream closing the connection right after `finish_reason` (without `[DONE]`) counts as a complete reply rather than a stream interruption.

Per-protocol completion semantics stay independent:

- OpenAI Chat commits when meaningful content, reasoning, or tool-call output appears.
- OpenAI Responses commits on supported response output increments.
- Anthropic Messages commits on meaningful text, thinking, or tool-input increments.

Tool-call attribution and termination in streaming translation follow these rules:

- Responses upstream tool arguments may arrive incrementally via `function_call_arguments.delta` or appear only in `function_call_arguments.done`, `output_item.done`, or `output_item.added`; arguments already sent incrementally are never repeated.
- Chat upstream tool-call fragments attribute primarily by `index`; without `index`, a repeated `id` belongs to the same call, and continuation fragments with neither `index` nor `id` belong to the most recent call. Interleaved fragments of multiple calls (opening several calls, then alternating arguments) are unsupported: arguments attribute by arrival time to the currently most recently opened call.
- Replies carrying tool calls end with a tool turn (Anthropic `tool_use`) even when the Chat upstream reports a plain `stop`; truncated replies (Chat `length`, Responses `incomplete`) stay `max_tokens` and are never treated as completed tool calls.

Matrix conversion forces upstream `stream:true`: when the upstream returns SSE it takes the first-event guard and streaming translation; when the upstream returns JSON (ignoring the streaming flag), the matrix converts the native object through IR and returns it per the client protocol as an object or synthesized SSE lifecycle.

Thinking semantics are portable in the matrix: Chat `reasoning_content`, Responses reasoning items, and Anthropic `thinking` blocks correspond one-to-one in IR; encrypted/redacted thinking history (Anthropic `redacted_thinking`, Responses `encrypted_content`) passes through verbatim on paths toward Anthropic and is explicitly reported via a `thinking_history: dropped` diagnostic on other targets. Thinking strength maps on the request side by Chat/Responses `reasoning_effort` and Anthropic thinking `budget_tokens` (low/4096 · medium/10000 · high/24000 · max/32000, reserving 1024 output headroom); values beyond physical caps are clamped with a diagnostic report.

## Error envelopes

On fallback failure, the target upstream's protocol envelope must never leak to the original client.

Gateway errors for all three protocols keep their own JSON body formats and uniformly expose recovery information through response headers: `x-gateway-error-code` is the classified gateway error code, `x-gateway-retryable` says whether the error is retryable, and `x-gateway-budget-exhausted: true` says the request's time or attempt budget is spent. Existing aggregate diagnostics additionally provide `x-gateway-attempts`, `x-gateway-dispatches`, `x-gateway-hedges`, and `x-gateway-failure-kinds`; no nodes, credentials, or raw upstream errors are exposed. `Retry-After` still states the wait. Browsers reading these headers via CORS requires operator-configured allowed origins.

Classified gateway errors for Chat and Messages additionally expose `gateway_code` and `retryable` in `error.details`, plus `retry_after_ms` when a wait hint exists, for client adapters that keep only the error body. Responses keeps the standard body with `error.code: null`, carrying these diagnostics through response headers.

Clients may send `x-gateway-deadline-ms`, a positive-integer Unix millisecond timestamp. This deadline only shortens the gateway's pre-commit fallback budget and cannot lengthen server policy; it never limits normal generation of a committed stream. On retrying the same step, clients must reuse the original value rather than recomputing it. Expired deadlines return a non-retryable 408 before dispatch with error code `gateway_client_deadline_exceeded`; invalid values return 400. Clients should persist task progress and resume at a new task step, avoiding re-walking the exhausted upstream pool.

- OpenAI Chat clients receive OpenAI-format errors.
- Anthropic Messages clients receive Anthropic-format errors.
- For requests only the target protocol cannot support, keep 502 conversion-failure semantics (never mislabel a valid client request as 400); add the stable `gateway_conversion_not_supported` error code with `x-should-retry: false` so SDKs do not treat unconvertible requests as transient failures.
- When the sole failure cause is a top-level request field, return 400 with `gateway_unsupported_request_field`; the field comes from the request itself and exposes no upstream topology.
- Chat Completions cross-protocol conversion permits the standard `stream_options.include_usage` boolean hint but never forwards Chat-specific fields into Anthropic/Responses targets. Unknown or illegal values still reject conversion.
- When every upstream fails before dispatch over authentication unavailability, return 502 with `gateway_upstream_auth_unavailable`; when every upstream reports the model missing, return 502 with `gateway_upstream_model_unavailable`. Errors leak no nodes/tokens.
- Streaming passthrough is used only when no client model-alias rewrite is needed; the real upstream model after same-family fallback is judged by the routing model that actually took effect.
- Exception: when the sole rejection cause is that a client top-level field cannot be carried by any target protocol (for example `safeguards` sent by Claude Code auto-permission mode) and the model has no native node at all, return 400 `invalid_request_error` with `error.details.failure_kind` of `unsupported_request_field` and `error.details.unsupported_fields` listing the field names. No gateway node can carry these fields, so retrying changes nothing; the client resends after removing them, as Claude Code does automatically. As long as the model has a native node (even temporarily unavailable), still return 502, because native nodes can carry these fields verbatim once recovered.
- When a native attempt already dispatched and a fallback target is then conversion-rejected, the exhausted response (including failover-budget exhaustion) reports the rejected-conversion count in `error.details.conversion_rejected`. Count only: reason text may quote client-controlled names and lives only in `fallback_conversion_skipped` server logs.

## Responsibility boundary

| Layer | Responsibility |
| --- | --- |
| Provider Profile | map provider names to protocol + routable surfaces |
| Protocol | client validation and protocol-specific errors |
| Transport | upstream paths, headers, native wire-protocol behavior |
| Conversion | direct Chat ↔ Messages bridge, plus the IR matrix shared by all protocol pairs |
| Stream | first-event guard and stream lifecycle |
| Scheduler | candidate node selection; never parses protocol events |
| Reliability | failure state; never responsible for request-structure conversion |

See the [routing model](routing-model.md) and [reliability model](reliability-model.md) for how protocol eligibility interacts with attempts, hedges, and cooldowns.

## Backend text-to-image

Text-to-image uses its own `POST /v1/images/generations` entry. Client chat models keep using the text interfaces; only host or backend tool executors calling `generate_image` touch the image entry. The gateway itself never executes tool calls emitted by chat models on its own initiative.

- The logical model name remains `Image-Creator`, never a path name.
- Images are callable only by the `AGENT` access-key group; `visibility: "internal"` controls catalog visibility only and cannot substitute for authentication.
- `/v1/models` does not list internal models, and the ordinary chat interface returns 400 directly for image-only models without any upstream dispatch.
- `modalities.input=["text"]`, `modalities.output=["image"]`, and `visibility="internal"` are hard gates for image requests; unconfigured legacy aliases never auto-gain image permission.
- `n=1`, only `b64_json`, sizes only `1024x1024`, `1024x1536`, `1536x1024`. Unknown fields are rejected outright.
- Image upstreams may use only providers explicitly declaring the native image surface: `openai-image`, `google-image`, `cloudflare-image`. `google`, generic chat-compatible nodes, and OAuth subscription nodes cannot borrow image API permission.
- Image routing disables model-family substitution, cross-protocol fallback, Hedge, and post-failure same-node retries. Uncertain outcomes are never regenerated; only definitely-no-generation 429/404 may switch nodes.
- Prompts and Base64 images are never logged, and images are never counted into text token usage.

Configure the logical model (added to the existing `AIG_MODELS_CONFIG`):

```json
{
  "Image-Creator": {
    "policy": "default",
    "visibility": "internal",
    "ui_visible": false,
    "group": "image",
    "modalities": {
      "input": ["text"],
      "output": ["image"]
    }
  }
}
```

Bind upstreams (added to existing Tier node JSON; credentials must live in the corresponding tier's `AIG_TIER{N}_CREDENTIALS_*` Secret):

```json
[
  {
    "id": "image-openai",
    "provider": "openai-image",
    "base_url": "https://api.openai.com",
    "models": { "Image-Creator": "gpt-image-1" }
  },
  {
    "id": "image-google",
    "provider": "google-image",
    "base_url": "https://generativelanguage.googleapis.com",
    "models": { "Image-Creator": "gemini-2.5-flash-image" }
  },
  {
    "id": "image-cf",
    "provider": "cloudflare-image",
    "base_url": "https://api.cloudflare.com/client/v4/accounts/<account_id>/ai/run",
    "models": { "Image-Creator": "@cf/black-forest-labs/flux-1-schnell" }
  }
]
```

Only backend tools use `AIG_ACCESS_KEY_AGENT`, explicitly allowing `Image-Creator` in `AIG_ACCESS_MODELS_AGENT`. Never ship the AGENT key to a browser. In the Cloudflare example `<account_id>` must be replaced with the real account ID; image-call quota is independent of gateway CPU limits.

Call example:

```bash
curl -X POST 'https://<gateway>/v1/images/generations' \
  -H 'Authorization: Bearer <backend-agent-key>' \
  -H 'Content-Type: application/json' \
  -d '{"model":"Image-Creator","prompt":"ink wash landscape","size":"1024x1024","n":1}'
```

Responses use the OpenAI Images `data[].b64_json` structure.

### Workers Free CPU limits

Workers Free allows only 10ms CPU and 128MB memory per request. Waiting on external `fetch` does not consume CPU, but JSON and Base64 processing does. Native OpenAI Images responses pass through as streams without parsing large images; Cloudflare/Gemini responses needing conversion to the unified structure cap at a 2MiB encoded buffered response, failing explicitly beyond that and never auto-regenerating. **This is not proof of meeting 10ms.** Production launch requires measured Cloudflare CPU/memory data; if the conversion stage hits limits, migrate image-format normalization to an Oracle backend rather than increasing Worker CPU budgets or secretly falling back to paid plans.

### Image regression verification

The image entry's least-privilege, frontend hiding, request validation, three upstream adapters, and no-regeneration rules are verified by `image-generation-test.mjs` in the Action Worker central test pack; this repository pins the test-pack version through `.github/test-pack.json`, preventing business PRs from editing trusted test expectations.

## Inference protocol-conversion boundary (2026-11)

`packages/conversion-core/matrix/request-protocol-adapter.ts` is the pure request-adapter entry for the private execution center: native requests pass through unmodified; cross-protocol requests first check the matrix path, then validate high-risk semantic loss, and finally produce a provider-executable request object. Failures occur before upstream dispatch and consume no physical key attempts. Scheduling, credentials, 429 attribution, and failover remain the Gateway's responsibility; the adapter layer maintains no dynamic model-capability table and deploys no independent Worker.
