# AGENTS.md

Guidance for agentic coders working in this repository.

## Setup docs

- [`docs/README.md`](./docs/README.md) (documentation map)
- [`docs/GETTING_STARTED.md`](./docs/GETTING_STARTED.md)
- [`docs/DEVCONTAINER.md`](./docs/DEVCONTAINER.md) (preferred: front a devcontainer via `runtime: proxy`)
- [`docs/REPO_ONBOARDING.md`](./docs/REPO_ONBOARDING.md)
- [`docs/knowledge/index.md`](./docs/knowledge/index.md) (OKF orientation and cross-cutting contracts)
- [`examples/routing/README.md`](./examples/routing/README.md)
- [`examples/devcontainer/README.md`](./examples/devcontainer/README.md)
- [`examples/workspace/README.md`](./examples/workspace/README.md)
- [`docs/project/`](./docs/project/) (dated active and delivered project records)
- [`docs/solutions/`](./docs/solutions/) (incident-derived lessons and prevention guidance)
- [`CHANGELOG.md`](./CHANGELOG.md)

## Documentation maintenance

Use [`docs/README.md`](./docs/README.md) to find the owning manual and
[`docs/knowledge/change-and-verification-map.md`](./docs/knowledge/change-and-verification-map.md)
to identify coupled evidence. Update only the affected authority instead of
copying behavior into every manual:

- Root `README.md` owns product orientation and the five-minute path.
- `docs/GETTING_STARTED.md` owns installation, machine setup, and the first route.
- `docs/REPO_ONBOARDING.md` owns consumer-repository configuration and verification.
- `docs/DEVCONTAINER.md` owns the managed devnet/proxy integration contract.
- `docs/WORKTREE_CLEANUP.md` owns the team-facing worktree cleanup procedure.
- Runnable `examples/*/README.md` files own their example-specific procedures.
- `docs/knowledge/**` owns cross-cutting architecture, lifecycle, integration, and change guidance; update a concept only for a material semantic change.
- `CHANGELOG.md` and `upgrade-prompts/*.md` own versioned release and adaptation guidance.

Keep links between authorities current. Do not restate historical project,
decision, or incident context in product manuals.

## Documentation policy

1. Product manuals (`README.md`, `docs/GETTING_STARTED.md`, `docs/REPO_ONBOARDING.md`, `docs/DEVCONTAINER.md`, `docs/WORKTREE_CLEANUP.md`, `docs/PREVIEWS.md`, and `examples/*/README.md`) and active knowledge must describe current state only.
2. `docs/project/**`, `docs/adr/**`, and `docs/solutions/**` are status-labelled records and may retain historical context.
3. Upgrade/migration/adaptation instructions belong only in `CHANGELOG.md` and `upgrade-prompts/*.md`.
4. Each release section in `CHANGELOG.md` must reference exactly one prompt file under `upgrade-prompts/<version>.md`.

## Repository knowledge

Use `docs/knowledge/index.md` for orientation, cross-cutting invariants, and links to canonical decisions and manuals. Verify current executable behavior in source code, tests, schemas, and configuration before changing it. When the knowledge layer conflicts with an executable artifact, the executable artifact wins; update or flag the affected concept in the same change. Human-authored concepts follow normal review. The bundle index is maintained with the concept set and is not an independent source of truth.

## Current product model

`devrouter` uses one local routing/profile config and a separate opt-in remote preview manifest:

- `.devrouter.yml` owns local routing and profile membership.
- `.devrouter.preview.yml` is read only by `preview` commands; see [Remote preview planning](docs/PREVIEWS.md).

Upgrade metadata for agent workflows is stored per repo in:

- `.devrouter.yml` (`devrouter.version` for `devrouter -V` / `devrouter upgrade`)

Supported routing:

- HTTP host-run apps
- HTTP docker apps
- HTTP proxy apps (`runtime: proxy`) — route to an already-running `upstream` (`host:port`); for a managed devcontainer, `ensure` also supplies the process helper and invokes the repository adapter before readiness. `upstream` may use the `${WORKSPACE}` token (substituted at runtime; rejected in `host`).
- TCP apps on shared protocol ports with TLS/SNI (`runtime: docker` or `runtime: proxy`; supported `tcpProtocol`: `postgres`, `redis`, `mariadb`, `mysql`)
- Dependency-only docker services (`kind: dependency`, non-routed)
- Managed devcontainer profiles: `managedRuntime` registers base services,
  optional Compose services, and repository-owned process markers; each profile
  selects apps, services, and processes independently while native clients keep
  the full source configuration.
- Automation profile plans: `profile plan` combines the side-effect-free
  profile resolver with a strict repository-owned contract of named literal
  arrays. Devrouter validates resource policy and emits bindings but never
  interprets or executes them.
