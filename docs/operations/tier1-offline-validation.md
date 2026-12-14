# Tier 1 Offline Validation Record

## Scope and reproduction

This record reviews the offline behavior of Tier 1 scheduling scores and the concurrency/quota closed loop; it is not performance data from Cloudflare Workers, real providers, or production traffic.

Run from the repository root:

```powershell
node --expose-gc scripts/check-effective-model-reliability.mjs
node scripts/check-free-tier-efficiency.mjs
node scripts/check-independent-retry-budget.mjs
node scripts/check-two-tier-runtime.mjs
```

On 2026-12-07, with locally fixed random seeds on Node.js `v26.13.0`:

| Validation set | Fixed/no-request-context scoring | Existing adaptive scoring | Result |
| --- | ---: | ---: | --- |
| Fixed seed, 1,000 synthetic requests | Success rate 0.587, delivered 14,675 tokens, 23.11 tokens/s | Success rate 0.993, delivered 24,825 tokens, 50.43 tokens/s | P95/P99 dropped from 700/700 ms to 569.5/629.5 ms; dispatch amplification dropped from 1.438 to 1.086 |
| 7 seeds × 4 workload classes | Success rate 0.240, delivered 131,425 tokens, 8.35 tokens/s | Success rate 0.379, delivered 348,321 tokens, 22.63 tokens/s | Total successful requests do not drop; cross-workload mean P95/P99 dropped from 675.3/690.3 ms to 651.5/664.3 ms |
| Small batch, independent quota domains | Success rate 1.000, delivered 28,000 tokens, 34.38 tokens/s | Success rate 1.000, delivered 28,000 tokens, 44.34 tokens/s | P95/P99 dropped from 501.1/561.1 ms to 405.9/457.3 ms |
| Routine batch, shared quota domain | Success rate 0.591, delivered 103,425 tokens, 23.23 tokens/s | Success rate 0.591, delivered 103,425 tokens, 23.23 tokens/s | P95/P99 both 700/700 ms; no benefit observed |
| Large request bodies, low available capacity | Success rate 0, delivered 0 tokens, 0 tokens/s | Success rate 0.646, delivered 216,896 tokens, 42.79 tokens/s | P95/P99 both 1,000 ms |
| Tight-deadline burst batch | Both scorings: success rate 0, delivered 0 | Both scorings: success rate 0, delivered 0 | Scoring does not compensate for insufficient request budget |

Workload and seed definitions live in `scripts/check-effective-model-reliability.mjs`. The simulation supports keeping #631's existing scoring policy, but shows only relative behavior under these synthetic conditions; no benefit was observed for routine shared-quota or tight-deadline scenarios.

## Scoring CPU and memory observation

The same command runs the no-request-context and adaptive-request-context paths for 5 rounds each, scoring 250,000 times per round after warm-up, with forced GC before and after each sample. Ranges across the five independent re-runs; values are local Node-process observations, not per-score allocations or Worker quotas:

| Sample | Per-command median wall-clock range | Per-command median CPU range | Sampled peak heap-increment range | Post-GC retained-heap-diff range |
| --- | ---: | ---: | ---: | ---: |
| No request context | 10.9–29.2 ms | 16–31 ms | 4,109,520–4,137,736 B | -1,080–9,168 B |
| Adaptive request context | 13.9–24.0 ms | 16–31 ms | 4,065,120–4,066,640 B | -1,880–15,216 B |

The wall-clock and CPU intervals of the five re-runs overlap heavily, so this local data proves neither added nor avoided CPU overhead; post-GC heap diffs are also near process noise. Peaks include the runtime/JIT baseline. The script keeps its measurement code for re-runs in the same environment; live CPU, memory, KV/D1, and actual throughput still require an authorized real-Worker benchmark.

## Selection overhead with a single available node

The selector first filters nodes by protocol, surface, cooldown, and quota eligibility. With exactly one candidate it runs neither P2C nor candidate scoring, but the original implementation still built capacity forecasts for every configured node. The single-candidate path now claims the slot and returns directly, preserving that node's eligibility judgment, quota reservation, lease, and affinity update.

Under Node.js `v26.13.0`, one script alternately ran the `main` baseline `62ae4d0a0bafe7f8c2f727a58d1e64d086d277a1` and candidate `96c8b19bd0cffef02470de5e625461ae04e4e2b0` for three rounds. Each round had 20,000 iterations and 9 samples. The workload was 256 configured nodes, exactly one able to serve OpenAI Chat and the other 255 belonging to different protocols and quota domains. Main values are the median of the three rounds' medians; parentheses give the three-round median range:

| Version | Median per-selection wall clock | Median wall clock for 20,000 | Median CPU for 20,000 | Three-round per-selection median range |
| --- | ---: | ---: | ---: | ---: |
| `main` baseline | 26.89 µs | 537.74 ms | 609 ms | 26.42–32.99 µs |
| Candidate change | 4.12 µs | 82.42 ms | 78 ms | 4.09–4.23 µs |

The local synthetic median wall clock dropped about 84.7%, and the local process CPU-sampling median dropped about 87.2%. All-sample wall-clock ranges across the three rounds were baseline 508.21–1,603.79 ms and candidate 80.05–95.76 ms; baseline samples show clear outliers, hence the cross-round median range is listed too. CPU is a Node-process sample. This Node version is one patch below the repository-required `26.13.1`. This workload touches no provider, Cloudflare, KV, or D1 and cannot prove Worker CPU, end-to-end latency, or production-throughput gains. Both versions load from fixed commit SHAs; reproduction commands:

