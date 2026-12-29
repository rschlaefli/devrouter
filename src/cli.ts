#!/usr/bin/env node
import { Command } from "commander";

declare const __VERSION__: string;
const CLI_VERSION: string = typeof __VERSION__ !== "undefined" ? __VERSION__ : "0.0.0-dev";
const VERSION_FLAGS = new Set(["-V", "--version"]);

function withErrorHandling<TArgs extends unknown[]>(
  action: (...args: TArgs) => Promise<void>,
): (...args: TArgs) => Promise<void> {
  return async (...args: TArgs) => {
    try {
      await action(...args);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    }
  };
}

const program = new Command();
program
  .name("devrouter")
  .description("Local dev router CLI for stable .localhost routing across repositories")
  .showSuggestionAfterError(true)
  .showHelpAfterError();

const controllerCommand = program
  .command("controller")
  .description("Observe explicitly enrolled development sessions");
controllerCommand
  .command("run")
  .description("Run the foreground observer")
  .action(
    withErrorHandling(async () => {
      const { runControllerCommand } = await import("./commands/controller");
      await runControllerCommand("run", {});
    }),
  );
controllerCommand
  .command("observe")
  .argument("<path>")
  .requiredOption("--session <id>")
  .requiredOption("--profile <name>")
  .requiredOption("--require <selectors...>")
  .option("--json")
  .action(
    withErrorHandling(async (repo: string, options: Record<string, unknown>) => {
      const { runControllerCommand } = await import("./commands/controller");
      await runControllerCommand("observe", options, repo);
    }),
  );
for (const method of ["renew", "release", "watch", "protection-status", "protection-pin"]) {
  const command = controllerCommand
    .command(method)
    .requiredOption("--session <id>")
    .requiredOption("--store <id>")
    .requiredOption("--epoch <n>")
    .requiredOption("--generation <id>")
    .option("--json");
  if (method === "protection-pin")
    command
      .requiredOption("--pinned <true|false>")
      .requiredOption("--expected-protection-revision <number>");
  if (method === "watch")
    command
      .option("--after <cursor>")
      .option("--after-store <id>")
      .requiredOption("--timeout <seconds>");
  command.action(
    withErrorHandling(async (options: Record<string, unknown>) => {
      const { runControllerCommand } = await import("./commands/controller");
      await runControllerCommand(method, options);
    }),
  );
}
controllerCommand
  .command("status")
  .option("--session <id>")
  .option("--cursor <cursor>")
  .option("--json")
  .action(
    withErrorHandling(async (options: Record<string, unknown>) => {
      const { runControllerCommand } = await import("./commands/controller");
      await runControllerCommand("status", options);
    }),
  );

const capacityCommand = program
  .command("capacity")
  .description("Inspect machines-local capacity ledger state");
capacityCommand
  .command("reconcile")
  .description("Replace a provably lost capacity ledger with a fresh empty baseline")
  .option("--yes")
  .option("--json")
  .action(
    withErrorHandling(async (options: Record<string, unknown>) => {
      const { runCapacityCommand } = await import("./commands/capacity");
      await runCapacityCommand("reconcile", options);
    }),
  );

program
  .command("init")
  .description("Print an AI onboarding prompt template for adapting a repository to devrouter")
  .option("--repo <path>", "Repository path to embed in the prompt (defaults to current directory)")
  .option("--entries-json <json>", "Optional JSON array of app entries to embed in the prompt")
  .option("--json", "Output prompt and command intents as JSON")
  .option("--write-agents", "Write/update devrouter section in AGENTS.md")
  .option("--write-skill", "Write .agents/skills/devrouter/SKILL.md")
  .action(
    withErrorHandling(
      async (options: {
        repo?: string;
        entriesJson?: string;
        json?: boolean;
        writeAgents?: boolean;
        writeSkill?: boolean;
      }) => {
        const { runInitCommand } = await import("./commands/init");
        await runInitCommand(options);
      },
    ),
  );

program
  .command("upgrade")
  .description(
    "Show upgrade targets from .devrouter.yml devrouter.version or print a target prompt",
  )
  .argument("[version]", "Target devrouter version")
  .option(
    "--repo <path>",
    "Repository path containing .devrouter.yml (defaults to current directory)",
  )
  .action(
    withErrorHandling(
      async (targetVersion: string | undefined, _options: unknown, command: Command) => {
        const options = command.opts<{ repo?: string }>();
        const { runUpgradeCommand } = await import("./commands/upgrade");
        await runUpgradeCommand({ targetVersion, repo: options.repo });
      },
    ),
  );