- Workspace isolation: each managed linked worktree has a local Git token plus a durable owner record in the repository's Git common directory. First use reconciles persisted metadata, the exact-path owner record, and both provider registries; it preserves an established agreement, uses the readable sanitized identity when free, or claims a deterministic hash-suffixed fallback on collision before provider or route mutation. Later overrides may repeat but never rename it. When active, hosts auto-namespace (`web.localhost` → `web.<ws>.localhost`) and `${WORKSPACE}` upstreams substitute; managed `ensure` requires every HTTP/TCP proxy upstream to remain in that exact alias namespace. The committed `.devrouter.yml` is never rewritten (runtime config is in-memory).
- Workspace cleanup: `devrouter workspace cleanup` is a report-only, read-only report for managed linked workspaces. It always inspects local DevPod registration and runtime, defaults to `30d`, has no `--yes` or apply mode, and only enables origin/forge checks with `--check-merged`; activity is advisory and exact identity, runtime, checkout, route, lock, and integration blockers suppress destructive suggestions. Opt-in `--measure-size` adds per-workspace storage consumption without changing the report-only contract. `--all-worktrees` adds a Git-safety verdict for every linked worktree, and `--manifest [--output <file>]` emits a canonical reclaim manifest of quiet `RECLAIM` trees instead of the report; neither mutates repository or runtime state.
- Worktree reclaim: `devrouter workspace reclaim --manifest <file> --sha256 <hash>` is the only path that removes unmanaged worktrees. It is a dry run without `--yes`, applies only the approved manifest's exact candidates, and re-checks identity, verdict and the optional `--veto-command` inside each target's lifecycle lock (see [ADR 0011](docs/adr/0011-worktree-reclaim-outside-the-ledger.md)). Never add discovery, globbing or `--force` to it.
- Worktree trim: `devrouter workspace trim --manifest <file> --sha256 <hash>` removes only the existing ignored paths a trim manifest lists, which must match the repository's `worktrees.trim` declarations; there is no built-in trim list. It is a dry run without `--yes`, never follows symlinks, never removes a path outside the worktree or containing tracked files, and re-checks identity, the local safety verdict (trim patterns count as disposable), runtime and the veto or `--inactive-for` window (default `14d`) inside each target's lifecycle lock. Never add discovery or `--force` to it.
- Docker leftovers: `workspace cleanup --all-worktrees` lists Compose stacks whose containers all name one checkout below `<repo>/trees` (at least one provider-created, with `dev.containers.id`) that no longer exists, while no existing ancestor below `trees/` is itself a checkout, no Git worktree, ownership record or provider registration names or contains it, and every container is stopped. `--manifest --action leftover` writes a separate `docker-leftover-manifest` bound to the Docker daemon ID and the exact container IDs, `<project>_` volumes and anonymous volumes mounted only by the stack (each with `CreatedAt`), and unattached `<project>_` networks; `workspace leftover --manifest <file> --sha256 <hash>` is a dry run until `--yes`, re-derives each stack inside the Devsy then DevPod mutation locks, skips a changed stack, removes containers (the provider-created one last), then the listed volumes, then networks, treats already-absent members as done and writes receipts under the Git common directory. Volumes no container ties to a checkout, explicitly named volumes and volumes another stack mounts are never removed. `reclaim`, `trim`, `manifest select` and the skill's `manifest.py` reject this manifest kind.
- Managed lifecycle: use devrouter commands rather than raw DevPod mutations. A machine-global provider lock revalidates exact ID/path ownership around each action; managed-process reuse includes exact adapter bytes and allowlisted non-secret runtime identity; published route metadata and Traefik rendering share one canonical artifact.

## Supported command surface

