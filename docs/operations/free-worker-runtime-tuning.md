# Free Workers Streaming Reliability Tuning

This note lists only existing non-sensitive runtime variables and does not modify production directly. All variables continue to be managed by the existing Action Worker release chain; creating or renaming Secrets, bypassing CI, and writing private node information are prohibited.

**Principle: verify the code fix first, then tune from live data.** Free-model first-token times, 429 rate limits, and node throughput change constantly; do not equate this optimization with uniformly lowering request wait times or attempt counts.

| Existing variable | Handling | Main risk |
| --- | --- | --- |
| `AIG_HOT_PATH_GUARDS` | On by default; explicitly setting `false` rolls back | Normal requests skip the extra failure-fingerprint hashing and diagnostics-module preload; the fingerprint is still computed while auth failures are active |
| `AIG_COST_GUARDS` | Pilot only when optional-storage write impact on Free Workers cost is confirmed | Must not sacrifice global usage settlement |
| `AIG_STREAM_PASSTHROUGH` | Gray-roll only for natively streaming paths with verified semantic equivalence | Must not drop tool calls, usage, or streaming errors |
| `AIG_REQUEST_ADMISSION` | Keep the current deployment value; validate admission and hedge policy independently | Tightening too early lowers success rate and token throughput |
| `AIG_STREAM_MAX_ATTEMPTS` | Do not uniformly set to 4; keep the verified native retry budget | Free nodes are unstable; blindly cutting candidates can worsen success rate |
| `AIG_UPSTREAM_HEADER_TIMEOUT_MS` | Do not uniformly set to 20 seconds; check for explicit overrides, then evaluate together with the first-output budget | An explicit short timeout can disconnect normal Code-prefill requests early |

Private Inference, Protocol, and Perception execution requests reuse a single UTF-8 encoding result and byte length, avoiding extra Blob encoding; when a native JSON first field already matches `model`, the last field is no longer scanned, while ambiguity checks and the serialization fallback are kept. Real Worker CPU and resource-peak gains require deployment comparison.

## Acceptance and rollback

1. Pass central CI, the protocol matrix, large-JSON, and SSE regressions at the current PR SHA; after merging to `main`, re-verify at the new SHA.
2. Read-only-check existing Action Worker parameters and the release environment; **add no Secrets and rename no existing variable**.
3. For the same batch of models and streaming requests, compare in the same measurement window: success rate, 429/503/504, first-output latency, tool-call completeness, Worker CPU, tokens/day, and physical dispatches per successful request on average.
4. Change only configuration items with measured benefit, one at a time; revert an item to its previous value as soon as success rate or token throughput drops. Deployment permissions, production credentials, and Canary release are owned by the existing release gates.

Implemented source changes include: fewer useless parses of ordinary SSE chunks, avoiding duplicate UTF-8 decoding, conservatively rewriting large-JSON top-level `model`, preserving compatible model-family cooldown times, and distinguishing realtime-stream from buffered-object deadlines. **When a private center times out with an unknown outcome, never re-dispatch automatically; keep external 503 compatibility.**

The gateway enables `AIG_HOT_PATH_GUARDS` by default: with no active failure records it skips the duplicate credential-fingerprint hashing used only for failure rate limiting and lazy-loads the diagnostics module; once active failure records exist, the original fingerprint rate limiting runs as usual with credential validation and error semantics unchanged. Explicitly setting `AIG_HOT_PATH_GUARDS=false` restores the old path. The switch also lowers the default affinity-read wait from 50 ms to 15 ms; if measured affinity hit rate drops, set `AIG_AFFINITY_READ_TIMEOUT_MS` back to 50 separately. This change limits no concurrency, shrinks no retry budget, and changes neither upstream node quotas nor D1/KV write policy.

The shared SSE parser scans accumulated lines only when a new chunk contains a newline; newline-free chunks still immediately check the original 1 MiB line limit, with event assembly, error codes, EOF flush, and protocol-compatibility behavior unchanged. Long-line chunk CPU gains require real Worker metrics for confirmation and change neither streaming timeouts nor admission configuration.

### Responses stream-tracking decode reuse

When `trackStreamResponse` enables both Responses lifecycle observation and interruption sequence tracking, the original implementation decoded the same upstream bytes through two separate `TextDecoder`s. Now it decodes once in 16 KiB chunks under the original cap and hands the text to both the lifecycle observer and the sequence scanner; downstream still receives the raw bytes, and the abnormal interruption-sequence, usage, terminating-event, and lease-settlement contracts are unchanged. Protocol paths without sequence tracking are untouched.

In local simulation on Node v26.13.0 (500 Responses streams, 40,602 bytes per stream, 4 KiB chunks, 7 samples per run, 3 alternating baseline/candidate comparison rounds): per-round per-sample decoded input dropped from 40,602,000 bytes to 20,301,000 bytes, and `TextDecoder` input calls from 10,000 to 5,000. Candidate median wall-clock times were below their baselines in all three rounds (20.67→17.65 ms, 19.80→19.00 ms, 21.21→18.37 ms), but sample intervals overlap and Node CPU sampling precision cannot prove Worker CPU improvement; this is only a local micro-benchmark, and Cloudflare Worker CPU, memory, and live end-to-end gains remain unknown.