program
  .command("setup")
  .description("Run first-time devrouter machine setup and report diagnostics")
  .option("--repo <path>", "Repository path for final diagnostics (defaults to current directory)")
  .option("--yes", "Confirm non-interactive setup actions")
  .option("--workspace-runtime <runtime>", "Persist the machine workspace runtime (devpod|devsy)")
  .option("--devsy-inactivity-timeout <duration>", "Deprecated and ignored; use --idle-stop")
  .option(
    "--idle-stop <duration|off>",
    "Install a launchd agent that stops managed environments idle this long (e.g. 30m), or remove it",
  )
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(
      async (options: {
        repo?: string;
        yes?: boolean;
        workspaceRuntime?: string;
        devsyInactivityTimeout?: string;
        idleStop?: string;
        json?: boolean;
      }) => {
        const { runSetupCommand } = await import("./commands/setup");
        await runSetupCommand(options);
      },
    ),
  );

program
  .command("up")
  .description("Ensure devnet and start shared Traefik (reserves 80/443/5432)")
  .action(
    withErrorHandling(async () => {
      const { runUpCommand } = await import("./commands/up");
      await runUpCommand();
    }),
  );

program
  .command("ensure")
  .description("Start and prove a primary or linked checkout's environment and routes")
  .argument("[path]", "Git checkout path (defaults to current directory)")
  .option("--profile <name>", "Start only this profile's apps/dependencies from .devrouter.yml")
  .option("--variant <name>", "Select a declared managed runtime variant")
  .option("--repair", "Repair a degraded managed runtime from its recorded profile")
  .option("--initialize-new", "Initialize one fresh disposable managed environment explicitly")
  .option("--replace-app", "Replace one proved stopped managed app; discard its writable layer")
  .option("--open", "Open HTTP routes after readiness succeeds")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (repoPath: string | undefined, _options: unknown, command: Command) => {
      const options = command.opts<{
        profile?: string;
        variant?: string;
        repair?: boolean;
        initializeNew?: boolean;
        replaceApp?: boolean;
        open?: boolean;
        json?: boolean;
      }>();
      const { runEnsureCommand } = await import("./commands/ensure");
      await runEnsureCommand({
        path: repoPath,
        profile: options.profile,
        variant: options.variant,
        repair: options.repair,
        initializeNew: options.initializeNew,
        replaceApp: options.replaceApp,
        open: Boolean(options.open),
        json: Boolean(options.json),
      });
    }),
  );

program
  .command("stop")
  .description("Stop one checkout's exact workspace runtime (DevPod/Devsy) and free its routes")
  .argument("[path]", "Git checkout path (defaults to current directory)")
  .option("--json", "Output JSON")
  .option("--delete", "Delete the exact workspace runtime instead of preserving its data")
  .option("--repair", "Recover a replaced managed population before stopping; preserves volumes")
  .action(
    withErrorHandling(async (repoPath: string | undefined, _options: unknown, command: Command) => {
      const options = command.opts<{ delete?: boolean; repair?: boolean; json?: boolean }>();
      const { runStopCommand } = await import("./commands/stop");
      await runStopCommand({
        path: repoPath,
        delete: Boolean(options.delete),
        repair: Boolean(options.repair),
        json: Boolean(options.json),
      });
    }),
  );

program
  .command("exec")
  .description("Run one literal command inside the exact checkout's running workspace runtime")
  .argument("[args...]", "[path] -- <command...>")
  .allowUnknownOption(true)
  .action(
    withErrorHandling(async () => {
      const commandIndex = process.argv.indexOf("exec", 2);
      const { parseExecInvocation, runExecCommand } = await import("./commands/exec");
      const invocation = parseExecInvocation(process.argv.slice(commandIndex + 1));
      await runExecCommand(invocation);
    }),
  );

program
  .command("env")
  .description(
    "Report one checkout's host-reachable URLs, TCP endpoints and CA path, or run a host command with them",
  )
  .argument("[args...]", "[path] [--json] | [path] -- <command...>")
  .allowUnknownOption(true)
  .action(
    withErrorHandling(async () => {
      const commandIndex = process.argv.indexOf("env", 2);
      const { parseEnvInvocation, runEnvCommand } = await import("./commands/env");
      await runEnvCommand(parseEnvInvocation(process.argv.slice(commandIndex + 1)));
    }),
  );

program
  .command("down")
  .description("Stop the shared Traefik router stack")
  .action(
    withErrorHandling(async () => {
      const { runDownCommand } = await import("./commands/down");
      await runDownCommand();
    }),
  );

program
  .command("status")
  .description("Show router/container/network/TLS status and bound ports")
  .option("--json", "Output JSON")
  .option("--repo <path>", "Repository path for repo-specific readiness insights")
  .action(
    withErrorHandling(async (options: { json?: boolean; repo?: string }) => {
      const { runStatusCommand } = await import("./commands/status");
      await runStatusCommand(options);
    }),
  );