- `devrouter init` (`--write-agents` / `--write-skill` optional; non-mutating by default)
- `devrouter -V` (`--repo <path>` optional; shows installed CLI version, local repo version, next upgrade target)
- `devrouter upgrade` (`[version]`, `--repo <path>` optional; lists targets or prints target adaptation prompt)
- `devrouter setup` (`--yes`, `--json`, `--repo <path>` optional; first-run machine setup plus structured diagnostics; `--idle-stop <duration|off>` installs or removes the macOS idle-stop launchd agent)
- `devrouter up`, `devrouter down`, `devrouter status`, `devrouter doctor` (alias: `devrouter verify`), `devrouter ls`, `devrouter open`, `devrouter logs`, `devrouter tls install`
- `devrouter ensure` (`[path]`, `--open`, `--repair`, `--json`), `devrouter stop` (`[path]`, `--delete`, `--json`), `devrouter exec` (`[path] -- <command...>`), `devrouter env` (`[path]`, `--json`, or `[path] -- <command...>` on the host)
- `devrouter preview start`, `status`, `stop`, `profiles`, `comment` and `closed` use a separately installed private Railway operator. See [Remote previews](docs/PREVIEWS.md).
- `devrouter preview init` and `plan` provide offline scaffolding/planning; `doctor --installation` checks reviewed policy offline. Explicit `state-init`, `handle-event` and `sweep --installation` use installed remote credentials/state; see `docs/PREVIEWS.md`.
- `devrouter profile resolve` (`--repo`, `--profile`, `--json`), `devrouter profile plan` (`--repo`, `--profile`, `--contract`, `--output`, `--json`)
- `devrouter repo init`, `devrouter repo inspect` (`--json`), `devrouter repo devcontainer write` (`--dry-run`, `--yes`, `--json`), `devrouter repo devcontainer verify` (`--live`, `--yes`, `--json`), `devrouter repo agents`
- `devrouter harness gate` (`--repo`, `--wait-budget-ms`, `--json`; agent-harness `PreToolUse` hook)
- `devrouter app add` (`--kind app|dependency`), `devrouter app ls`, `devrouter app run` (`--env`, `--workspace`), `devrouter app exec` (`--shell`, `--env`, `--workspace`), `devrouter app rm` (`--keep-config`)
- `devrouter workspace up` (`<branch>`, `--path`, `--no-devpod`, `--open`), `devrouter workspace ensure` (`[path]`, `--open`, `--repair`, `--json`, compatibility alias), `devrouter workspace ls` (`--json`), `devrouter workspace cleanup` (`--repo`, `--inactive-for` default `30d`, `--check-merged`, `--measure-size`, `--all-worktrees`, `--manifest`, `--action reclaim|trim|leftover`, `--output`, `--json`, report-only), `devrouter workspace idle` (`--repo`, `--idle-for` default `30m`, `--stop`, `--json`; read-only without `--stop`), `devrouter workspace pin` (`[path]`, `--off`, `--json`), `devrouter workspace manifest hash|select` (`<file>`, `--expected-sha256`, `--id`), `devrouter workspace reclaim` (`--manifest`, `--sha256`, `--max-age` default `24h`, `--inactive-for` default `24h`, `--veto-command`, `--yes`, `--json`), `devrouter workspace trim` (`--manifest`, `--sha256`, `--max-age` default `24h`, `--inactive-for` default `14d`, `--veto-command`, `--yes`, `--json`), `devrouter workspace leftover` (`--manifest`, `--sha256`, `--max-age` default `24h`, `--yes`, `--json`), `devrouter workspace stop` (`<workspace|branch>`), `devrouter workspace down` (`<workspace|branch>`, `--keep-worktree`), `devrouter workspace gc` (`--json`, `--yes`), `devrouter workspace journal settle` (`[path]`, `--json`)
- `devrouter capacity reconcile` (`--yes`, `--json`; replaces a provably absent capacity ledger with a fresh empty baseline once no journal-visible charge remains)

## Repository map

