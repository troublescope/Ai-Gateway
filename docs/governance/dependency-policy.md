# Dependency Policy

ai-gateway keeps the Worker runtime dependency surface intentionally minimal. When a dependency change affects packaging, protocol semantics, network behavior, or deployment tooling, treat it as a behavior-risk change.

## Dependency bots

`.github/dependabot.yml` currently checks:

- npm dependencies, monthly, at most 5 unmerged PRs;
- GitHub Actions, monthly, at most 5 unmerged PRs.

Security updates are not delayed just to maintain the monthly cadence.

## Update policy

### Patch and minor updates

A patch/minor dependency update may be merged when:

- required CI passes;
- the update introduces no known breaking behavior;
- the Worker bundle and deployment dry-run still work;
- the security impact is acceptable.

Whether updates auto-merge is a repository setting, not a premise of this policy.

### Major updates

A major-version update requires explicit review of breaking changes, Worker/runtime compatibility, configuration changes, and release impact. If public or operational behavior changes, update the relevant contract docs and `CHANGELOG.md`.

## Runtime dependencies

Prefer no runtime dependency when the web platform or a small local implementation suffices. A new runtime package needs a concrete reason, such as security, protocol correctness, or a large reduction in maintenance cost.

Do not add general frameworks, validation stacks, HTTP wrappers, or utility libraries merely for convenience.

## Lockfiles

- `package-lock.json` is under version control.
- CI uses `npm ci` for deterministic installation.
- Never hand-edit the lockfile.

## Workflow dependencies

Actions used by required workflows must be pinned to immutable commit SHAs. Updating an Action pin requires the same review discipline as other build/deployment dependencies.

## Deployment tooling

Wrangler is invoked as a pinned-version CLI, not installed as a production dependency. The canonical deployment wrapper is `scripts/cloudflare-wrangler.mjs`, which pins the Wrangler version and owns local deployment and migration behavior.

When the Wrangler version pin changes:

1. review Cloudflare breaking changes;
2. update every intentional repetition of the CLI version pin in repository tooling and scripts;
3. run `npm run validate:merge`, `npm run validate:deploy`, and `npm run check:deploy` as needed;
4. update operational docs if behavior or runtime requirements changed.

Do not claim in docs that `package.json` is the source of the Wrangler version unless Wrangler has actually migrated there.