const harnessCommand = program
  .command("harness")
  .description("Agent harness integration for managed environments");
harnessCommand
  .command("gate")
  .description("Defer one harness tool call until this checkout's lifecycle phase settles")
  .option("--repo <path>", "Repository path (defaults to the harness payload cwd)")
  .option("--wait-budget-ms <ms>", "Bounded defer budget in milliseconds before one refusal")
  .option("--json", "Print the devrouter decision envelope instead of the hook decision")
  .action(
    withErrorHandling(async (options: { repo?: string; waitBudgetMs?: string; json?: boolean }) => {
      const { runHarnessCommand } = await import("./commands/harness");
      await runHarnessCommand("gate", options, options.repo);
    }),
  );

program
  .command("doctor")
  .alias("verify")
  .description("Run global + repo diagnostics with actionable fixes for humans and AI agents")
  .option("--repo <path>", "Repository path to validate (defaults to current directory)")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (options: { repo?: string; json?: boolean }) => {
      const { runDoctorCommand } = await import("./commands/doctor");
      await runDoctorCommand(options);
    }),
  );

program
  .command("ls")
  .alias("list")
  .description("List active HTTP and TCP routes from Docker labels and host runtime state")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (options: { json?: boolean }) => {
      const { runLsCommand } = await import("./commands/ls");
      await runLsCommand(Boolean(options.json));
    }),
  );

program
  .command("open")
  .description("Open HTTP routes in browser or show TCP connection hints by app/service/host name")
  .argument("<name>", "app name, service name, or host")
  .action(
    withErrorHandling(async (name: string) => {
      const { runOpenCommand } = await import("./commands/open");
      await runOpenCommand(name);
    }),
  );

program
  .command("logs")
  .description("Show Traefik logs or the bounded latest managed ensure output")
  .option("--repo <path>", "Read private lifecycle output for the exact checkout")
  .option("-f, --follow", "Follow log output")
  .option("--tail <lines>", "Number of lines to show from end of logs", "100")
  .action(
    withErrorHandling(async (options: { follow?: boolean; tail?: string; repo?: string }) => {
      const { runLogsCommand } = await import("./commands/logs");
      await runLogsCommand(options);
    }),
  );

const repoCommand = program
  .command("repo")
  .description("Create and manage `.devrouter.yml` in repositories");

repoCommand
  .command("init")
  .description("Initialize `.devrouter.yml` in a repository")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .action(
    withErrorHandling(async (options: { repo?: string }) => {
      const { runRepoInitCommand } = await import("./commands/repo-init");
      await runRepoInitCommand({ ...options, installedVersion: CLI_VERSION });
    }),
  );

repoCommand
  .command("inspect")
  .description("Inspect repository stack facts for agent-native onboarding")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (options: { repo?: string; json?: boolean }) => {
      const { runRepoInspectCommand } = await import("./commands/repo-inspect");
      await runRepoInspectCommand(options);
    }),
  );

repoCommand
  .command("agents")
  .description("Write/update devrouter section in the repo's AGENTS.md")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .action(
    withErrorHandling(async (options: { repo?: string }) => {
      const { runRepoAgentsCommand } = await import("./commands/repo-agents");
      await runRepoAgentsCommand(options);
    }),
  );

const repoDevcontainerCommand = repoCommand
  .command("devcontainer")
  .description("Manage devcontainer onboarding");

repoDevcontainerCommand
  .command("write")
  .description("Plan or write a conservative devcontainer scaffold")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--dry-run", "Print the planned file changes without writing")
  .option("--yes", "Write files when no conflicts are detected")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(
      async (options: { repo?: string; dryRun?: boolean; yes?: boolean; json?: boolean }) => {
        const { runRepoDevcontainerWriteCommand } = await import("./commands/repo-devcontainer");
        await runRepoDevcontainerWriteCommand({ ...options, installedVersion: CLI_VERSION });
      },
    ),
  );

repoDevcontainerCommand
  .command("verify")
  .description("Verify devcontainer onboarding state and emit PR evidence")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--live", "Register proxy routes and probe HTTP routes")
  .option("--yes", "Confirm live verification actions")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(
      async (options: { repo?: string; live?: boolean; yes?: boolean; json?: boolean }) => {
        const { runRepoDevcontainerVerifyCommand } = await import("./commands/repo-devcontainer");
        await runRepoDevcontainerVerifyCommand(options);
      },
    ),
  );

const profileCommand = program
  .command("profile")
  .description("Resolve profiles from `.devrouter.yml` without starting a runtime");

