import { forgeObject as object } from "../forge/status";

type Scope = { environmentId: string; projectId: string; name: string };
type Instance = { id: string; name: string; image?: string; startCommand?: string };
type Limit = { cpu: number; memoryBytes: number };
type GraphQL = (
  document: string,
  variables: Record<string, unknown>,
  beforeSend?: () => void,
) => Promise<unknown>;

// Use a single environment-scoped patch. Project-wide service settings may
// affect sibling environments and must never be used for preview startup.
const inventory = `query scope($environmentId:String!){
  environment(id:$environmentId) { id projectId name isEphemeral sourceEnvironment { id }
    unmergedChangesCount
    serviceInstances(first:100) {
      pageInfo {hasNextPage}
      edges {node {serviceId serviceName environmentId numReplicas latestDeployment{id}}}
    }
  }
}`;
const stage = `mutation stagePrivate($environmentId:String!,$input:EnvironmentConfig!) {
  environmentStageChanges(environmentId:$environmentId,input:$input,merge:false){id environmentId status}
}`;
const commit = `mutation commitPrivate($environmentId:String!,$skipDeploys:Boolean!) {
  environmentPatchCommitStaged(environmentId:$environmentId,skipDeploys:$skipDeploys)
}`;
const limits = `query limits($environmentId:String!, $serviceId:String!) {
  serviceInstanceLimits(environmentId:$environmentId,serviceId:$serviceId)
}`;
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(`Railway preview refused: ${message}`);
}

export function railwayServices(
  graphql: GraphQL,
  policy: { projectId: string; region: string; limits: Record<string, Limit> },
) {
  const read = async (lease: Scope) => {
    const { environmentId } = lease;
    check(lease.projectId === policy.projectId, "unexpected project");
    const env = object(object(await graphql(inventory, { environmentId })).environment);
    check(
      env.id === environmentId &&
        env.projectId === lease.projectId &&
        env.name === lease.name &&
        env.isEphemeral === true &&
        env.sourceEnvironment === null &&
        env.unmergedChangesCount === 0,
      "environment mismatch or staged changes",
    );
    const page = object(env.serviceInstances);
    check(
      object(page.pageInfo).hasNextPage === false && Array.isArray(page.edges),
      "incomplete service inventory",
    );
    return page.edges.map((edge) => object(object(edge).node));
  };
  const verify = async (lease: Scope, selected: Instance[], fresh = false) => {
    const { environmentId } = lease;
    const nodes = await read(lease);
    check(
      nodes.length === selected.length &&
        selected.every(
          (item) =>
            nodes.filter(
              (n) =>
                n.serviceId === item.id &&
                n.serviceName === item.name &&
                n.environmentId === environmentId &&
                n.numReplicas === 1 &&
                (!fresh || n.latestDeployment === null),
            ).length === 1,
        ),
      "service inventory mismatch",
    );
    for (const item of selected) {
      const cap = policy.limits[item.name];
      const actual = object(
        object(
          object(await graphql(limits, { environmentId, serviceId: item.id }))
            .serviceInstanceLimits,
        ).containers,
      );
      check(
        typeof actual.cpu === "number" &&
          actual.cpu > 0 &&
          actual.cpu <= cap.cpu &&
          typeof actual.memoryBytes === "number" &&
          actual.memoryBytes > 0 &&
          actual.memoryBytes <= cap.memoryBytes,
        "resource caps not enforced",
      );
    }
    return true;
  };
  return {
    verify,
    async prepare(lease: Scope, selected: Instance[], guard: () => void) {
      const { environmentId } = lease;
      check(
        /^[a-z0-9-]+$/.test(policy.region) &&
          selected.length > 0 &&
          selected.length <= 100 &&
          new Set(selected.map((r) => r.id)).size === selected.length &&
          new Set(selected.map((r) => r.name)).size === selected.length,
        "invalid service selection",
      );
      const services = Object.fromEntries(
        selected.map(({ id, name, image, startCommand }) => {
          const cap = policy.limits[name];
          check(
            typeof id === "string" &&
              /^[a-zA-Z0-9-]+$/.test(id) &&
              Number.isFinite(cap?.cpu) &&
              cap.cpu > 0 &&
              Number.isSafeInteger(cap.memoryBytes) &&
              cap.memoryBytes > 0,
            "missing service caps",
          );
          check(
            image === undefined || /^[^\s@]+@sha256:[a-f0-9]{64}$/.test(image),
            "image missing digest",
          );
          return [
            id,
            {
              isCreated: true,
              ...(image ? { source: { image, autoUpdates: { type: "disabled" } } } : {}),
              deploy: {
                restartPolicyType: "NEVER",
                sleepApplication: false,
                ...(startCommand ? { startCommand } : {}),
                multiRegionConfig: { [policy.region]: { numReplicas: 1 } },
                limitOverride: { containers: { cpu: cap.cpu, memoryBytes: cap.memoryBytes } },
              },
            },
          ];
        }),
      );
      check(!(await read(lease)).length, "expected an empty environment");
      guard();
      const patch = object(
        object(await graphql(stage, { environmentId, input: { services } }, guard))
          .environmentStageChanges,
      );
      check(
        patch.environmentId === environmentId &&
          patch.status === "STAGED" &&
          typeof patch.id === "string" &&
          patch.id,
        "unconfirmed staging",
      );
      guard();
      const committed = object(
        await graphql(commit, { environmentId, skipDeploys: true }, guard),
      ).environmentPatchCommitStaged;
      check(typeof committed === "string" && !!committed, "unconfirmed patch");
      return verify(lease, selected, true);
    },
  };
}
