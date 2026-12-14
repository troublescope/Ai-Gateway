# Default High and Elastic Reasoning

AI Gateway uniformly interprets an absent reasoning level, `default`, and `auto` as "aim for High"; explicit client Low/Medium/High/Max/Off takes priority. This policy expresses request intent only; it does not promise equal reasoning capability from every physical node.

## Execution boundaries

- The gateway does not filter model-fallback plans, shrink node candidates, or add retries merely because a request is High.
- The gateway passes request intent to the Inference/Perception centers through the authenticated private execution contract; ordinary client headers cannot forge it.
- A physical node that declares no `reasoning`: keep the native request, guess no parameters, and add no token budget.
- Only after a node declares `reasoning.mode` does the execution center inject the matching protocol parameters; Code/General classification and node selection are untouched.
- `budget` mode is enabled only with sufficient output budget and never raises `max_tokens` automatically. Explicit user-configured Thinking Budgets are preserved.
- Explicit Off is forwarded by the gateway as an independent intent; when protocol conversion loses the original `none`, an execution node with declared capability can still handle Off.

## Optional node declarations

The examples below show structure only and do not claim current nodes support these parameters. Fill them in only after verifying real provider capability.

```json
{
  "id": "example-node",
  "provider": "openai",
  "base_url": "https://provider.example/v1",
  "models": {"Max": "actual-model"},
  "reasoning": {
    "mode": "effort",
    "efforts": ["low", "medium", "high"]
  }
}
```

For the Anthropic protocol, after confirming support you may declare `{"mode":"adaptive","efforts":["low","medium","high"]}`, or a `budget` mode with a verified `high_budget_tokens`. No configuration changes a node's availability. Nodes supporting `none` mode strip incompatible reasoning parameters; that execution does not equal actually providing High reasoning.

## Client and model catalog

`GET /v1/models` adds `reasoning_policy` (High / best_effort), `reasoningEfforts`, and `reasoning_efforts`, derived from the current access key and node declarations. A logical model may connect to different physical models; the published optional levels are a requestable range, not a native-capability guarantee from every node.

When the client shows no reasoning menu it can still send ordinary requests; when it shows `Default`, High need not be injected explicitly. To turn reasoning off, explicitly send `none/off` or the protocol's `thinking.type=disabled`. If a client encodes Off and absent identically, the gateway cannot distinguish them; fix the client adapter.

## Acceptance

`npm run check:reasoning-policy` covers internal reasoning semantics, node adaptation, explicit Off, budget caps, and the private contract. After deployment, still verify with a real provider: throughput before/after, 422, 429, 503, output quality, and first-token latency. Never declare online High guaranteed from offline tests.
