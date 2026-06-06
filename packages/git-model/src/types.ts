export type GitRefType = "branch" | "remote" | "tag" | "head" | "other";

export interface GitRef {
  name: string;
  fullName: string;
  type: GitRefType;
  sha: string;
}

export interface GitCommit {
  sha: string;
  shortSha: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: string;
  committerDate: string;
  subject: string;
  refs: GitRef[];
}

export interface GraphEdge {
  from: string;
  to: string;
  fromLane: number;
  toLane: number;
  color: string;
}

export interface GraphNode extends GitCommit {
  lane: number;
  row: number;
  x: number;
  y: number;
  color: string;
}

export interface GitGraph {
  commits: GraphNode[];
  edges: GraphEdge[];
  refs: GitRef[];
  lanes: string[];
}

export interface ParsedLog {
  commits: GitCommit[];
  refs: GitRef[];
}
