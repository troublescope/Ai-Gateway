# Rust/WASM Migration Status and Acceptance

Updated 2026-12-14. The original refactor baseline is `5fe97f605b029617cadef65b69237b83660d258b`; this record's starting `main` SHA is `0f23c65901569de53c937d779b51926e12362dff`. Machine-readable tasks, dependencies, resource budgets, and evidence are in [rust-migration-tasks.json](../../operations/rust-migration-tasks.json), historical baselines and merged batches in [rust-migration-baseline.json](../../operations/rust-migration-baseline.json), and the public-contract comparison in [rust-parity-matrix.json](../../operations/rust-parity-matrix.json).

## Current boundary

- The production request path is still served by the TypeScript Worker; `wrangler.jsonc`, production build configs, and deployment manifests do not reference the `rust/` candidate.
- The Rust candidate lives in `rust/`, uses `wasm32-unknown-unknown` with hand-written C-ABI, and introduces no wasm-bindgen.
- Direct pushes to `main` are rejected by the repository ruleset (PR required, merge queue required, `validate-merge` required, merge commits forbidden). Changes therefore ship through short-lived branches and the merge queue; no frozen branches, experiment branches, or long-lived Rust branches are created, and rollback still uses Git Revert or reproducible fixed-SHA artifacts.
- A `main` code update is not a production release. Production release remains the controlled action-worker process's responsibility.

## Implemented this round

| Capability | Location | Verification |
| --- | --- | --- |
| Same-model multi-candidate planning | `rust/src/lib.rs` | Routing tests cover Tier/priority order, per-candidate physical-model rewriting, shared request body |
| Native candidates first | `candidate_rank` | Rust ordering tests cover native candidates before conversion candidates |
| Anthropic → Chat conversion | `anthropic_messages_to_openai_chat_request` | Conversion, routing, and non-streaming checks; SSE conversion in the row below |
| Chat → Anthropic tools/vision | `openai_to_anthropic_request`, `anthropic_to_openai_response` | Tool, tool-choice, data-URL image, `tool_use`, and cached-usage tests; workerd end-to-end checks |
| Anthropic → Chat streaming | `OpenAiChatSseToAnthropic` | Text and tool-call conversion tests; workerd end-to-end SSE checks |
| Responses → Chat conversion | `responses_to_chat_request` | 5 conversion and routing tests; workerd end-to-end conversion checks |
| Responses → Chat streaming | `OpenAiChatSseToResponses` | Text/function-call conversion tests; workerd end-to-end SSE checks |
| CORS and security headers | `rust/cors.js` | OPTIONS preflight, allowed origins, and security headers verified in workerd |
| D1 core usage | `rust/usage.js` | Fake D1 and Node SQLite validate cached tokens, TTFT, streaming usage, and upstream-attempt columns |
| Edge cache | `rust/edge-cache.js` | Unit checks for HMAC scoping, canonical keys, JSON/SSE safety; workerd verifies JSON and SSE MISS/HIT with a single upstream call |
| Contract parity matrix | `operations/rust-parity-matrix.json` | 22 contracts: 20 consistent, 1 partial, 1 gap; `npm run check:rust-parity` validates structure |
| Protocol error envelopes | `rust/worker.js` | workerd verifies Chat/Responses/Anthropic error structure, status codes, and stable error codes |
| Image-generation routing | `Route::OpenAIImages` | workerd end-to-end requests image nodes and returns data |
| Cutover preparation | `operations/rust-cutover-runbook.md` | Records TypeScript/Rust SHAs, WASM checksums, and rollback steps; no production deployment executed |
| Candidate-level failover rotation | `rust/worker.js`, `rust/src/lib.rs` | `npm run check:rust-e2e` verifies switching to the next candidate after a 503 |
| Node cooldown/circuit-breaker write-back | `gateway_record_node_status` | Rust tests and workerd end-to-end tests |
| Equivalent-node rotation | `rust/src/lib.rs` | 2 Rust rotation tests, preserving Tier/priority order |
| Runtime limit injection | `AIG_UPSTREAM_HEADER_TIMEOUT_MS`, etc. | Rust boundary-convergence tests and dry-run |
| Readiness and model catalog | `readiness_plan`, `models_list_plan` | Rust tests and workerd end-to-end checks |
| Local token counting | `estimate_anthropic_input_tokens` | Rust tests and workerd end-to-end checks |
| First-event guard | `rust/sse-guard.js` | Empty-SSE fallback and successful-SSE replay verified end-to-end in workerd |
| Metrics endpoint | `rust/metrics.js` | Request counts, success rates, and diagnostics authorization verified end-to-end in workerd |
| WASM i64 clock bridge | `gateway_now_ms` / `BigInt` | A workerd end-to-end-discovered regression has been fixed |

Candidate ordering still strictly follows Tier and priority; within the same Tier/priority it rotates the starting point per request. Upstream 401/403 isolates only the current node and lets other credential candidates continue; 400/404/413/422 client or endpoint errors stop retrying immediately; 408/429/5xx and network errors rotate within the remaining attempt and wall-clock budgets. Request-body limits, cooldown times, failover budgets, and upstream header timeouts are read from the Worker environment and converged by central boundaries on the Rust side.

Usage writes cover both delivered and upstream row classes, including cache creation/reads, effective input, observed cache, seven TTFT buckets, and upstream-attempt counts. Streaming responses merge usage through an SSE clone, and failed attempts are counted separately as upstream to avoid double-counting successful deliveries. D1 statements have been validated with Node SQLite against migrations `0001` through `0010`, but have not yet run in a local Worker with a real D1 binding.