- `src/cli.ts`: command registration (lazy-loaded handlers)
- `src/core/ai-prompt.ts`: canonical AI onboarding prompt template + command intents
- `src/core/upgrade.ts`: repo version metadata + `upgrade-prompts/*.md` resolution for upgrade flows
- `src/core/agents-md.ts`: idempotent AGENTS.md section writer + skill file distributor for repo discoverability
- `src/commands/repo-agents.ts`: `devrouter repo agents` command handler
- `src/commands/repo-inspect.ts`: `devrouter repo inspect` command handler
- `src/commands/repo-devcontainer.ts`: `devrouter repo devcontainer write/verify` command handlers
- `src/core/devcontainer-verify.ts`: devcontainer onboarding verification report builder
- `src/commands/upgrade.ts`: `devrouter upgrade` command handler
- `src/commands/version.ts`: `devrouter -V` version summary command handler
- `src/commands/setup.ts`: `devrouter setup` command handler
- `src/core/doctor.ts`: diagnostic report engine for global + repo checks
- `src/core/setup.ts`: first-run setup orchestration for devrouter-owned machine state
- `src/core/tool-diagnostics.ts`: shared external-tool checks for Docker Compose, mkcert, DevPod, and Node/pnpm
- `src/core/devcontainer-diagnostics.ts`: static devcontainer alias/port/upstream checks used by doctor
- `src/core/repo-inspect.ts`: read-only repo stack inspector for agent onboarding facts
- `src/core/devcontainer-write.ts`: conservative devcontainer scaffold planner/writer
- `src/core/status.ts`: status collection + readiness insights
- `src/core/docker-error-guidance.ts`: shared Docker failure message enrichment (including disk-space guidance)
- `src/core/repo-config.ts`: `.devrouter.yml` schema + strict validation; workspace runtime config (`loadRuntimeConfig()`, `applyWorkspace()`, `namespaceHost()`, `${WORKSPACE}` upstream substitution)
- `src/core/workspace.ts`: workspace token resolution (`resolveWorkspace()`, `wsFromBranch()`, linked-worktree detection)
- `src/core/workspace-lifecycle.ts`: `devrouter workspace up/ls/stop/down` engine (worktree creation, reversible stop, fail-closed teardown, lifecycle locking)
- `src/core/workspace-ownership.ts`: durable Git-common-dir owner records and live Git/DevPod ownership classification
- `src/core/workspace-cleanup.ts`: report-only activity, checkout, identity, route, and integration evidence for managed linked workspaces
- `src/core/workspace-idle.ts`: read-only idle classification of running managed environments from Traefik access-log, provider activity-file, journal, and route evidence
- `src/core/idle-sweep.ts`: opt-in launchd agent for `workspace idle --stop` (plist rendering, install/removal, last-sweep record, doctor check)
- `src/core/workspace-consumption.ts`: opt-in worktree disk walk and Docker container/image size attribution for cleanup reports
- `src/core/workspace-gc.ts`: dry-run-first cleanup for exact ledger-owned missing workspaces
- `src/core/worktree-trim.ts`: trim manifests (declared `worktrees.trim` paths of quiet trees) and guarded trim apply sharing reclaim's preflight, receipts and outcome codes
- `src/core/worktree-reclaim.ts`: canonical reclaim manifests shared with the `worktree-reclaim` skill, and guarded manifest apply with veto, receipts and outcome codes
- `src/core/forge-changes.ts`: one GitHub/GitLab pull or merge request listing per run, with bounded retries
- `src/core/devpod-mutation.ts`: machine-global serialization boundary for ownership-proven DevPod provider mutations
- `src/core/workspace-ensure.ts`: fail-closed `workspace ensure` engine (exact-path DevPod discovery/start, runtime proof, atomic route reconciliation)
- `src/core/reliability-model.ts`: pure reliability transition model (journal rollover, interrupted-ensure reconciliation, settlement)
- `src/core/workspace-journal-settle.ts`: `devrouter workspace journal settle` engine (first-class settlement of a provably lost lifecycle worker)
- `src/core/capacity-store.ts`: capacity ledger classification, settlement, durable loss witness, and locked lost-history reconciliation
- `src/commands/capacity.ts`: `devrouter capacity reconcile` command handler
- `src/core/harness-gate.ts`: harness tool-call deferral while a checkout's durable lifecycle phase is transitional
- `src/core/harness-continuation.ts`: durable per-checkout ledger of gated harness calls that refuses a re-delivered `tool_use_id`
- `src/commands/harness.ts`: `devrouter harness gate` command handler
- `src/core/managed-post-start.ts`: managed-adapter migration guard plus runtime-only process-helper delivery and invocation in the exact validated container
- `src/core/environment-stop.ts`: non-destructive exact-checkout stop lifecycle
- `src/core/devpod-exec.ts`: locked, exact-path one-shot DevPod execution
- `src/core/host-env.ts`: read-only checkout host environment report (namespaced URLs, routed and exact-identity loopback TCP endpoints, CA path) and its `DEVROUTER_*` variable mapping
- `src/commands/env.ts`: `devrouter env` report and argv-safe host command execution
- `src/commands/workspace.ts`: `devrouter workspace` command handlers
- `src/core/concurrency.ts`: concurrent run guard (`assertAppNotRunning`) + stale route eviction (`evictStaleHostRoutes` for dead PIDs; `evictOrphanedWorkspaceRoutes` for removed-worktree proxy routes)
- `src/core/app-run.ts`: runtime orchestration, `startAppDependencies()` helper, `runConfiguredApp()`, `execWithAppEnv()`
- `src/core/docker-run.ts`: cached compose overlay generation, compose up, `queryMappedPort()`, `queryRunningComposeServices()` (routed apps get Traefik labels; `kind=dependency` services are left as-is)
- `src/commands/app-exec.ts`: `devrouter app exec` command handler
- `src/core/routes.ts`: discover HTTP + TCP routes from labels
- `src/core/router.ts`: shared Traefik stack/files under `~/.config/devrouter`
- `src/core/host-routes.ts`: locked host-route state, versioned canonical Traefik metadata/rendering, durable atomic publication, and compatibility recovery
- `src/core/host-port-claims.ts`: admission-time fixed host-port binding resolution, live holder inspection/attribution, and the conflict refusal for managed ensure plus the `repo.host-port-claims` doctor check
- `src/core/traefik-route-health.ts`: file-provider router proof, serialized one-restart recovery, and fail-closed diagnostics
- `src/core/paths.ts`: path traversal guard (`assertPathWithinRepo`) for repo-scoped file references
- `src/core/tls.ts`: mkcert integration, SAN coverage checks, and TLS enablement/refresh
- `src/commands/logs.ts`: `devrouter logs` command handler (Traefik log access)
- `src/core/output.ts`: human table + JSON output
- `src/types.ts`: shared types
- `examples/routing/.devrouter.yml`: complete sample config for host+docker+postgres routing
- `examples/workspace/`: runnable workspace-isolation showcase (`${WORKSPACE}` proxy upstream + workspace lifecycle over two real git worktrees; `run.sh` brings up two namespaced hosts and prints the proof)
- `examples/devcontainer/`: live DevPod/devcontainer showcase with app + Postgres proxy routes and static/live verify evidence
- `scripts/smoke-routing.sh`: end-to-end routing smoke script
- `scripts/smoke-devcontainer.sh`: live DevPod/devcontainer smoke script
- `scripts/package-smoke.sh`: isolated packed CLI distribution smoke
- `scripts/qualify-harness-journey.sh`: two-environment agent journey over the
  real Claude Code hook and a mock Messages API (deferral, one refusal, protected
  neighbour, cancelled wait with a refused re-delivery), asserting zero agent
  infrastructure repair and clean checkouts;
  `DR_JOURNEY_EVIDENCE` writes a sanitized run summary, and exit 3 means a
  prerequisite was unavailable, so a skip is never read as a pass
