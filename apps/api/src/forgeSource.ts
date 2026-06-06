import { execa } from "execa";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { inspectRepository, loadGraph, type RepoInspect } from "./gitSource.js";

export const forgeParamsSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1)
});

export const forgeQuerySchema = z.object({
  limit: z.coerce.number().int().min(25).max(2000).default(300),
  sourceMode: z.enum(["auto", "direct-bare", "mirror-cache"]).default("auto")
});

interface ForgeConfig {
  baseUrl: string | undefined;
  apiToken: string | undefined;
  repoRoot: string | undefined;
  mirrorCacheDir: string;
  mirrorTtlSeconds: number;
}

interface ForgeRepoResponse {
  clone_url?: string;
  ssh_url?: string;
  default_branch?: string;
  permissions?: {
    pull?: boolean;
  };
}

export interface ForgeRepoInspect extends RepoInspect {
  owner: string;
  repo: string;
  sourceMode: "direct-bare" | "mirror-cache";
  forgeBaseUrl: string | null;
  defaultBranch: string | null;
}

export async function inspectForgeRepository(
  owner: string,
  repo: string,
  sourceMode: "auto" | "direct-bare" | "mirror-cache"
): Promise<ForgeRepoInspect> {
  const resolved = await resolveForgeRepo(owner, repo, sourceMode);
  const inspect = await inspectRepository(resolved.gitDir, "bare");

  return {
    ...inspect,
    owner,
    repo,
    sourceMode: resolved.sourceMode,
    forgeBaseUrl: resolved.config.baseUrl ?? null,
    defaultBranch: resolved.forgeRepo.default_branch ?? null
  };
}

export async function loadForgeGraph(
  owner: string,
  repo: string,
  limit: number,
  sourceMode: "auto" | "direct-bare" | "mirror-cache"
) {
  const resolved = await resolveForgeRepo(owner, repo, sourceMode);
  return loadGraph(resolved.gitDir, limit, "bare");
}

async function resolveForgeRepo(
  owner: string,
  repo: string,
  sourceMode: "auto" | "direct-bare" | "mirror-cache"
) {
  const safeOwner = sanitizeSegment(owner, "owner");
  const safeRepo = sanitizeSegment(repo, "repo");
  const config = forgeConfig();
  const forgeRepo = await fetchForgeRepo(config, safeOwner, safeRepo);
  const mode = chooseSourceMode(config, sourceMode);

  if (mode === "direct-bare") {
    if (!config.repoRoot) {
      throw new Error("FORGEJO_REPO_ROOT is required for direct bare repository mode");
    }

    return {
      config,
      forgeRepo,
      sourceMode: mode,
      gitDir: path.join(config.repoRoot, safeOwner, `${safeRepo}.git`)
    };
  }

  const cloneUrl = forgeRepo.clone_url ?? forgeRepo.ssh_url;
  if (!cloneUrl) {
    throw new Error("Forgejo/Gitea repository API did not return a clone URL");
  }

  return {
    config,
    forgeRepo,
    sourceMode: mode,
    gitDir: await ensureMirror(config, safeOwner, safeRepo, cloneUrl)
  };
}

function forgeConfig(): ForgeConfig {
  return {
    baseUrl: process.env.FORGEJO_BASE_URL,
    apiToken: process.env.FORGEJO_API_TOKEN,
    repoRoot: process.env.FORGEJO_REPO_ROOT,
    mirrorCacheDir: process.env.REPOVIEW_MIRROR_CACHE ?? path.join("/tmp", "repoview-mirrors"),
    mirrorTtlSeconds: Number(process.env.REPOVIEW_MIRROR_TTL_SECONDS ?? 60)
  };
}

async function fetchForgeRepo(config: ForgeConfig, owner: string, repo: string): Promise<ForgeRepoResponse> {
  if (!config.baseUrl) {
    return {};
  }

  const url = new URL(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, config.baseUrl);
  const response = await fetch(url, {
    headers: config.apiToken
      ? {
          Authorization: `token ${config.apiToken}`
        }
      : undefined
  });

  if (!response.ok) {
    throw new Error(`Forgejo/Gitea API access check failed with HTTP ${response.status}`);
  }

  const payload = (await response.json()) as ForgeRepoResponse;
  if (payload.permissions && payload.permissions.pull === false) {
    throw new Error("Forgejo/Gitea API token does not have pull access to this repository");
  }

  return payload;
}

function chooseSourceMode(config: ForgeConfig, requested: "auto" | "direct-bare" | "mirror-cache") {
  if (requested !== "auto") return requested;
  return config.repoRoot ? "direct-bare" : "mirror-cache";
}

async function ensureMirror(config: ForgeConfig, owner: string, repo: string, cloneUrl: string): Promise<string> {
  const mirrorDir = path.join(config.mirrorCacheDir, `${owner}__${repo}.git`);
  await mkdir(config.mirrorCacheDir, { recursive: true });

  const existing = await stat(mirrorDir).catch(() => null);
  if (!existing) {
    await gitWithOptionalToken(config, ["clone", "--mirror", cloneUrl, mirrorDir]);
    return mirrorDir;
  }

  const ageSeconds = (Date.now() - existing.mtimeMs) / 1000;
  if (ageSeconds > config.mirrorTtlSeconds) {
    await gitWithOptionalToken(config, ["--git-dir", mirrorDir, "fetch", "--prune"]);
  }

  return mirrorDir;
}

async function gitWithOptionalToken(config: ForgeConfig, args: string[]) {
  const gitArgs = config.apiToken ? ["-c", `http.extraHeader=Authorization: token ${config.apiToken}`, ...args] : args;
  await execa("git", gitArgs, {
    reject: true,
    maxBuffer: 1024 * 1024 * 20
  });
}

function sanitizeSegment(value: string, label: string): string {
  if (!/^[A-Za-z0-9_.-]+$/.test(value)) {
    throw new Error(`Invalid Forgejo/Gitea ${label}: ${value}`);
  }

  return value;
}