Edge caching is enabled only when the request carries `x-gateway-cache: true` and `AIG_EDGE_CACHE_HMAC_KEY` is strong enough. Keys follow v3 and include route, logical model, credential scope, stream flag, and request body; hits return `HIT` and cacheable responses return `MISS`; errors or tool-call JSON are never cached. Non-streaming JSON and safe SSE with a terminating event are both writable and replayable; streams containing tool calls, error envelopes, or no terminating event are never cached.

## Acceptance commands

```text
npm run check:rust-wasm   # cargo build (wasm32), cargo test, wrangler dry-run
npm run check:rust-e2e    # Node SQLite usage SQL validation + edge-cache check + local workerd failover
npm run check:rust-usage-sql  # D1 usage SQL and migration-column checks only
npm run check:rust-edge-cache # Edge-cache key, scope, hit, and safety checks only
npm run check:rust-parity # Public-contract parity matrix structure and counts
npm run typecheck         # Production TypeScript type check
npm run bench:rust-route  # Local WASM route-planning micro-benchmark (not a Worker CPU conclusion)
```

Local results on 2026-12-14 (`chore/rust-sync-p04-acceptance`): 105 Rust tests pass; WASM upload 515.41 KiB / gzip 158.52 KiB; workerd failover, usage, cache, SSE cache, image generation, tool/vision conversion, protocol error envelopes, and cutover-preparation checks pass; the 22-contract matrix stands at 20 consistent, 1 partial, 1 gap; TypeScript type checking passes. These are local evidences, not Cloudflare real Worker CPU, memory, or production results. Batches `88a35a22ad9675f5cce0c8311d41b8729d71ce5e` (PR #678), `5bd7de31fa60f83050414323c4962ea3711374c0` (PR #679), `e4ce58e5aad3f4f8a9b2353dd5a9409828d5d74a` (PR #680), `099663f495f22324cea27de1c64b4c9d658848c4` (PR #681), `f52bdc401c6759ef0eac19681a936553609cb92d` (PR #682), `e49e8e6cc3fa21d52bd05dd6f8b7ef7eb89f6345` (PR #683), `7c7c2743e5c683539e077da6d8557dc3a49ef25d` (PR #684), `bb883d522fd74615fb76a30629f0501ec348a49f` (PR #685) and `e1001f1cab09a37d6ff89963e1db4f25ad50243d` (PR #686) and `f7c87dc341bf191979117118485413438ee29583` (PR #687) and `2e9d4c5f62aafdc54015f3b3d218892cba1b98fe` (PR #689) and `5dbc913f62a12bb2330a82484eabfd2496472b8e` (PR #690) and `b291b2bb038bde7c35f5bb6541c82543f98241cb` (PR #691) and `87429b184446e3327a331b275d19a8b311a9e014` (PR #692) and `89d7ca42bff4919cda508f9defbc892ced7ae329` (PR #693) and `35405e6f65b17d1257bad089c9097e690adbd757` (PR #694) and `6e50277ae6a5c184c3e09573c5f69f27c45beab3` (PR #695) and `9ad516db9573b0d3ff375040635aaee73ff324b1` (PR #696) and `d58a018e572842a1fd7ac77788c867f5ac0fee55` (PR #697) and `eb6e671895aafb59dddaa0c032e8efbe7fe97acd` (PR #698) and `63cd8cbcf2e28cc65be42a36b5d32c20102df6ca` (PR #699) and `0f23c65901569de53c937d779b51926e12362dff` (PR #700) have merged, with corresponding main CI runs `49126596283`, `49129981794`, `49132962605`, `49135238736`, `49137347400`, `49140106823`, `49141978183`, `49144346204`, `49146505276`, `49148300247`, `49152829057`, `49155308613`, `49157365207`, `49160675561`, `49163957765`, `49166305667`, `49168426349`, `49170190779`, `49171775783`, `49174573652`, `49176171616`, `49184084928` successful; production is still served by the TypeScript path.

## Local route micro-benchmark

`npm run bench:rust-route -- --nodes <N> --iterations <N>` calls WASM route planning and JSON serialization directly in Node with a fixed request and 4 logical models, sampling after warm-up. Measured on 2026-12-13 at commit `7c7c2743e5c683539e077da6d8557dc3a49ef25d`:

| Nodes | Iterations | p50 | p95 | Throughput | Initialization |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 20,000 | 9.5 µs | 12.2 µs | 113,914/s | 5.8 ms |
| 32 | 20,000 | 36.7 µs | 42.6 µs | 27,406/s | 6.2 ms |
| 128 | 10,000 | 89.5 µs | 96.8 µs | 12,479/s | 6.5 ms |

WASM memory for the fixed request is about 1.12 MiB and the binary 358,376 bytes. Data and the machine-readable record are in [rust-route-benchmark.json](../../operations/rust-route-benchmark.json). This is a host-Node micro-benchmark excluding Worker networking, scheduling, streaming, or real CPU quotas, and cannot be the sole basis for Cloudflare production gains or the P07 decision.

## Not yet complete

- P05: paired TypeScript/Rust CPU/memory/streaming measurement and optimization at a fixed SHA.
- P06: full alignment across features, security, concurrency, failure recovery, and resource budgets.
- P07: choose the final architecture from measurements and delete the duplicate implementation.
- P08: production cutover, rollback artifacts, and controlled deployment; needs separate approval and Cloudflare credentials. The pre-cutover baseline and runbook are prepared.

## Known limitations

- Central CI does not currently run the Rust candidate's `cargo test` or WASM dry-run; both remain local gates, and local results must not be presented as central-CI evidence.
- Local workerd's compatibility date lags `wrangler.toml`'s production compatibility date, so `check:rust-e2e` covers only up to supported dates locally; production packaging still uses the original configuration.
- Route planning serializes candidate JSON into the Worker glue layer; CPU/memory overhead for large bodies and many candidates must be measured in P05, and no performance-gain conclusion exists yet.
