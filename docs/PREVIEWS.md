# Remote previews

`devrouter preview` is an opt-in namespace for remote review environments.
Offline planning needs no credentials. Installed controllers reconcile explicit PR commands
through a qualified Northflank provider and private Azure Blob state. Cloud admission stays
disabled until the installation supplies the required qualification evidence.

```sh
devrouter preview init --repo . --json
devrouter preview init --repo . --write
devrouter preview plan --repo . --list --json
devrouter preview plan --repo . --alias web --json
```

`init` prints YAML by default. `--write` creates only the absent
`.devrouter.preview.yml` file and refuses to overwrite it. Replace the placeholder
image before cloud use. Planning and scaffolding need no cloud credentials or local runtime.
Installation commands use explicitly injected credentials and reviewed operator policy.

## Configuration ownership

`.devrouter.yml` owns local routing and profile membership. The separate
`.devrouter.preview.yml` describes remote bindings and resources; local commands
never load it. [ADR 0014](./adr/0014-opt-in-remote-previews.md) records this boundary.

A profile-backed alias references existing profile names. Bind each selected app,
dependency, managed service and process to resource IDs. An empty binding records
an intentional omission; an absent binding fails planning. This makes untested
coverage visible instead of silently starting a smaller environment.

A cloud-only repository can use `version: 1` and `apps: []` in `.devrouter.yml`,
with resource-backed aliases. It needs no local routes or devcontainer.

```yaml
version: 1
aliases:
  web:
    resources: [web]
bindings:
  apps: {}
  dependencies: {}
  services: {}
  processes: {}
resources:
  db:
    kind: postgres
  web:
    kind: service
    image: registry.example.org/app@sha256:0000000000000000000000000000000000000000000000000000000000000000
    dependsOn: [db]
    ports:
      - name: http
        port: 8080
        public: false
selection:
  rules:
    - paths: ['src/**']
      aliases: [web]
  ignorePaths: ['docs/**', '**/*.md']
  controlPaths: []
  fallback: web
  allowedUnions: []
```

The strict version-1 manifest rejects unknown fields, duplicate YAML keys,
YAML aliases, invalid references and resource cycles. Services and jobs select
one image or build recipe. Builds use repository-relative context/Dockerfile
paths. Planning never executes application commands. Resources form a dependency
graph, emitted in deterministic dependency order.

Use `dependsOn` for required members. Use `dependsOnIfSelected` for ordering
when another profile capability already selected a service. For example, a
fixture job can wait for an optional search service while a database-only
preview skips search altogether. Both fields must reference known resources
and their combined graph must be acyclic. The planner expands conditional
edges into ordinary `dependsOn` entries before handing a plan to any provider.

## Manual and automatic selection

`--alias chat` selects one declared alias; `--alias chat,ai` requires that union in
`selection.allowedUnions`. Alias profile names are resolved by the existing local
profile resolver. Public alias names need not equal local profile names.

For automatic selection, provide a repository-relative JSON file with `--source`:

```json
{
  "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "target": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "mergeBase": "cccccccccccccccccccccccccccccccccccccccc",
  "complete": true,
  "changes": [{ "status": "M", "path": "src/app.ts" }]
}
```

The report binds the source identities and config digests. Source metadata is
input to offline planning, not proof of forge authorization or permission to deploy.
Manual plans without source identity remain unbound and cannot authorize effects.

Selection globs support only `*`, `**` and `?`; unsupported brace, bracket, negation
or extglob syntax fails validation. Automatic rules collect all matching aliases. A configured `dominating` alias may
collapse that union; `allowedUnions` bounds other combinations. Unmatched executable
paths select the configured fallback or require manual selection. Documentation-only
changes emit `no-runtime`. Incomplete changes emit `unknown`. Control-file changes
emit `review-required`, including manual selection; built-in controls include both
Devrouter config files, GitHub workflows and CI paths. Renames consider both paths.

## Support boundary

The CLI plans offline and composes an installed forge controller, durable lifecycle
and Northflank adapter. A successful plan or source test does not qualify a running
preview. Installation-specific live proofs gate admission.