- `scripts/qualify-killed-runtime-recovery.sh`: container-local death cells for a
  routed Docker application (SIGKILL without OOM, then a kernel OOM kill under a
  64 MB limit), asserting the death is not reported as healthy, the container and
  its route are retained instead of silently recreated, no devrouter output
  claims an OOM classification, and the ordinary restart/release paths recover;
  exit 3 means a prerequisite was unavailable, so a skip is never read as a pass
- `scripts/qualify-lifecycle-cohorts.ts`: stopped-resume and fault-recovery
  cohorts on one disposable devsy-managed checkout, recording wall time, the
  streamed phase timeline, peak CLI memory, container memory at readiness and
  first-attempt exit codes while reading container identity, retained data and
  adapter invocations from Docker; exit 3 means a prerequisite was unavailable,
  so a skip is never read as a pass
- `scripts/qualify-process-preparation.ts`: preparation reuse for a
  repository-owned process in a routed consumer, covering cold preparation,
  unchanged reuse, a changed runtime identity, a stopped resume, an unowned
  process refusal, the stop-then-ensure recovery and an externally pruned
  container population, with preparation counts and process identity read inside
  the container and the route fetched as an independent readiness proof; exit 3
  means a prerequisite was unavailable, so a skip is never read as a pass
- `scripts/qualify-profile-alternation.ts`: supported profile changes and
  host/container alternation on one disposable devsy-managed checkout, covering
  a cold lean profile, a warm profile-service addition, an ownership-proven drop
  that must leave a foreign service container untouched, host and container
  installs isolated by a named `node_modules` volume, an undefined-profile
  refusal, a warm re-addition and a stopped resume; container identity, creation
  timestamp, service population, owned volumes and install trees are read from
  Docker and the route is fetched as an independent readiness proof; exit 3
  means a prerequisite was unavailable, so a skip is never read as a pass
