# Rust Candidate Production Switch and Rollback Runbook

Updated: 2026-12-14. Applicable candidate: the `rust/` WASM Worker. Production requests are currently served by the TypeScript Worker; this runbook executed no production switch, and explicit approval plus Cloudflare credentials must be obtained before execution.

## 1. Execution boundary

- A production switch belongs to P08 and requires separate approval; merging to main is not a release.
- Never write real Cloudflare Tokens, D1 IDs, or upstream keys into the repository.
- Freeze fixed TypeScript and Rust SHAs before switching and retain rebuildable WASM artifacts.
- Any health-check, model-catalog, authentication, streaming, or usage anomaly must roll back immediately.

## 2. Pre-switch snapshot

| Item | Recorded value |
| --- | --- |
| TypeScript production baseline | `5fe97f605b029617cadef65b69237b83660d258b` |
| Rust candidate SHA | the Rust batch SHA on current main |
| Rust WASM SHA-256 | written into `operations/rust-cutover-baseline.json` after build |
| WASM upload size | `wrangler deploy --dry-run` output |
| D1 migrations | `0001` through `0010` applied, write paths TypeScript-compatible |
| Production entry | `wrangler.jsonc`, unchangeable before switching |
| Rollback entry | previous Cloudflare version + Git revert |

## 3. Approval and credentials

The executor must first confirm:

1. A change ticket or Issue explicitly approves the production switch.
2. The Cloudflare account holds Workers, D1, KV, and version-rollback permissions.
3. Runtime variables such as `AIG_USAGE_D1_ID` and `AIG_EDGE_CACHE_HMAC_KEY` are injected through controlled flows.
4. The current production Worker version ID and traffic entry are recorded.

Missing any item stops the process before deployment.

## 4. Deployment steps

```text
npm run check:rust-wasm
npm run check:rust-e2e
npm run typecheck
npm test
npx wrangler deploy --dry-run --config rust/wrangler.toml
```

After all local gates pass:

1. Deploy the candidate in a controlled staging or temporary preview environment, keeping the production entry unchanged.
2. Verify `/health`, `/health/ready`, `/v1/models`, and `/metrics`.
3. Verify `/v1/messages/count_tokens` and one non-streaming Chat request.
4. Verify streaming Chat, Anthropic conversion, Responses conversion, tool calls, and image input.
5. Verify `x-gateway-cache` MISS/HIT behavior and usage writes.
6. Record response headers, error codes, latencies, and D1 row counts.
7. Switch production traffic only when staging fully passes and approval remains within its validity window.

## 5. Production switch checks

- `/health` returns 200.
- `/health/ready` returns `ready` with the expected usable-node count.
- `/v1/models` returns authorized models only.
- `/metrics` fails closed without diagnostic credentials and grows counters with them.
- Both non-streaming and streaming Chat succeed.
- Anthropic and Responses conversions both succeed.
- Tool calls, image input, and image-generation routing all succeed.
- Edge-cache MISS/HIT behavior matches expectations.
- D1 delivered/upstream rows grow with no abnormal writes.
- 5xx, timeouts, conversion failures, and client error codes show no anomalous amplification.

## 6. Rollback steps

Triggers: health-check failure, authentication anomalies, rising streaming-interruption rates, abnormal error codes, D1 write failures, or clearly worsened latency.

1. Immediately switch production traffic back to the previous TypeScript Worker version (or previous Cloudflare version).
2. Record rollback time, version ID, triggering metrics, and impact scope.
3. Preserve immutable logs, request IDs, error codes, and D1 statistics.
4. Git-revert the Rust batch that introduced the problem; never rewrite shared main history.
5. Re-verify TypeScript production health and request paths.
6. Mark the rollback reason and follow-up fixes in the P08 record.

## 7. Acceptance record

After switching, record:

- Worker version IDs before and after the switch.
- Fixed TypeScript and Rust SHAs.
- WASM SHA-256 and upload size.
- Health, model, streaming, conversion, cache, and usage check results.
- Whether rollback was executed, and its reason.
- An explicit conclusion: keep Rust, revert to TypeScript, or continue observing.