## Railway previews from a trusted operator

This separate installation path uses the same profile planner. It does not
require Azure or Northflank. There is no candidate checkout at execution time.
Keep your application recipe, account-specific observation hooks and the single
durable expiry journal on a private host. Pin the CLI, the operator module and
all its imports to reviewed revisions. Never expose that host or its credentials
to public-repository workflow jobs.

Use `DEVROUTER_RAILWAY_INSTALLATION` for the absolute canonical path to
`railway.json`. Its directory must be private (0700) and owned by the operator.
Place regular, owner-controlled files beside it: `.devrouter.yml`,
`.devrouter.preview.yml` and `operator.mjs`. Pin the latter's SHA-256 as
`operatorSha256`. The two manifests must match the installed control commit.
A path argument for effects must match the pinned environment variable.
Supply the workspace-scoped `RAILWAY_WORKSPACE_TOKEN` and
`DEVROUTER_PREVIEW_GITHUB_TOKEN` to the trusted process only. No personal token
or secret value belongs in the policy. Review read permissions for GitHub refs,
PR files, collaborator permission and original-comment metadata. Authorize
any separate image preparation and application credentials independently.

```sh
devrouter preview profiles --json
devrouter preview start --branch main --alias web --hours 1 --request-id manual-01
devrouter preview start --pr 42 --request-id manual-02
devrouter preview status --pr 42
devrouter preview stop --pr 42 --request-id stop-02
devrouter preview comment --pr 42 --comment 123456
devrouter preview closed --pr 42
```

Each invocation addresses one installation. Branches require an explicit alias.
The PR form without an alias uses the complete cumulative diff. Commands are
explicit and single-alias. The comment entry point receives identifiers only.
It checks a 15-minute age limit on first admission, then continues to revalidate the original human comment and permissions. It rejects obsolete
commands and accepts `/preview start [alias]`, `/preview stop`, `/preview status`
and `/preview profiles`. Use the same request ID on redelivery. Connect trusted
close notifications to `closed`, which verifies current PR state. A push never
starts or refreshes a preview. Extensions are disabled. Success and status
output are JSON. The operator decides when a deployment is usable.

### Version 1 operator contract

The policy is one JSON object. All fields below are required.

| Fields | Meaning |
| --- | --- |
| `version`, `provider` | `1` and `railway` |
| `repository`, `repositoryId`, `branches` | GitHub owner/name, numeric ID as a string and allowlisted source branches |
| `controlRevision`, `controls`, `operatorSha256` | Full trusted commit, extra control paths (files or whole trees) and lowercase digest. Protect build scripts and deployment recipes. Both root manifests, the workflows tree and paths matching built-in and manifest control patterns are always checked. |
| `omissions` | Exact planner omission identifiers allowed by the operator, e.g. an intentionally unmapped local marker |
| `projectId`, `zone`, `region` | Dedicated private project, exclusive preview suffix and region |
| `limits` | Per service including gateway, positive `cpu` and `memoryBytes` |
| `prices` | `validUntil` UTC, positive `hourlyCents` per resource including volumes and gateway, positive integer `reserveCents` and `maxCents`. Include cleanup, traffic and external usage conservatively. |

The estimate is rounded up and must fit the policy. The operator still checks
remaining budget and the applicability of all caps to its installation before
billing. Offline planning and the estimate never confer permission.

The module's default export receives `version`, `repository`, `projectId`,
`controlRevision`, `zone`, the bounded `graphql(document, variables, beforeSend)` transport
and `services`, plus `selection(alias)` for offline recipe comparison. Never use that unbound selection to grant admission. Return a trusted object implementing these asynchronous methods:

- `start(request, recheck)` gets version 1, project, repository, target
  (`branch:name` or `pr:number`), opaque `requestId`, `revision`,
  `controlRevision`, `manifestDigest`, `localConfigDigest`, `zone`, `hours`,
  `alias`, ordered resource IDs in `resources` and `quoteCents`. Claim the
  ID durably before side effects. Recheck after preparing images and before
  allocation. Keep exactly one authoritative lease across commands, including
  cancellation, supervisor restarts and lost acknowledgments.
