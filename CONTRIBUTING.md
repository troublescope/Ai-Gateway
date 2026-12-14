# Contributing Guide

## 1. Change types

Commit and pull-request titles allow only three types.

### ❌ Wrong approach / counterexample

Using other types or icon prefixes.

```text
docs: update config guide
perf: optimize routing
:sparkles: add endpoint
```

### ✅ Correct approach / canonical example

Titles in English, fixed types.

```text
feat: add gateway endpoint
fix: correct retry behavior
chore: update configuration docs
```

Breaking changes use `!` or standard footnotes; no new types are added. The authoritative rules are in the [Action Worker change conventions](https://github.com/fongap-labs/action-worker/blob/main/docs/04_CHANGELOG_CONVENTIONS.md).

## 2. Changelog entries

Each entry describes exactly one actual change.

### ❌ Wrong approach / counterexample

Using Chinese entries or fragment directories (shown here as a legacy counterexample).

```text
changelog.d/fix-retry.md
- fix: Improve reliability
```

### ✅ Correct approach / canonical example

Update the English changelog directly, each summary at most eighty characters.

```markdown
## [Unreleased]

- Fixed: connection drops during gateway retries.
```

`feat` and `fix` must be recorded; `chore` may be omitted. Categories allowed only: Added, Fixed, Maintenance.

## 3. Development verification

Changes must pass the central tests and deployment checks.

### ❌ Wrong approach / counterexample

Skipping regression and deployment validation.

```text
edit router → merge directly
```

### ✅ Correct approach / canonical example

Install dependencies, then run the prescribed checks.

```bash
npm ci
npm run validate:merge
npm run check:deploy
```

Project tests are maintained by `fongap-labs/action-worker/tests/packs/ai-gateway/`; never move the test suite back into `scripts/`. Release versions are decided by maintainers, never auto-assigned by configuration files or changelogs.

## 4. Merge approach

Each merge request handles exactly one objective.

### ❌ Wrong approach / counterexample

One request mixing unrelated tasks.

```text
new routing protocol + page updates + full config cleanup
```

### ✅ Correct approach / canonical example

Create focused branches by the three types and merge through central gates.

```text
feat/routing-update
fix/retry-timeout
chore/docs-cleanup
```

Runtime, protocol, configuration, and deployment changes must synchronously update the project's authoritative docs; never unintentionally change routing, degradation, or security boundaries.

## 5. Security boundary

Never publish sensitive information publicly.

### ❌ Wrong approach / counterexample

Publishing credentials in logs or merge requests.

```text
Authorization: Bearer actual-secret
```

### ✅ Correct approach / canonical example

Submit evidence redacted; report vulnerabilities privately.

```text
Authorization: Bearer [REDACTED]
```

See the [security policy](SECURITY.md) for the disclosure flow and the [governance index](docs/governance/README.md) for product rules.
