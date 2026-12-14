# GitHub Repository Settings

This document defines the **expected repository configuration**. GitHub Settings/API is the authority for whichever settings are actually in effect at any moment; this file is the reviewable target state.

## About (repository profile)

The description should explain operational value rather than enumerate every supported endpoint.

**Description**

The following English description matches `package.json`'s `description`; it is a GitHub About metadata value and therefore kept in English verbatim:

```text
AI API gateway on Cloudflare Workers that turns fragmented, failure-prone providers and keys into one stable OpenAI/Anthropic-compatible endpoint — maximizing low-cost capacity through smart routing and tiered failover.
```

**Topics**

Topics should balance project identity, ecosystem discoverability, and high-intent capability search. Avoid filling every slot with generic infrastructure terms or near-duplicate proxy labels.

The standard set (English identifiers, kept as-is):

```text
ai-gateway
anthropic-api
claude-code
cloudflare-workers
llm-gateway
llm-router
load-balancing
multi-provider
openai-api
openai-compatible
rate-limiting
```

This set keeps gateway/router terms because they represent different search habits, and keeps `multi-provider` because provider aggregation is the project's core trait. Unless the project positioning changes, broad or redundant terms such as `ai`, `llm`, `proxy`, `serverless`, `api-gateway`, `llm-proxy`, `openai-proxy`, and `llmops` are omitted.

Topics must describe already-implemented behavior, not visionary features.

**Homepage**

> https://api.135468.xyz/

The homepage is the public live gateway dashboard. It shows model availability, traffic/token activity, and client quick-start information without exposing the operator's private configuration or access-key group names.

The values above are the canonical About-metadata targets. When project positioning changes materially, update both this document and the GitHub metadata.

## Main-branch ruleset

Target: `main`.

Expected controls:

- a Pull Request is required before merging;
- review discussion threads must be resolved;
- the `validate-merge` status check must pass;
- linear history is required;
- force pushes are forbidden;
- branch deletion is forbidden.

A solo project's reviewer count should come from the actual Ruleset rather than being hardcoded in governance text. Quality rests mainly on executable checks and focused review.

## Pull Request merge strategy

Expected repository settings:

- squash merges allowed;
- merge commits disabled;
- rebase merges disabled;
- branches auto-deleted after merging where feasible.

This guarantees exactly one accepted commit per PR on `main` and makes stable-tag targets unambiguous.

## Required checks

| Check / workflow | Trigger | Role |
| --- | --- | --- |
| `validate-merge` | PR + push | Required merge gate for PRs |
| `validate-deploy` | main push, scheduled/manual CI | Full production validation; not a required check for PRs |
| Deploy workflow | after an eligible successful main CI, or manual Deploy | Production operation; not a required check for PRs |

Never configure Deploy as a required pre-merge check: it runs only after an accepted change enters `main`.

## Variables and Secrets

Non-sensitive deployment identifiers and runtime configuration live in repository **Variables** (`vars.*`); credentials live in **Secrets** (`secrets.*`).

- `CLOUDFLARE_ACCOUNT_ID`'s value is a Variable (the host repository's `vars.CLOUDFLARE_ACCOUNT_ID_SECONDARY`), not a Secret; but that name must be listed in `.github/deploy.secrets.allowed`, because central aliasing applies only to declared names.
- `CLOUDFLARE_API_TOKEN` is a **Secret** (`secrets.CLOUDFLARE_API_TOKEN`).

## GitHub Actions

Workflow permissions should stay minimal. Where feasible, required Actions pin to immutable commit SHAs.

Production changes are owned only by the deployment workflow. CI workflows should stay read-and-validate oriented and must never quietly deploy during scheduled/manual test runs.

## Dependabot

`.github/dependabot.yml` is the authority for dependency-update cadence. Current policy: npm and GitHub Actions tracked monthly, security fixes handled promptly.

## Security reporting

Keep GitHub private vulnerability reporting / Security Advisories available. Public Issues must contain no real credentials, authorization headers, private upstream URLs, request bodies, or privately-reportable exploitable details.

See [SECURITY.md](../../SECURITY.md).

## Discussions and Issues

Discussions may stay enabled for general project communication. Issues serve reproducible defects and focused feature requests, preferring the provided templates.

## Repository-metadata maintenance

When changing About description, topics, or homepage:

1. update the GitHub repository metadata;
2. update the canonical data blocks in this document in the same maintenance change;
3. keep `package.json` description/keywords and public README terminology semantically consistent where relevant.

About metadata belongs to project positioning and cannot replace architecture documentation.
