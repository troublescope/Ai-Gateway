# Inference Center Deployment Boundaries

## Current status

This phase already has an independently compilable private `ai-inference-center` Worker with a **single-node, single-attempt, native-protocol** execution entry point; the main gateway also already has the optional private-call code, but **no verified formal production cutover exists yet**, and cross-protocol conversion still partly lives in the main gateway. Ramping must wait until center contracts, credential ownership, and deployment end-to-end verification all pass.

The `legacy/v0.1.5` branch is not modified.

## Environment and naming

| Environment name | Type | Responsibility |
| --- | --- | --- |
| `AIG_INFERENCE_SERVICE` | Service Binding | Main gateway privately calls `ai-inference-center` |
| `AIG_INFERENCE_AUTH_KEY` | Secret | High-entropy internal auth key (at least 32 characters) jointly held by gateway and inference center; missing refuses directly |
| `AIG_TIER{N}_NODES_XX` | Variables | Inference center uses the same deployment-verified node configuration as the gateway |
| `AIG_TIER{N}_CREDENTIALS_XX` | Secrets | Upstream static credentials read by the center; removed from the entry point in the later migration |
| `AIG_MODELS_CONFIG` | Variable | Authorized logical-model catalog kept consistent with the gateway |
| `TOKEN_STATS_DB` | D1 Binding | Required for subscription token state; the name keeps the deployed database binding as-is |

New project-owned configuration follows the three-to-four-segment naming convention. Existing `AIG_TIER*` shards, `AIG_ACCESS_KEY_<GROUP>`, and platform-standard bindings are not force-renamed in this PR; secret migration must first audit references, the production environment, and value ownership, and must never equate variable renaming with secret copying.

**Runtime business secrets belong long-term in Cloudflare Secrets — never in Git, example JSON, PR logs, or ordinary Variables; later operations environments use necessary material only transiently inside approved secret-change flows.** `AIG_INFERENCE_AUTH_KEY` must be generated from a cryptographically secure random source and never use example literals.

## Private entry point

```http
POST /internal/execute HTTP/1.1
x-aig-contract-version: 1
x-aig-request-id: 2bcd92b1-5c79-45aa-8423-d98c359ca856
x-aig-node-id: configured-node-id
x-aig-model: configured-logical-model
x-aig-surface: chat_completions
x-aig-deadline-ms: <current-future-unix-milliseconds>
x-aig-inference-auth: <internal-secret>
content-type: application/json

{"model":"configured-logical-model","messages":[{"role":"user","content":"test"}],"stream":true}
```

The demo `x-aig-deadline-ms` is a placeholder; at call time it must be a real Unix-millisecond timestamp within the next 10 minutes. This example must never be copied as a production request verbatim.

- The entry point must be called through a **Cloudflare Service Binding**; the target Worker sets `workers_dev:false` and configures no public routes.
- The server validates the internal key first, then protocol version, node ID, model, deadline, request size, and surface; mismatches are refused with no upstream request issued.
- Inbound `Authorization`, `Cookie`, `x-api-key`, and non-allowlisted headers never enter upstream. The server reads static provider API tokens from private Worker Secrets.
- Native Chat, Responses, and Messages non-proprietary success streams return a ReadableStream directly; Google subscription private wire protocols convert to corresponding native replies before returning.
- The center never crosses nodes and performs no model fallback or hedging. The gateway must keep the global request budget and first-event commit boundary.
- The center keeps only `content-type`, `retry-after`, and controlled internal diagnostic headers; before returning data to clients, the caller must reshape failures and filter internal diagnostics per the client protocol.
- The current maximum request body is 2 MiB; exceeding it returns 413 and never auto-bypasses the center onto the legacy path.
- Currently only node-native surfaces are accepted; cross-protocol matrix migration, full-stream first-event verification, and physical-usage reporting are follow-up execution steps, and no formal cutover may proceed before they complete.

## Build and verification

```bash
npm ci
npm run typecheck
npm run check:inference
npm run validate:merge
```

`check:inference` is a Wrangler dry-run producing build artifacts only; **it is not a deployment**. Production environments deploy only through the controlled Action Worker path. The central test pack later adds: missing/forged internal keys, unknown nodes, unauthorized models, expired deadlines, upstream stream pass-through, error-header stripping, and network-failure classification.

## Deployment-manifest adjustment (implemented)

Action Worker mandates: one source repository allows exactly one product layout. AI Gateway keeps `.github/deploy.json` as its sole deployment manifest (`production`), having deleted the conflicting `projects/inference-center/deploy.json` and its independent secret declarations, and removed the legacy standalone deployment entry point.

