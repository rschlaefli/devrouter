import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { parseRepoConfigSource } from "../../repo-config";
import { isPreviewAlias } from "../command";
import type { GitHubPreviewForge } from "../forge/github";
import { forgeId, forgeSHA } from "../forge/status";
import { readPreviewResponse } from "../http";
import { parsePreviewManifest } from "../manifest";
import { buildPreviewPlan, listPreviewAliases } from "../plan";
import type { PreviewSource } from "../types";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const hour = 3_600_000;
export class RailwayRefusal extends Error {}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RailwayRefusal(`Railway preview refused: ${message}`);
}
export type RailwayOptions = {
  action: "start" | "status" | "stop" | "profiles" | "comment" | "closed";
  branch?: string;
  pr?: string;
  comment?: string;
  requestId?: string;
  hours?: string;
  alias?: string;
};
type RequestIdentity = {
  version: 1;
  target: string;
  requestId: string;
  projectId: string;
  repository: string;
};
type StartRequest = RequestIdentity & {
  revision: string;
  controlRevision: string;
  alias: string;
  hours: 1 | 2;
  quoteCents: number;
  resources: readonly string[];
  manifestDigest: string;
  localConfigDigest: string;
  zone: string;
};

export type RailwayInstallation = {
  repository: string;
  repositoryId: string;
  projectId: string;
  zone: string;
  controlRevision: string;
  controls: string[];
  branches: string[];
  config: string;
  manifest: string;
  omissions: string[];
  prices: {
    validUntil: string;
    hourlyCents: Record<string, number>;
    reserveCents: number;
    maxCents: number;
  };
  github: Pick<
    GitHubPreviewForge,
    "branch" | "snapshot" | "admission" | "commands" | "assertControls"
  >;
  operator: {
    start(request: StartRequest, recheck: () => Promise<void>): Promise<unknown>;
    status(request: RequestIdentity): Promise<unknown>;
    stop(request: RequestIdentity): Promise<unknown>;
  };
};

