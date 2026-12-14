# Protocol Center · Phased Migration

## Scope

Add a private `ai-protocol-center` that handles cross-protocol preflight and request conversion once a Service Binding is explicitly configured. It stores no provider credentials, selects no keys, executes no provider requests, and owns no Tier scheduling or retries.

The gateway may use the standalone center after configuring the `AIG_PROTOCOL_SERVICE` Service Binding and the `AIG_PROTOCOL_AUTH_KEY` Secret. Without a binding it keeps using Inference preflight; with an explicit binding but a missing Secret or an unavailable center it refuses, with no silent fallback.

## Invariants

- Preflight returns only fidelity level, fixed diagnostic markers, and error fields — never messages, tool schemas, API keys, or conversion results.
- All six directions reuse the existing `packages/conversion-core` matrix; hardcoding upstream model capabilities is prohibited.
- Phase-2 cross-protocol call chain: Gateway → Protocol (one request conversion) → Inference (one physical request and compatible response conversion) → Protocol (pass-through) → Gateway.
- v7 compatibility is retained: Inference may take over a prepared request and convert the response itself.
- v8 is issued by Protocol → Inference: after one physical request, Inference returns native response bytes and non-sensitive metadata; Protocol Core converts objects, SSE, and stream budgets once, based on the original request and destination protocol, and sends physical usage back to the Gateway using the existing private framing.
- Native requests stay Gateway → Inference direct; without a new Service Binding, the existing v1–v6 conversion continues to be used.
- Native protocols go directly Gateway → Inference, bypassing Protocol; every unbound environment continues on the old logic, and production traffic must not change merely because new code exists.
- Only builds, contracts, and gate tests are added; production deployment manifests and Secret sources are untouched, and the gateway production binding is not enabled.

## Current implementation

- The gateway reuses preflight results by request state, request body, and protocol direction, and merges concurrent identical checks; central contracts cover failure clearing and request isolation.
- Execution converts once in the private center; Protocol Center hands the prepared request to Inference, avoiding a second conversion in the same execution.
- Preflight embeds the raw JSON text within a safe byte limit instead of re-walking the request object; beyond the limit it keeps the original serialization path.

## Remaining work

1. Complete the production-deployment contracts for independent authentication, Service Bindings, and rollback across the four centers and Operations; do not rename existing variables.
2. Run a real acceptance pass with Code-Max for tools, streams, error classification, and CPU/memory/latency; do not cut production over before it passes.
