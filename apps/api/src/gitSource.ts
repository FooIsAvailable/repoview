import { GIT_LOG_FORMAT, buildGitGraph, parseGitLog, type GitGraph } from "@repoview/git-model";
import { execa } from "execa";
import path from "node:path";
import { z } from "zod";

export const inspectRepoSchema = z.object({
  path: z.string().min(1),
  sourceType: z.enum(["working-tree", "bare"]).optional()
});

export const graphRepoSchema = inspectRepoSchema.extend({
  limit: z.coerce.number().int().min(25).max(2000).default(300)
});

export type RepoSourceType = "working-tree" | "bare";

export interface RepoSource {
  inputPath: string;
  rootPath: string;
  sourceType: RepoSourceType;
}

export interface RepoInspect {
  inputPath: string;
  rootPath: string;
  sourceType: RepoSourceType;
  currentBranch: string | null;
  headSha: string | null;
  remotes: string[];
  refCount: number;
}

export async function inspectRepository(inputPath: string, requestedType?: RepoSourceType): Promise<RepoInspect> {
  const source = await resolveRepoSource(inputPath, requestedType);
  const [currentBranch, headSha, remotes, refs] = await Promise.all([
    gitMaybe(source, ["branch", "--show-current"]),
    gitMaybe(source, ["rev-parse", "--verify", "HEAD"]),
    gitMaybe(source, ["remote", "-v"]),
    gitMaybe(source, ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes", "refs/tags"])
  ]);

  return {
    inputPath,
    rootPath: source.rootPath,
    sourceType: source.sourceType,
    currentBranch: currentBranch.trim() || null,
    headSha: headSha.trim() || null,
    remotes: parseRemotes(remotes),
    refCount: refs
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean).length
  };
}

export async function loadGraph(inputPath: string, limit: number, requestedType?: RepoSourceType): Promise<GitGraph> {
  const source = await resolveRepoSource(inputPath, requestedType);
  const output = await git(source, [
    "log",
    "--topo-order",
    "--parents",
    "--decorate=full",
    "--date=iso-strict",
    `--format=${GIT_LOG_FORMAT}`,
    "--all",
    "-n",
    String(limit)
  ]);

  const parsed = parseGitLog(output);
  return buildGitGraph(parsed.commits);
}

async function resolveRepoSource(inputPath: string, requestedType?: RepoSourceType): Promise<RepoSource> {
  const absolutePath = path.resolve(inputPath);

  if (requestedType === "bare") {
    await gitRaw(["--git-dir", absolutePath, "rev-parse", "--is-bare-repository"]);
    return { inputPath, rootPath: absolutePath, sourceType: "bare" };
  }

  if (requestedType === "working-tree") {
    const rootPath = (await gitRaw(["-C", absolutePath, "rev-parse", "--show-toplevel"])).trim();
    return { inputPath, rootPath, sourceType: "working-tree" };
  }

  const workingTreeRoot = await gitRaw(["-C", absolutePath, "rev-parse", "--show-toplevel"]).catch(() => "");
  if (workingTreeRoot.trim()) {
    return { inputPath, rootPath: workingTreeRoot.trim(), sourceType: "working-tree" };
  }

  const isBare = await gitRaw(["--git-dir", absolutePath, "rev-parse", "--is-bare-repository"]).catch(() => "");
  if (isBare.trim() === "true") {
    return { inputPath, rootPath: absolutePath, sourceType: "bare" };
  }

  throw new Error(`Not a readable Git working tree or bare repository: ${inputPath}`);
}

async function git(source: RepoSource, args: string[]): Promise<string> {
  if (source.sourceType === "bare") {
    return gitRaw(["--git-dir", source.rootPath, ...args]);
  }

  return gitRaw(["-C", source.rootPath, ...args]);
}

async function gitMaybe(source: RepoSource, args: string[]): Promise<string> {
  return git(source, args).catch(() => "");
}

async function gitRaw(args: string[]): Promise<string> {
  const result = await execa("git", args, {
    reject: true,
    maxBuffer: 1024 * 1024 * 20
  });

  return result.stdout;
}

function parseRemotes(output: string): string[] {
  const remotes = new Map<string, string>();

  for (const line of output.split("\n")) {
    const [name, rest] = line.trim().split(/\s+/, 2);
    if (!name || !rest) continue;
    remotes.set(name, rest);
  }

  return [...remotes.entries()].map(([name, url]) => `${name}\t${url}`);
}