profileCommand
  .command("resolve")
  .description("Print the exact apps, dependencies, services, and processes for a profile")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option(
    "--profile <name>",
    "Profile name or comma-separated selection (defaults to configured profile)",
  )
  .option("--json", "Output stable JSON")
  .action(
    withErrorHandling(async (options: { repo?: string; profile?: string; json?: boolean }) => {
      const { runProfileResolveCommand } = await import("./commands/profile");
      await runProfileResolveCommand(options);
    }),
  );

profileCommand
  .command("plan")
  .description("Validate a profile against a repository contract and emit literal bindings")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option(
    "--profile <name>",
    "Profile name or comma-separated selection (defaults to configured profile)",
  )
  .requiredOption("--contract <path>", "Repository-relative profile plan contract")
  .option("--output <path>", "Atomically write the JSON plan with mode 0600")
  .option("--json", "Output stable JSON")
  .action(
    withErrorHandling(
      async (options: {
        repo?: string;
        profile?: string;
        contract: string;
        output?: string;
        json?: boolean;
      }) => {
        const { runProfilePlanCommand } = await import("./commands/profile");
        await runProfilePlanCommand(options);
      },
    ),
  );

const previewCommand = program
  .command("preview")
  .description("Inspect opt-in remote previews without starting a local runtime");
for (const action of ["start", "status", "stop", "profiles", "comment", "closed"] as const) {
  previewCommand
    .command(action)
    .description(`Run the installed Railway preview ${action} command`)
    .option("--installation <path>", "Absolute private railway.json path pinned by the operator")
    .option("--branch <name>", "Allowed source branch")
    .option("--pr <number>", "Same-repository GitHub pull request")
    .option("--comment <id>", "Revalidate an original GitHub PR comment")
    .option("--request-id <id>", "Unique operator request ID, reused across retries")
    .option("--hours <number>", "1 or 2 (default 2)")
    .option("--alias <name>", "One reviewed preview alias (required for a branch)")
    .option("--json", "Emit machine-readable output")
    .action(
      withErrorHandling(async (options) => {
        const { runRailwayCLI } = await import("./commands/railway");
        await runRailwayCLI(action, options);
      }),
    );
}
previewCommand
  .command("plan")
  .description("Resolve a preview manifest into an offline resource plan")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--alias <names>", "Preview alias or reviewed comma-separated union")
  .option("--source <path>", "Repository-relative JSON source identity and changed paths")
  .option("--list", "List declared preview aliases")
  .option("--json", "Output structured JSON")
  .action(
    withErrorHandling(async (options) => {
      const { runPreviewPlanCommand } = await import("./commands/preview");
      await runPreviewPlanCommand(options);
    }),
  );
for (const action of ["doctor", "state-init", "handle-event", "sweep"] as const) {
  previewCommand
    .command(action)
    .description(
      action === "doctor"
        ? "Inspect reviewed policy; --live reads platform settings"
        : "Reconcile an explicitly installed remote preview controller",
    )
    .requiredOption(
      "--installation <file>",
      "Trusted installation JSON; never a candidate checkout",
    )
    .option("--project <key>", "Registered project key for handle-event")
    .option("--change <number>", "PR or MR number, treated only as a hint")
    .option("--live", "Doctor only: read the registered controller platform settings")
    .option("--json", "Print structured output")
    .action(
      withErrorHandling(async (options) => {
        const { runPreviewInstallationCommand } = await import("./commands/preview");
        await runPreviewInstallationCommand(action, options);
      }),
    );
}
previewCommand
  .command("init")
  .description("Print a preview manifest or pinned CI caller for review")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--integration <forge>", "Render a GitHub or GitLab caller instead of a manifest")
  .option("--controller-ref <sha>", "Reviewed immutable Devrouter commit")
  .option("--controller-image <digest>", "Reviewed GitLab controller image digest")
  .option("--policy-ref <sha>", "Reviewed immutable installation repository commit")
  .option("--policy-repository <owner/repo>", "Private installation repository")
  .option("--installation <path>", "Policy repository installation JSON")
  .option("--project <key>", "Registered project key")
  .option("--sweeper", "Render the once-per-installation recovery sweep caller")
  .option("--write", "Create only an absent scaffold or caller file")
  .option("--json", "Output the scaffold and setup checklist as JSON")
  .action(
    withErrorHandling(async (options) => {
      const { runPreviewInitCommand } = await import("./commands/preview");
      await runPreviewInitCommand(options);
    }),
  );

const appCommand = program
  .command("app")
  .description("Manage app entries and runtime actions from `.devrouter.yml`");

