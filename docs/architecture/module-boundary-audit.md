# Module Boundary Audit

Baseline: `8e375078cbde553d91d71e1ed4784d790db2b390` (2026-09-16). This file keeps only baseline conclusions and still-valid boundary constraints; implementation history lives in Git.

All material P1/P2 ownership findings from the baseline audit are resolved. No duplicated path currently requires reintroducing a general framework.

## Tier 1 ownership

- `src/reliability/tier1-state.ts`: mutable model and account state
- `src/reliability/tier1-heat.ts`: provider-model heat and hedge pressure
- `src/scheduler/tier1-scoring.ts`: scoring formulas
- `src/scheduler/tier1-scheduler.ts`: eligibility, affinity, P2C, and slots

## Success finalization (success settlement and protocols)

- `src/request/attempt/success.ts` is a thin dispatcher; stream and object settlement belong to `success-stream.ts` and `success-object.ts` respectively.
- The cross-layer error vocabulary belongs to `src/types/upstream-processing.ts`; the reliability layer must never depend back on transport.
- `src/providers/registry.ts` is the single owner of provider wire and static-token protocol capabilities; unknown providers use the generic OpenAI Chat adapter.
- `src/conversion/matrix/` owns the Chat/Responses/Messages conversion IR; native requests never pass through the matrix.

## Automatic cooldown jitter

`src/reliability/cooldown-jitter.ts` computes only the ±10% jitter. Whether to jitter is the caller's decision; a provider-explicit `Retry-After` never participates in jitter.

## Intentional duplication (differences deliberately retained)

- `token-usage-store/queries.ts` and `upstream-queries.ts` answer delivered-request and physical-upstream-consumption questions respectively and must not merge merely because their SQL looks similar.
- OpenAI and Anthropic stream end/EOF rules differ; each keeps its own state machine.
- Model, policy, and protocol-fallback configuration parsers have different schemas and failure contracts; they are not abstracted into one generic parser.

The central test pack `action-worker:tests/packs/ai-gateway/governance-contract-test.mjs` locks the dependency directions above. Future deletions must be justified by call relationships and test evidence, not by line count.
