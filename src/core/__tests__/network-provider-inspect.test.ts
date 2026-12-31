import { describe, expect, it } from "vitest";
import { qualifyNetworkProviderDefinition } from "../network-provider-inspect";

function definition(provider: "devsy" | "devpod") {
  return {
    name: "docker",
    agent: {
      local: "true",
      docker: {
        path: "${DOCKER_PATH}",
        builder: "${DOCKER_BUILDER}",
        install: false,
        ...(provider === "devsy" ? { elevation: "${DOCKER_ELEVATION}" } : {}),
        env: { DOCKER_HOST: "${DOCKER_HOST}" },
      },
    },
    options: { DOCKER_HOST: { global: true }, DOCKER_PATH: { default: "docker" } },
    exec: {
      command:
        provider === "devsy"
          ? '"${DEVSY}" internal sh -c "${COMMAND}"'
          : '"${DEVPOD}" helper sh -c "${COMMAND}"',
    },
  };
}
// Docker selector block published by Devsy 1.19.0 and 1.24.0.
function contextDefinition(provider: "devsy" | "devpod" = "devsy") {
  const base = definition(provider);
  return {
    ...base,
    agent: {
      ...base.agent,
      docker: {
        ...base.agent.docker,
        env: { DOCKER_CONTEXT: "${DOCKER_CONTEXT}", DOCKER_HOST: "${DOCKER_HOST}" },
      },
    },
    options: { ...base.options, DOCKER_CONTEXT: { global: true } as Record<string, unknown> },
  };
}

describe("provider definition qualification", () => {
  it.each([
    "devsy",
    "devpod",
  ] as const)("fingerprints the scoped %s Docker binding definition", (provider) => {
    expect(qualifyNetworkProviderDefinition(definition(provider), provider)).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });
  it("rejects redirection and competing selectors", () => {
    for (const mutate of [
      (d: ReturnType<typeof definition>) => {
        d.agent.docker.env = { ...d.agent.docker.env, DOCKER_CONTEXT: "other" } as never;
      },
      (d: ReturnType<typeof definition>) => {
        d.agent.docker.path = "/custom/docker";
      },
      (d: ReturnType<typeof definition>) => {
        d.exec.command = "other";
      },
      (d: ReturnType<typeof definition>) => {
        d.agent.local = "false";
      },
      (d: ReturnType<typeof definition>) => {
        d.agent.docker.elevation = "sudo";
      },
      (d: ReturnType<typeof definition>) => {
        d.agent.docker.install = true;
      },
    ]) {
      const d = definition("devsy");
      mutate(d);
      expect(() => qualifyNetworkProviderDefinition(d, "devsy")).toThrow();
    }
  });

  it("accepts only Devsy's plain Docker context pass-through", () => {
    expect(qualifyNetworkProviderDefinition(contextDefinition(), "devsy")).toMatch(
      /^[a-f0-9]{64}$/,
    );
    expect(() => qualifyNetworkProviderDefinition(contextDefinition("devpod"), "devpod")).toThrow();
    for (const mutate of [
      (d: ReturnType<typeof contextDefinition>) => {
        d.agent.docker.env.DOCKER_CONTEXT = "other";
      },
      (d: ReturnType<typeof contextDefinition>) => {
        d.options.DOCKER_CONTEXT = { global: true, default: "other" };
      },
      (d: ReturnType<typeof contextDefinition>) => {
        d.options.DOCKER_CONTEXT = {};
      },
      (d: ReturnType<typeof contextDefinition>) => {
        Reflect.deleteProperty(d.options, "DOCKER_CONTEXT");
      },
      (d: ReturnType<typeof contextDefinition>) => {
        Object.assign(d.agent.docker.env, { DOCKER_CONFIG: "/other" });
      },
    ]) {
      const d = contextDefinition();
      mutate(d);
      expect(() => qualifyNetworkProviderDefinition(d, "devsy")).toThrow();
    }
  });
});
