import type { GitGraph } from "@repoview/git-model";

export type SourceType = "working-tree" | "bare";
export type ForgeSourceMode = "auto" | "direct-bare" | "mirror-cache";

export interface RepoInspect {
  inputPath: string;
  rootPath: string;
  sourceType: SourceType;
  currentBranch: string | null;
  headSha: string | null;
  remotes: string[];
  refCount: number;
}

export interface ForgeRepoInspect extends RepoInspect {
  owner: string;
  repo: string;
  sourceMode: "direct-bare" | "mirror-cache";
  forgeBaseUrl: string | null;
  defaultBranch: string | null;
}

interface ApiError {
  error?: string;
}

export async function inspectRepository(path: string, sourceType: SourceType): Promise<RepoInspect> {
  return postJson<RepoInspect>("/api/repositories/inspect", { path, sourceType });
}

export async function loadGraph(path: string, sourceType: SourceType, limit: number): Promise<GitGraph> {
  return postJson<GitGraph>("/api/repositories/graph", { path, sourceType, limit });
}

export async function inspectForgeRepository(
  owner: string,
  repo: string,
  sourceMode: ForgeSourceMode
): Promise<ForgeRepoInspect> {
  const query = new URLSearchParams({ sourceMode });
  return getJson<ForgeRepoInspect>(`/api/forge/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/inspect?${query}`);
}

export async function loadForgeGraph(
  owner: string,
  repo: string,
  sourceMode: ForgeSourceMode,
  limit: number
): Promise<GitGraph> {
  const query = new URLSearchParams({ sourceMode, limit: String(limit) });
  return getJson<GitGraph>(`/api/forge/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/graph?${query}`);
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as T | ApiError;
  if (!response.ok) {
    throw new Error((payload as ApiError).error ?? `Request failed with ${response.status}`);
  }

  return payload as T;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const payload = (await response.json()) as T | ApiError;
  if (!response.ok) {
    throw new Error((payload as ApiError).error ?? `Request failed with ${response.status}`);
  }

  return payload as T;
}