- `scripts/check-docs-policy.sh`: docs-policy guard for product-doc drift and changelog prompt reference integrity
- `upgrade-prompts/*.md`: versioned agent adaptation prompts consumed by `devrouter upgrade`
- `.agents/skills/devrouter/SKILL.md`: bundled skill (reference copy; embedded in CLI for distribution)
- `.agents/skills/devcontainer-onboarding/SKILL.md`: skill for agents onboarding a repo to a self-contained devcontainer + proxy-only routing (`GOTCHAS.md`, `REFERENCE.md`, `references/*` templates)
- `src/core/__tests__/paths.test.ts`: unit tests for path traversal guard
- `src/core/__tests__/repo-config.test.ts`: unit tests for `.devrouter.yml` schema validation
- `src/core/__tests__/routes.test.ts`: unit tests for route discovery and resolution
- `src/core/__tests__/ai-prompt.test.ts`: unit tests for onboarding prompt/schema consistency
- `src/core/__tests__/agents-md.test.ts`: unit tests for AGENTS/skill file writers
- `src/core/__tests__/workspace.test.ts`: unit tests for workspace token resolution + worktree detection
- `src/core/__tests__/workspace-lifecycle.test.ts`: unit tests for `devrouter workspace up/ls/stop/down` orchestration (identity persistence, create-only mode, serialized fail-closed teardown)
- `src/core/__tests__/workspace-ownership.test.ts`: unit tests for owner records and `present`/`missing`/`locked`/`conflict` classification
- `src/core/__tests__/workspace-consumption.test.ts`: unit tests for the worktree walk (hardlinks, symlinks, deadline, unreadable and vanishing paths) and two-phase container attribution
- `src/core/__tests__/devpod-environment.test.ts`: unit tests for container inspection argv, keeping the unsized hot path free of `--size`
- `src/core/__tests__/workspace-gc.test.ts`: unit tests for dry-run and exact-evidence garbage collection
- `src/core/__tests__/workspace-ensure.test.ts`: unit tests for exact-path DevPod ownership, one-time recreate, proof failures, and route replacement
- `src/core/__tests__/reliability-liveness.test.ts`: saturated-journal liveness property tests (incident crash repro + randomized walks)
- `src/core/__tests__/workspace-journal-settle.test.ts`: unit tests for journal settlement under worker-loss proof
- `src/core/__tests__/harness-gate.test.ts`: unit tests for the phase table, deferral, budget exhaustion and evidence handling
- `src/core/__tests__/harness-continuation.test.ts`: unit tests for the continuation ledger (claims, replays, settlement, expiry, bounds and unsafe evidence)
- `src/commands/__tests__/harness.test.ts`: unit tests for the hook payload, output contracts and progress output
- `src/core/__tests__/doctor.test.ts`: unit tests for diagnostics (TLS, Postgres credential checks, host-command wrapper precedence, TLS host coverage)
- `src/core/__tests__/docker-error-guidance.test.ts`: unit tests for disk-space remediation messaging
- `src/core/__tests__/app-run-exec.test.ts`: unit tests for argv-safe `devrouter app exec`, shell mode guard, per-dep env vars, config-level envMap, exec dependency ownership teardown, and SM `{env}` template resolution
- `src/core/__tests__/tls.test.ts`: unit tests for TLS SAN parsing, wildcard coverage, and host preservation logic
- `src/core/__tests__/host-port-claims.test.ts`: unit tests for the fixed-port resolver, conflict matching, holder attribution, and evidence-failure refusals
- `src/commands/__tests__/ensure.test.ts`: unit tests for ensure host-port refusal output (JSON shape, human attribution, exit codes)
- `src/core/__tests__/host-env.test.ts`: unit tests for env report namespacing and fail-closed loopback attribution
- `src/commands/__tests__/env.test.ts`: unit tests for env invocation parsing, variable mapping, and host command exit codes
- `src/commands/__tests__/init.test.ts`: unit tests for `devrouter init` side-effect contract
- `src/commands/__tests__/open.test.ts`: unit tests for `devrouter open` app-name fallback behavior
- `src/commands/__tests__/repo-init.test.ts`: unit tests for `devrouter repo init` metadata initialization behavior
- `src/commands/__tests__/repo-agents.test.ts`: unit tests for `devrouter repo agents` behavior
- `src/commands/__tests__/upgrade.test.ts`: unit tests for `devrouter upgrade` and `devrouter -V`
- `src/core/__tests__/upgrade.test.ts`: unit tests for version metadata + prompt-file parsing
- `vitest.config.ts`: Vitest configuration
- `biome.json`: formatting, linting, and import-order configuration
- `knip.json`: unused file/dependency and unresolved import checks
- `.pre-commit-config.yaml`: local Biome, Knip, Gitleaks, and basic file guards

## Non-negotiable constraints

1. Router/global artifacts must remain under `~/.config/devrouter`.
2. `.devrouter.yml` owns local routing/profile configuration; only remote `preview` commands read `.devrouter.preview.yml` (ADR 0014).
3. No global repo registry.
4. Keep `.localhost` as hostname convention.
5. Keep Traefik ownership of `80/443/5432`.
6. Postgres TCP hostname multiplexing remains TLS-required.

## Security constraints

1. `.devrouter.yml` paths (`composeFiles`, `hostRun.cwd`) must not escape repo root — enforced by `assertPathWithinRepo` in `src/core/paths.ts`.
2. Hostnames must match `VALID_HOSTNAME_RE` (lowercase alphanumeric + hyphens + `.localhost` suffix). No underscores. Namespaced hosts (`web.<ws>.localhost`) are produced by inserting the sanitized token label; `${WORKSPACE}` is rejected in `host` (only allowed in `upstream`).
3. Dependency graphs are validated for cycles at resolution time (`resolveAppDependencies`).
4. `shell:true` in host-run spawn is intentional (same trust model as npm scripts / docker-compose). Command length capped at 4096 chars.
5. Workspace tokens are sanitized via `wsFromBranch()` (lowercase, non-alphanumeric → `-`, capped at 32 chars) before use in hostnames/aliases. `devrouter workspace` spawns git/devpod argv-safe (no shell-string interpolation of branch/token).

