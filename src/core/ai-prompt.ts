import {
  DEP_ENV_SUFFIXES,
  DEPENDENCY_ONLY_RUNTIME,
  formatSupportedProtocolsForRuntime,
  formatSupportedTcpProtocols,
  POSTGRES_DEPENDENCY_SHADOW_URL_TEMPLATE,
  POSTGRES_DEPENDENCY_URL_TEMPLATE,
  SECRET_MANAGER_ENV_PLACEHOLDER,
  SUPPORTED_PROTOCOLS,
  SUPPORTED_RUNTIMES,
  SUPPORTED_TCP_PROTOCOLS,
  WORKSPACE_PLACEHOLDER,
} from "./capabilities";
import { resolveRepoPath } from "./repo-config";

export type InitPromptOptions = {
  repo?: string;
  entriesJson?: string;
};

export type CommandIntent = {
  command: string;
  purpose: string;
};

export const COMMAND_INTENTS: CommandIntent[] = [
  {
    command: "devrouter init",
    purpose: "Print the AI onboarding prompt template for a repository (non-mutating by default).",
  },
  {
    command: "devrouter -V",
    purpose: "Show installed CLI version, local repo version, and next upgrade target.",
  },
  {
    command: "devrouter upgrade [version]",
    purpose:
      "Show upgrade targets from .devrouter.yml devrouter.version and print target adaptation prompt.",
  },
  {
    command: "devrouter setup",
    purpose: "Run first-time devrouter machine setup and report structured diagnostics.",
  },
  {
    command: "devrouter up",
    purpose: "Start shared Traefik and ensure the shared devnet network.",
  },
  { command: "devrouter down", purpose: "Stop the shared Traefik router stack." },
  {
    command: "devrouter status",
    purpose: "Show router/container/network/TLS health and bound ports.",
  },
  {
    command: "devrouter doctor",
    purpose: "Run deep diagnostics across global router state and repo config.",
  },
  {
    command: "devrouter ls",
    purpose: "List active HTTP and TCP routes resolved by devrouter.",
  },
  {
    command: "devrouter open <name>",
    purpose: "Open HTTP routes or print connection hints for TCP routes (match app/service/host).",
  },
  {
    command: "devrouter tls install",
    purpose: "Install mkcert certs and enable TLS/HTTPS for local routing.",
  },
  {
    command: "devrouter repo init",
    purpose: "Create `.devrouter.yml` in a target repository.",
  },
  {
    command: "devrouter repo inspect",
    purpose:
      "Inspect package, scripts, compose services, env names, devcontainer, devrouter config, and agent guidance for onboarding.",
  },
  {
    command: "devrouter repo devcontainer write",
    purpose:
      "Dry-run or write conservative managed Node/pnpm/Postgres devcontainer/devrouter scaffold files.",
  },
  {
    command: "devrouter repo devcontainer verify",
    purpose: "Emit static onboarding evidence, or live route probes with --live --yes.",
  },
  {
    command: "devrouter app add",
    purpose: "Add or update one app entry in `.devrouter.yml`.",
  },
  { command: "devrouter app ls", purpose: "List app entries from `.devrouter.yml`." },
  {
    command: "devrouter app run [--env <env>]",
    purpose:
      "Run one configured app and reconcile its route at runtime (--env overrides SM defaultEnv).",
  },
  {
    command: "devrouter app exec [--shell] [--env <env>]",
    purpose:
      "Run a one-shot command with resolved dependency env vars (env aliasing via config-level envMap).",
  },
  {
    command: "devrouter app rm [--keep-config]",
    purpose:
      "Remove one app entry from `.devrouter.yml` and free its route. `--keep-config` frees only the live route/hostname (e.g. to release one claimed by another repo) and leaves the config file untouched.",
  },
  {
    command: "devrouter repo agents",
    purpose:
      "Write/update devrouter section in the repo's AGENTS.md and install the devrouter skill.",
  },
  {
    command:
      "devrouter ensure [path] [--profile <name>] [--variant <name>] [--repair | --initialize-new | --replace-app] [--open] [--json]",
    purpose:
      "Canonical startup and proof for an exact primary or linked checkout; atomically publishes routes after readiness.",
  },
  {
    command: "devrouter profile resolve --repo <path> [--profile <selection>] [--json]",
    purpose:
      "Resolve exact profile resources without starting or inspecting a runtime; fail closed on invalid selections or unknown report schemas.",
  },
  {
    command:
      "devrouter profile plan --repo <path> [--profile <selection>] --contract <repo-relative-yaml> [--output <path>] [--json]",
    purpose:
      "Validate exact profile resources against a repository-owned contract and emit named literal arrays without interpreting them or touching a runtime.",
  },
  {
    command: "devrouter stop [path] [--delete | --repair] [--json]",
    purpose:
      "Stop the exact checkout workspace runtime and routes, or prove absence after pre-registration failure; --repair re-proves a replaced Devsy population while preserving data; --delete explicitly deletes the ownership-proven runtime and cannot combine with repair.",
  },
  {
    command: "devrouter exec [path] -- <command...>",
    purpose:
      "Run literal argv inside the exact already-running workspace runtime and proven checkout mount.",
  },
  {
    command: "devrouter env [path] [--json] | devrouter env [path] -- <command...>",
    purpose:
      "Report the checkout's host-reachable URLs, routed and loopback TCP endpoints, declared managed host ports, and CA path without touching the runtime, or run a host command with them exported as DEVROUTER_* variables.",
  },
  {
    command: "devrouter workspace up <branch> [--path <dir>] [--no-devpod] [--open]",
    purpose:
      "Create a git worktree for <branch>, then run the proven workspace startup unless --no-devpod is set.",
  },
  {
    command: "devrouter workspace ensure [path] [--variant <name>] [--open] [--json]",
    purpose: "Compatibility alias of the canonical devrouter ensure command.",
  },
  {
    command: "devrouter workspace ls [--json]",
    purpose:
      "List owner, Git, workspace runtime, route, path, and branch evidence for managed workspaces.",
  },
  {
    command:
      "devrouter workspace cleanup [--repo <path>] [--inactive-for 30d] [--check-merged] [--measure-size] [--all-worktrees] [--manifest [--action reclaim|trim|leftover] [--output <file>]] [--json]",
    purpose:
      "Report-only evidence for managed linked workspaces; activity is advisory, --check-merged alone enables read-only origin/forge checks, --all-worktrees adds RECLAIM/KEEP/PRUNE verdicts for every linked worktree and lists Docker leftovers of deleted checkouts, and --manifest emits an approval manifest instead of the report.",
  },
  {
    command: "devrouter workspace stop <workspace|branch>",
    purpose:
      "Stop the exact workspace runtime and remove exact routes while preserving the worktree, owner record, and data.",
  },
  {
    command: "devrouter workspace down <workspace|branch> [--keep-worktree]",
    purpose:
      "Delete exact workspace runtime/routes and remove only a clean, unlocked worktree and its owner record; --keep-worktree preserves checkout and record.",
  },
  {
    command: "devrouter workspace idle [--repo <path>] [--idle-for 30m] [--stop] [--json]",
    purpose:
      "Read-only active/idle/unknown/protected report for running managed environments; --stop stops only fully evidenced idle environments through the normal stop path.",
  },
  {
    command: "devrouter workspace pin [path] [--off] [--json]",
    purpose: "Keep one managed environment from idle stop, or remove that pin.",
  },
  {
    command: "devrouter workspace gc [--json] [--yes]",
    purpose:
      "Report missing owners without mutation by default; --yes deletes only exact eligible ledger-owned resources and records, never Git worktrees.",
  },
  {
    command:
      "devrouter workspace reclaim|trim --manifest <file> --sha256 <hash> [--veto-command <abs>] [--yes] [--json]",
    purpose:
      "Apply a person-approved manifest by its SHA-256; dry run without --yes, never adds targets, and re-checks each target inside its lifecycle lock.",
  },
  {
    command: "devrouter workspace leftover --manifest <file> --sha256 <hash> [--yes] [--json]",
    purpose:
      "Remove the Docker containers, volumes and networks of a person-approved leftover manifest; dry run without --yes, and each stack is re-derived inside the provider locks and skipped if it changed.",
  },
  {
    command: "devrouter workspace journal settle [path] [--json]",
    purpose:
      "Settle a lifecycle operation whose worker is provably gone as unobservable so ensure/stop can proceed; never hand-edit the devrouter state directory.",
  },
];