// Workspace auth only. No configurable endpoint, redirect, provider error text or mutation retries.
export function railwayGraphQL(token: string, send: typeof fetch = fetch) {
  check(typeof token === "string" && !!token && !/\s/.test(token), "missing workspace credential");
  // Share one queue per command. Reserve half of Hobby's ten starts per
  // second for the independent expiry worker and other operator traffic.
  let queue = Promise.resolve();
  let nextStart = 0;
  return async (query: string, variables: Record<string, unknown>, beforeSend?: () => void) => {
    try {
      // Only explicit read documents can run without a fresh dispatch guard.
      if (!beforeSend && !/^\s*query\b/.test(query)) throw new Error();
      const timeout = 20_000;
      const deadline = Date.now() + timeout;
      const started = performance.now();
      const signal = AbortSignal.timeout(timeout);
      const body = JSON.stringify({ query, variables });
      const start = queue.then(async () => {
        while (performance.now() < nextStart) {
          const wait = Math.ceil(nextStart - performance.now());
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
        signal.throwIfAborted();
        const result = beforeSend?.();
        if (result !== undefined) {
          // A misconfigured async guard must neither authorize a write nor
          // leak its rejection outside the provider's redaction boundary.
          void Promise.resolve(result).catch(() => {});
          throw new Error();
        }
        // Guard code can itself block on the lease journal. Recheck elapsed
        // time synchronously before handing a write to the network.
        if (Date.now() >= deadline || performance.now() - started >= timeout) throw new Error();
        // Release the next turn at dispatch, without waiting for the response.
        try {
          const response = send("https://backboard.railway.com/graphql/v2", {
            method: "POST",
            redirect: "error",
            signal,
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body,
          });
          return { response };
        } finally {
          nextStart = performance.now() + 200;
        }
      });
      queue = start.then(
        () => undefined,
        () => undefined,
      );
      const response = await (await start).response;
      const result = JSON.parse(await readPreviewResponse(response, "Railway"));
      if (
        response.ok &&
        (!Object.hasOwn(result, "errors") ||
          (Array.isArray(result.errors) && !result.errors.length)) &&
        result.data &&
        typeof result.data === "object" &&
        !Array.isArray(result.data)
      )
        return result.data;
    } catch {
      // A missing acknowledgement is uncertain. Only the installation journal can reconcile it.
    }
    throw new Error("Railway operation unconfirmed.");
  };
}

function quote(prices: RailwayInstallation["prices"], resources: string[], hours: number) {
  check(Date.parse(prices.validUntil) >= Date.now() + hours * hour, "stale prices");
  const rates = [...resources, "gateway"].map((id) => prices.hourlyCents[id]);
  check(
    rates.every((rate) => Number.isFinite(rate) && rate > 0) &&
      Number.isSafeInteger(prices.reserveCents) &&
      prices.reserveCents > 0,
    "incomplete resource estimate",
  );
  const cents = Math.ceil(hours * rates.reduce((a, b) => a + b, 0)) + prices.reserveCents;
  check(
    Number.isSafeInteger(cents) &&
      Number.isSafeInteger(prices.maxCents) &&
      cents <= prices.maxCents,
    "cost limit",
  );
  return cents;
}

function result(data: unknown, identity: RequestIdentity, zone: string, issued?: StartRequest) {
  check(data && typeof data === "object", "missing operator result");
  const { state, target, alias, revision, generation, expiresAt, urls } = data as Record<
    string,
    unknown
  >;
  check(
    identity.target === target &&
      typeof state === "string" &&
      ["preparing", "reserved", "running", "stopping", "failed", "absent"].includes(state),
    "operator identity",
  );
  const base = { version: 1, target, state };
  if (state !== "running") return base;
  check(
    typeof alias === "string" &&
      isPreviewAlias(alias) &&
      typeof revision === "string" &&
      /^[0-9a-f]{40}$/.test(revision) &&
      typeof generation === "string" &&
      /^[0-9a-f]{24}$/.test(generation) &&
      typeof expiresAt === "string" &&
      (!issued || Date.parse(expiresAt) > Date.now() + 180000) &&
      Date.parse(expiresAt) <= Date.now() + (issued?.hours ?? 2) * hour &&
      (!issued || (alias === issued.alias && revision === issued.revision)),
    "invalid running lease",
  );
  if (!issued && Date.parse(expiresAt) <= Date.now() + 180000)
    return { ...base, state: "cleanup-pending" };
  check(
    Array.isArray(urls) &&
      urls.length > 0 &&
      urls.length <= 100 &&
      new Set(urls).size === urls.length &&
      urls.every((url) => {
        if (typeof url !== "string") return false;
        const match = /^https:\/\/([a-z][a-z0-9-]*)\./.exec(url);
        return (
          match &&
          url === `https://${match[1]}.${generation}.${zone}` &&
          (!issued || issued.resources.includes(match[1]))
        );
      }),
    "invalid endpoints",
  );
  return { ...base, alias, revision, generation, expiresAt, urls };
}

export function railwaySelection(
  i: Pick<RailwayInstallation, "config" | "manifest">,
  alias?: string,
  source?: PreviewSource,
) {
  const manifest = parsePreviewManifest(i.manifest);
  return buildPreviewPlan({
    repoPath: process.cwd(),
    config: parseRepoConfigSource(i.config, ".devrouter.yml"),
    manifest,
    manifestDigest: digest(i.manifest),
    localConfigDigest: digest(i.config),
    aliases: alias ? [alias] : undefined,
    source,
  });
}

export async function runRailwayCommand(i: RailwayInstallation, o: RailwayOptions) {
  const { github, operator } = i;
  const manifest = parsePreviewManifest(i.manifest);
  const aliases = listPreviewAliases(manifest);
  if (o.action === "profiles") return { version: 1, aliases };
  check((o.pr !== undefined) !== (o.branch !== undefined), "select one branch or PR");
  const pr = o.pr === undefined ? undefined : Number(forgeId(o.pr));
  check(pr === undefined || Number.isSafeInteger(pr), "invalid PR number");
  if (o.branch !== undefined)
    check(
      (o.action !== "start" || i.branches.includes(o.branch)) &&
        /^[\w-][\w./-]{0,199}$/.test(o.branch) &&
        !o.branch.includes(".."),
      "branch not enabled",
    );
  const target = pr ? `pr:${pr}` : `branch:${o.branch}`;
  check(
    typeof i.zone === "string" && /^(?:[a-z0-9][a-z0-9-]{0,61}\.)+[a-z]{2,63}$/.test(i.zone),
    "invalid zone",
  );
  check(
    (o.action === "comment") === (o.comment !== undefined) &&
      (o.action === "start" || (o.alias === undefined && o.hours === undefined)),
    "invalid command",
  );
  const key =
    o.action === "comment"
      ? `comment:${forgeId(o.comment)}`
      : o.action === "closed"
        ? "closed"
        : o.requestId;
  check(
    o.action === "status" || (typeof key === "string" && /^[\w.:-]{1,128}$/.test(key)),
    "request ID required",
  );
  const requestId = digest(JSON.stringify([i.repositoryId, i.projectId, target, o.action, key]));
  const identity: RequestIdentity = {
    version: 1,
    target,
    requestId,
    projectId: i.projectId,
    repository: i.repository,
  };
  if (o.action === "status") return result(await operator.status(identity), identity, i.zone);
  if (o.action === "stop") return result(await operator.stop(identity), identity, i.zone);
  if (o.action === "closed") {
    check(pr, "PR required");
    const snap = await github.snapshot(pr, false);
    check(
      !snap.open &&
        snap.sameProject &&
        snap.identity.projectId === i.repositoryId &&
        (snap.commandAfter ?? 0) > 0,
      "PR is open or foreign",
    );
    return result(
      await operator.stop({
        ...identity,
        requestId: digest(requestId + snap.source.head + String(snap.commandAfter)),
      }),
      identity,
      i.zone,
    );
  }
  const hours = o.hours ?? "2";
  check(hours === "1" || hours === "2", "duration must be 1 or 2 hours");
  let alias = o.alias;
  let commandTime: number | undefined;
  async function authorizeComment() {
    check(pr && o.comment, "PR comment required");
    const auth = await github.admission(pr, o.comment);
    check(
      auth?.actorCanWrite &&
        auth.originalHumanRoot &&
        auth.open &&
        auth.sameProject &&
        auth.identity.change === pr &&
        auth.identity.projectId === i.repositoryId &&
        auth.commandId === o.comment &&
        auth.createdAt <= Date.now() &&
        (commandTime !== undefined || Date.now() - auth.createdAt < 15 * 60_000),
      "comment not authorized",
    );
    if (auth.command.kind === "start" || auth.command.kind === "stop") {
      const pending = (await github.commands(pr, auth.createdAt, Date.now())).filter(
        (c) =>
          (c.command.kind === "start" || c.command.kind === "stop") &&
          (c.createdAt > auth.createdAt ||
            (c.createdAt === auth.createdAt && BigInt(c.id) > BigInt(auth.commandId))),
      );
      check(pending.length <= 32, "too many newer commands");
      for (const c of pending) {
        const later = await github.admission(pr, c.id);
        check(
          !later?.actorCanWrite || !later.originalHumanRoot || !later.open || !later.sameProject,
          "superseded command",
        );
      }
    }
    return auth;
  }
  if (o.action === "comment") {
    const auth = await authorizeComment();
    const { command } = auth;
    commandTime = auth.createdAt;
    if (command.kind === "profiles") return { version: 1, aliases };
    if (command.kind === "status") return result(await operator.status(identity), identity, i.zone);
    check(command.kind === "start" || command.kind === "stop", "unsupported command");
    const snap = await github.snapshot(auth.identity.change, false);
    check(
      snap.open && snap.sameProject && commandTime > (snap.commandAfter ?? 0),
      "obsolete comment",
    );
    if (command.kind === "stop") return result(await operator.stop(identity), identity, i.zone);
    check(command.kind === "start" && command.aliases.length <= 1, "one alias required");
    alias = command.aliases[0];
  }
  check(o.action === "start" || o.action === "comment", "unsupported action");
  check(alias === undefined || isPreviewAlias(alias), "invalid alias");
  if (!pr) check(alias, "explicit alias required for a branch");
  const getSource = async (): Promise<PreviewSource> => {
    if (pr) {
      const snap = await github.snapshot(pr);
      check(
        snap.open &&
          snap.sameProject &&
          snap.identity.projectId === i.repositoryId &&
          snap.identity.change === pr &&
          (commandTime === undefined || commandTime > (snap.commandAfter ?? 0)),
        "PR not eligible",
      );
      return snap.source;
    }
    const head = await github.branch(o.branch as string);
    return { head, target: head, mergeBase: head, complete: true, changes: [] };
  };
  const source = await getSource();
  check(source.complete, "incomplete diff");
  const plan = railwaySelection(i, alias, source);
  if (plan.status === "no-runtime") return { version: 1, target, state: "no-runtime" };
  check(
    plan.status === "planned" &&
      plan.source?.complete &&
      plan.aliases.length === 1 &&
      !plan.reasons.length &&
      plan.omissions.every((name) => i.omissions.includes(name)),
    "review required or uncovered resources",
  );
  check(
    /^[a-f0-9]{40}$/.test(forgeSHA(i.controlRevision)) && /^[a-f0-9]{40}$/.test(source.head),
    "expected GitHub commits",
  );
  await github.assertControls(source.head, i.controlRevision, i.controls, i.config, i.manifest);
  const resources = plan.resources.map((r) => r.id);
  check(resources.length > 0 && !resources.includes("gateway"), "empty or reserved resource set");
  const request: StartRequest = {
    ...identity,
    revision: source.head,
    controlRevision: i.controlRevision,
    alias: plan.aliases[0],
    resources: Object.freeze(resources),
    manifestDigest: plan.manifestDigest,
    localConfigDigest: plan.localConfigDigest,
    zone: i.zone,
    hours: hours === "1" ? 1 : 2,
    quoteCents: quote(i.prices, resources, Number(hours)),
  };
  const recheck = async () => {
    if (o.action === "comment") {
      const auth = await authorizeComment();
      check(
        auth.createdAt === commandTime &&
          auth.command.kind === "start" &&
          auth.command.aliases[0] === alias,
        "comment changed",
      );
    }
    check(isDeepStrictEqual(source, await getSource()), "source changed");
    quote(i.prices, resources, request.hours);
  };
  await recheck();
  const receipt = await operator.start(Object.freeze(request), recheck);
  return result(receipt, identity, i.zone, request);
}