## Architecture patterns

- **Command pattern**: thin `src/commands/*.ts` handler imports a core function from `src/core/*.ts`. Keep handlers minimal.
- **Dep lifecycle**: `startAppDependencies()` in `app-run.ts` is the reusable helper for starting deps, resolving env vars, and returning a `stopDeps()` cleanup. `devrouter app run` stops auto-started docker deps when a host app exits, but docker app targets remain running until explicit cleanup; `devrouter app exec` uses ownership-aware teardown (stop only deps started by that exec call) and falls back to non-destructive cleanup if ownership detection is unavailable. Any new command needing resolved dep env should call this.
- **Port mapping**: `queryMappedPort()` in `docker-run.ts` calls `docker compose port` to discover random host ports. `prepareDockerOverlay()` accepts `publishTcpPorts` to auto-publish `0:<internalPort>` for TCP deps.
- **Dependency-only apps**: `kind=dependency` entries are Docker-only and do not expose routes; they can be auto-started/stopped only through dependency graphs (not direct `run`/`exec`/`open` targets).
- **Env injection**: TCP deps get per-dep deterministic vars: `{PREFIX}_HOST`/`_PORT`/`_URL`/`_SHADOW_URL` (where `{PREFIX} = dep.name.toUpperCase().replace(/-/g, "_")`). Protocol-specific URLs: postgres (`postgres://prisma:prisma@...`), redis (`redis://...`), mysql/mariadb (`mysql://root@...`). Config-level `envMap` on dependency references aliases these to project-specific names (e.g. `DATABASE_URL: DB_URL`). Aliases are applied in `startAppDependencies()` and become part of `depEnv` — they flow through SM re-injection and `buildExecEnvironment()` automatically.
- **Workspace runtime config**: `loadRuntimeConfig(repoPath, workspaceOverride?)` resolves the workspace token (`resolveWorkspace`) and returns `applyWorkspace(config, ws)` — a deep-cloned, in-memory config with namespaced hosts, `${WORKSPACE}` upstreams substituted (re-validated), and per-workspace docker `router` keys. The committed `.devrouter.yml` is never rewritten. All read paths (`status`, `doctor`, `open`, `app-run`) load through this; the resolved workspace threads down to `upsertHostRoute` as `HostRouteState.workspace` so teardown/GC can filter by tag without re-reading config.
- **Environment lifecycle**: run one-time `setup`, then use `ensure <path>` for both primary and linked checkouts; never branch manually on checkout kind or use live verify as startup. Managed consumer images contain no devrouter artifact: after exact-container proof, `ensure` delivers its matching helper to a runtime-only path and invokes the repository-owned adapter before atomically replacing routes. `stop <path>` is non-destructive, and `exec <path> -- <command...>` runs only in an already-running exact DevPod. `workspace up` creates linked worktrees; destructive `workspace down/gc` remains ledger-scoped and never targets the primary checkout; `workspace reclaim` acts only on an approved manifest's exact candidates.
- **Route generation proof**: a routed application may legitimately return HTTP 404, so application readiness alone cannot prove that Traefik applied the generated file. Managed route replacement and cleanup check that exact desired HTTP/TCP `@file` router names are present and exact removed names are absent through Traefik's bounded localhost API, wait for normal hot reload, then serialize one exact Traefik restart and fail closed if the live generation still does not match.
- **Managed profile lifecycle**: the source `devcontainer.json` is the native full view; managed `ensure --profile <name>` derives an ignored sibling that changes only `runServices`, keeps the primary/base services, and reconciles optional services and process markers independently. Warm transitions retain the exact DevPod and volumes, never rerun post-create or use broad recreation/down, stop dropped resources only after exact ownership proof, and publish routes last. `status` and `doctor` report desired, active, and drift state without values.
- **Automation profile plans**: `src/core/profile-plan.ts` validates one
  repository-relative version-1 contract against the exact profile report and
  emits deterministic named literal arrays. Consumers own binding semantics and
  command launch; Devrouter performs no shell, template, environment, or runtime
  evaluation. ADR 0007 owns this boundary.
