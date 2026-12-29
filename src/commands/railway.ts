import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { printJSON } from "../core/output";
import { GitHubPreviewForge } from "../core/preview/forge/github";
import { parsePreviewManifest, requireFields, requireRecord } from "../core/preview/manifest";
import { listPreviewAliases } from "../core/preview/plan";
import {
  type RailwayInstallation,
  type RailwayOptions,
  RailwayRefusal,
  railwayGraphQL,
  railwaySelection,
  runRailwayCommand,
} from "../core/preview/providers/railway";
import { railwayServices } from "../core/preview/providers/railway-services";

type Options = Omit<RailwayOptions, "action"> & { installation?: string; json?: boolean };
const refuse = () => new Error("Expected a private, operator-owned Railway installation.");
function trusted(file: string, directory = false) {
  const stat = fs.lstatSync(file);
  if (
    !path.isAbsolute(file) ||
    fs.realpathSync(file) !== file ||
    stat.uid !== process.getuid?.() ||
    (stat.mode & (directory ? 0o077 : 0o022)) !== 0 ||
    (directory
      ? !stat.isDirectory()
      : !stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024)
  )
    throw refuse();
}
function load(file: string) {
  const root = path.dirname(file);
  trusted(root, true);
  const read = (name: string) => {
    const item = path.join(root, name);
    trusted(item);
    return fs.readFileSync(item, "utf8");
  };
  if (path.basename(file) !== "railway.json") throw refuse();
  const parsed = requireRecord(JSON.parse(read("railway.json")), "Railway policy");
  requireFields(
    parsed,
    [
      "version",
      "provider",
      "operatorSha256",
      "repository",
      "repositoryId",
      "projectId",
      "zone",
      "branches",
      "controlRevision",
      "controls",
      "omissions",
      "prices",
      "limits",
      "region",
    ],
    [],
    "Railway policy",
  );
  if (
    parsed.version !== 1 ||
    parsed.provider !== "railway" ||
    typeof parsed.projectId !== "string" ||
    !parsed.projectId ||
    typeof parsed.repositoryId !== "string" ||
    typeof parsed.repository !== "string" ||
    ![parsed.branches, parsed.controls, parsed.omissions].every(
      (xs) => Array.isArray(xs) && xs.every((x) => typeof x === "string"),
    ) ||
    !(parsed.controls as string[]).length
  )
    throw refuse();
  const policy = parsed as unknown as Omit<
    RailwayInstallation,
    "config" | "manifest" | "github" | "operator"
  > &
    Parameters<typeof railwayServices>[1];
  const config = read(".devrouter.yml");
  const manifest = read(".devrouter.preview.yml");
  const adapter = path.join(root, "operator.mjs");
  if (createHash("sha256").update(read("operator.mjs")).digest("hex") !== parsed.operatorSha256)
    throw new Error("Railway operator digest mismatch.");
  return { policy, config, manifest, adapter };
}

export async function runRailwayCLI(action: RailwayOptions["action"], options: Options) {
  const bound = process.env.DEVROUTER_RAILWAY_INSTALLATION;
  const file = options.installation ?? bound;
  if (!file || !path.isAbsolute(file)) throw refuse();
  const { policy, manifest, config, adapter } = load(file);
  if (action === "profiles") {
    const aliases = listPreviewAliases(parsePreviewManifest(manifest));
    if (options.json) printJSON({ version: 1, aliases });
    else process.stdout.write(`${aliases.join("\n")}\n`);
    return;
  }
  // The path and executable are selected outside the checkout. The workflow has
  // no candidate-controlled installation, executable, credential or endpoint input.
  if (file !== bound) throw refuse();
  const token = process.env.DEVROUTER_PREVIEW_GITHUB_TOKEN;
  const github = new GitHubPreviewForge({
    apiUrl: "https://api.github.com/",
    forgeHost: "github.com",
    repository: policy.repository,
    projectId: policy.repositoryId,
    botId: null,
    token: async () => token ?? "",
  });
  let client: ReturnType<typeof railwayGraphQL> | undefined;
  const send: ReturnType<typeof railwayGraphQL> = (...args) => {
    client ??= railwayGraphQL(process.env.RAILWAY_WORKSPACE_TOKEN ?? "");
    return client(...args);
  };
  const services = railwayServices(send, policy);
  try {
    const create = (await import(pathToFileURL(adapter).href)).default;
    const operator = await create({
      version: 1,
      projectId: policy.projectId,
      repository: policy.repository,
      controlRevision: policy.controlRevision,
      zone: policy.zone,
      graphql: send,
      selection: (alias: string) => railwaySelection({ config, manifest }, alias),
      services,
    });
    const report = await runRailwayCommand(
      { ...policy, github, config, manifest, operator },
      { ...options, action },
    );
    printJSON(report);
  } catch (error) {
    // Application, provider and GitHub errors can echo URLs or secrets.
    if (error instanceof RailwayRefusal) throw error;
    throw new Error("Railway command failed. Check trusted operator diagnostics before retrying.");
  }
}
