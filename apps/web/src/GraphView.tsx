import type { GitGraph, GraphEdge, GraphNode } from "@repoview/git-model";
import { Cloud, GitBranch, Tag } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties } from "react";

interface GraphViewProps {
  graph: GitGraph;
  selectedSha: string | null;
  onSelect: (sha: string) => void;
}

const BRANCH_COLUMN_WIDTH = 270;
const BRANCH_MIN_WIDTH = 180;
const BRANCH_MAX_WIDTH = 460;
const LANE_WIDTH = 34;
const ROW_HEIGHT = 38;
const GRAPH_PADDING_X = 32;
const GRAPH_MIN_WIDTH = 460;
const GRAPH_RESIZE_MIN_WIDTH = 120;
const GRAPH_MAX_WIDTH = 960;
const MESSAGE_MIN_WIDTH = 420;
const HEADER_HEIGHT = 36;

export function GraphView({ graph, selectedSha, onSelect }: GraphViewProps) {
  const [branchColumnWidth, setBranchColumnWidth] = useState(BRANCH_COLUMN_WIDTH);
  const [graphColumnWidth, setGraphColumnWidth] = useState<number | null>(null);
  const resizeRef = useRef<ResizeState | null>(null);

  const metrics = useMemo(() => {
    const laneCount = Math.max(1, graph.lanes.length);
    const requiredGraphWidth = Math.max(GRAPH_MIN_WIDTH, laneCount * LANE_WIDTH + GRAPH_PADDING_X * 2);
    const graphWidth = graphColumnWidth ?? requiredGraphWidth;
    const bodyHeight = Math.max(260, graph.commits.length * ROW_HEIGHT);
    const contentWidth = branchColumnWidth + graphWidth + MESSAGE_MIN_WIDTH;
    return { bodyHeight, branchColumnWidth, contentWidth, graphWidth, laneCount, requiredGraphWidth };
  }, [branchColumnWidth, graph.commits.length, graph.lanes.length, graphColumnWidth]);

  const nodeBySha = useMemo(() => new Map(graph.commits.map((node) => [node.sha, node])), [graph.commits]);
  const branchLabels = useMemo(() => buildBranchLabels(graph.commits), [graph.commits]);

  function startResize(kind: ResizeKind, event: React.MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    resizeRef.current = {
      kind,
      startX: event.clientX,
      startBranchWidth: branchColumnWidth,
      startGraphWidth: metrics.graphWidth,
      requiredGraphWidth: metrics.requiredGraphWidth
    };

    window.addEventListener("mousemove", handleResizeMove);
    window.addEventListener("mouseup", stopResize, { once: true });
    document.body.classList.add("isResizingColumns");
  }

  function handleResizeMove(event: MouseEvent) {
    const state = resizeRef.current;
    if (!state) return;

    const delta = event.clientX - state.startX;
    if (state.kind === "branch") {
      setBranchColumnWidth(clamp(state.startBranchWidth + delta, BRANCH_MIN_WIDTH, BRANCH_MAX_WIDTH));
      return;
    }

    setGraphColumnWidth(clamp(state.startGraphWidth + delta, GRAPH_RESIZE_MIN_WIDTH, GRAPH_MAX_WIDTH));
  }

  function stopResize() {
    resizeRef.current = null;
    window.removeEventListener("mousemove", handleResizeMove);
    document.body.classList.remove("isResizingColumns");
  }

  return (
    <div
      className="graphScroller graphKraken"
      style={
        {
          "--branch-width": `${metrics.branchColumnWidth}px`,
          "--graph-width": `${metrics.graphWidth}px`
        } as CSSProperties
      }
    >
      <div className="graphTable" style={{ width: metrics.contentWidth }}>
        <div
          className="columnResizer branchResize"
          style={{ left: metrics.branchColumnWidth - 3 }}
          onMouseDown={(event) => startResize("branch", event)}
          role="separator"
          aria-label="Resize branch and tag column"
          aria-orientation="vertical"
        />
        <div
          className="graphHeader"
        >
          <div>Branch / Tag</div>
          <div>Graph</div>
          <div className="messageHeaderCell">
            <div
              className="stickyColumnResizer"
              onMouseDown={(event) => startResize("graph", event)}
              role="separator"
              aria-label="Resize graph and commit message columns"
              aria-orientation="vertical"
            />
            Commit Message
          </div>
        </div>

        <div className="graphBody" style={{ height: metrics.bodyHeight }}>
          <div className="rowBands" aria-hidden="true">
            {graph.commits.map((node) => (
              <div
                key={node.sha}
                className={`rowBand ${node.sha === selectedSha ? "selected" : ""}`}
                style={{
                  top: node.row * ROW_HEIGHT,
                  borderRightColor: node.color,
                  backgroundColor: node.sha === selectedSha ? `${node.color}28` : `${node.color}10`
                }}
              />
            ))}
          </div>

          <div className="branchColumn" style={{ height: metrics.bodyHeight }}>
            {branchLabels.map((label) => (
              <BranchLabel key={`${label.node.sha}-${label.name}-${label.refs.map((ref) => ref.fullName).join("|")}`} label={label} onSelect={onSelect} />
            ))}
          </div>

          <div className="graphColumn" style={{ width: metrics.graphWidth, height: metrics.bodyHeight }}>
            <svg
              className="graphSvg"
              width={metrics.graphWidth}
              height={metrics.bodyHeight}
              role="img"
              aria-label="Git commit graph"
            >
              <g transform={`translate(${GRAPH_PADDING_X}, 0)`}>
                <LaneGuides laneCount={metrics.laneCount} height={metrics.bodyHeight} />
                <g className="refConnectorLayer">
                  {branchLabels.map((label) => (
                    <path
                      key={`${label.node.sha}-${label.name}-${label.refs.map((ref) => ref.fullName).join("|")}`}
                      d={branchConnectorPath(label)}
                      stroke={label.node.color}
                      strokeWidth={1.6}
                      fill="none"
                      opacity={0.75}
                    />
                  ))}
                </g>
                <g className="edgeLayer">
                  {graph.edges.map((edge) => (
                    <path
                      key={`${edge.from}-${edge.to}`}
                      d={edgePath(edge, nodeBySha)}
                      stroke={edge.color}
                      strokeWidth={3}
                      fill="none"
                      strokeLinecap="round"
                    />
                  ))}
                </g>
                <g className="nodeLayer">
                  {graph.commits.map((node) => (
                    <CommitNode key={node.sha} node={node} selected={node.sha === selectedSha} onSelect={onSelect} />
                  ))}
                </g>
              </g>
            </svg>
          </div>

          <div className="messageColumn" style={{ height: metrics.bodyHeight }}>
            <div
              className="stickyColumnResizer bodyResizer"
              onMouseDown={(event) => startResize("graph", event)}
              role="separator"
              aria-label="Resize graph and commit message columns"
              aria-orientation="vertical"
            />
            {graph.commits.map((node) => (
              <button
                key={node.sha}
                className={`messageRow ${node.sha === selectedSha ? "selected" : ""}`}
                style={{ top: node.row * ROW_HEIGHT }}
                onClick={() => onSelect(node.sha)}
                type="button"
              >
                <span className="commitSubject">{node.subject}</span>
                <span className="commitMeta">
                  {node.authorName} · {new Date(node.authorDate).toLocaleDateString()} · {node.shortSha}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

type ResizeKind = "branch" | "graph";

interface ResizeState {
  kind: ResizeKind;
  startX: number;
  startBranchWidth: number;
  startGraphWidth: number;
  requiredGraphWidth: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function LaneGuides({ laneCount, height }: { laneCount: number; height: number }) {
  return (
    <g className="laneGuides">
      {Array.from({ length: laneCount }, (_, lane) => {
        const x = lane * LANE_WIDTH + LANE_WIDTH / 2;
        return <line key={lane} x1={x} x2={x} y1={0} y2={height} />;
      })}
    </g>
  );
}

function CommitNode(props: { node: GraphNode; selected: boolean; onSelect: (sha: string) => void }) {
  return (
    <g
      className={`commitNode ${props.selected ? "selected" : ""}`}
      transform={`translate(${displayX(props.node)}, ${displayY(props.node)})`}
      onClick={() => props.onSelect(props.node.sha)}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") props.onSelect(props.node.sha);
      }}
    >
      <circle r={props.selected ? 11 : 9} fill="#1f2025" stroke={props.node.color} strokeWidth={3} />
      <circle r={props.selected ? 5 : 4} fill={props.node.color} />
    </g>
  );
}

function edgePath(edge: GraphEdge, nodeBySha: Map<string, GraphNode>): string {
  const from = nodeBySha.get(edge.from);
  const to = nodeBySha.get(edge.to);
  if (!from || !to) return "";

  const fromX = displayX(from);
  const fromY = displayY(from);
  const toX = displayX(to);
  const toY = displayY(to);

  if (from.lane === to.lane) {
    return `M ${fromX} ${fromY} L ${toX} ${toY}`;
  }

  const midY = fromY + (toY - fromY) / 2;
  return `M ${fromX} ${fromY} V ${midY} H ${toX} V ${toY}`;
}

function branchConnectorPath(label: BranchLabelModel): string {
  const y = label.node.row * ROW_HEIGHT + ROW_HEIGHT / 2;
  const nodeX = displayX(label.node);
  return `M ${-GRAPH_PADDING_X} ${y} H ${nodeX}`;
}

function displayX(node: GraphNode): number {
  return node.lane * LANE_WIDTH + LANE_WIDTH / 2;
}

function displayY(node: GraphNode): number {
  return node.row * ROW_HEIGHT + ROW_HEIGHT / 2;
}

interface BranchLabelModel {
  node: GraphNode;
  refs: Array<GraphNode["refs"][number]>;
  name: string;
  hasLocal: boolean;
  hasRemote: boolean;
  hasTag: boolean;
}

function buildBranchLabels(nodes: GraphNode[]): BranchLabelModel[] {
  const labels: BranchLabelModel[] = [];
  const occupiedRows = new Set<number>();

  for (const node of nodes) {
    const groups = groupRefsForLabels(node.refs);
    for (const group of groups.slice(0, 3)) {
      let row = node.row;
      while (occupiedRows.has(row)) row += 1;
      occupiedRows.add(row);
      labels.push({
        node: {
          ...node,
          row
        },
        ...group
      });
    }
  }

  return labels;
}

function BranchLabel({ label, onSelect }: { label: BranchLabelModel; onSelect: (sha: string) => void }) {
  return (
    <button
      type="button"
      className={`branchLabel ${label.hasTag ? "tag" : label.hasRemote && !label.hasLocal ? "remote" : "branch"}`}
      style={{
        top: label.node.row * ROW_HEIGHT + 6,
        color: "#f5f7fb",
        backgroundColor: `${label.node.color}4f`,
        borderColor: `${label.node.color}8c`
      }}
      title={label.refs.map((ref) => ref.fullName).join("\n")}
      onClick={() => onSelect(label.node.sha)}
    >
      <span className="branchLabelIcons">
        {label.hasLocal ? <GitBranch size={14} /> : null}
        {label.hasRemote ? <Cloud size={15} /> : null}
        {label.hasTag ? <Tag size={14} /> : null}
      </span>
      <span>{label.name}</span>
    </button>
  );
}

function shortLabel(name: string): string {
  return name.replace(/^origin\//, "");
}

function groupRefsForLabels(refs: GraphNode["refs"]): Omit<BranchLabelModel, "node">[] {
  const groups = new Map<string, Omit<BranchLabelModel, "node">>();

  for (const ref of refs) {
    if (ref.type !== "branch" && ref.type !== "remote" && ref.type !== "tag") continue;

    const name = shortLabel(ref.name);
    const key = ref.type === "tag" ? `tag:${name}` : `branch:${name}`;
    const existing =
      groups.get(key) ??
      ({
        refs: [],
        name,
        hasLocal: false,
        hasRemote: false,
        hasTag: false
      } satisfies Omit<BranchLabelModel, "node">);

    existing.refs.push(ref);
    existing.hasLocal ||= ref.type === "branch";
    existing.hasRemote ||= ref.type === "remote";
    existing.hasTag ||= ref.type === "tag";
    groups.set(key, existing);
  }

  return [...groups.values()].sort((left, right) => labelPriority(left) - labelPriority(right));
}

function labelPriority(label: Omit<BranchLabelModel, "node">): number {
  if (label.hasLocal) return 0;
  if (label.hasRemote) return 1;
  return 2;
}
