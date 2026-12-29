import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { runRailwayCLI } from "../railway";

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
const operator =
  'export default function create() {throw new Error("operator must not run for profiles")}';
function install() {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "devrouter-railway-"));
  dirs.push(root);
  const policy = path.join(root, "railway.json");
  const save = (name: string, content: string) =>
    fs.writeFileSync(path.join(root, name), content, { mode: 0o600 });
  save(
    "railway.json",
    JSON.stringify({
      version: 1,
      provider: "railway",
      operatorSha256: createHash("sha256").update(operator).digest("hex"),
      repository: "example/app",
      repositoryId: "123",
      projectId: "railway-1",
      branches: ["main"],
      zone: "demo.example.org",
      controlRevision: "1".repeat(40),
      controls: ["deploy"],
      omissions: [],
      region: "test",
      limits: {},
      prices: {},
    }),
  );
  save("operator.mjs", operator);
  save(".devrouter.yml", "version: 1\napps: []");
  save(
    ".devrouter.preview.yml",
    fs.readFileSync("examples/preview-http-db/.devrouter.preview.yml", "utf8"),
  );
  return { root, policy, save };
}
it("lists installed aliases without invoking the operator or requiring tokens", async () => {
  const { policy } = install();
  const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  await runRailwayCLI("profiles", { installation: policy, json: true });
  expect(JSON.parse(String(write.mock.calls[0][0])).aliases).toContain("web");
});
it("requires a private absolute policy directory and pinned operator bytes", async () => {
  const { root, policy, save } = install();
  await expect(runRailwayCLI("profiles", { installation: "./railway.json" })).rejects.toThrow(
    /installation/,
  );
  fs.chmodSync(root, 0o755);
  await expect(runRailwayCLI("profiles", { installation: policy })).rejects.toThrow(/installation/);
  fs.chmodSync(root, 0o700);
  save("operator.mjs", 'throw new Error("untrusted")');
  await expect(
    runRailwayCLI("start", { installation: policy, pr: "9", requestId: "one" }),
  ).rejects.toThrow(/digest/);
});
it("has a manual-only private runner example without candidate checkout or token permissions", () => {
  const sample = parse(fs.readFileSync("assets/preview/railway.yml", "utf8"));
  expect(Object.keys(sample.on)).toEqual(["workflow_dispatch"]);
  expect(sample.permissions).toEqual({});
  expect(sample.jobs.preview.if).toContain("github.ref_protected");
  expect(sample.jobs.preview.if).toContain("github.event.repository.private");
  expect(sample.jobs.preview.steps.every((step: { uses?: string }) => !step.uses)).toBe(true);
});
