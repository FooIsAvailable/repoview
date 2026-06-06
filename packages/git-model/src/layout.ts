import { colorForKey } from "./colors.js";
import type { GitCommit, GitGraph, GraphEdge, GraphNode } from "./types.js";

export interface LayoutOptions {
  laneWidth?: number;
  rowHeight?: number;
}

export function buildGitGraph(commits: GitCommit[], options: LayoutOptions = {}): GitGraph {
  const laneWidth = options.laneWidth ?? 28;
  const rowHeight = options.rowHeight ?? 34;
  const lanes: string[] = [];
  const laneBySha = new Map<string, number>();
  const commitBySha = new Map(commits.map((commit) => [commit.sha, commit]));

  const nodes: GraphNode[] = commits.map((commit, row) => {
    const lane = getLaneForCommit(commit, lanes, laneBySha);
    const label = primaryLabel(commit) ?? `lane-${lane}`;

    if (commit.parents[0] && commitBySha.has(commit.parents[0])) {
      laneBySha.set(commit.parents[0], lane);
    }

    for (const parent of commit.parents.slice(1)) {
      if (!commitBySha.has(parent)) continue;
      if (!laneBySha.has(parent)) {
        laneBySha.set(parent, firstOpenLane(lanes));
      }
    }

    lanes[lane] = lanes[lane] ?? label;

    return {
      ...commit,
      lane,
      row,
      x: lane * laneWidth + laneWidth / 2,
      y: row * rowHeight + rowHeight / 2,
      color: colorForKey(label)
    };
  });

  const nodeBySha = new Map(nodes.map((node) => [node.sha, node]));
  const edges: GraphEdge[] = [];

  for (const node of nodes) {
    for (const parent of node.parents) {
      const parentNode = nodeBySha.get(parent);
      if (!parentNode) continue;

      const key = primaryLabel(node) ?? primaryLabel(parentNode) ?? node.sha;
      edges.push({
        from: node.sha,
        to: parent,
        fromLane: node.lane,
        toLane: parentNode.lane,
        color: colorForKey(key)
      });
    }
  }

  return {
    commits: nodes,
    edges,
    refs: commits.flatMap((commit) => commit.refs),
    lanes
  };
}

function getLaneForCommit(commit: GitCommit, lanes: string[], laneBySha: Map<string, number>): number {
  const existing = laneBySha.get(commit.sha);
  if (existing !== undefined) return existing;

  const label = primaryLabel(commit);
  if (label) {
    const matchingLane = lanes.findIndex((lane) => lane === label);
    if (matchingLane >= 0) return matchingLane;
  }

  return firstOpenLane(lanes);
}

function firstOpenLane(lanes: string[]): number {
  const open = lanes.findIndex((lane) => lane === undefined || lane === "");
  return open >= 0 ? open : lanes.length;
}

function primaryLabel(commit: GitCommit): string | undefined {
  const branch = commit.refs.find((ref) => ref.type === "branch");
  if (branch) return branch.name;

  const remote = commit.refs.find((ref) => ref.type === "remote");
  if (remote) return remote.name;

  const tag = commit.refs.find((ref) => ref.type === "tag");
  if (tag) return tag.name;

  return undefined;
}
