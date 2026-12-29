import { describe, expect, it, vi } from "vitest";
import { GitHubPreviewForge } from "../forge/github";
import { type RailwayInstallation, railwayGraphQL, runRailwayCommand } from "../providers/railway";
import { railwayServices } from "../providers/railway-services";

const sha = "a".repeat(40);
const control = "b".repeat(40);
const source = {
  head: sha,
  target: control,
  mergeBase: control,
  complete: true,
  changes: [{ status: "M" as const, path: "src/web.ts" }],
};
const config = "version: 1\napps: []";
const manifest = `
version: 1
aliases:
  web: {resources: [web]}
  full: {resources: [web, worker]}
bindings: {apps: {}, services: {}, processes: {}, dependencies: {}}
resources:
  db: {kind: postgres}
  web: {kind: service, imageTarget: web, dependsOn: [db], ports: [{name: http, port: 3000, public: true}]}
  worker: {kind: service, imageTarget: worker}
selection:
  rules: [{paths: ['src/**'], aliases: [web]}]
  ignorePaths: ['docs/**']
  controlPaths: []
  fallback: full
  allowedUnions: []
`;

function setup() {
  const snapshot = {
    open: true,
    sameProject: true,
    commandAfter: 0,
    source,
    identity: { forgeHost: "github.com", projectId: "123", change: 9 },
  };
  const start = vi.fn(async (request, recheck) => {
    await recheck();
    return {
      state: "running",
      target: request.target,
      revision: request.revision,
      alias: request.alias,
      generation: "d".repeat(24),
      expiresAt: new Date(Date.now() + 3_599_000).toISOString(),
      urls: [`https://web.${"d".repeat(24)}.preview.example.org`],
    };
  });
  const installation: RailwayInstallation = {
    repository: "example/app",
    repositoryId: "123",
    projectId: "isolated",
    zone: "preview.example.org",
    controlRevision: control,
    controls: ["deploy"],
    branches: ["main", "ai"],
    config,
    manifest,
    omissions: [],
    prices: {
      validUntil: new Date(Date.now() + 86400000).toISOString(),
      hourlyCents: { db: 3, web: 4, worker: 5, gateway: 1 },
      reserveCents: 2,
      maxCents: 40,
    },
    github: {
      branch: vi.fn(async () => sha),
      snapshot: vi.fn(async () => snapshot),
      commands: vi.fn(async () => []),
      admission: vi.fn(async () => null),
      assertControls: vi.fn(async () => {}),
    },
    operator: { start, status: vi.fn(), stop: vi.fn() },
  };
  return { installation, start, snapshot };
}

describe("Railway admission", () => {
  it("hands the reviewed dependency closure and bounded quote to the operator for a branch", async () => {
    const { installation, start } = setup();
    const report = await runRailwayCommand(installation, {
      action: "start",
      branch: "ai",
      alias: "web",
      hours: "1",
      requestId: "manual-1",
    });
    expect(report).toMatchObject({
      state: "running",
      target: "branch:ai",
      revision: sha,
      alias: "web",
    });
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0][0]).toMatchObject({
      version: 1,
      controlRevision: control,
      revision: sha,
      target: "branch:ai",
      alias: "web",
      hours: 1,
      resources: ["db", "web"],
      quoteCents: 10,
      requestId: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(installation.github.assertControls).toHaveBeenCalled();
  });
});