function normalizeEntriesJson(input?: string): string {
  if (!input) {
    return "<JSON_ARRAY_OF_APP_ENTRIES>";
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error("--entries-json must be valid JSON.");
  }

  if (!Array.isArray(parsed)) {
    throw new Error("--entries-json must be a JSON array.");
  }

  return JSON.stringify(parsed);
}

function renderCommandIntentSection(): string {
  const lines = COMMAND_INTENTS.map((entry) => `- ${entry.command}: ${entry.purpose}`);
  return ["Command intent reference:", ...lines].join("\n");
}

function quotedUnion(values: readonly string[]): string {
  return values.map((value) => `"${value}"`).join(" | ");
}

function formatDepEnvNames(): string {
  return DEP_ENV_SUFFIXES.map((suffix) => `\`{PREFIX}_${suffix}\``).join(", ");
}

function formatProtocolRule(runtime: "host" | "proxy"): string {
  return formatSupportedProtocolsForRuntime(runtime).replace(", ", " or ");
}

export function buildOnboardingPrompt(options: InitPromptOptions = {}): string {
  const repoPath = resolveRepoPath(options.repo);
  const entriesJson = normalizeEntriesJson(options.entriesJson);
  const projectName = repoPath.split(/[\\/]/).filter(Boolean).pop() ?? "repo";

  return [
    "You are adapting an existing repository to devrouter using the unified .devrouter.yml model.",
    "",
    "Objective:",
    "- Configure stable local hostnames (*.localhost) for app/database access through the shared devrouter.",
    "- Avoid manual/random host ports for app access.",
    "- Keep repo changes minimal, explicit, and reproducible.",
    "",
    "How devrouter works (must respect):",
    "- Shared Traefik router owns host ports 80 (HTTP), 443 (HTTPS), and 5432 (Postgres TCP).",
    "- Local routing/profile source of truth is REPO_PATH/.devrouter.yml. Only remote preview commands read .devrouter.preview.yml.",
    "- Remote preview planning: `preview init [--write]` and `preview plan --alias <name> --json`; see docs/PREVIEWS.md. Planning does not deploy.",
    "- Installed Railway preview start/status/stop commands use a private operator, reviewed controls and independent expiry. See docs/PREVIEWS.md before use.",
    "- Global generated/runtime artifacts are managed under ~/.config/devrouter (do not edit these manually).",
    "- Managed workspace runtime lifecycle uses devrouter ensure/stop/workspace commands; raw DevPod/Devsy mutations bypass exact checkout ownership checks. The active runtime is DevPod or Devsy, resolved per checkout: DEVROUTER_WORKSPACE_RUNTIME=devpod|devsy forces one runtime, an exact-path registry owner wins next (mixed fleets stay separated), then the machine preference from 'devrouter setup --workspace-runtime', then installed-CLI auto-detection.",
    "",
    "Inputs:",
    `- REPO_PATH=${repoPath}`,
    `- ENTRIES_JSON=${entriesJson}`,
    "",
    "Top-level .devrouter.yml schema:",
    "- version: 1 (required)",
    "- devrouter.version: semantic version string (recommended; required for `devrouter -V`/`devrouter upgrade`)",
    "- project.name: string (optional)",
    `- secretManager.command: string (optional; SM command including trailing \`--\` boundary; supports \`${SECRET_MANAGER_ENV_PLACEHOLDER}\` template placeholder)`,
    `- secretManager.defaultEnv: string (optional; fallback env for \`${SECRET_MANAGER_ENV_PLACEHOLDER}\` template; required when command contains \`${SECRET_MANAGER_ENV_PLACEHOLDER}\`)`,
    "- profiles: map (optional; named subsets of routed apps; see Profile schema below)",
    "- apps: array (required)",
    "",
    "Canonical valid skeleton:",
    "```yaml",
    "version: 1",
    "project:",
    `  name: ${projectName}`,
    "apps: []",
    "```",
    "",
    "App entry schema (each object in apps):",
    "- name: string (unique in repo)",
    '- kind: "app" | "dependency" (optional, default: "app")',
    '- dependencies: [{ app: "<name>", envMap: { TARGET: "SOURCE" } }] (optional; envMap aliases per-dep vars to app-expected names)',
    "- if kind=app:",
    "  - host: <name>.localhost (single-label or multi-segment, for example `api.v2.app.localhost`)",
    `  - protocol: ${quotedUnion(SUPPORTED_PROTOCOLS)}`,
    `  - runtime: ${quotedUnion(SUPPORTED_RUNTIMES)}`,
    "- if kind=app and runtime=host:",
    "  - hostRun.command: string",
    "  - hostRun.cwd: string",
    '  - hostRun.strategy.type: "auto"',
    "  - hostRun.strategy.denyPorts: [80, 443, 5432]",
    '  - hostRun.strategy.allowPortRange: "1024-65535"',
    "- if kind=app and runtime=docker:",
    "  - docker.service: string",
    "  - docker.internalPort: number",
    "  - docker.composeFiles: string[]",
    "  - optional docker.router: string",
    "- if kind=app and runtime=proxy:",
    "  - HTTP-only optional readiness: { path: /api/health, statuses: [200], contentType: application/json }; statuses default to [200], explicit lists allow unique 2xx/4xx codes, never redirects. Paths stay on the configured host with no query, fragment, percent escapes, backslash or dot segments. Media types match their case-insensitive base type.",
    "  - Declared application readiness failures return applicationReadiness.status=application-error and a nonzero ensure exit, while retaining tooling and routes for application fixes; do not reset caches or recreate the provider. Absent readiness means legacy route liveness, not full application readiness.",
    "  - A configured FIXED published host binding already held by a running container refuses managed ensure before any provider start (hostPortConflicts in --json, nonzero exit) naming the port, holder container, compose project, and owning workspace when attributable. Ephemeral host::container bindings are exempt. Never rewrite consumer ports to resolve a conflict: stop the holding workspace or use the consumer's own override, then ensure again. The refused start stays visible in `devrouter status` as a `start-refused` attention reason that names the read-only `doctor` check and the consumer-side fix; an explicit `stop` releases the intent and the reason, and a later admitted ensure clears it. Unverifiable evidence also refuses.",
    '  - upstream: "host:port" (an already-running port, e.g. a devcontainer published on 127.0.0.1:3000, or a container reachable by name on a shared Docker network such as `derivatives-db:5432`)',
    `  - upstream may use the \`${WORKSPACE_PLACEHOLDER}\` placeholder (e.g. \`${WORKSPACE_PLACEHOLDER}-app:3000\`) to target a per-workspace devcontainer alias; it is substituted with the resolved workspace token at runtime and re-validated. Do NOT put \`${WORKSPACE_PLACEHOLDER}\` in \`host\` (rejected) — the host is auto-namespaced.`,
    "  - managed `devrouter ensure` requires every HTTP/TCP proxy upstream to begin with the exact resolved workspace/project alias prefix before it mutates DevPod or routes",
    "  - protocol=http registers an HTTP route; protocol=tcp registers a TLS-SNI TCP route and additionally requires tcpProtocol",
    "  - do not set hostRun/docker/dependencies (proxy only registers a route to the upstream)",
    "  - loopback hosts (localhost/127.0.0.1/0.0.0.0) are rewritten to host.docker.internal for Traefik",
    "- if kind=app and protocol=tcp:",
    `  - tcpProtocol: ${quotedUnion(SUPPORTED_TCP_PROTOCOLS)}`,
    "- if kind=dependency:",
    `  - runtime: "${DEPENDENCY_ONLY_RUNTIME}"`,
    "  - docker.service: string",
    "  - docker.composeFiles: string[]",
    "  - do not set host/protocol/tcpProtocol/hostRun/docker.internalPort/docker.router",
    "",
    "Profile schema (each value in the optional top-level profiles map):",
    '- apps: array (required for app-only profiles; with managedRuntime it may be omitted for a route-free capability profile; routed app names, or ["*"] for every routed app)',
    "- dependencies: array (optional; kind=dependency names this profile needs; omitted = every dependency a kept app requires transitively)",
    "- readiness: array (optional; subset of the profile's apps that `devrouter ensure` HTTP-probes before readiness; omitted = all profile apps with an http route)",
    "- default: boolean (optional; at most one profile may set true)",
    "- validation: unknown profile keys are rejected; apps must reference routed apps (kind=app); dependencies must reference kind=dependency apps; readiness entries must be in the profile's apps; at most one default",
    "- selection: `devrouter ensure <path> --profile <name>` scopes routes/readiness to the profile; comma-separated selections (e.g. --profile a,b) merge with deduplication and a canonical sorted name; managed adapters receive DEVROUTER_PROFILE in the post-start env",
    "- managedRuntime (optional) registers devcontainer baseServices, profileServices, and managed process markers",
    "- managedRuntime.variants is optional: up to 32 additional lowercase alphanumeric or hyphen-separated names of at most 64 characters; default is implicit and reserved",
    "- managedRuntime.devcontainer.hostPorts is optional discovery metadata: up to 32 lowercase kebab-case keys of at most 64 characters, each with only a registered base/profile service and integer target 1-65535; service/target pairs are unique",
    "- hostPorts never starts, publishes, or allocates; consumer Compose owns a loopback ephemeral binding, non-routed services are supported, and declarations outside the selected services are inactive",
    "- managed profiles may add devcontainerServices and processes independently; with managedRuntime, apps may be omitted for a route-free capability profile",
    "- an omitted optional managed dimension selects nothing; use `*` or a full profile to select every registered service/process; baseServices and the primary service are always retained",
    "- automation may use a separate strict version-1 contract with `devrouter profile plan`; the contract maps apps to named literal arrays, constrains dependencies and services to allowed registries, requires an exact managed-process set, and remains repository-owned",
    "- profile plan values are data: Devrouter never interprets binding names, expands values, runs a shell, or starts/inspects a runtime; consumers validate expected keys and pass values literally",
    "- native Dev Container clients continue to use the source configuration's full service set; managed ensure derives an ignored sibling and changes only runServices",
    "",
    "Validation rules to enforce:",
    "- kind=app host must end with .localhost",
    `- kind=app runtime=host supports protocol=${formatProtocolRule("host")} only`,
    `- kind=app runtime=proxy supports protocol=${formatProtocolRule("proxy")}, requires upstream (host:port), and has no dependencies; protocol=tcp also requires tcpProtocol`,
    `- kind=app protocol=tcp requires runtime=docker or proxy, and tcpProtocol (${formatSupportedTcpProtocols()})`,
    `- kind=dependency requires runtime=${DEPENDENCY_ONLY_RUNTIME} and non-routed docker config only`,
    "- unknown keys are not allowed (strict schema)",
    "",
    "Docker compose file requirements:",
    "- Every service that acts as a dependency MUST define a healthcheck — devrouter uses `docker compose up --wait` which blocks until healthy; without a healthcheck the wait returns immediately and the dependent app may start before the service is ready.",
    "- Services MUST NOT publish host ports (`ports:` mapping) for any port owned by devrouter (80, 443, 5432) — Traefik owns these; conflicts cause bind failures.",
    "- Services SHOULD NOT publish host ports at all — devrouter handles external routing via Traefik labels; publishing ports creates conflicts when running multiple repos. The narrow managed exception is loopback ephemeral TCP publication (including declared hostPorts), with host_ip 127.0.0.1 and omitted published host port; fixed or public publication remains rejected.",
    `- For TCP dependencies of host apps, devrouter automatically publishes a random host port and injects per-dep deterministic env vars: ${formatDepEnvNames()}. \`{PREFIX}_URL\` is protocol-specific, \`{PREFIX}_SHADOW_URL\` is postgres only. \`{PREFIX} = dep.name.toUpperCase().replace(/-/g, "_")\`.`,
    `- For postgres deps, \`{PREFIX}_URL=${POSTGRES_DEPENDENCY_URL_TEMPLATE}\` and \`{PREFIX}_SHADOW_URL=${POSTGRES_DEPENDENCY_SHADOW_URL_TEMPLATE}\`. Use config-level \`envMap\` on the dependency reference to alias these to app-expected names (e.g. \`DATABASE_URL: DB_URL\`).`,
    "- The Postgres service in docker-compose must use matching credentials (`POSTGRES_USER=prisma`, `POSTGRES_PASSWORD=prisma`, `POSTGRES_DB=prisma`) and create the shadow database (e.g. via an init script or the app's migration tool). If existing credentials differ, either update them to match or override via `envMap` aliasing.",
    "- If you changed postgres credentials/database defaults on an existing persistent volume, startup may still fail due to stale data. Recommend reconciling credentials or recreating volumes (for example `docker compose down -v`) when safe.",
    "- The TLS/SNI route on :5432 remains available for tools supporting `sslnegotiation=direct` (psql 17+, pgAdmin).",
    '- Example healthcheck for postgres: `test: ["CMD-SHELL", "pg_isready -U <user> -d <db>"]` with `interval: 5s`, `timeout: 3s`, `retries: 20`.',
    "",
    "Runtime behavior to account for:",
    "- Docker dependencies can be auto-started by devrouter app run.",
    "- devrouter app run waits for Docker dependencies to become healthy before starting the host or docker app.",
    "- Docker dependencies are automatically stopped when a host app exits (Ctrl+C or error); docker app services remain running until explicit cleanup (`docker compose down`, `devrouter down`, or equivalent).",
    "- Recent dependency logs (last 20 lines) are printed after dependencies start.",
    "- Host-runtime dependencies are NOT auto-started in v1 (must be started manually).",
    "- kind=dependency entries are dependency-only: they do not create routes and cannot be direct targets for `devrouter app run`, `devrouter app exec`, or `devrouter open`.",
    "- kind=dependency services are started/stopped as declared in compose (no Traefik labels added, no env/port injection).",
    `- For TCP dependencies of host apps, devrouter publishes a random host port and injects per-dep deterministic vars: \`{PREFIX}_HOST=localhost\`, \`{PREFIX}_PORT=<port>\`, \`{PREFIX}_URL\` (protocol-specific), \`{PREFIX}_SHADOW_URL\` (postgres only). \`{PREFIX} = dep.name.toUpperCase().replace(/-/g, "_")\`.`,
    "- Config-level `envMap` on dependency references aliases per-dep vars to app-expected names. Example: `envMap: { DATABASE_URL: DB_URL }` maps per-dep `DB_URL` to `DATABASE_URL` in the app process.",
    "- If the repo's Postgres docker-compose service uses different credentials than the injected defaults (`prisma:prisma`), flag this to the user and recommend aligning the compose env vars or using `envMap` aliasing.",
    "- Postgres multiplexing on shared :5432 requires TLS/SNI (useful for psql 17+, pgAdmin, not standard app clients).",
    "- When TLS is enabled, `devrouter app run` and `devrouter app exec` auto-refresh cert SAN coverage for configured repo hosts before startup.",
    "- For TCP/Postgres, standard app frameworks should use the injected port env vars; only direct-TLS-capable tools should use sslmode=require on :5432.",
    "- `devrouter app exec <name> -- <command>` starts dependencies as needed, resolves env vars, and runs a one-shot command with the resolved env. Exec stops only dependencies started by that invocation (already-running dependencies stay running). If ownership detection fails, exec leaves selected dependencies running to avoid non-owned teardown. Exec preserves argv semantics by default (`shell: false`) and supports explicit shell mode via `--shell` when needed.",
    "- `envMap` on dependency references (config-level) aliases per-dep vars after dependency env resolution. `envMap` fails fast when source var is missing.",
    "- Managed devcontainer profiles reconcile apps, optional Compose services, and repository-owned processes independently. Warm profile changes retain the exact DevPod and volumes, do not rerun postCreateCommand or use --recreate/down, and publish routes last after exact health/readiness proof.",
    "- Managed runtime variants are independent startup selectors. Omission selects implicit default; later ordinary ensures are not sticky. Non-default variants require a declared name and managed post-start adapter, and capacity-targeted, enrolled, or retained capacity-managed checkouts refuse them before journal intent, controller admission, preparation, provider mutation, or route effects. --repair retains the recorded variant and rejects a different explicit variant. A retained degraded profile and variant are repaired before a requested variant change; a same-variant transition may drop a failed process without starting it.",
    "- After service readiness ensure resolves selected managedRuntime.devcontainer.hostPorts against the exact checkout-owned 127.0.0.1 binding. Adapters receive the current numeric value as DEVROUTER_HOST_PORT_<KEY>, or an empty value when inactive. A selected unavailable binding prevents adapter launch. Current mapping and ports compose into process identity, so a changed mapping replaces the owned process. Container clients use service DNS and target; the host number is external metadata, cannot be interpolated before Docker starts, and is not a stable lease. State stores only a declaration digest, not allocated numbers. If a failed transition changed declarations, rollback stays degraded instead of launching the prior process; restore the retained declarations before repair, and `devrouter env` withholds exports until successful ensure.",
    "- Use `devrouter status --repo <REPO_PATH> --json` and `devrouter doctor --repo <REPO_PATH> --json` to inspect managed desired/active resources, fingerprints, transition state, and values-free drift.",
    "",
    "Workspace isolation (parallel git worktrees / agents):",
    "- Network capacity: inspect `doctor --json` before proposing new workspace subnets. Only an operator-owned `network-policy.json` under Devrouter home grants pools and daemon authority. New eligible linked Compose workspaces default to /26; `managedRuntime.network.prefixLength` may request 24, 25 or 26 within policy, and `endpointUpperBound` declares lifecycle demand. Never activate a policy, choose a live subnet, or edit Docker/provider settings without operator approval. Unknown routes block allocation; OrbStack remains diagnostics-only until guest routes are qualified. Stop retains subnet claims; zero active endpoints do not prove cleanup safety.",
    `- A "workspace token" lets several worktrees of one repo run in parallel without host/route collisions. Each managed linked worktree has a local Git token plus a durable owner record in the repository's Git common directory spanning the workspace-runtime id, devrouter routes, the \`${WORKSPACE_PLACEHOLDER}\` proxy upstream, and devcontainer aliases.`,
    "- The owner record survives linked-worktree removal and binds the exact path to its workspace-runtime ID. First use reconciles persisted metadata, the exact-path owner record, and both DevPod and Devsy registries. It preserves an established agreement, uses the readable sanitized identity when free, or claims a deterministic hash-suffixed fallback on collision before provider or route mutation. Later flags or `DEVROUTER_WORKSPACE` may repeat but cannot rename it. Unreadable or conflicting evidence fails closed. The primary checkout stays non-namespaced.",
    `- When a workspace is active: hosts auto-namespace (\`web.localhost\` → \`web.<ws>.localhost\`), \`${WORKSPACE_PLACEHOLDER}\` in \`upstream\` is substituted with the token, and the docker \`router\` key is suffixed per workspace. Managed ensure rejects every HTTP/TCP upstream outside that exact alias namespace before mutation. The runtime config is computed in memory only — the committed \`.devrouter.yml\` is never rewritten.`,
    "- TLS: namespaced hosts (`web.<ws>.localhost`) are not covered by the `*.localhost` wildcard; devrouter auto-extends the mkcert cert SANs for active hosts when TLS is enabled.",
    "- Lifecycle: after one-time setup, use `devrouter ensure .` for both primary and linked checkouts; never branch on checkout kind or use live verify as startup. Managed consumer images contain no devrouter package/helper: ensure delivers its matching helper at runtime and invokes an exact captured snapshot of the repository-owned post-start adapter. Keep `.devrouter.yml` as the only consumer-side version pin. Use `devrouter stop .` for a non-destructive pause, `devrouter stop . --delete` only for explicit exact-owner cleanup without removing the checkout, and `devrouter exec . -- <command...>` for container commands. Never substitute raw DevPod/Devsy mutations; they bypass the machine-global ownership lock, which serializes provider mutations in a fair arrival-order queue and lets contenders wait up to thirty minutes with throttled stderr progress before failing with the queue position or holder PID and true durations. `workspace up` creates linked worktrees; `down` and GC remain ledger-scoped, and `workspace reclaim|trim` act only on an approved manifest's exact candidates.",
    "- Managed agent harnesses can defer tool calls through `devrouter harness gate` wired as a `PreToolUse` hook (Claude Code settings, or `$CODEX_HOME/hooks.json` for the Codex CLI with the `exec_command` shell tool): it waits inside the hook process while the checkout's durable phase is queued, starting, verifying, recovering or stopping (no model turns), allows the tool once the phase settles, and refuses once with recovery guidance when `--wait-budget-ms` (default 30000) runs out. It identifies the requesting harness from its payload and answers in that harness's accepted shape, because Codex rejects an `allow` decision. It also records the gated call by harness tool-use id, so a call re-delivered after a granted or cancelled wait returns one refusal instead of repeating a command that may already have run. Lifecycle commands pass through, unreadable journal evidence is allowed rather than blocking the agent, and the hook timeout must exceed the wait budget.",
    "- After a drained interrupted ensure, manual exec can use an exactly proven retained Devsy runtime with the plain local Docker command. Revalidate identity for each tooling command until later preparation reconciles startup; preserve configuration, data and interrupted history. This does not repair absent stop baselines or provide OOM protection.",
    "- Busy ensure and exec wait up to thirty minutes for a positively identified active lifecycle worker on the same checkout, with stderr progress. Do not stop healthy work to make room. Commands stay serial; timeout or cancellation before admission leaves prior work untouched. A lifecycle fence change cancels admission, and uncertain execution is never replayed.",
    "- During managed provisioning, use `devrouter status --repo . --json` for operation, stage, elapsed time and observed build-package/output-age evidence without queuing exec. Liveness stays unknown; phase heartbeats are not build progress. No execution deadline is implied by the separate worker handshake or cancellation grace. `devrouter logs --repo . --tail 100` explicitly reads the matching ensure's private bounded output snapshot (no follow); raw output is absent from ordinary status and journals. Changed intent or unknown identity makes that evidence unavailable. Cancellation requires journal-proven child drainage before recovery.",
    "- Ensure reconciles interrupted or never-dispatched ensure after positive worker drainage. Unknown arbitrary exec never replays; use explicit stop to reconcile that uncertainty. Preserve journals and generated configuration if evidence is unavailable. This does not detect or prevent OOM; bounded automatic recovery runs only when the operator enables the capacity recovery policy.",
    "- Capacity admission is opt-in: only an operator-enabled capacity policy with an enrolled checkout routes ensure and exec through controller admission. The CLI follows the decision with bounded reconnecting waits that survive controller restarts, worker results are journalled atomically, and stop bypasses admission. Without an enabled policy lifecycle behavior is unchanged. An optional recovery block adds bounded automatic recovery: one journal-admitted corrective ensure per positively failed required capability, bounded by per-scope restart counts, an aggregate corrective-action cap and a rolling observation window. It is inert unless enabled.",
    "- A lock that cannot prove its owner fails closed with the failing inspection stage, the exact lock path, and a portable reproduction command; run the canonical command in a permitted host context. No identity fallback is attempted, and `devrouter controller` prints the underlying cause on stderr while keeping the stable `controller-unavailable` JSON on stdout.",
    "- Devsy agent readiness: run `devrouter setup --yes --workspace-runtime devsy` once per installed Devsy release, rerunning it after a Devsy update, so Devrouter acquires and verifies the official Linux agent in its own machine cache. Devrouter selects agents on macOS and Linux arm64/x64 hosts. Use Devsy 1.16.2 for warm profile changes; 1.23.2 refuses changed runServices without recreation, which devrouter never applies automatically. Devrouter supports agent releases in the range >=1.16.2 <2.0.0, verifies a release's published asset against the SHA-256 digest GitHub reports, and never injects a release without one. `doctor` reports `ready`, `missing`, `stale`, or `invalid` without network access; a supported release with no recorded manifest is `ready` with a drift warning and no injected agent until `setup` records one, while a version outside the supported range or unparseable stays `stale`. `ensure` fails before the provider queue when readiness is not `ready`. An explicit `DEVSY_AGENT_BINARY` remains authoritative and must match the official asset for the installed supported release. `ensure` and `stop` stream bounded phase progress on stderr, so parse command JSON from stdout only.",
    "- A managed adapter plus `postCreateCommand` requires `waitFor` exactly `postCreateCommand` or `postStartCommand`; managed selective config preserves lifecycle fields and changes only `runServices`.",
    "- Managed process reuse fingerprints command argv, workspace identity, and the exact adapter snapshot. Variant and current host-port identity always compose with an explicit --fingerprint. If a non-secret runtime value also affects reuse, set `DEVROUTER_PROCESS_FINGERPRINT_ENV` to its comma-separated environment names; secret-like names are rejected and raw values are never persisted.",
    "- Managed adapters may use devrouter-process ensure --prepare-command <command> for synchronous dependency preparation under the process lock before app launch. Unchanged owned processes skip preparation; it participates in default fingerprints and must not daemonize or detach.",
    "- Host-generated Compose inputs may use managedRuntime.devcontainer.prepareCommand as literal argv. Ensure runs it once from the checkout root before Compose inspection, with a 60-second bound and no implicit shell. Keep .devrouter.yml unchanged. Diagnostics never run it; changed warm mounts require separate verification.",
    "- Explicit retained replacement: after canonical stop, ensure <checkout> --replace-app replaces only the proved primary writable layer. It requires manual Devsy 1.24.0, committed unchanged managed source, qualified preserving hooks, a retained dependency and named storage. Anonymous mounts, namespace consumers, allocated networks and capacity enrollment refuse. One durable attempt survives cancellation, stop and rollover; never clear it or retry through a raw provider. Proved stop/stop --repair retains data. This does not apply changed Compose overlays.",
    "- Lifecycle journal compatibility: older CLIs refuse records written by a newer release, including stop and global enumeration. Never edit a writer stamp or durable receipt to bypass refusal.",
    "- Explicit first initialization: managedRuntime.devcontainer.freshBootstrap declares literal command argv, dataVolumes and optional sharedCaches keys. ensure <new-checkout> --initialize-new requires qualified Devsy 1.19.0 or 1.24.0, new local data volumes and repository-owned database identity/emptiness checks. A durable attempt prevents replay after failure, unknown completion, cancellation, stop, replacement or settlement. Ordinary hooks must preserve data. Consult docs/DEVCONTAINER.md for context and mount prerequisites; never clear the attempt fence or infer reset authority.",
    "- Managed Devsy startup on supported local Unix Docker endpoints captures exact stop ownership before application readiness. With that baseline, canonical stop tolerates changed or missing repository configuration and preserves containers and volumes. Older records without a baseline retain configuration-dependent stop; installing a new CLI does not establish historical ownership. Invalid or changed ownership never falls back. Do not replay destructive bootstrap hooks to obtain a baseline.",
    "- Owner status is `present`, `missing`, `locked`, or `conflict`. Dirty or locked full down fails before side effects. `workspace gc` is a dry run; only `--yes` deletes exact eligible missing resources and records, never Git worktrees, branches, or prune state.",
    "- `devrouter workspace cleanup --repo . --inactive-for 30d --check-merged --json` is report-only and never mutates the workspace runtime, routes, ownership, Git, Docker, applications, worktrees, or branches. It reports ownership, workspace runtime registration, runtime state (`running|stopped|busy|not-found|absent|unknown`), checkout, advisory activity, route, and integration evidence. Local DevPod/Devsy list/status checks always run; `--check-merged` alone enables read-only origin and matching GitHub/GitLab checks. Treat `not-found` as stale runtime after Docker pruning; busy, unavailable, or conflicting evidence suppresses destructive suggestions. Explicit `gc`/`down` can remove exact stale registration only after expected-ID `NotFound` proof and ownership revalidation. Runtime `lastUsed` remains advisory.",
    '- `--measure-size` adds per-workspace storage consumption and stays read-only, but walks each worktree and runs `docker ps` / `docker inspect --size`, so leave it off for a quick report. Each row reports `worktree` and `containerWritable` bytes, which are reclaimable; `imageShared` bytes, which are not, because those image layers are shared with other containers and overlap across rows; and `reclaimable`, the sum of the reclaimable fields. Never add `imageShared` across rows. Any figure that cannot be trusted reports `{"status": "unknown", "reason": ...}` rather than zero, and a workspace with no container reports a measured `0`.',
    "- Workspace commands require Git. Normal config, app, status, and doctor flows work from a `.devrouter.yml` folder without `.git`. Git has no worktree-removal hook; use `workspace ls`, doctor, or dry-run GC after out-of-band removal.",
    "- devcontainer integration: `devcontainer.json` lists the base compose file then `${localEnv:DEVCONTAINER_COMPOSE_OVERLAY:docker-compose.default.yml}`. The default overlay contains `services: {}`; `.devcontainer/docker-compose.devrouter.yml` passes `WORKSPACE` and `DEVROUTER_WORKSPACE` into the app and bind-mounts `${DEVROUTER_GIT_COMMON_DIR}` to the same absolute app-container path. Ensure proves exact workspace runtime ownership, overlay/Git mounts, env, aliases, health, Git, HTTP route reachability, and unique running TCP upstream ownership before success.",
    "",
    "Secret Manager Integration (config-based):",
    "- Optional top-level `secretManager.command` in `.devrouter.yml` wraps `devrouter app run` and `devrouter app exec` commands with the SM command and re-applies devrouter-injected dep env vars after the SM boundary via `env KEY=VAL` prefix.",
    `- Example config: \`secretManager: { command: "infisical run --env ${SECRET_MANAGER_ENV_PLACEHOLDER} --", defaultEnv: "dev" }\`.`,
    `- \`${SECRET_MANAGER_ENV_PLACEHOLDER}\` template placeholder in \`secretManager.command\` is resolved at runtime. \`defaultEnv\` provides the fallback; \`--env\` CLI flag overrides it.`,
    "- When configured, the effective command becomes: `<secretManager.command> env {PREFIX}_URL=<val> ... <user-command>`.",
    "- This ensures devrouter-injected vars take precedence over SM-defined values without manual forwarding.",
    "- Config-level `envMap` targets are also included in the re-injection set.",
    "- The SM command string must include the trailing `--` boundary (user responsibility).",
    "",
    "Secret Manager Interop (manual fallback):",
    "- devrouter injects per-dep deterministic env vars (`{PREFIX}_HOST`, `{PREFIX}_PORT`, `{PREFIX}_URL`, and for postgres: `{PREFIX}_SHADOW_URL`).",
    "- Secret managers may also define DB variables. Do not assume secret-manager precedence. Confirm the effective values in the command process before migrate/seed.",
    "- For apps that require legacy names like `DATABASE_URL`, use config-level `envMap` on the dependency reference: `envMap: { DATABASE_URL: DB_URL }`.",
    "- Avoid pre-wrapper DB assignments such as `DATABASE_URI=... <wrapper> run -- ...`; wrapper-managed env may override those values.",
    "- `devrouter doctor --repo <REPO_PATH>` warns on risky pre-wrapper DB assignments before `run --` for host apps that depend on postgres.",
    "- With TLS enabled, `devrouter doctor --repo <REPO_PATH>` also warns on cert SAN mismatches for configured hosts (`repo.tls-host-coverage`).",
    "- `devrouter doctor --repo <REPO_PATH>` errors on configured fixed host-port bindings already held by running containers (`repo.host-port-claims`) and warns when that comparison is unavailable.",
    "- `devrouter doctor` compares every `devrouter` executable on PATH with the running CLI (`global.cli-path`) and warns when a shell would silently run a different version.",
    "- Robust one-shot migrate example (argv-safe, no nested shell quoting): `devrouter app exec <name> --repo <REPO_PATH> --yes -- infisical run --projectId <id> --env=<env> -- pnpm payload migrate`.",
    "- Robust one-shot seed example: `devrouter app exec <name> --repo <REPO_PATH> --yes -- infisical run --projectId <id> --env=<env> -- pnpm payload seed`.",
    "- Environment probe/debug example (run before migrations): `devrouter app exec <name> --repo <REPO_PATH> --yes -- printenv DB_URL DB_HOST DB_PORT DB_SHADOW_URL`.",
    "- Use `--shell` only when shell expansion is required; it must receive exactly one command string after `--`.",
    "- Warning: Do not run migration/seed until env probe confirms expected DB variables and values.",
    "",
    "Required workflow:",
    "1) Run `devrouter setup --yes --json` for devrouter-owned machine state. When selecting Devsy, use `devrouter setup --yes --workspace-runtime devsy --json` to acquire its verified agent. Use `devrouter doctor --repo <REPO_PATH> --json` to diagnose missing prerequisites without mutation.",
    "2) Run `devrouter repo inspect --repo <REPO_PATH> --json` before editing files.",
    "3) For the supported Node/pnpm/Postgres devcontainer shape, run `devrouter repo devcontainer write --repo <REPO_PATH> --dry-run --json`, review the plan, then run `devrouter repo devcontainer write --repo <REPO_PATH> --yes`.",
    "4) For unsupported shapes or custom existing files, make minimal manual edits and explain the assumptions.",
    "5) Verify static evidence with `devrouter repo devcontainer verify --repo <REPO_PATH> --json`, then start either checkout kind with `devrouter ensure <REPO_PATH> --json`. Use live verify only as a compatibility check after ensure.",
    "6) Keep edits minimal, explicit, and idempotent. Do not modify unrelated services.",
    "7) If required info is missing or ambiguous, stop and ask targeted questions.",
    "",
    "Validation commands to run/report for the devcontainer path:",
    "- devrouter setup --yes --json",
    "- Devsy runtime setup: devrouter setup --yes --workspace-runtime devsy --json",
    "- devrouter doctor --repo <REPO_PATH> --json",
    "- devrouter repo inspect --repo <REPO_PATH> --json",
    "- devrouter repo devcontainer write --repo <REPO_PATH> --dry-run --json",
    "- devrouter repo devcontainer write --repo <REPO_PATH> --yes",
    "- devrouter repo devcontainer verify --repo <REPO_PATH> --json",
    "- Normal primary or linked startup: devrouter ensure <REPO_PATH> --json",
    "- Degraded recovery: a same-variant ordinary ensure validates retained ownership, then can reconcile a requested profile without starting dropped processes first. A retained profile and variant are repaired before a requested variant change; failed repair prevents it. --repair retains both recorded values and starts only retained IDs without provider bootstrap/recreation. Stopped primary requires all project containers stopped and zero checkout routes. Failed transitions preserve degraded state without replaying its broken adapter.",
    "- Managed selective startup: devrouter ensure <REPO_PATH> --profile <name> [--variant <name>] --json",
    "- Declared host ports: inspect `devrouter env <REPO_PATH> --json` hostPorts and connect a host client to each current available endpoint; verify the container-side client separately through service DNS and target",
    "- Container seed/migration: devrouter exec <REPO_PATH> -- <command...>",
    "- Compatibility verification only after ensure: devrouter repo devcontainer verify --repo <REPO_PATH> --live --yes --json",
    "",
    "Validation commands to run/report for host/docker runtime apps:",
    "- devrouter setup --yes --json",
    "- devrouter doctor --repo <REPO_PATH> --json",
    "- devrouter app ls --repo <REPO_PATH>",
    "- For each entry (when safe): devrouter app run <name> --repo <REPO_PATH> --yes",
    "- Run one-shot commands with dep env: devrouter app exec <name> --repo <REPO_PATH> --yes -- <command>",
    "- Probe effective env before migration/seed: devrouter app exec <name> --repo <REPO_PATH> --yes -- printenv DB_URL DB_HOST DB_PORT DB_SHADOW_URL",
    "- devrouter ls",
    "- For HTTP entries: curl -I http://<host>",
    '- For TCP postgres entries: provide connection hint (example: psql "... sslmode=require")',
    "",
    "Output format (strict):",
    "1) Repository structure summary relevant to routing.",
    "2) Proposed app mapping (name/host/protocol/runtime/deps) with assumptions.",
    "3) Exact file changes made (.devrouter.yml and any minimal related files you touched).",
    "4) Concise diff summary.",
    "5) Validation commands run + key outputs.",
    "6) Unresolved questions/risks (if any).",
    "7) Definition-of-done checklist status:",
    "   - .devrouter.yml exists and validates",
    "   - devrouter app ls matches expected entries",
    "   - devrouter ls exposes expected endpoints",
    "   - HTTP routes reachable",
    "   - TCP Postgres route configured with TLS requirement noted",
    "",
    renderCommandIntentSection(),
  ].join("\n");
}