appCommand
  .command("add")
  .description("Add or update one app definition in `.devrouter.yml`")
  .requiredOption("--name <name>", "App name")
  .option("--kind <kind>", "app or dependency", "app")
  .option("--host <host>", "Hostname ending with .localhost (required for --kind app)")
  .option("--protocol <protocol>", "http or tcp (required for --kind app)")
  .option(
    "--runtime <runtime>",
    "host, docker, or proxy (required for --kind app, optional for --kind dependency)",
  )
  .option("--service <service>", "Docker service name (runtime=docker)")
  .option("--port <port>", "Internal port (runtime=docker)", (value) => Number(value))
  .option("--upstream <host:port>", "Already-running upstream to route to (runtime=proxy)")
  .option(
    "--compose-file <file>",
    "Compose file path (repeatable)",
    (value, prev: string[] | undefined) => {
      const next = prev ?? [];
      next.push(value);
      return next;
    },
  )
  .option("--router <id>", "Optional Traefik router ID")
  .option("--tcp-protocol <protocol>", "tcp protocol (postgres, redis, mariadb, mysql)")
  .option("--command <command>", "Host command (runtime=host)")
  .option("--cwd <path>", "Host command working directory (runtime=host)")
  .option(
    "--depends-on <app>",
    "Dependency app name (repeatable)",
    (value, prev: string[] | undefined) => {
      const next = prev ?? [];
      next.push(value);
      return next;
    },
  )
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .action(
    withErrorHandling(
      async (options: {
        name: string;
        kind?: "app" | "dependency";
        host?: string;
        protocol?: "http" | "tcp";
        runtime?: "host" | "docker" | "proxy";
        service?: string;
        port?: number;
        upstream?: string;
        composeFile?: string[];
        router?: string;
        tcpProtocol?: string;
        command?: string;
        cwd?: string;
        dependsOn?: string[];
        repo?: string;
      }) => {
        const { runAppAddCommand } = await import("./commands/app-add");
        await runAppAddCommand(options);
      },
    ),
  );

appCommand
  .command("ls")
  .description("List app definitions from `.devrouter.yml`")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (options: { repo?: string; json?: boolean }) => {
      const { runAppLsCommand } = await import("./commands/app-ls");
      await runAppLsCommand(options);
    }),
  );

appCommand
  .command("run")
  .description("Run one configured app and reconcile its active route")
  .argument("<name>", "Configured app name")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--yes", "Auto-start dependencies without prompt")
  .option("--env <env>", "Override secretManager {env} placeholder")
  .option(
    "--workspace <slug>",
    "Override the per-workspace token (default: auto from git worktree)",
  )
  .action(
    withErrorHandling(async (name: string, _options: unknown, command: Command) => {
      const options = command.opts<{
        repo?: string;
        yes?: boolean;
        env?: string;
        workspace?: string;
      }>();
      const { runAppRunCommand } = await import("./commands/app-run");
      await runAppRunCommand({
        name,
        repo: options.repo,
        yes: Boolean(options.yes),
        env: options.env,
        workspace: options.workspace,
      });
    }),
  );

appCommand
  .command("exec")
  .description("Run a one-shot command with resolved dependency env vars (e.g. prisma migrate)")
  .argument("<name>", "Configured app name")
  .argument("<command...>", "Command to execute (use -- to separate)")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option("--yes", "Auto-start dependencies without prompt")
  .option("--shell", "Run command through system shell (requires a single command string after --)")
  .option("--env <env>", "Override secretManager {env} placeholder")
  .option(
    "--workspace <slug>",
    "Override the per-workspace token (default: auto from git worktree)",
  )
  .action(
    withErrorHandling(
      async (name: string, commandParts: string[], _options: unknown, command: Command) => {
        const options = command.opts<{
          repo?: string;
          yes?: boolean;
          shell?: boolean;
          env?: string;
          workspace?: string;
        }>();
        const { runAppExecCommand } = await import("./commands/app-exec");
        await runAppExecCommand({
          name,
          repo: options.repo,
          yes: Boolean(options.yes),
          shell: Boolean(options.shell),
          env: options.env,
          workspace: options.workspace,
          command: commandParts,
        });
      },
    ),
  );

appCommand
  .command("rm")
  .description("Remove one app definition from `.devrouter.yml` (and free its route)")
  .argument("<name>", "Configured app name")
  .option("--repo <path>", "Repository path (defaults to current directory)")
  .option(
    "--keep-config",
    "Only free the live route/hostname; leave the `.devrouter.yml` app definition untouched",
  )
  .action(
    withErrorHandling(async (name: string, _options: unknown, command: Command) => {
      const options = command.opts<{ repo?: string; keepConfig?: boolean }>();
      const { runAppRmCommand } = await import("./commands/app-rm");
      await runAppRmCommand({ name, repo: options.repo, keepConfig: Boolean(options.keepConfig) });
    }),
  );

const tlsCommand = program
  .command("tls")
  .description("TLS helpers for HTTPS and Postgres SNI routing");