const pr = { action: "start", pr: "9", requestId: "one" } as const;
it("plans a PR from the complete diff and checks for drift before allocation", async () => {
  const { installation, start, snapshot } = setup();
  const report = await runRailwayCommand(installation, pr);
  expect(report).toMatchObject({ state: "running", alias: "web", target: "pr:9" });
  const [request, recheck] = start.mock.calls[0];
  expect(request.hours).toBe(2);
  expect(request.quoteCents).toBe(18);
  snapshot.source = { ...source, head: "c".repeat(40) };
  await expect(recheck()).rejects.toThrow(/source changed/);
});
it.each([
  "fork",
  "closed",
  "incomplete",
  "changed",
  "drift",
  "exceeded",
  "stale",
  "not-priced",
  "unlisted",
  "bad hours",
  "ambiguous",
])("blocks %s before start", async (why) => {
  const { installation, start, snapshot } = setup();
  const options: {
    action: "start";
    pr?: string;
    branch?: string;
    hours?: string;
    alias: string;
    requestId: string;
  } = { ...pr, alias: "web" };
  if (why === "fork") snapshot.sameProject = false;
  if (why === "closed") snapshot.open = false;
  if (why === "incomplete") snapshot.source = { ...source, complete: false };
  if (why === "changed")
    snapshot.source = { ...source, changes: [{ status: "M", path: ".devrouter.yml" }] };
  if (why === "drift")
    installation.github.assertControls = async () => {
      throw new Error("drift");
    };
  if (why === "exceeded") installation.prices.maxCents = 17;
  if (why === "stale") installation.prices.validUntil = "2001-12-01T12:00:00Z";
  if (why === "not-priced") delete installation.prices.hourlyCents.gateway;
  if (why === "bad hours") options.hours = "3";
  if (why === "unlisted") {
    delete options.pr;
    options.branch = "production";
  }
  if (why === "ambiguous") options.branch = "main";
  await expect(runRailwayCommand(installation, options)).rejects.toThrow();
  expect(start).not.toHaveBeenCalled();
});
it("does not request any resources for documentation-only changes", async () => {
  const { installation, snapshot, start } = setup();
  snapshot.source = { ...source, changes: [{ status: "M", path: "docs/guide.md" }] };
  expect(await runRailwayCommand(installation, pr)).toMatchObject({ state: "no-runtime" });
  expect(start).not.toHaveBeenCalled();
});
it("ties automatic start to an original human comment and revalidates permissions", async () => {
  const { installation, snapshot, start } = setup();
  const options = { action: "comment", pr: "9", comment: "67" } as const;
  const auth = {
    identity: snapshot.identity,
    originalHumanRoot: true,
    actorCanWrite: true,
    commandId: "67",
    createdAt: Date.now() - 8000,
    command: { kind: "start" as const, aliases: [] },
    sameProject: true,
    open: true,
  };
  installation.github.admission = async () => ({ ...auth });
  await runRailwayCommand(installation, options);
  await runRailwayCommand(installation, options);
  expect(start.mock.calls[0][0].requestId).toBe(start.mock.calls[1][0].requestId);
  auth.actorCanWrite = false;
  await expect(start.mock.calls[0][1]()).rejects.toThrow(/not authorized/);
  auth.actorCanWrite = true;
  auth.createdAt -= 16 * 60_000;
  await expect(runRailwayCommand(installation, options)).rejects.toThrow(/not authorized/);
  expect(start).toHaveBeenCalledTimes(2);
});
it("checks close against GitHub and stops only the matching target", async () => {
  const { installation, snapshot } = setup();
  const options = { action: "closed", pr: "9" } as const;
  await expect(runRailwayCommand(installation, options)).rejects.toThrow(/open/);
  snapshot.open = false;
  snapshot.commandAfter = Date.now() - 10;
  vi.mocked(installation.operator.stop).mockResolvedValue({
    state: "stopping",
    target: "pr:9",
    secret: "not for output",
  });
  expect(await runRailwayCommand(installation, options)).toEqual({
    version: 1,
    target: "pr:9",
    state: "stopping",
  });
  expect(installation.operator.stop).toHaveBeenCalledOnce();
});
it("rejects unrelated URLs and strips arbitrary operator errors and fields", async () => {
  const { installation } = setup();
  installation.operator.start = async (request) => ({
    state: "running",
    revision: sha,
    target: request.target,
    alias: request.alias,
    generation: "a".repeat(24),
    expiresAt: new Date(Date.now() + 1000000).toISOString(),
    urls: ["https://malicious.example"],
  });
  await expect(runRailwayCommand(installation, pr)).rejects.toThrow(/invalid endpoints/);
  const send = vi.fn(async () =>
    Response.json({ errors: [{ message: "private" }], data: { ok: true } }),
  );
  await expect(railwayGraphQL("placeholder", send)("query", {})).rejects.toThrow(
    /^Railway operation unconfirmed.$/,
  );
  expect(send).toHaveBeenCalledOnce();
});

