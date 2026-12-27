# Railway branch and pull request previews

## Approval summary

Add a reusable, opt-in Railway provider to the existing preview namespace. A trusted operator requests a permitted GitHub branch or same-project pull request. Devrouter resolves the exact commit, maps the reviewed alias to a dependency-complete graph and checks the operator's limits before passing the selection to an installed application adapter. PR comments require fresh authorization. Local routing and the Northflank and GitLab paths stay unchanged.

The approved package includes source, a disabled private-runner example, focused and packaged tests and draft delivery to main. No installation, publication, credentials, subscriptions or deployments are enabled. Account-specific Railway inventory, network enforcement, data templates, costs and absence still require separate live qualification.

## Execution details

The single Devrouter package on rs/railway-profile-previews precedes its consumer integration. Extend src/cli.ts and the GitHub reader. Add a Railway provider under src/core/preview/providers, a command adapter and tests. Keep GitHub authentication and provider transport on the trusted side. The versioned request binds repository, source, controller, manifest, profile, selected resource IDs, duration and quote. Validate authority before effects and recheck before allocation. Keep one application-owned durable Railway journal for reservation, stop, expiry and independently verified absence. Preserve ambiguous creates for operator reconciliation. ADR 0014 keeps remote controls separate from local profiles.

Exercise the CLI against synthetic branches and PRs, including omitted resources, control drift, identity, access and spend refusal. Exercise the packaged path with a disposable consumer and the real downstream recipe against synthetic external systems. Update docs/PREVIEWS.md and the example under assets/preview. Run release-independent checks and independent review. Report every missing live proof separately.

## Progress

27 December 2026. Starting from 03ca8db. The existing offline alias planner and GitHub admission reader provide the common foundation. The independent plan critique identified early stop, owner ambiguity, unbound creation and stale control files. The implementation uses the operator journal as the sole owner, durable stop requests, uncertain holds and exact control checks. Full cross-repository verification remains pending.
