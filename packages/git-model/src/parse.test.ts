import { describe, expect, it } from "vitest";
import { buildGitGraph } from "./layout.js";
import { parseGitLog } from "./parse.js";

describe("parseGitLog", () => {
  it("parses commits, parents, and decorations", () => {
    const output = [
      "\x1eabc12345\x1fdef67890\x1fAda\x1fada@example.test\x1f2026-01-01T00:00:00Z\x1f2026-01-01T00:00:00Z\x1fMerge branch\x1fHEAD -> refs/heads/main, refs/tags/v1",
      "\x1edef67890\x1f\x1fAda\x1fada@example.test\x1f2026-01-01T00:00:00Z\x1f2026-01-01T00:00:00Z\x1fInitial\x1f"
    ].join("");

    const parsed = parseGitLog(output);

    expect(parsed.commits).toHaveLength(2);
    expect(parsed.commits[0].parents).toEqual(["def67890"]);
    expect(parsed.commits[0].refs.map((ref) => ref.name)).toEqual(["main", "v1"]);
  });
});

describe("buildGitGraph", () => {
  it("creates nodes and parent edges", () => {
    const parsed = parseGitLog(
      "\x1eabc12345\x1fdef67890\x1fAda\x1fada@example.test\x1f2026-01-01T00:00:00Z\x1f2026-01-01T00:00:00Z\x1fSecond\x1frefs/heads/main" +
        "\x1edef67890\x1f\x1fAda\x1fada@example.test\x1f2026-01-01T00:00:00Z\x1f2026-01-01T00:00:00Z\x1fInitial\x1f"
    );

    const graph = buildGitGraph(parsed.commits);

    expect(graph.commits).toHaveLength(2);
    expect(graph.edges).toEqual([
      expect.objectContaining({ from: "abc12345", to: "def67890" })
    ]);
  });
});