describe("Railway dispatch", () => {
  it("spaces concurrent starts without waiting for earlier responses", async () => {
    vi.useFakeTimers();
    try {
      const starts: number[] = [];
      const graphql = railwayGraphQL("test", async () => {
        starts.push(performance.now());
        await new Promise((resolve) => setTimeout(resolve, 900));
        return Response.json({ data: { ok: true } });
      });
      const requests = Array.from({ length: 12 }, () => graphql("query inventory", {}));
      await vi.advanceTimersByTimeAsync(400);
      expect(starts).toHaveLength(3);
      await vi.runAllTimersAsync();
      expect(await Promise.all(requests)).toHaveLength(12);
      for (const [index, time] of starts.entries()) {
        if (index > 0) expect(time - starts[index - 1]).toBeGreaterThanOrEqual(200);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("rechecks queued writes, rejects unguarded mutations and keeps cleanup available", async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn(async () => Response.json({ data: { ok: true } }));
      const graphql = railwayGraphQL("test", send);
      let stopped = false;
      await graphql("query inventory", {});
      const result = Promise.allSettled([
        graphql("mutation legacy", {}),
        graphql("mutation asyncGuard", {}, async () => {
          throw new Error("private");
        }),
        graphql("mutation create", {}, () => {
          if (stopped) throw new Error("private");
        }),
        graphql("mutation delete", {}, () => {}),
      ]);
      await vi.advanceTimersByTimeAsync(100);
      stopped = true;
      await vi.runAllTimersAsync();
      const [legacy, asynchronous, cancelled, cleanup] = await result;
      expect(legacy.status).toBe("rejected");
      expect(asynchronous.status).toBe("rejected");
      expect(cancelled).toEqual({
        status: "rejected",
        reason: new Error("Railway operation unconfirmed."),
      });
      expect(cleanup.status).toBe("fulfilled");
      expect(send).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never sends a request that expired in its guard or behind an earlier dispatch", async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn(async () => Response.json({ data: { ok: true } }));
      const graphql = railwayGraphQL("test", send);
      const result = Promise.allSettled([
        graphql("mutation deploy", {}, () => {
          vi.setSystemTime(Date.now() + 20_001);
        }),
        graphql("mutation delete", {}, () => {}),
      ]);
      expect((await result).every((r) => r.status === "rejected")).toBe(true);
      expect(send).not.toHaveBeenCalled();
      await graphql("query inventory", {});
      expect(send).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

function environmentFixture() {
  const nodes: Record<string, unknown>[] = [];
  const events: string[] = [];
  const tenant = { environmentId: "new", name: "preview", projectId: "project" };
  const graphql = vi.fn(async (query: string, variables: Record<string, unknown>) => {
    const op = query.split(" ")[1].split("(")[0];
    events.push(op);
    expect(variables.environmentId).toBe("new");
    switch (op) {
      case "scope":
        return {
          environment: {
            id: "new",
            projectId: "project",
            name: "preview",
            sourceEnvironment: null,
            isEphemeral: true,
            unmergedChangesCount: 0,
            serviceInstances: {
              pageInfo: { hasNextPage: false },
              edges: nodes.map((node) => ({ node })),
            },
          },
        };
      case "stagePrivate": {
        const input = variables.input as { services: Record<string, any> };
        expect(input.services).toMatchObject({
          one: {
            isCreated: true,
            source: { image: `org/web@sha256:${"e".repeat(64)}` },
            deploy: {
              restartPolicyType: "NEVER",
              sleepApplication: false,
              limitOverride: { containers: { cpu: 1, memoryBytes: 512 } },
            },
          },
        });
        nodes.push({
          serviceName: "web",
          serviceId: "one",
          environmentId: "new",
          latestDeployment: null,
          numReplicas: 1,
        });
        return { environmentStageChanges: { id: "patch", environmentId: "new", status: "STAGED" } };
      }
      case "commitPrivate":
        expect(variables.skipDeploys).toBe(true);
        return { environmentPatchCommitStaged: "patch" };
      case "limits":
        return { serviceInstanceLimits: { containers: { cpu: 1, memoryBytes: 512 } } };
      default:
        throw new Error("unexpected operation");
    }
  });
  const provider = railwayServices(graphql, {
    projectId: "project",
    region: "eu-test",
    limits: { web: { cpu: 1, memoryBytes: 512 } },
  });
  const selection = [{ id: "one", name: "web", image: `org/web@sha256:${"e".repeat(64)}` }];
  return { nodes, events, tenant, provider, selection, graphql };
}
it("configures exactly one private environment with deploys skipped and checks for drift", async () => {
  const { nodes, events, tenant, provider, selection } = environmentFixture();
  await provider.prepare(tenant, selection, () => {});
  expect(events).toEqual(["scope", "stagePrivate", "commitPrivate", "scope", "limits"]);
  nodes.push({ serviceName: "worker", serviceId: "foreign", environmentId: "new", numReplicas: 1 });
  await expect(provider.verify(tenant, selection)).rejects.toThrow(/inventory/);
});
it("makes no changes to an environment with existing instances or a stopped lease", async () => {
  const { nodes, events, tenant, provider, selection } = environmentFixture();
  nodes.push({ serviceId: "existing" });
  await expect(provider.prepare(tenant, selection, () => {})).rejects.toThrow(/empty/);
  nodes.pop();
  await expect(
    provider.prepare(tenant, selection, () => {
      throw new Error("stopped");
    }),
  ).rejects.toThrow("stopped");
  expect(events).not.toContain("stagePrivate");
});

it.each([
  "stagePrivate",
  "commitPrivate",
])("guards %s at dispatch after preflight", async (operation) => {
  const { tenant, selection, graphql, events } = environmentFixture();
  let stopped = false;
  const provider = railwayServices(
    async (document, variables, beforeSend) => {
      if (document.startsWith(`mutation ${operation}`)) stopped = true;
      beforeSend?.();
      return graphql(document, variables);
    },
    { projectId: "project", region: "eu-test", limits: { web: { cpu: 1, memoryBytes: 512 } } },
  );
  await expect(
    provider.prepare(tenant, selection, () => {
      if (stopped) throw new Error("stopped");
    }),
  ).rejects.toThrow("stopped");
  expect(events).not.toContain(operation);
});

it("checks the exact branch ref, control blobs and directories before admission", async () => {
  let added = "";
  let unsafe = false,
    stale = false,
    truncated = false;
  const forge = new GitHubPreviewForge({
    apiUrl: "https://api.github.com/",
    forgeHost: "github.com",
    repository: "example/app",
    projectId: "123",
    botId: "23",
    token: async () => "dummy",
    fetch: async (url) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("repos/example/app"))
        return Response.json({ id: 123, full_name: "example/app" });
      if (path.includes("/git/ref/"))
        return Response.json({ ref: "refs/heads/ai", object: { type: "commit", sha } });
      if (path.includes("/contents/")) {
        const value = path.endsWith(".devrouter.yml") ? config : manifest;
        return Response.json({
          type: "file",
          path: path.split("/").at(-1),
          encoding: "base64",
          content: Buffer.from(value).toString("base64"),
          size: value.length,
        });
      }
      if (path.includes("/git/trees/")) {
        const files = [".devrouter.yml", ".devrouter.preview.yml", ".github/workflows", "deploy"];
        if (added && path.endsWith(sha)) files.push(added);
        return Response.json({
          truncated,
          tree: files.map((pathName, n) => ({
            path: pathName,
            type: n < 2 ? "blob" : "tree",
            mode: unsafe ? "120000" : n < 2 ? "100644" : "040000",
            sha: n === 3 && stale && path.endsWith(sha) ? sha : control,
          })),
        });
      }
      throw new Error("unexpected call");
    },
  });
  const check = () => forge.assertControls(sha, control, ["deploy"], config, manifest);
  expect(await forge.branch("ai")).toBe(sha);
  await expect(forge.branch("main")).rejects.toThrow(/identity/);
  await check();
  for (const extra of ["ci/new.sh", "ci/a\nb.sh", "ci/a\u2028b.sh"]) {
    added = extra;
    await expect(check()).rejects.toThrow();
  }
  added = "";
  stale = true;
  await expect(check()).rejects.toThrow();
  stale = false;
  unsafe = true;
  await expect(check()).rejects.toThrow();
  unsafe = false;
  truncated = true;
  await expect(check()).rejects.toThrow();
});
it("ignores a superseded start command even if redelivered against a new head", async () => {
  const { installation, start, snapshot } = setup();
  const now = Date.now() - 1000;
  installation.github.admission = async (_, id) => ({
    identity: snapshot.identity,
    commandId: id,
    createdAt: id === "12" ? now - 2000 : now,
    actorCanWrite: true,
    originalHumanRoot: true,
    open: true,
    sameProject: true,
    command: id === "12" ? { kind: "start", aliases: [] } : { kind: "stop" },
  });
  installation.github.commands = async () => [
    { id: "13", createdAt: now, command: { kind: "stop" } },
  ];
  await expect(
    runRailwayCommand(installation, { action: "comment", pr: "9", comment: "12" }),
  ).rejects.toThrow(/superseded/);
  expect(start).not.toHaveBeenCalled();
});

it("stops a removed branch and reports a due lease without usable links", async () => {
  const { installation } = setup();
  const opts = { branch: "retired", requestId: "stop-me" };
  vi.mocked(installation.operator.status).mockResolvedValue({
    target: "branch:retired",
    state: "running",
    alias: "web",
    revision: sha,
    generation: "d".repeat(24),
    expiresAt: new Date(Date.now() - 5000).toISOString(),
  });
  expect(await runRailwayCommand(installation, { ...opts, action: "status" })).toEqual({
    version: 1,
    target: "branch:retired",
    state: "cleanup-pending",
  });
  vi.mocked(installation.operator.stop).mockResolvedValue({
    target: "branch:retired",
    state: "stopping",
  });
  expect(await runRailwayCommand(installation, { ...opts, action: "stop" })).toMatchObject({
    state: "stopping",
  });
});
it("uses the actual close timestamp when a PR closes twice on the same commit", async () => {
  const { installation } = setup();
  let closed = "2026-01-02T13:14:00Z";
  installation.github = new GitHubPreviewForge({
    apiUrl: "https://api.github.com/",
    forgeHost: "github.com",
    repository: "example/app",
    projectId: "123",
    botId: null,
    token: async () => "dummy",
    fetch: async (url) =>
      Response.json(
        new URL(String(url)).pathname.endsWith("/pulls/9")
          ? {
              state: "closed",
              closed_at: closed,
              number: 9,
              head: { repo: { id: 123 }, sha },
              base: { repo: { id: 123 }, sha: control },
            }
          : { id: 123, full_name: "example/app" },
      ),
  });
  const stop = vi
    .spyOn(installation.operator, "stop")
    .mockResolvedValue({ target: "pr:9", state: "stopping" });
  const close = () => runRailwayCommand(installation, { action: "closed", pr: "9" });
  await close();
  await close();
  closed = "2026-01-03T12:00:00Z";
  await close();
  expect(stop.mock.calls[0][0].requestId).toEqual(stop.mock.calls[1][0].requestId);
  expect(stop.mock.calls[0][0].requestId).not.toEqual(stop.mock.calls[2][0].requestId);
});
it("does not expire an admitted, unchanged command while preparing images", async () => {
  const { installation, start, snapshot } = setup();
  vi.useFakeTimers();
  try {
    const createdAt = Date.now() - 1200;
    installation.github.admission = async () => ({
      identity: snapshot.identity,
      originalHumanRoot: true,
      actorCanWrite: true,
      commandId: "67",
      createdAt,
      command: { kind: "start", aliases: [] },
      sameProject: true,
      open: true,
    });
    const cmd = { action: "comment", pr: "9", comment: "67" } as const;
    await runRailwayCommand(installation, cmd);
    vi.advanceTimersByTime(16 * 60_000);
    await start.mock.calls[0][1]();
    await expect(runRailwayCommand(installation, cmd)).rejects.toThrow(/not authorized/);
  } finally {
    vi.useRealTimers();
  }
});