tlsCommand
  .command("install")
  .description("Install mkcert certs and enable HTTPS + TLS redirect behavior")
  .action(
    withErrorHandling(async () => {
      const { runTLSInstallCommand } = await import("./commands/tls");
      await runTLSInstallCommand();
    }),
  );

const workspaceCommand = program
  .command("workspace")
  .description("Spin up / list / tear down isolated worktree+devcontainer workspaces");

workspaceCommand
  .command("up")
  .description(
    "Create a worktree for <branch>, bring up its workspace runtime, and register namespaced routes",
  )
  .argument("<branch>", "Git branch to base the workspace on")
  .option("--path <dir>", "Worktree directory (default: <repo>/trees/<workspace>)")
  .option("--no-devpod", "Only create the worktree; do not start the environment or change routes")
  .option("--open", "Open the namespaced routes after registering")
  .option("--repo <path>", "Main repository path (defaults to current directory)")
  .action(
    withErrorHandling(async (branch: string, _options: unknown, command: Command) => {
      const options = command.opts<{
        path?: string;
        devpod?: boolean;
        open?: boolean;
        repo?: string;
      }>();
      const { runWorkspaceUpCommand } = await import("./commands/workspace");
      // commander sets `devpod: false` for --no-devpod; normalize to noDevpod.
      await runWorkspaceUpCommand(branch, {
        path: options.path,
        noDevpod: options.devpod === false,
        open: Boolean(options.open),
        repo: options.repo,
      });
    }),
  );

workspaceCommand
  .command("ensure")
  .description(
    "Start and prove a primary or linked checkout's workspace runtime, upstreams, and routes",
  )
  .argument("[path]", "Git checkout path (defaults to current directory)")
  .option("--profile <name>", "Start only this profile's apps/dependencies from .devrouter.yml")
  .option("--variant <name>", "Select a declared managed runtime variant")
  .option("--repair", "Repair a degraded managed runtime from its recorded profile")
  .option("--initialize-new", "Initialize one fresh disposable managed environment explicitly")
  .option("--replace-app", "Replace one proved stopped managed app; discard its writable layer")
  .option("--open", "Open HTTP routes after readiness succeeds")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(
      async (worktreePath: string | undefined, _options: unknown, command: Command) => {
        const options = command.opts<{
          profile?: string;
          variant?: string;
          repair?: boolean;
          initializeNew?: boolean;
          replaceApp?: boolean;
          open?: boolean;
          json?: boolean;
        }>();
        const { runEnsureCommand } = await import("./commands/ensure");
        await runEnsureCommand({
          path: worktreePath,
          profile: options.profile,
          variant: options.variant,
          repair: options.repair,
          initializeNew: options.initializeNew,
          replaceApp: options.replaceApp,
          open: Boolean(options.open),
          json: Boolean(options.json),
        });
      },
    ),
  );

workspaceCommand
  .command("ls")
  .description("List git worktrees with their workspace token and active route count")
  .option("--repo <path>", "Main repository path (defaults to current directory)")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{ repo?: string; json?: boolean }>();
      const { runWorkspaceLsCommand } = await import("./commands/workspace");
      runWorkspaceLsCommand(options);
    }),
  );

workspaceCommand
  .command("cleanup")
  .description("Report managed workspace activity, identity, checkout, and integration evidence")
  .option("--repo <path>", "Main repository path (defaults to current directory)")
  .option("--inactive-for <duration>", "Inactive threshold using Ns, Nm, Nh, Nd, or Nw", "30d")
  .option("--check-merged", "Enable read-only origin and GitHub/GitLab integration checks")
  .option("--measure-size", "Measure per-workspace storage consumption (slower, still read-only)")
  .option(
    "--all-worktrees",
    "Add a Git-safety verdict for every linked worktree, managed or not (schema version 3)",
  )
  .option("--json", "Output the stable cleanup report as JSON")
  .option(
    "--manifest",
    "Emit a canonical reclaim manifest of quiet RECLAIM trees (needs --all-worktrees --check-merged)",
  )
  .option("--output <file>", "Write the manifest to a new file and print its SHA-256")
  .option(
    "--action <action>",
    "Manifest action: reclaim (needs --check-merged), trim (declared worktrees.trim paths) or leftover (Docker stacks of deleted checkouts)",
    "reclaim",
  )
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{
        repo?: string;
        inactiveFor?: string;
        checkMerged?: boolean;
        measureSize?: boolean;
        allWorktrees?: boolean;
        json?: boolean;
        manifest?: boolean;
        output?: string;
        action?: "reclaim" | "trim" | "leftover";
      }>();
      const { runWorkspaceCleanupCommand } = await import("./commands/workspace");
      runWorkspaceCleanupCommand({
        repo: options.repo,
        inactiveFor: options.inactiveFor,
        checkMerged: Boolean(options.checkMerged),
        measureSize: Boolean(options.measureSize),
        allWorktrees: Boolean(options.allWorktrees),
        json: Boolean(options.json),
        manifest: Boolean(options.manifest),
        output: options.output,
        action: options.action,
      });
    }),
  );