- `status(identity)` and `stop(identity)` receive version, target, projectId,
  repository and requestId. Stop must only affect that target. Require an
  independently running expiry worker and retain uncertain ownership.
- Return `target` and `state` (preparing, reserved, running, stopping, failed,
  absent). Status near or after cleanup reports cleanup-pending without links. Only running returns `alias`, `revision`, a 24-character lower-hex
  `generation`, `expiresAt` and selected HTTPS origin `urls`. Mark running only
  after isolation, fresh network checks and application verification.

Each command shares one Railway client across the operator and service setup.
It spaces request starts 200 ms apart, with a 20-second timeout including the
wait. Supply a synchronous `beforeSend` function for each mutation. Recheck
the current lease and deadline in that function, throw on refusal and return
nothing on success. Only explicit `query` documents may omit this check.
Deletion uses its own ownership check so stopping a preview still permits
cleanup. The client never retries writes.

Budget the worker and other clients separately. The per-command limit of
five starts per second leaves five for other clients on Hobby. Check the
[account limits](https://docs.railway.com/integrations/api) and reserve hourly
capacity for cleanup before starting.

After binding the new environment ID, call `services.prepare(lease, instances,
guard)` with service IDs, names and optional digest-pinned images and start
commands. The synchronous guard throws on a fenced lease. The provider requires
an empty, isolated environment and commits one scoped patch with automatic
deployment skipped. It verifies instance membership and limits before returning.
Call `services.verify(lease, instances)` again before activation. Missing bounds,
unexpected deployments, unsupported provider responses or membership drift
must trigger cleanup. The operator owns data template installation, per-service
credentials, service readiness, trusted ingress and independent absence.
It must never retry an uncertain create, deploy or deletion by name.

[The sample caller](../assets/preview/railway.yml) is disabled by default.
Install only in a separate private control repository, with protected workflow
changes, a restricted runner group, a protected environment, pinned executable
and isolated job identity. It never checks out a candidate. Use an authenticated
relay that sends numeric hints only for PR comments or closure. No relay, runner,
credential, timer or provider is installed by this package. Real account caps,
private service creation, traffic policy and cleanup need live qualification.

## Durable control building blocks

The source includes a conditional state-store interface and an Azure Blob transport.
The adapter requires a public-cloud HTTPS container endpoint and a runtime-injected
Bearer token callback. It never creates accounts, containers or credentials.
State mutations use conditional creation or the exact read ETag; an uncertain write
is reconciled rather than blindly retried. Missing established state requires
explicit installation initialization instead of silently recreating an empty pool.

The installed controller connects these building blocks to qualified provider effects.
The lifecycle handles explicit updates, fixed confirmed extensions and cleanup fences.
Live provider qualification remains separate from a successful offline plan.

`pnpm qualify:preview-control` exercises synthetic late-allocation cleanup and
conditional concurrent writes without a network or account. It identifies its
transport as simulated. This is regression proof, not live provider qualification.

The provider-neutral engine records operation intent and reserves capacity before
dispatch. A lost response is observed through its recorded request identity.
Cleanup observations bind the ownership version from the snapshot checked at the
provider; a conflict never upgrades old absence evidence to newer ownership.
The engine is verified with simulated provider transports. Installation dispatch
requires separately qualified provider, state and access controls.

The internal conditional-state prototype currently supports at most four active
sessions per installation. It rejects larger capacity settings explicitly.
Plans are bounded to32KiB, provider ownership receipts to64identifiers of128characters,
and replay receipts to1024within the configured command-age window.
Verified terminal sessions are removed after that window; cleanup keeps its
metadata reserve. These prototype bounds are independent of cloud quotas.

Ownership overflow is persisted and forces cleanup. A provider must discover and
delete the entire generation independently of the bounded receipt list, then
prove absence before capacity is released.

## CI image preparation

Container resources may declare `imageTarget: <logical-target>` instead of `image`
or `build`. The repository owns those logical mappings. An installation with CI
targets must supply an `images` policy: `platform`, `platformQualified: true`,
`producer` (`repository`, `workflow`, `controlRevision`), a shell-free `command`,
reviewed `files` (`file`, `sha256`) and scoped `environment` names. The selected
Northflank graph must declare the same platform. Qualification records actual
runtime capability; selecting a platform is insufficient evidence.

The command receives bounded JSON on stdin with `action`, `correlation`,
`request`, `producer`, `missing` and `pinnedImages`. A request contains the captured
revision, platform and deduplicated logical targets with complete non-secret
configuration. `resolve` returns `{receipts, pending?}`; `dispatch` starts only the
missing logical targets. A receipt binds revision, producer identity, run ID,
attempt, target, platform, configuration digest, input fingerprint and immutable
`image`, with `ciPassed` and `admissionPassed` true. The installed adapter must
verify successful producing CI, required source checks, actual checkout identity,
registry platforms and applicable digest-bound scan evidence before returning it.
Receipt parsing alone does not verify a producing run. No credential may appear
in inputs, receipts or output. Private registry authentication stays in the
adapter; the provider maps exact image repositories to existing pull-credential
IDs through `registryCredentials` in the installed graph policy.

The engine persists generation and source before image preparation. It waits at
most45minutes before provider allocation. Once images are admitted, initial
native provisioning gets its ordinary20minute setup window and two-hour ready
lifetime. An existing environment retains its expiry during explicit updates.
Status separates image preparation from provisioning. An uncertain dispatch is
observed using its durable correlation; an empty search or expired lease never
permits another dispatch. Stop/close/expiry fences late results. Pushes and image
publications do not activate or refresh environments.

For frontend images, include all build-time public configuration in the variant
identity. A runtime environment variable cannot replace a URL embedded in a
browser bundle. Existing source-build and pinned-image recipes remain explicit;
a CI target never falls back to a provider build.

## Northflank provider source

Completed preparation, credential delivery and output-source phases are checkpointed
inside their admitted operation. Waiting for activation re-observes the active run;
it does not reread those completed phases or every secret group. Before readiness,
credential restrictions, addon bindings and delivered values are checked again.
An explicit refresh uses a new operation and performs those checks anew.

The transport respects Northflank's numeric remaining/reset headers and
`Retry-After`. Normal work leaves 100 reported requests for cleanup. Cleanup can
use that reserve; an exhausted account still waits. Deferrals persist as private
generation metadata, survive a new controller process and never prove resource
absence. Missing or malformed wait headers on HTTP429 use a one-hour wait.
No request is retried internally, and an uncertain write is reconciled or cleaned
up rather than replayed. Unrelated account traffic and clients without shared
state can consume the reserve, so native expiry remains the independent backstop.
This source behavior requires separate live qualification.


The internal Northflank adapter compiles explicit installation recipes into staged
native preview blueprints. It creates an empty generation first, confirms its
absolute expiry, prepares private dependencies and inactive services, injects
runtime secrets into restricted groups, then activates and checks the application.
The admitted SHA pins source builds; image recipes require digests. Every public
port carries the installation's IPv4 allowlist. IPv6 is currently unsupported.

Manual runs use one stable environment name for the generation. A separate
non-secret operation argument identifies each stage and refresh. Northflank run
lists omit arguments, so uncertain submissions are recovered from run details.

A generation owns its native blueprint, environment and immutable allocation
receipts. Lost once-only submissions are observed rather than posted again.
An explicit refresh cancels superseded work; updates preserve the session deadline.
Stop and expiry abort pending runs, delete the environment and blueprint, and verify
services, jobs, addons, volumes, secret groups and subdomains are absent before
releasing capacity. Uncertain late creation keeps its reservation.

Installation policy must explicitly qualify fixed expiry, same-environment updates, deletion fencing,
restricted runtime-secret delivery and ingress enforcement before admission.
Synthetic fixtures prove controller behavior only. They do not qualify native
expiry timing, cascade deletion, server-side late requests or access protection.

`node --import tsx scripts/qualify-preview-northflank.ts` reports the remaining live
proofs and exits3. It deliberately cannot mark the installation qualified from
source checks. Unknown create outcomes remain cleanup-pending until native
completion can be established; a timeout alone does not release their reservation.

Trusted Northflank recipe settings can bind a non-secret `generation` value,
public `origin` values with an optional relative `path` or `hostname` format, and
selected-service addresses with `service`, `port`, and `format` (`host`, `authority`,
or `http-url`). Private addresses use the same native service names the graph creates.
`portProtocols` overrides named ports to HTTP, TCP or UDP; raw transports stay private.
These bindings select declared resources and ports, and accept no arbitrary expressions.

Postgres addon settings may set an optional `databaseName` using a lowercase
identifier such as `bootstrap_db`. The graph emits it as `customCredentials.dbName`
for a selected Postgres addon; other selected kinds and invalid names are refused.
Omitting it preserves Northflank's generated database name. Live addon qualification
remains pending.

A `publicBuildEnvironment` argument can use `{json: {KEY: binding}}` for a flat JSON
payload of at most64fields and16KiB. Values resolve before JSON serialization, so
quotes and generated origins remain intact. Addon credentials and runtime-secret
references are rejected in build payloads. Build-service identities and arguments
are generation-specific; live cache behavior still needs qualification.

Trusted policy can declare `generated` values with `bytes` (16–64) and `encoding`
(`hex` or `base64url`). Runtime bindings use `{generated: name}`. `outputs` declares
an owned source service, fixed `command` argv, `maxBytes` (at most8000), and a bounded
anchored character-class `pattern` with fixed `{min,max}` bounds. The class allows
letter/digit ranges and literals `._+/=@?%&:`, with `-` only in the final position.
This admits PostgreSQL URI characters while refusing groups, alternation, repetition,
escapes and unlisted ranges. Consumers bind `{output: name}`. These bindings are excluded
from public build inputs. Declarations allow at most32 sensitive names, 16 outputs and
32 selected secret groups.

Generation values persist in restricted native runtime groups. The ownership journal
records delivered names and successful initialization-job references, without values.
Completed jobs are explicitly skipped across startup phases and refresh, even if their
workflow position changes. Jobs configured for updates use revision-specific references.
Refresh adopts matching persisted copies, compares
source outputs, and fails closed if delivered values disappear or disagree. Generated
names are recorded before source startup. Source startup includes only output-source
dependencies; consumers start after output delivery and recipient readback. One output
is persisted per observation. Unknown secret-write outcomes require cleanup, retaining
the reservation; they are never replayed blindly. The operation bound includes retained
resources that a later selection pauses.

Output use additionally requires `qualification.outputExec: true`, supplied only after
native qualification of the reviewed command. The transport limits client waiting and
output; disconnecting does not terminate the remote process. Commands must therefore
be read-only, bounded and idempotent under the reviewed source recipe. Client timeout
is not evidence of remote cancellation. Extension and status execute no output commands.

Worker recipes may supply `readiness.command` as an argument array instead of an
HTTP port/path. This becomes a native CMD readiness probe; it runs inside the
application container, and the controller never executes it. An unsuccessful
extension keeps the previous acknowledged deadline and does not promise extra time.


## Installed GitHub controller

The default branch caller accepts new root `/preview` comments and close/reopen/source
notifications. Every event is a hint: the controller rechecks current forge permission,
original unedited human comment, same-project PR, current revision and complete diff.
Forks are ineligible. A push only marks an existing preview stale. Post `/preview start`
for automatic selection or `/preview start chat` for a declared alias. `/preview stop`
begins disposable deletion. `/preview extend 1h` extends the acknowledged deadline by
one hour, at most twice. `/preview status` and `/preview profiles` report state.

Generate reviewable callers with exact commit references:

```sh
devrouter preview init --repo . --integration github \
  --controller-ref <40-character-commit> --policy-ref <40-character-commit> \
  --policy-repository example/private-preview-policy --project app --json
```

Add `--sweeper` for the central five-minute recovery caller, installed once per
installation. `--write` refuses replacement. The npm package includes both templates
and a values-free installation example. Generation is not activation.

Keep installation JSON, reviewed local config/manifest copies and trusted acceptance
code in the private operator repository. Control file SHA-256 fingerprints bind those
copies; candidate files must match at the exact admitted revision. The example's
placeholder digests and acceptance command intentionally fail until configured.
Provider graph settings, resource rates, native network allowlist and runtime secret
references belong to this policy. Candidate code cannot change them.

Inject a JSON map through `DEVROUTER_PREVIEW_CREDENTIALS`, using only scoped
`DEVROUTER_PREVIEW_*` variable names. Native scoped environment variables also work
and take precedence. Credentials are held in memory; malformed map errors suppress
contents. Deployment/state/forge token names cannot be mapped into runtime secrets.
The trusted acceptance command receives generation, revision and public URL map on
stdin, plus only its explicit environment allowlist. It must return JSON with the
same generation/revision/URLs and `ready`, `allowedSource`, `outsideDenied` all true.
Its implementation must exercise the application and both permitted/denied network
sources; returning those flags without that evidence does not qualify an installation.

```sh
devrouter preview doctor --installation /trusted/installation.json --json
devrouter preview state-init --installation /trusted/installation.json --json
devrouter preview handle-event --installation /trusted/installation.json \
  --project app --change 123 --json
devrouter preview sweep --installation /trusted/installation.json --json
```

`doctor` is offline by default and excludes credential input; exit 3 means
qualification is incomplete. `doctor --live` uses the installed forge token for
read-only controller settings verification. It changes no project settings.
`state-init` is an explicit one-time write. A permanent initialization witness prevents an accidentally missing pool from being recreated empty. Missing
established state requires operator recovery. The handler reconciles for at most
12 minutes; the independent finite sweep recovers interrupted work. History windows
and authority lookups are bounded; overflow refuses new effects while due cleanup
is still attempted. Keep the sweep scheduled and operational.

The reusable workflow builds an immutable reviewed controller before deployment
credentials are injected, checks out a separately pinned policy repository and uses
Azure OIDC for state access. It checks out no candidate branch. Set the installation's
state token name to `DEVROUTER_PREVIEW_STATE_TOKEN`; map the remaining provider/forge/
runtime names explicitly in the credential secret. Restrict the Azure identity to
the state container and its caller trust. Use a project-scoped Northflank token and
a bot identity with repository read/comment and current-permission lookup access.
The caller declares every secret; it never inherits all secrets. Pin the workflow
and `controller-ref` to the same reviewed commit. Public/private callers must meet
GitHub Actions access policies; self-hosted runners need the declared tool/network
prerequisites. Source templates are unqualified until a fresh live cycle succeeds.


A deterministic capacity, update-time or selection refusal completes the command
and reports its reason. It does not pause an already provisioning environment.
Post a new command after the condition changes. An initial refresh needing the full
setup budget can be refused while provisioning; the original generation continues.
Transport failures remain retryable and cannot be mistaken for a policy refusal.


## GitLab and other application stacks

GitLab.com and registered self-managed HTTPS API hosts use the same controller,
state pool, profile selection and provider. Admission verifies current effective
Developer-or-higher membership, a non-bot active user and an original unedited root
note. Thread replies, imported/system notes, edited commands and forks are ineligible.
The adapter checks cumulative diff completeness, rename paths, current target/head
and an independently verified merge base. API pagination and recovery are bounded;
installations with more than 10,000 effective members are unsupported until qualified.

Render a trusted controller-project caller:

```sh
devrouter preview init --repo . --integration gitlab \
  --controller-ref <40-character-commit> \
  --controller-image registry.example.org/controller@sha256:<64-character-digest> --json
```

The caller uses a public immutable remote include and integrity. The upstream file
must match the shipped template; a wrong ref fails integrity. Private or older
instances can vendor the reviewed template or use a same-instance pinned include.
No GitLab mirror or catalog is created. The operator builds the exact CLI and private
policy into the digest-pinned controller image at `/opt/devrouter` and
`/opt/devrouter-policy`. That image must never contain credentials. The template
uses no candidate checkout and permits only protected-ref trigger/schedule pipelines.
Before creating or exposing a trigger, an installation owner must set the controller
project's Minimum role to use pipeline variables to `no_one_allowed`. Typed inputs
remain usable. A role-based restriction such as `maintainer` is insufficient.
Register the actual controller project ID as `forge.controllerProjectId` in private
policy. Set the ingress target from that same value, and run
`preview doctor --live --installation <file>` from a trusted operator environment
before any privileged pipeline. The forge token must be able to read that project's
settings. In GitLab CI, `CI_PROJECT_ID` must also match that registered controller ID.
Missing/unreadable/unsafe settings keep GitLab qualification incomplete and
new starts refused. This pre-activation check is essential: an in-job check cannot
undo variable injection before Node or the shell starts. Restrict protected refs,
controller image changes and project/group credentials to installation owners.
Schedule `sweep` independently; webhook delivery alone is insufficient recovery.

Current GitLab documentation supports direct webhook pipeline triggers for Push/Tag.
The package therefore exports a small Node Fetch handler at
`@devrouter/cli/preview/gitlab-ingress`. Configure `createGitLabPreviewIngress` with
the registered candidate/controller project IDs, API endpoint, protected controller
ref and async hook-secret/trigger-token callbacks. Deploy it on a serverless Node
host under a separately approved rollout. It verifies the Note Hook secret, event
identity, same-project original command and fixed target before triggering typed
numeric hints. Its trigger token can reach controller credentials while variable
overrides are enabled; keep the receiver disabled until the mandatory project
setting is verified. The controller re-fetches authority and original notes; redeliveries are deduplicated by durable command identity. The
installation sweep recovers missed or failed deliveries. Configure edge request/time
limits and keep raw webhook bodies and token values out of logs.

Azure Blob state can use a scoped injected token or a federated assertion:

```json
{
  "containerUrl": "https://examplestore.blob.core.windows.net/previews",
  "federated": {
    "tenantIdEnv": "DEVROUTER_PREVIEW_AZURE_TENANT_ID",
    "clientIdEnv": "DEVROUTER_PREVIEW_AZURE_CLIENT_ID",
    "assertionEnv": "DEVROUTER_PREVIEW_AZURE_ASSERTION"
  }
}
```

Select exactly one method. The GitLab job requests an ID token for
`api://AzureADTokenExchange`; configure the exact issuer/audience/protected-controller
subject in Entra and restrict its data role to the state container. The CLI exchanges
the assertion for a short-lived storage token in memory. Self-managed GitLab OIDC
metadata must be reachable by Entra. Native token injection remains available when
federation is unavailable. Assertions and controller token variables cannot be mapped
into candidate runtime secrets.

The [Python/Postgres fixture](../examples/preview-http-db/README.md) uses resource
aliases with no Node, Hatchet or local devcontainer requirement. It is source
portability evidence. Live public/private GitHub/GitLab qualification and real expiry
with an unavailable controller remain separate rollout cells.

| Cell | Source evidence | Live support |
| --- | --- | --- |
| GitHub public/private | API/controller tests, pinned caller, installed package | Unqualified |
| GitLab public/private/self-managed | API/controller and ingress tests, integrity include | Unqualified |
| Northflank fixed expiry/deletion/network policy | Synthetic provider conformance | Unqualified |
| Python/Postgres | Offline graph, locked fixture and health endpoint source | Unqualified |

[GitLab's pipeline-variable restrictions](https://docs.gitlab.com/ci/variables/#restrict-pipeline-variables)
explain why `no_one_allowed` is required even when typed inputs are used. A source
pipeline template cannot change or prove this server-side setting on its own.