```powershell
git fetch origin pull/639/head
node scripts/benchmark-tier1-selection.mjs --scheduler-ref=62ae4d0a0bafe7f8c2f727a58d1e64d086d277a1 --node-counts=256 --eligible-counts=1 --iterations=20000 --samples=9
node scripts/benchmark-tier1-selection.mjs --scheduler-ref=96c8b19bd0cffef02470de5e625461ae04e4e2b0 --node-counts=256 --iterations=20000 --samples=9
```

## Quota-domain forecast overhead with few available nodes

With multiple selectable nodes, the selector scores only selectable nodes, but the original implementation still built capacity forecasts for every configured Tier 1 node. Now the forecast working set is filtered by the selectable nodes' quota domains, while keeping every configured node belonging to those domains in the aggregation, avoiding split shared quotas or missed same-group capacity.

The following three paired rounds use Node.js `v26.13.0`, 20,000 iterations and 9 samples per round. The fixed baseline is the scheduler source `96c8b19bd0cffef02470de5e625461ae04e4e2b0` merged into `main` in PR #639; the candidate uses the current working tree. Main values are the median of the three rounds' medians; ranges are the three-round median ranges:

| Selectable of 256 configured nodes | Mainline median per selection | Candidate median per selection | Wall-clock change | Mainline/candidate 20,000-iteration CPU medians | Three-round per-selection median ranges (mainline → candidate) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 46.02 µs | 6.74 µs | Down 85.4% | 922 / 141 ms | 36.70–55.76 → 6.71–7.36 µs |
| 16 | 71.55 µs | 11.18 µs | Down 84.4% | 1,375 / 234 ms | 49.02–77.47 → 10.88–11.25 µs |

These values express only this Node workload's wall clock and process-CPU sampling, not Worker CPU or production request throughput. Baseline samples show large outlier ranges (2 selectable: wall clock 541.41–2,098.67 ms; 16 selectable: 577.96–2,170.71 ms), so cross-round median ranges are reported. The Node version is one patch below the required `26.13.1`.

```powershell
git fetch origin pull/639/head
node scripts/benchmark-tier1-selection.mjs --scheduler-ref=96c8b19bd0cffef02470de5e625461ae04e4e2b0 --node-counts=256 --eligible-counts=2,16 --iterations=20000 --samples=9
node scripts/benchmark-tier1-selection.mjs --node-counts=256 --eligible-counts=2,16 --iterations=20000 --samples=9
```

## T01, T03, and T04 quota, concurrency, and retry closed loops

All validation below uses in-memory forged nodes and quota reports; it touches no provider, Cloudflare, KV, D1, or remote coordination service:

| Scope | Reproducible check | Acceptance evidence |
| --- | --- | --- |
| T01 quota reservation and settlement | `node scripts/check-free-tier-efficiency.mjs` | Trusted output-cap reservation; measured usage settles exactly once; pre-dispatch failures refund, post-dispatch failures do not; unknown token consumption makes the quota domain temporarily unselectable until a new report; request/token balances keep provider-reported and locally-estimated values separately; stale reservation sequences cannot overwrite newer feedback. |
| T01 capacity trends | Same | Two token-quota reports plus actual usage form consumption/recovery rates, projected exhaustion time, and sustainable throughput; the trend factor feeds the existing Tier 1 score, and unknown quota is never synthesized into positive headroom. |
| T01 window recovery | Same | After a quota-window reset or stale-report expiry, fresh account-level reports re-enter capacity forecasts; with no in-flight requests, available tokens are estimated from the latest account report, and unknown in-flight usage keeps the estimate unknown. |
| T02 completion latency | Same plus `node scripts/check-effective-model-reliability.mjs` | The deadline factor uses direct successful-request latency or TTFT; reciprocal concurrent-request throughput no longer stands in for per-request completion latency. |
| T03 concurrency closed loop | Same | Synthetic capacity ladders 2 and 8, startup bursts, overload shrinkage, cooldown, and gradual recovery; cross-credential shared quota domains share concurrency leases; double releases never reduce in-flight counts. |
| T03 lifecycle | Same, `node scripts/check-hedge-cancel.mjs`, `node scripts/check-two-tier-runtime.mjs` | Stream completion, broken streams, client cancellation, hedge-loser cancellation, and retry switching all verify lease release; every concurrency scope returns to zero. |
| T04 dynamic retry budget | `node scripts/check-independent-retry-budget.mjs` | Under identical hard caps, compares normal/independent domains, low success probability, low-confidence samples, low remaining capacity, short deadlines, amplified dispatch, protocol failures, and high realtime load; isolated domains deduplicate by quota domain, and slots release after budget refusal. |
| T04 failure domains | `node scripts/check-independent-retry-budget.mjs`, `node scripts/check-effective-model-reliability.mjs`, and the central AI Gateway test pack | The shared classifier computes Tier retry-credential, model-family fallback-credential, and provider domains separately; covers ordinary-5xx provider priority, Tier boundaries, no-alternative-provider fallback, and quota-domain isolation. |

Offline retry-budget observations: favorable independent domain 39, low success probability 33, low-confidence success samples 36, low capacity 34, tight deadline 36, amplified dispatch 36, protocol failure 37, high realtime retry load 0. These values are attainable budget slots under a fixed active-request count, not online retry success rates. The independent-domain cap, per-request slot idempotency, and no-retry for opaque/committed streaming output remain constrained by the regression scripts.

Concurrency control stays isolate-local, and quota-trend reads are only projections of existing local runtime state; no per-request remote-state calls were added. Synthetic fault-injection results do not represent real provider capacity; real post-overload recovery times, Cloudflare CPU, and cross-isolate concurrency still need controlled-environment evidence.