const manifestCommand = workspaceCommand
  .command("manifest")
  .description("Hash or narrow a content-addressed worktree reclaim manifest");

manifestCommand
  .command("hash")
  .description("Validate a manifest and print its SHA-256")
  .argument("<file>", "Manifest file")
  .action(
    withErrorHandling(async (file: string) => {
      const { runWorkspaceManifestHashCommand } = await import("./commands/workspace");
      runWorkspaceManifestHashCommand(file);
    }),
  );

manifestCommand
  .command("select")
  .description("Print a canonical subset manifest of exact candidate IDs")
  .argument("<file>", "Source manifest file")
  .requiredOption("--expected-sha256 <hash>", "SHA-256 of the source manifest")
  .requiredOption(
    "--id <candidate-id>",
    "Candidate ID to keep (repeatable)",
    (value: string, previous: string[] = []) => [...previous, value],
  )
  .action(
    withErrorHandling(async (file: string, _options: unknown, command: Command) => {
      const options = command.opts<{ expectedSha256: string; id: string[] }>();
      const { runWorkspaceManifestSelectCommand } = await import("./commands/workspace");
      runWorkspaceManifestSelectCommand(file, options);
    }),
  );

workspaceCommand
  .command("reclaim")
  .description(
    "Remove the worktrees of an approved manifest, re-verifying each inside its lifecycle lock",
  )
  .requiredOption("--manifest <file>", "Approved reclaim manifest")
  .requiredOption("--sha256 <hash>", "Approved SHA-256 of the manifest")
  .option("--max-age <duration>", "Refuse a manifest older than this (Ns, Nm, Nh, Nd, Nw)", "24h")
  .option(
    "--inactive-for <duration>",
    "Without a veto command, require no activity inside this window",
    "24h",
  )
  .option(
    "--veto-command <path>",
    "Absolute path of an executable called with the worktree path; a non-zero exit skips it",
  )
  .option("--yes", "Reclaim; without it the command is a dry run")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{
        manifest: string;
        sha256: string;
        maxAge?: string;
        inactiveFor?: string;
        vetoCommand?: string;
        yes?: boolean;
        json?: boolean;
      }>();
      const { runWorkspaceReclaimCommand } = await import("./commands/workspace");
      await runWorkspaceReclaimCommand(options);
    }),
  );

workspaceCommand
  .command("trim")
  .description(
    "Remove the declared trim paths of an approved manifest, re-verifying each tree inside its lifecycle lock",
  )
  .requiredOption("--manifest <file>", "Approved trim manifest")
  .requiredOption("--sha256 <hash>", "Approved SHA-256 of the manifest")
  .option("--max-age <duration>", "Refuse a manifest older than this (Ns, Nm, Nh, Nd, Nw)", "24h")
  .option(
    "--inactive-for <duration>",
    "Without a veto command, require no activity inside this window",
    "14d",
  )
  .option(
    "--veto-command <path>",
    "Absolute path of an executable called with the worktree path; a non-zero exit skips it",
  )
  .option("--yes", "Trim; without it the command is a dry run")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{
        manifest: string;
        sha256: string;
        maxAge?: string;
        inactiveFor?: string;
        vetoCommand?: string;
        yes?: boolean;
        json?: boolean;
      }>();
      const { runWorkspaceTrimCommand } = await import("./commands/workspace");
      await runWorkspaceTrimCommand(options);
    }),
  );

workspaceCommand
  .command("leftover")
  .description(
    "Remove the Docker containers, volumes and networks of an approved leftover manifest, re-verifying each stack inside the provider locks",
  )
  .requiredOption("--manifest <file>", "Approved leftover manifest")
  .requiredOption("--sha256 <hash>", "Approved SHA-256 of the manifest")
  .option("--max-age <duration>", "Refuse a manifest older than this (Ns, Nm, Nh, Nd, Nw)", "24h")
  .option("--yes", "Remove; without it the command is a dry run")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{
        manifest: string;
        sha256: string;
        maxAge?: string;
        yes?: boolean;
        json?: boolean;
      }>();
      const { runWorkspaceLeftoverCommand } = await import("./commands/workspace");
      runWorkspaceLeftoverCommand(options);
    }),
  );