`projects/model-discovery/task.json` is a task project, not a deployment-product declaration, and may continue to exist. The inference-center executor, `wrangler.inference-center.jsonc`, and `scripts/inference-center-deployment.mjs` remain for reuse by the later controlled single deployment entry point.

**The inference center has not yet been formally deployed via the root deployment script.** Never select legacy `product=inference-center` or `environment=inference-center-ops` again; they no longer belong to a valid release contract.

## Target isolation (not yet implemented)

- `ai-gateway-ops`: an independent secret-management, permission-audit, and operations-approval environment, for audited management of Cloudflare Worker Secrets.
- `production`: runs formal releases and holds only deployment-required Cloudflare tokens and non-sensitive build information; it holds no bulk upstream-provider keys.
- Cloudflare Secrets: long-term storage of each Worker's client-auth keys, provider credentials, and internal center-auth keys; routine releases must never re-transmit them.
- Operations jobs and deployment jobs exchange only immutable SHAs, non-sensitive build artifacts, and verification results — never plaintext secrets; any secret change is a separate, approved version change.
- The later deployment entry point should publish and verify private centers first, then consider updating the main gateway's Service Binding; it must never connect directly to providers automatically merely because a center is missing, nor switch traffic without verifying credential ownership.

This environment boundary still needs code implementation of Action Worker-dedicated operations workflows, central environment permissions, and Cloudflare Secret-integrity checks. **Deleting the legacy manifest does not mean the operations environment exists or the new center has published.**

## Later cutover

```text
Central contract tests pass
→ configure Secrets, nodes, and necessary D1 bindings on the center
→ Action Worker deploys the private center first and verifies it
→ main gateway configures AIG_INFERENCE_SERVICE and the internal auth key
→ switch the data plane by independent execution nodes and the complete protocol contract
→ remove upstream credentials and bulky conversion code from the main gateway
→ delete the legacy path only after comparative acceptance
```

No dynamically switchable dual-running path may be installed in the main gateway, nor auto-degradation to direct provider connections, before every condition above is met.

## Main-gateway wiring (#210)

The central deployer generates the `AIG_INFERENCE_SERVICE` private binding only when the environment variable `AIG_INFERENCE_TARGET=ai-inference-center` is set. That variable is a deployment selector and is not itself stored as a runtime Worker Var; the deployer simultaneously generates the controlled runtime marker `AIG_INFERENCE_ACTIVE=true`. When the gateway detects this marker it may only fail with 503 even if the Service Binding is lost, and must never use legacy provider-direct calls. Without a selected target the deployer clears manually entered same-name markers to prevent accidental activation. Enabling requires configuring `AIG_INFERENCE_AUTH_KEY` in the same deployment environment (a high-entropy Secret of at least 32 characters); when missing, deployment preflight fails directly.

```text
AIG_INFERENCE_TARGET = ai-inference-center  # deployment variable; once enabled, no fallback to direct calls
AIG_INFERENCE_AUTH_KEY = <generated by a secure random source and stored in Secret>
Binding name = AIG_INFERENCE_SERVICE
```

**Enablement precondition**: the private center has already passed independent deployment, Secret/D1 configuration, and native-protocol and stream contract tests. Adding a key alone never auto-deploys the center. After the main gateway enables the binding, all text/coding native and cross-protocol candidate physical attempts go through the center; the gateway still keeps model scheduling, cross-protocol request/response translation, SSE first-event protection, and usage statistics for later-phase migration. Image generation has not yet been cut over.

- Physical requests execute exactly once. When an upstream request was issued but the connection failed, return `attempted` and let the gateway decide node switching within its original quota; the center itself never retries.
- When center configuration, internal auth, contract, or Service Binding is unavailable, the gateway returns an error directly and **never auto-calls the legacy provider network path**.
- The center passes a trusted parsed quota hint via the fixed header `x-aig-quota-signal`, never raw provider credentials or full response headers; quota remains a hint, not a global hard rate limit.
- The current center caps each JSON request at 2 MiB; exceeding it never bypasses the center to direct-connect. Large multimodal inputs need a later shunting scheme.
- The current center has not taken over request-side IR conversion, nor been independently deployed or verified on production traffic. Center version governance, tests, exception recovery, and cloud secret configuration must still be completed before enabling.

This wiring is not an already-effective production cutover, and must not bypass Action Worker's deployment approval and gates by renaming or temporarily adding bindings.