- **Workspace cleanup**: `workspace cleanup --repo <repo> --inactive-for 30d --json` reports orthogonal ownership (`present|missing|locked|conflict`), DevPod registration, runtime (`running|stopped|busy|not-found|absent|unknown`), checkout, advisory activity, route, and integration states plus exact suggestions; it never mutates DevPod, routes, ownership, Git, Docker, application processes, worktrees, or branches and has no `--yes`. It always reads local DevPod registration/status; `--check-merged` alone enables read-only origin and matching GitHub/GitLab checks. `not-found` is positive stale-runtime evidence after Docker pruning, while busy or unavailable evidence remains fail-closed. `workspace gc` is a non-mutating report by default and `--yes` deletes only exact ledger-owned missing/prunable DevPods and routes, then their records, never Git worktrees, branches, or prune state. Exact stale registration deletion requires expected-ID `NotFound` proof and ownership revalidation before a forced retry. DevPod `lastUsed` remains advisory.
- **Workspace consumption**: `--measure-size` is opt-in because it walks each worktree and runs `docker ps` / `docker inspect --size`; the report stays read-only. `measureWorktreeConsumption()` in `src/core/workspace-consumption.ts` sums `stat.blocks * 512` like `du -sk` (hardlinks once, no symlink descent, bounded by a deadline), and `measureContainerConsumption()` attributes containers in two passes — a plain inspect for attribution via `workspaceAppContainers()`, then a sized inspect of only the attributed IDs, since sizing costs the daemon a filesystem walk per container. `containerWritable` (`SizeRw`) and `worktree` are reclaimable and sum into `reclaimable`; `imageShared` (`SizeRootFs - SizeRw`) is not, and overlaps across rows. Every untrustworthy figure is `unknown` with a reason rather than a partial or zero total, while a workspace with no attributed container is a measured `0`.

- **Secret-manager precedence diagnostics**: `devrouter doctor` emits `repo.host-command-env-precedence` for host apps with postgres deps when `DATABASE_URI`/`DATABASE_URL` is assigned before a `run --` wrapper boundary.
- **TLS host coverage**: `startAppDependencies()` in `app-run.ts` calls TLS coverage refresh for all configured repo hosts when TLS is enabled. `devrouter doctor` emits `repo.tls-host-coverage` when configured hosts are not covered by current cert SANs.
- **SM env override**: `secretManager.command` supports `{env}` template placeholders resolved by `resolveSmCommand()` in `app-run.ts`. `defaultEnv` provides the config-level fallback; `--env` CLI flag overrides at runtime. Resolution happens at usage sites in `execWithAppEnv` and `runHostApp` before passing to `wrapWithSecretManager`.

## Release checklist

1. Commit all implementation changes (fix/feature commits first, separate from release commit).
2. Bump `version` in `package.json` to `0.0.X`.
3. Bump `devrouter.version` in `examples/routing/.devrouter.yml` and `examples/devcontainer/.devrouter.yml` to `0.0.X`.
4. Add `[0.0.X]` section in `CHANGELOG.md` between `[Unreleased]` and previous release. Include `### Agent Adaptation Prompt` referencing `./upgrade-prompts/0.0.X.md`.
5. Create `upgrade-prompts/0.0.X.md` with: changes summary, task (bump version, schema migration if any, refresh artifacts), validation steps, report template.
6. Update `.agents/skills/devrouter/SKILL.md` and `src/core/ai-prompt.ts` to reflect any schema, env injection, CLI flag, or config changes in this release. Run `ai-prompt.test.ts` to verify consistency.
7. Run validation checklist (below).
8. Commit all release artifacts in a single conventional commit: `chore(release): prepare <summary>`.

## Validation checklist

1. `pnpm check:docs-policy`
2. `pnpm check:knowledge`
3. `pnpm check`
4. `pnpm knip`
5. `pnpm typecheck`
6. `pnpm test`
7. `pnpm build`
8. `pnpm test:package`
9. `devrouter setup --repo ./examples/routing --yes --json`
10. `devrouter doctor --repo ./examples/routing`
11. `devrouter repo inspect --repo ./examples/routing --json`
12. `pnpm routing:smoke` for full route showcase/regression smoke
13. `pnpm devcontainer:smoke` when DevPod is available for live devcontainer verification
14. `pnpm devcontainer:smoke down` after live devcontainer verification
15. `pnpm qualify:harness-journey` when the Claude Code CLI is available, for the
    two-environment agent journey (deferral, one refusal, protected neighbour,
    cancelled wait)
16. `pnpm qualify:killed-runtime` when Docker and the mkcert root CA are available,
    for the container-local SIGKILL and OOM cells
17. `pnpm qualify:cohorts` when Docker and the devsy provider are available, for
    the stopped-resume and fault-recovery lifecycle cohorts
18. `pnpm qualify:preparation` when Docker and the devsy provider are available,
    for preparation reuse, unowned-process refusal and recovery in a routed
    consumer
19. `pnpm qualify:profiles` when Docker and the devsy provider are available,
    for profile changes, host/container alternation and the undefined-profile
    refusal on one managed checkout
20. Update docs for any behavior/surface changes
