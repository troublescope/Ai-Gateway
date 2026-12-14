# Perception Center: Source Scope and Release Boundaries

This page records the Issue #350 source audit and offline-acceptance scope. The four compute Workers are Gateway, Inference, Perception, and Generation; the controlled statistics Operations belongs to the same deployment topology, so the read-only runtime inventory checks five Workers in total. This implementation has not been authorized for, nor executed as, a Cloudflare production release, Secret update, or traffic switch.

## Evidence-based scope matrix

| Scope | Current source contract and implementation | Perception handling |
| --- | --- | --- |
| Chat Completions | `image_url` in `messages[].content[]`; the OpenAI provider profile declares `imageInput: true` | Only native vision models declaring `capabilities.vision=true` may process images through Perception; text models receiving images return 400 directly |
| Responses | `input_image`, including the `content[]` form of messages in `input`; the OpenAI provider profile declares `imageInput: true` | Handed to Perception together with the existing execution ticket, budget, and response contract; the entry checks structure only and never reads or rewrites Base64/URL content |
| Anthropic Messages | `type: "image"` in `messages[].content[]`; the Anthropic provider profile declares `imageInput: true` | Native vision requests go through Perception; text-only models no longer auto-invoke vision models and never convert images to text |
| Providers not explicitly declaring image input | Generic OpenAI-compatible, Google, and image-generation providers have `imageInput: false` | Images are not sent; scheduling skips such providers. A model not explicitly declaring vision returns 400 |
| OCR | The existing catalog retains a `capabilities.ocr` field | No dedicated OCR endpoint or OCR-processing promise; the `ocr` field triggers no independent routing |
| Audio / Video | Existing node and protocol execution contracts are not extended by this feature | No independent audio/video routing, transcoding, task IDs, async state, cancellation, or recovery |

Provider profiles together with the existing wire-surface definitions are the eligibility basis; unknown providers use the conservative Generic profile. `capabilities.vision` is the explicit opt-in for vision-execution nodes; `modalities` is still not a routing authority. When the gateway receives an image it checks only whether the selected model explicitly declares `capabilities.vision=true`, then selects image-capable nodes via the existing provider profiles; explicit fallback routing among vision models remains usable. A text-only model returns `gateway_image_input_unsupported` directly even when a vision fallback model is configured, with no vision delegation or observed-text injection. Missing private-center binding or unsupported image format fails closed. The historical `vision_delegate` setting is temporarily ignored to avoid deployment interruption and should be removed from `AIG_MODELS_CONFIG`.

## Privacy and secret boundaries

- `ai-perception-center` is executed by `src/perception/perception-center-entry.ts`, with `workers_dev: false` and no routes, domains, public health endpoints, or extra public entry points.
- The gateway uses only `AIG_PERCEPTION_SERVICE` with the independent `AIG_PERCEPTION_AUTH_KEY` / `x-aig-perception-auth`. Inference's and Generation's auth headers and Secrets cannot substitute for it.
- Perception reuses the verified single-execution ticket, provider execution, protocol conversion, streams, deadlines, usage, and failure classification; before any provider request the center re-confirms model vision, the provider image contract, and the actual image structure.
- The public gateway still never loads `AIG_TIER{1,2}_CREDENTIALS_XX`; center credentials belong only to their own Cloudflare Worker Secrets. `AIG_ACCESS_KEY_<GROUP>` authorization is unchanged.
- The image recognizer reads only fixed JSON structure fields; it never parses, decodes, or copies large image payloads. When the center is unavailable it returns an explicit error and never bypasses the center to call providers directly.

## Sole release entry point and partial failure

Use only Action Worker's existing `scripts/deploy.sh` source-deployment service. After preparing identical-SHA private configurations for Inference, Perception, and Generation and recording the Gateway recovery baseline, publish the three centers in that order; read-only-verify each one's internal-auth Secret and actually-needed Tier credential shard names; then verify Gateway Secret names and the three exact Service Bindings; only then publish the Gateway and run the existing exact-SHA health check.

On first Secret bootstrap a new private Worker may already exist, but if any center lacks its internal-auth Secret or a required provider shard the flow must fail before the Gateway release. A protected `ai-gateway-ops` operator selects the Worker, configures the missing item through the existing single-Secret management flow, and re-runs the sole source-deployment entry with the same reviewed source SHA. Ordinary deployment reads Secret names only and never uploads or deletes Secret values to Cloudflare.

Multi-Worker release is not an atomic transaction. Failure logs list the centers and Gateway stage attempted in this run. If the Gateway has not published yet, the old Gateway configuration remains, but current bindings may already call updated Inference, Perception, or Generation; if Gateway publication or rollback errors, state must be treated as unknown. The flow never guesses or invokes an arbitrary "previous version" rollback of private centers. Operators must first verify each Worker's exact deployment identity through the protected metadata flow, then restore with a CI-passed, mutually compatible SHA and verify every Worker; until then never retry, switch traffic, or claim an overall rollback succeeded.

## Acceptance and security boundaries

The central Action Worker test pack covers real gateway requests, the Perception private binding, auth isolation, no-binding fail-closed behavior, text requests still using Inference, images to text-only models returning 400 immediately, native vision pass-through, Perception configuration filtering, Secret ownership, and deployment order. In-repository Wrangler dry-runs only build; the GET-only metadata inventory never calls the Secrets API or reads Secret values.

This task's CI/PR touches no Cloudflare. `.github/deploy.json` keeps `automatic: false`; do not update production Secrets, deploy Workers, change Service Bindings, migrate provider credentials, switch traffic, or alter Operations Cron/D1/KV. Production enablement still requires separate Secret bootstrap, protected read-only inventory, independent runtime verification, a compatible rollback plan, and deployment authorization.