workspaceCommand
  .command("idle")
  .description("Report which running managed environments are idle, active, unknown, or protected")
  .option("--repo <path>", "Only report checkouts of this repository (defaults to every checkout)")
  .option("--idle-for <duration>", "Idle threshold using Ns, Nm, Nh, Nd, or Nw", "30m")
  .option("--stop", "Stop idle environments through the supervised stop path")
  .option("--json", "Output the idle report as JSON")
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{
        repo?: string;
        idleFor?: string;
        stop?: boolean;
        json?: boolean;
      }>();
      const { runWorkspaceIdleCommand } = await import("./commands/workspace");
      await runWorkspaceIdleCommand({
        repo: options.repo,
        idleFor: options.idleFor,
        stop: Boolean(options.stop),
        json: Boolean(options.json),
      });
    }),
  );

workspaceCommand
  .command("pin")
  .description("Keep a running managed environment from being stopped as idle")
  .argument("[path]", "Checkout path (defaults to current directory)")
  .option("--off", "Remove the pin")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (pathArg: string | undefined, _options: unknown, command: Command) => {
      const options = command.opts<{ off?: boolean; json?: boolean }>();
      const { runWorkspacePinCommand } = await import("./commands/workspace");
      runWorkspacePinCommand({
        path: pathArg,
        off: Boolean(options.off),
        json: Boolean(options.json),
      });
    }),
  );

workspaceCommand
  .command("gc")
  .description("Report or clean missing ledger-owned workspace resources")
  .option("--repo <path>", "Main repository path (defaults to current directory)")
  .option("--json", "Output JSON")
  .option("--yes", "Delete eligible workspace runtime, route, and ownership resources")
  .action(
    withErrorHandling(async (_options: unknown, command: Command) => {
      const options = command.opts<{ repo?: string; json?: boolean; yes?: boolean }>();
      const { runWorkspaceGcCommand } = await import("./commands/workspace");
      runWorkspaceGcCommand(options);
    }),
  );

workspaceCommand
  .command("stop")
  .description("Stop a workspace's runtime and free routes while preserving its worktree and data")
  .argument("<workspace>", "Workspace token or live branch name")
  .option("--repo <path>", "Main repository path (defaults to current directory)")
  .action(
    withErrorHandling(async (target: string, _options: unknown, command: Command) => {
      const options = command.opts<{ repo?: string }>();
      const { runWorkspaceStopCommand } = await import("./commands/workspace");
      await runWorkspaceStopCommand(target, options);
    }),
  );

workspaceCommand
  .command("down")
  .description("Delete a workspace's runtime and routes, then remove its clean Git worktree")
  .argument("<workspace>", "Workspace token or live branch name")
  .option("--keep-worktree", "Delete runtime resources but preserve the Git worktree and record")
  .option("--repo <path>", "Main repository path (defaults to current directory)")
  .action(
    withErrorHandling(async (target: string, _options: unknown, command: Command) => {
      const options = command.opts<{
        keepWorktree?: boolean;
        repo?: string;
      }>();
      const { runWorkspaceDownCommand } = await import("./commands/workspace");
      await runWorkspaceDownCommand(target, options);
    }),
  );

workspaceCommand
  .command("journal")
  .description("Inspect and recover workspace lifecycle journals")
  .command("settle")
  .description(
    "Settle an interrupted lifecycle operation as unobservable so ensure and stop can proceed",
  )
  .argument("[path]", "Checkout path (defaults to current directory)")
  .option("--json", "Output JSON")
  .action(
    withErrorHandling(async (path: string | undefined, _options: unknown, command: Command) => {
      const options = command.opts<{ json?: boolean }>();
      const { runWorkspaceJournalSettleCommand } = await import("./commands/workspace");
      await runWorkspaceJournalSettleCommand({ ...(path ? { path } : {}), ...options });
    }),
  );

function parseVersionRequest(argv: string[]): { repo?: string } | null {
  let requested = false;
  let repo: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (VERSION_FLAGS.has(token)) {
      requested = true;
      continue;
    }

    if (token === "--repo") {
      const nextToken = argv[index + 1];
      if (!nextToken) {
        throw new Error("--repo requires a value when used with -V/--version.");
      }
      repo = nextToken;
      index += 1;
      continue;
    }

    if (token.startsWith("--repo=")) {
      const value = token.slice("--repo=".length).trim();
      if (value.length === 0) {
        throw new Error("--repo requires a value when used with -V/--version.");
      }
      repo = value;
      continue;
    }

    return null;
  }

  return requested ? { repo } : null;
}

async function runCli(): Promise<void> {
  const versionRequest = parseVersionRequest(process.argv.slice(2));
  if (versionRequest) {
    const { runVersionCommand } = await import("./commands/version");
    await runVersionCommand({
      repo: versionRequest.repo,
      installedVersion: CLI_VERSION,
    });
    return;
  }

  await program.parseAsync(process.argv);
}

runCli().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error: ${message}\n`);
  process.exitCode = 1;
});
