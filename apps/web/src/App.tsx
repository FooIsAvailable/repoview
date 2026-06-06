import type { GitGraph, GraphNode } from "@repoview/git-model";
import { GitBranch, GitCommitHorizontal, Loader2, RefreshCw, Search, Server, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import {
  inspectForgeRepository,
  inspectRepository,
  loadForgeGraph,
  loadGraph,
  type ForgeSourceMode,
  type RepoInspect,
  type SourceType
} from "./api.js";
import { GraphView } from "./GraphView.js";

const DEFAULT_LIMIT = 300;
const forgeRoute = parseForgeRoute(window.location.pathname);

export function App() {
  const [mode, setMode] = useState<"local" | "forge">(forgeRoute ? "forge" : "local");
  const [repoPath, setRepoPath] = useState("");
  const [sourceType, setSourceType] = useState<SourceType>("working-tree");
  const [forgeOwner, setForgeOwner] = useState(forgeRoute?.owner ?? "");
  const [forgeRepo, setForgeRepo] = useState(forgeRoute?.repo ?? "");
  const [forgeSourceMode, setForgeSourceMode] = useState<ForgeSourceMode>("auto");
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [query, setQuery] = useState("");
  const [inspect, setInspect] = useState<RepoInspect | null>(null);
  const [graph, setGraph] = useState<GitGraph | null>(null);
  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const filteredGraph = useMemo(() => {
    if (!graph || !query.trim()) return graph;

    const needle = query.trim().toLowerCase();
    const commits = graph.commits.filter((commit) => {
      const refText = commit.refs.map((ref) => ref.name).join(" ");
      return [commit.sha, commit.shortSha, commit.subject, commit.authorName, refText]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    const visible = new Set(commits.map((commit) => commit.sha));

    return {
      ...graph,
      commits,
      edges: graph.edges.filter((edge) => visible.has(edge.from) && visible.has(edge.to))
    };
  }, [graph, query]);

  const selectedCommit = useMemo(() => {
    if (!graph || !selectedSha) return null;
    return graph.commits.find((commit) => commit.sha === selectedSha) ?? null;
  }, [graph, selectedSha]);

  async function loadRepository() {
    if (mode === "local" && !repoPath.trim()) return;
    if (mode === "forge" && (!forgeOwner.trim() || !forgeRepo.trim())) return;

    setLoading(true);
    setError(null);

    try {
      const [nextInspect, nextGraph] =
        mode === "local"
          ? await Promise.all([inspectRepository(repoPath.trim(), sourceType), loadGraph(repoPath.trim(), sourceType, limit)])
          : await Promise.all([
              inspectForgeRepository(forgeOwner.trim(), forgeRepo.trim(), forgeSourceMode),
              loadForgeGraph(forgeOwner.trim(), forgeRepo.trim(), forgeSourceMode, limit)
            ]);
      setInspect(nextInspect);
      setGraph(nextGraph);
      setSelectedSha(nextGraph.commits[0]?.sha ?? null);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Unable to load repository");
      setInspect(null);
      setGraph(null);
      setSelectedSha(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="appShell">
      <header className="topbar">
        <div className="brand">
          <GitBranch size={24} />
          <div>
            <h1>Repoview</h1>
            <span>Git commit graph visualizer</span>
          </div>
        </div>

        <form
          className="repoControls"
          onSubmit={(event) => {
            event.preventDefault();
            void loadRepository();
          }}
        >
          <select aria-label="Load mode" value={mode} onChange={(event) => setMode(event.target.value as "local" | "forge")}>
            <option value="local">Local path</option>
            <option value="forge">Forge repo</option>
          </select>

          {mode === "local" ? (
            <input
              aria-label="Repository path"
              value={repoPath}
              onChange={(event) => setRepoPath(event.target.value)}
              placeholder="/path/to/repository"
            />
          ) : (
            <div className="forgeInputs">
              <input
                aria-label="Forge owner"
                value={forgeOwner}
                onChange={(event) => setForgeOwner(event.target.value)}
                placeholder="owner"
              />
              <input
                aria-label="Forge repository"
                value={forgeRepo}
                onChange={(event) => setForgeRepo(event.target.value)}
                placeholder="repo"
              />
            </div>
          )}

          {mode === "local" ? (
            <select
              aria-label="Repository source type"
              value={sourceType}
              onChange={(event) => setSourceType(event.target.value as SourceType)}
            >
              <option value="working-tree">Cloned repo</option>
              <option value="bare">Bare repo</option>
            </select>
          ) : (
            <select
              aria-label="Forge source mode"
              value={forgeSourceMode}
              onChange={(event) => setForgeSourceMode(event.target.value as ForgeSourceMode)}
            >
              <option value="auto">Auto source</option>
              <option value="direct-bare">Direct bare</option>
              <option value="mirror-cache">Mirror cache</option>
            </select>
          )}

          <select
            aria-label="Commit limit"
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value))}
          >
            <option value={100}>100</option>
            <option value={300}>300</option>
            <option value={500}>500</option>
            <option value={1000}>1000</option>
          </select>

          <button
            type="submit"
            disabled={loading || (mode === "local" ? !repoPath.trim() : !forgeOwner.trim() || !forgeRepo.trim())}
          >
            {loading ? <Loader2 className="spin" size={17} /> : <RefreshCw size={17} />}
            Load
          </button>
        </form>
      </header>

      <section className="statusStrip">
        {inspect ? (
          <>
            <StatusItem icon={<Server size={16} />} label={inspect.sourceType} value={inspect.rootPath} />
            <StatusItem icon={<GitCommitHorizontal size={16} />} label="HEAD" value={inspect.headSha?.slice(0, 12) ?? "None"} />
            <StatusItem icon={<GitBranch size={16} />} label="Branch" value={inspect.currentBranch ?? "Detached or bare"} />
            <StatusItem icon={<Tag size={16} />} label="Refs" value={String(inspect.refCount)} />
          </>
        ) : (
          <span className="emptyStatus">Enter a cloned repository path or Forgejo/Gitea owner and repo to render its graph.</span>
        )}
      </section>

      <section className="workspace">
        <div className="graphPanel">
          <div className="graphToolbar">
            <div className="searchBox">
              <Search size={16} />
              <input
                aria-label="Search commits"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search SHA, branch, author, message"
              />
            </div>
            <span>{filteredGraph?.commits.length ?? 0} commits</span>
          </div>

          {error ? <div className="errorState">{error}</div> : null}
          {!error && filteredGraph ? (
            <GraphView graph={filteredGraph} selectedSha={selectedSha} onSelect={setSelectedSha} />
          ) : null}
          {!error && !filteredGraph ? <div className="emptyGraph">No repository loaded</div> : null}
        </div>

        <CommitDetails commit={selectedCommit} />
      </section>
    </main>
  );
}

function parseForgeRoute(pathname: string): { owner: string; repo: string } | null {
  const match = pathname.match(/^\/forge\/([^/]+)\/([^/]+)\/?$/);
  if (!match) return null;

  return {
    owner: decodeURIComponent(match[1]),
    repo: decodeURIComponent(match[2])
  };
}

function StatusItem(props: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="statusItem">
      {props.icon}
      <span>{props.label}</span>
      <strong title={props.value}>{props.value}</strong>
    </div>
  );
}

function CommitDetails({ commit }: { commit: GraphNode | null }) {
  if (!commit) {
    return (
      <aside className="detailsPanel">
        <h2>Commit</h2>
        <div className="detailEmpty">Select a commit in the graph.</div>
      </aside>
    );
  }

  return (
    <aside className="detailsPanel">
      <h2>Commit</h2>
      <div className="detailSha">{commit.sha}</div>
      <h3>{commit.subject}</h3>
      <dl>
        <dt>Author</dt>
        <dd>{commit.authorName}</dd>
        <dt>Date</dt>
        <dd>{new Date(commit.authorDate).toLocaleString()}</dd>
        <dt>Parents</dt>
        <dd>{commit.parents.length ? commit.parents.map((parent) => parent.slice(0, 8)).join(", ") : "None"}</dd>
        <dt>Lane</dt>
        <dd>{commit.lane + 1}</dd>
      </dl>
      <div className="refList">
        {commit.refs.map((ref) => (
          <span key={`${ref.fullName}-${ref.sha}`} className={`refPill ${ref.type}`}>
            {ref.name}
          </span>
        ))}
      </div>
    </aside>
  );
}