Reproduce the candidate measurement: `node scripts/benchmark-stream-tracking.mjs --streams 500`. The baseline is `src/stream/track.ts` at this PR's base point `545677592510aaf85b7e8d29ed30535dd5a28f61`; the script generates only local synthetic streams and calls no provider or remote-state service.

Node-state cleanup evicts only idle state with no in-flight requests, no cooldown, no circuit break, and no consecutive-failure evidence; open or half-open nodes must be kept until recovery probing ends, so memory cleanup never re-treats a failed node as healthy. This protection affects isolate memory only and adds no KV/D1 operations.

No cross-request node-configuration caching was changed. Without a trusted configuration-version and invalidation mechanism, cross-environment shared credential caching could introduce hot-update and security risks.

## Reproducible performance baseline

`scripts/benchmark-gateway.mjs` is for manual runs in explicitly authorized isolated test environments only; it joins no routine CI, never auto-calls production or real paid upstreams, and changes no gateway behavior. Remote targets must use HTTPS; local mocks may use loopback HTTP. An isolated test pool must first verify free nodes with no paid fallback — the script cannot prove zero cost from logical model names. Keys are read from the existing `AIG_ACCESS_KEY_AIR` environment variable, never passed on the command line or into reports. Verify the full deployment SHA and readiness before and after load testing; this does not replace per-center version verification.

Measure the baseline SHA and candidate SHA separately under the same region, Node version, test nodes, models, routing configuration, and request lengths; run a simulated upstream first, then a small authorized free-test-pool run. Fix request count and concurrency per round inside the script's safe caps; start at low concurrency and ramp step by step, stopping at error or quota thresholds with no automatic retry. Example (replace test address, SHA, and models):

```bash
node scripts/benchmark-gateway.mjs --confirm-staging --url https://staging.example.invalid --expected-sha <full-sha> --chat-model <model> --requests 100 --concurrency 4 --rounds 3 --report-file ./gateway-baseline-<full-sha>.json
```

`--rounds 3` repeats the identical load in order; the report includes per-round and merged quantiles, successful-request/token throughput, HTTP status ratios, dispatch and usage coverage, build SHA, and node scale. `--report-file` must point at a new file and the script refuses overwrites; reports store no access keys, request content, or target URLs. Worker CPU/memory, KV, D1, Tier 2 fallback ratios, free-capacity utilization, and recovery time are written as `null` when unavailable from public observation. Passing three rounds proves only that target environment's data and cannot substitute for separate checks of provider cost and production resources.

Add `--stream` to test Chat SSE and `--prompt-chars` for long requests. `--stream-usage` explicitly requests `stream_options.include_usage` and is enabled only when the target provider is confirmed compatible; without it, usage naturally provided in responses is still read. Repeat identical loads for at least three rounds, keeping reports separately, and never convert brief burst RPS into sustainable daily throughput. The fixed-concurrency closed loop is not a constant-arrival-rate model; the report covers Chat Completions only and does not replace existing Responses, Messages, tool-call, and vision contracts. SSE success requires non-empty text, a finish reason, and DONE; TTFT is when the client first receives text, not upstream compute time; non-streaming has no TTFT data. Errors, timeouts, incomplete responses, and deployment-version changes return non-zero exit status. Missing dispatch headers keep unknown samples and are never billed as zero dispatches. The report's total token-usage coverage, complete successful tokens/s, and successful tokens per physical dispatch: `successful_tokens_per_second` is given complete only when every successful response reports `total_tokens`; with incomplete coverage it is `null`, with `reported_successful_tokens_per_second` for reported-usage throughput instead. Complete tokens-per-physical-dispatch additionally requires dispatch headers on all requests and counts failed requests' physical dispatches in the denominator; with incomplete dispatch coverage it is `null`, keeping instead the paired efficiency where usage and dispatch are both known within the same successful response. Missing usage stays `null`, never estimated from zero or character counts; usage is a protocol-reported value, not the vendor's final settlement bill.

Separately verify each Worker's CPU p50/p95/p99, 1102s, memory-resource terminations, request quotas, actual D1 read/write rows, KV operations, upstream quotas, and real successful-token throughput from read-only Cloudflare account metrics; the report's `client_cpu_ms` is only the load-test-end CPU. The baseline should include normal short requests, large bodies, slow SSE, concurrency ladders, and isolated-test-pool fault injection (429/503, timeouts, broken streams, unavailable centers); record recovery time, error classification, dispatch amplification, and resource release after cancellation. Decide on ramping from actual production workload and budget. There is currently no measured Cloudflare baseline; performance improvement is not claimed, and default configuration is never changed automatically.
